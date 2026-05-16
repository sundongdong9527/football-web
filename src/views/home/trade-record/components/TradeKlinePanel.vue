<template>
  <section class="kline-panel">
    <header class="kline-panel__head">
      <div class="kline-panel__head-main">
        <div class="kline-panel__head-titles">
          <h2 class="kline-panel__title">{{ chartTitle }}</h2>
          <p v-if="focusHint" class="kline-panel__hint">{{ focusHint }}</p>
        </div>
        <div v-if="showAnalysisButton" class="kline-panel__head-actions">
          <el-button type="primary" plain size="small" @click="emit('analyze')">分析</el-button>
        </div>
      </div>
      <div class="kline-panel__legend">
        <span class="dot kline">K线</span>
        <span class="dot path">峰谷折线</span>
        <span class="dot vol-up">量涨</span>
        <span class="dot vol-down">量跌</span>
        <span v-if="!hideOpenCloseMarkers" class="dot open">开仓</span>
        <span v-if="!hideOpenCloseMarkers" class="dot close">平仓</span>
      </div>
    </header>
    <div class="kline-panel__body">
      <div ref="chartRef" class="kline-panel__chart" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import dayjs from 'dayjs';
import echarts from '@/common/echarts';
import type { ECharts } from 'echarts/core';
import type { TradeOrder } from '../mockData';

/** OKX 默认 K 线语义：绿涨 / 红跌（与 Web/App 常见默认一致） */
const OKX_RISE = '#0ECB81';
const OKX_FALL = '#F5465C';
const OPEN_CLOSE_LINK = '#fcaf17';
const PEAK_VALLEY_COLOR = '#009ad6';
/** 默认展示更宽区间，避免进入页面时K线过于放大 */
const DEFAULT_VISIBLE_RATIO = 1;

interface DetailKlineItem {
  dtime: string;
  open: number | string;
  high: number | string;
  low: number | string;
  close: number | string;
  /** 与后端 okx_history.vol 一致；缺省则柱高为 0 */
  vol?: number | string | null;
  volCcy?: number | string | null;
}

interface DetailPeakItem {
  name?: string;
  dtime?: string;
  value?: number | string;
  /** 与 PeakInfo#getRatio 一致：峰价 / 参考谷 */
  ratio?: number | string;
  peakIndex?: number;
  peakTime?: string;
  peakValue?: number | string;
  valleyIndex?: number;
  valleyTime?: string;
  valleyValue?: number | string;
}

interface TradeDetail {
  openTime?: string | null;
  closeTime?: string | null;
  openPrice?: number | string | null;
  closePrice?: number | string | null;
  klineData?: DetailKlineItem[];
  allPeaks?: DetailPeakItem[];
  allValleys?: DetailPeakItem[];
  peakValleys?: DetailPeakItem[];
  peaksAndValleys?: DetailPeakItem[];
  allPeakValleys?: DetailPeakItem[];
  lastThreePeaks?: DetailPeakItem[];
}

const props = withDefaults(
  defineProps<{
    orders: TradeOrder[];
    /** 当前选中的订单 id，用于联动缩放与十字光标 */
    selectedOrderId: string | null;
    /** 当前选中订单的详情数据 */
    detail: TradeDetail | null;
    /** 面板主标题 */
    chartTitle?: string;
    /** 为 true 时不绘制开仓/平仓点、连线及时间竖线（历史曲线页），仍保留 K 线、峰谷与 dataZoom */
    hideOpenCloseMarkers?: boolean;
    /** 历史曲线页：展示「分析」按钮，点击向父组件抛出 analyze */
    showAnalysisButton?: boolean;
    /** 历史曲线：所选自然日 yyyy-MM-dd（与 K 线 detail 对齐） */
    historyQueryDate?: string;
  }>(),
  { chartTitle: '行情走势', hideOpenCloseMarkers: false, showAnalysisButton: false, historyQueryDate: '' },
);

const emit = defineEmits<{
  analyze: [];
}>();

const chartRef = ref<HTMLElement | null>(null);
const chart = shallowRef<ECharts | null>(null);
let ro: ResizeObserver | null = null;

function normalizeNumber(value: number | string | null | undefined): number | null {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function formatPrice(value: number): string {
  return Number.isInteger(value) ? `${value}` : value.toFixed(6).replace(/\.?0+$/, '');
}

function toAxisTime(value?: string | null): string {
  if (!value) return '';
  const d = dayjs(value);
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : value;
}

const focusHint = computed(() => {
  if (!props.selectedOrderId) return '';
  const o = props.orders.find((x) => x.id === props.selectedOrderId);
  if (!o) return '';
  if (props.hideOpenCloseMarkers) {
    const s = props.detail?.openTime ? toAxisTime(props.detail.openTime) : '';
    const e = props.detail?.closeTime ? toAxisTime(props.detail.closeTime) : '';
    if (s && e) return `时间范围：${s} ～ ${e}`;
    return o.timeLabel ? `已选：${o.name} · ${o.timeLabel}` : `已选：${o.name}`;
  }
  const openText = props.detail?.openTime ? `开仓：${props.detail.openTime}` : `下单：${o.timeLabel}`;
  const closeText = props.detail?.closeTime ? ` ｜ 平仓：${props.detail.closeTime}` : ' ｜ 未平仓';
  return `${openText}${closeText}`;
});

/** 初始 dataZoom 锚点：交易记录对齐开仓时刻；历史曲线对齐区间末端（通常为当日收盘附近） */
const focusAnchorTime = computed(() => {
  if (props.hideOpenCloseMarkers) {
    return props.detail?.closeTime ?? props.detail?.openTime ?? null;
  }
  return props.detail?.openTime ?? null;
});

function snapToNearestAxisTime(targetTime: string, axisTimes: string[]): string {
  if (!targetTime || !axisTimes.length) return '';
  const target = dayjs(targetTime);
  if (!target.isValid()) return '';

  let nearest = axisTimes[0];
  let minDiff = Math.abs(dayjs(axisTimes[0]).valueOf() - target.valueOf());
  for (let i = 1; i < axisTimes.length; i++) {
    const curr = axisTimes[i];
    const diff = Math.abs(dayjs(curr).valueOf() - target.valueOf());
    if (diff < minDiff) {
      minDiff = diff;
      nearest = curr;
    }
  }
  return nearest;
}

function resolvePeakValleySource(detail: TradeDetail | null): DetailPeakItem[] {
  if (!detail) return [];
  const candidates = [
    detail.allPeakValleys,
    detail.peaksAndValleys,
    detail.peakValleys,
    detail.lastThreePeaks,
  ];
  for (const arr of candidates) {
    if (Array.isArray(arr) && arr.length) return arr;
  }
  return [];
}

interface PeakLinePoint {
  time: string;
  value: number;
  name?: string;
  ratio?: number | null;
}

function buildPeakValleyLineData(detail: TradeDetail | null, dates: string[]): PeakLinePoint[] {
  const source = resolvePeakValleySource(detail);
  const points: PeakLinePoint[] = [];

  for (const row of source) {
    const peakTime = snapToNearestAxisTime(toAxisTime(row.peakTime ?? ''), dates);
    const peakValue = normalizeNumber(row.peakValue);
    if (peakTime && peakValue !== null) {
      points.push({ time: peakTime, value: peakValue, name: row.name });
    }

    const valleyTime = snapToNearestAxisTime(toAxisTime(row.valleyTime ?? ''), dates);
    const valleyValue = normalizeNumber(row.valleyValue);
    if (valleyTime && valleyValue !== null) {
      points.push({ time: valleyTime, value: valleyValue, name: row.name });
    }
  }

  // allPeaks：新格式 { name, value, dtime, ratio? } 或旧格式 { peakTime, peakValue }；合并为一点时保留 ratio
  for (const row of detail?.allPeaks ?? []) {
    const ratio = normalizeNumber(row.ratio);
    const t = snapToNearestAxisTime(toAxisTime(row.dtime ?? row.peakTime ?? ''), dates);
    const v = normalizeNumber(row.value ?? row.peakValue);
    if (t && v !== null) points.push({ time: t, value: v, name: row.name, ratio });
  }

  for (const row of detail?.allValleys ?? []) {
    const t = snapToNearestAxisTime(toAxisTime(row.valleyTime ?? ''), dates);
    const v = normalizeNumber(row.valleyValue);
    if (t && v !== null) points.push({ time: t, value: v, name: row.name });
  }

  points.sort((a, b) => dayjs(a.time).valueOf() - dayjs(b.time).valueOf());

  const byKey = new Map<string, PeakLinePoint>();
  for (const p of points) {
    const key = `${p.time}_${p.value}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, p);
      continue;
    }
    if ((prev.ratio == null || !Number.isFinite(prev.ratio)) && p.ratio != null && Number.isFinite(p.ratio)) {
      byKey.set(key, { ...prev, ratio: p.ratio });
    }
  }
  return Array.from(byKey.values()).sort((a, b) => dayjs(a.time).valueOf() - dayjs(b.time).valueOf());
}

function pickVolume(row: DetailKlineItem): number {
  const v = normalizeNumber(row.vol ?? row.volCcy);
  return v !== null && v >= 0 ? v : 0;
}

function formatVolumeCompact(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '0';
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(2)}K`;
  if (v >= 1) return v.toFixed(2);
  return v.toFixed(4);
}

function buildOption(detail: TradeDetail | null) {
  const source = Array.isArray(detail?.klineData) ? detail!.klineData : [];
  const bars = source.map((row) => ({
    date: toAxisTime(row.dtime),
    open: normalizeNumber(row.open) ?? 0,
    high: normalizeNumber(row.high) ?? 0,
    low: normalizeNumber(row.low) ?? 0,
    close: normalizeNumber(row.close) ?? 0,
    volume: pickVolume(row),
  }));

  const dates = bars.map((b) => b.date);
  const ohlc = bars.map((b) => [b.open, b.close, b.low, b.high]);
  const volumeBarData = bars.map((b) => {
    const up = b.close >= b.open;
    return {
      value: b.volume,
      itemStyle: {
        color: up ? OKX_RISE : OKX_FALL,
        borderRadius: [1, 1, 0, 0],
      },
    };
  });

  const peakLine = buildPeakValleyLineData(detail, dates);
  const peakLineSeriesData = peakLine.map((item) => ({
    value: [item.time, item.value],
    label: {
      show: Boolean(item.name),
      position: 'top',
      color: PEAK_VALLEY_COLOR,
      fontSize: 10,
      formatter: item.name ?? '',
    },
  }));

  const showOrderMarks = !props.hideOpenCloseMarkers;
  const openTime = snapToNearestAxisTime(toAxisTime(detail?.openTime ?? ''), dates);
  const closeTime = snapToNearestAxisTime(toAxisTime(detail?.closeTime ?? ''), dates);
  const openPrice = normalizeNumber(detail?.openPrice);
  const closePrice = normalizeNumber(detail?.closePrice);

  const openMark =
    showOrderMarks && openTime && openPrice !== null
      ? [
          {
            value: [openTime, openPrice],
            label: {
              show: true,
              position: 'top',
              color: '#121214',
              fontSize: 40,
              fontWeight: 800,
              formatter: `开 ${formatPrice(openPrice)}`,
            },
          },
        ]
      : [];
  const closeMark =
    showOrderMarks && closeTime && closePrice !== null
      ? [
          {
            value: [closeTime, closePrice],
            label: {
              show: true,
              position: 'bottom',
              color: '#121214',
              fontSize: 40,
              fontWeight: 800,
              formatter: `平 ${formatPrice(closePrice)}`,
            },
          },
        ]
      : [];
  const openCloseLinkData =
    showOrderMarks && openTime && closeTime && openPrice !== null && closePrice !== null
      ? [
          [openTime, openPrice],
          [closeTime, closePrice],
        ]
      : [];
  const timeMarkLine: Array<{ xAxis: string; lineStyle?: Record<string, unknown>; label?: Record<string, unknown> }> = [];
  if (showOrderMarks) {
    if (openTime) {
      timeMarkLine.push({
        xAxis: openTime,
        lineStyle: { color: OKX_RISE, width: 1.2, type: 'dashed' },
        label: { show: true, formatter: `开仓 ${toAxisTime(detail?.openTime ?? '')}`, color: OKX_RISE },
      });
    }
    if (closeTime) {
      timeMarkLine.push({
        xAxis: closeTime,
        lineStyle: { color: OKX_FALL, width: 1.2, type: 'dashed' },
        label: { show: true, formatter: `平仓 ${toAxisTime(detail?.closeTime ?? '')}`, color: OKX_FALL },
      });
    }
  }

  return {
    backgroundColor: 'transparent',
    animationDurationUpdate: 280,
    textStyle: { fontFamily: 'inherit' },
    axisPointer: {
      link: [{ xAxisIndex: 'all' }],
      type: 'cross',
      lineStyle: { color: '#c9cdd4', width: 1, type: 'dashed' },
      crossStyle: { color: '#c9cdd4' },
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      backgroundColor: 'rgba(255, 255, 255, 0.96)',
      borderColor: '#ebedf0',
      textStyle: { color: '#121214', fontSize: 12 },
      extraCssText: 'box-shadow:0 4px 16px rgba(18,18,20,0.08);',
      formatter(params: unknown) {
        const list = Array.isArray(params) ? params : [params];
        // axis 上多系列时 params[0] 可能不是 K 线；成交量与 K 线同 dataIndex
        const kParam = list.find((p) => (p as { seriesName?: string }).seriesName === 'K线') as
          | { axisValue?: string; dataIndex?: number }
          | undefined;
        const volParam = list.find((p) => (p as { seriesName?: string }).seriesName === '成交量') as
          | { axisValue?: string; dataIndex?: number }
          | undefined;
        const axis =
          kParam?.axisValue ??
          volParam?.axisValue ??
          (list[0] as { axisValue?: string })?.axisValue ??
          '';
        const dataIndex =
          typeof kParam?.dataIndex === 'number' && kParam.dataIndex >= 0
            ? kParam.dataIndex
            : typeof volParam?.dataIndex === 'number' && volParam.dataIndex >= 0
              ? volParam.dataIndex
              : -1;
        const rows = [`<div style="font-weight:600;margin-bottom:6px">${axis}</div>`];

        if (dataIndex < 0 || dataIndex >= bars.length) {
          return rows.join('<br/>');
        }

        const { open: op, close: cl, low: lo, high: hi } = bars[dataIndex];
        rows.push(`开 ${formatPrice(op)} 收 ${formatPrice(cl)}<br/>低 ${formatPrice(lo)} 高 ${formatPrice(hi)}`);
        const vol = bars[dataIndex].volume;
        rows.push(
          `<span style="color:#707a8a">成交量</span> <span style="font-weight:600">${formatVolumeCompact(vol)}</span>`,
        );

        // OKX / TradingView 单根 K 线常用：涨跌额、涨跌幅相对「前一根 K 线收盘价」；首根无前收则相对「本根开盘价」
        let base: number | null = null;
        let baseLabel = '';
        if (dataIndex > 0) {
          base = bars[dataIndex - 1].close;
          baseLabel = '前收';
        } else if (op !== 0 && Number.isFinite(op)) {
          base = op;
          baseLabel = '开盘';
        }

        if (base !== null && base !== 0 && Number.isFinite(cl)) {
          const chg = cl - base;
          const pct = (chg / base) * 100;
          const sign = chg >= 0 ? '+' : '';
          const color = chg >= 0 ? OKX_RISE : OKX_FALL;
          const chgStr = Number.isInteger(chg) ? `${sign}${chg}` : `${sign}${chg.toFixed(6).replace(/\.?0+$/, '')}`;
          rows.push(
            `<span style="color:${color};font-weight:600">涨跌 ${chgStr} (${sign}${pct.toFixed(2)}%)</span><span style="color:#707a8a;font-size:11px"> 相对${baseLabel}</span>`,
          );
        }

        // 振幅：(高-低)/基准价，与常见行情展示一致
        if (base !== null && base !== 0 && Number.isFinite(hi) && Number.isFinite(lo)) {
          const ampPct = ((hi - lo) / base) * 100;
          rows.push(`<span style="color:#707a8a;font-size:11px">振幅 ${ampPct.toFixed(2)}%</span>`);
        }

        return rows.join('<br/>');
      },
    },
    legend: { show: false },
    grid: [
      { left: 56, right: 28, top: 44, bottom: 308 },
      { left: 56, right: 28, height: 224, bottom: 56 },
    ],
    dataZoom: [
      {
        type: 'inside',
        xAxisIndex: [0, 1],
        filterMode: 'filter',
        zoomOnMouseWheel: true,
        moveOnMouseMove: true,
        moveOnMouseWheel: false,
      },
      {
        type: 'slider',
        xAxisIndex: [0, 1],
        bottom: 6,
        height: 20,
        borderColor: '#ebedf0',
        backgroundColor: '#f2f3f5',
        fillerColor: 'rgba(14, 203, 129, 0.22)',
        handleStyle: { color: '#fff', borderColor: '#c9cdd4' },
        textStyle: { color: '#707a8a' },
      },
    ],
    xAxis: [
      {
        type: 'category',
        gridIndex: 0,
        data: dates,
        boundaryGap: true,
        axisLine: { lineStyle: { color: '#ebedf0' } },
        axisLabel: { show: false },
        splitLine: { show: false },
      },
      {
        type: 'category',
        gridIndex: 1,
        data: dates,
        boundaryGap: true,
        axisLine: { lineStyle: { color: '#ebedf0' } },
        axisLabel: { color: '#707a8a', fontSize: 11, margin: 10 },
        splitLine: { show: false },
      },
    ],
    yAxis: [
      {
        gridIndex: 0,
        scale: true,
        axisLine: { show: false },
        splitLine: { lineStyle: { color: '#ebedf0', type: 'dashed' } },
        axisLabel: { color: '#707a8a', fontSize: 11 },
      },
      {
        gridIndex: 1,
        scale: true,
        splitNumber: 2,
        axisLine: { show: false },
        splitLine: { lineStyle: { color: '#ebedf0', type: 'dashed' } },
        axisLabel: {
          color: '#707a8a',
          fontSize: 10,
          formatter: (v: string | number) => formatVolumeCompact(Number(v)),
        },
      },
    ],
    series: [
      {
        name: 'K线',
        type: 'candlestick',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: ohlc,
        markLine: {
          symbol: ['none', 'none'],
          precision: 6,
          data: timeMarkLine,
        },
        itemStyle: {
          color: OKX_RISE,
          color0: OKX_FALL,
          borderColor: OKX_RISE,
          borderColor0: OKX_FALL,
        },
      },
      {
        name: '峰谷折线',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: peakLineSeriesData,
        connectNulls: false,
        showSymbol: true,
        symbol: 'circle',
        symbolSize: 7,
        lineStyle: { width: 2, color: PEAK_VALLEY_COLOR, type: 'solid' },
        itemStyle: { color: PEAK_VALLEY_COLOR },
        z: 5,
        tooltip: {
          show: true,
          trigger: 'item',
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          borderColor: '#ebedf0',
          textStyle: { color: '#121214', fontSize: 12 },
          extraCssText: 'box-shadow:0 4px 16px rgba(18,18,20,0.08);',
          /** ECharts 折线 tooltip 里 params.data 常被压成只剩 value/label，ratio 用 dataIndex 回查 peakLine */
          formatter(params: { dataIndex?: number; value?: unknown }) {
            let idx =
              typeof params.dataIndex === 'number' && params.dataIndex >= 0 && params.dataIndex < peakLine.length
                ? params.dataIndex
                : -1;
            if (idx < 0 && Array.isArray(params.value) && params.value.length >= 2) {
              const t = String(params.value[0]);
              const y = Number(params.value[1]);
              idx = peakLine.findIndex((p) => p.time === t && p.value === y);
            }
            if (idx < 0 || idx >= peakLine.length) return '';
            const pt = peakLine[idx];
            const axisTime = pt.time;
            const y = pt.value;
            const nm = pt.name ?? '';
            const ratio = pt.ratio != null && Number.isFinite(pt.ratio) ? pt.ratio : null;
            const ratioLine =
              ratio != null
                ? `<br/><span style="color:#707a8a">峰谷比</span> <span style="font-weight:600">${ratio.toFixed(
                    4,
                  )}</span><span style="color:#707a8a;font-size:11px">（峰/参考谷）</span>`
                : '';
            const title = nm ? `<div style="font-weight:600;margin-bottom:4px">${nm}</div>` : '';
            return `${title}<div style="margin-bottom:2px">${axisTime}</div>价 ${formatPrice(y)}${ratioLine}`;
          },
        },
      },
      {
        name: '开平仓连线',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: openCloseLinkData,
        connectNulls: false,
        showSymbol: false,
        lineStyle: { width: 3, color: OPEN_CLOSE_LINK, type: 'solid' },
        z: 9,
      },
      {
        name: '开仓',
        type: 'scatter',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: openMark,
        symbol: 'triangle',
        symbolSize: 26,
        label: {
          show: true,
          position: 'top',
          color: '#121214',
          fontSize: 40,
          fontWeight: 800,
        },
        itemStyle: { color: OKX_RISE, borderColor: '#0a5c40', borderWidth: 1 },
        z: 10,
      },
      {
        name: '平仓',
        type: 'scatter',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: closeMark,
        symbol: 'triangle',
        symbolRotate: 180,
        symbolSize: 26,
        label: {
          show: true,
          position: 'bottom',
          color: '#121214',
          fontSize: 40,
          fontWeight: 800,
        },
        itemStyle: { color: OKX_FALL, borderColor: '#8f1f2b', borderWidth: 1 },
        z: 10,
      },
      {
        name: '成交量',
        type: 'bar',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: volumeBarData,
        barMaxWidth: 14,
        emphasis: { focus: 'series' },
        tooltip: {
          show: true,
          trigger: 'item',
          formatter(params: { dataIndex?: number }) {
            const i = typeof params.dataIndex === 'number' ? params.dataIndex : -1;
            if (i < 0 || i >= bars.length) return '';
            const b = bars[i];
            const up = b.close >= b.open;
            const c = up ? OKX_RISE : OKX_FALL;
            return `<div style="font-weight:600">${b.date}</div><span style="color:${c}">${up ? '上涨' : '下跌'}</span> · 量 <span style="font-weight:600">${formatVolumeCompact(b.volume)}</span>`;
          },
        },
      },
    ],
  };
}

function focusBarByTime(targetTime?: string | null) {
  if (!targetTime) return;
  const c = chart.value;
  const source = Array.isArray(props.detail?.klineData) ? props.detail!.klineData : [];
  const dates = source.map((row) => toAxisTime(row.dtime));
  if (!c || !dates.length) return;

  const target = toAxisTime(targetTime);
  const barIndex = dates.findIndex((d) => d === target);
  if (barIndex < 0) return;
  const span = Math.max(24, Math.floor(dates.length * DEFAULT_VISIBLE_RATIO));
  const startIdx = Math.max(0, barIndex - Math.floor(span / 2));
  const endIdx = Math.min(dates.length - 1, startIdx + span - 1);
  const startValue = dates[startIdx];
  const endValue = dates[endIdx];

  c.dispatchAction({ type: 'dataZoom', startValue, endValue });
  c.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: barIndex });
}

function render() {
  const c = chart.value;
  if (!c) return;
  c.setOption(buildOption(props.detail), { notMerge: true });
}

onMounted(() => {
  if (!chartRef.value) return;
  chart.value = echarts.init(chartRef.value, undefined, { renderer: 'canvas' });
  render();
  ro = new ResizeObserver(() => {
    chart.value?.resize();
  });
  ro.observe(chartRef.value);
  void nextTick(() => {
    focusBarByTime(focusAnchorTime.value ?? undefined);
  });
});

onBeforeUnmount(() => {
  ro?.disconnect();
  ro = null;
  chart.value?.dispose();
  chart.value = null;
});

watch(
  () => props.detail,
  () => {
    render();
    focusBarByTime(focusAnchorTime.value ?? undefined);
  },
  { deep: true },
);

watch(
  () => props.selectedOrderId,
  () => {
    if (!chart.value) return;
    focusBarByTime(focusAnchorTime.value ?? undefined);
  },
);
</script>

<style scoped lang="less">
.kline-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  background: #fff;
}

.kline-panel__head {
  flex-shrink: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  padding: 16px 20px 8px;
  gap: 16px;
}

.kline-panel__head-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex: 1;
  min-width: 0;
}

.kline-panel__head-titles {
  flex: 1;
  min-width: 0;
}

.kline-panel__head-actions {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.kline-panel__analysis-slot {
  width: 112px;
}

:deep(.kline-panel__analysis-slot .el-select__wrapper) {
  min-height: 30px;
}

.kline-panel__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--tr-text);
}

.kline-panel__hint {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--tr-muted);
}

.kline-panel__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 16px;
  font-size: 12px;
  color: var(--tr-muted);
}

.kline-panel__legend .dot {
  display: inline-flex;
  align-items: center;
  gap: 6px;

  &::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 2px;
  }

  &.kline::before {
    background: #9aa1ae;
  }

  &.open::before {
    background: var(--okx-rise);
    clip-path: polygon(50% 0%, 0% 100%, 100% 100%);
  }

  &.close::before {
    background: var(--okx-fall);
    clip-path: polygon(0% 0%, 100% 0%, 50% 100%);
  }

  &.path::before {
    background: var(--okx-path);
    height: 3px;
    border-radius: 1px;
  }

  &.vol-up::before {
    background: var(--okx-rise);
    border-radius: 2px;
  }

  &.vol-down::before {
    background: var(--okx-fall);
    border-radius: 2px;
  }
}

.kline-panel__body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0 0 10px;
}

.kline-panel__chart {
  flex: 1;
  min-height: 380px;
  width: 100%;
}
</style>
