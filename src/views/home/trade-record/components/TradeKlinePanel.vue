<template>
  <section class="kline-panel">
    <header class="kline-panel__head">
      <div class="kline-panel__head-main">
        <div class="kline-panel__head-titles">
          <h2 class="kline-panel__title">{{ chartTitle }}</h2>
          <p v-if="focusHint" class="kline-panel__hint">{{ focusHint }}</p>
        </div>
        <div
          v-if="showBarTypeSwitcher || showAnalysisButton"
          class="kline-panel__head-actions"
        >
          <el-radio-group
            v-if="showBarTypeSwitcher"
            :model-value="barType"
            size="small"
            class="kline-panel__bar-switch"
            @update:model-value="onBarTypeChange"
          >
            <el-radio-button value="1d">1D</el-radio-button>
            <el-radio-button value="1h">1h</el-radio-button>
            <el-radio-button value="15m">15m</el-radio-button>
            <el-radio-button value="5m">5m</el-radio-button>
          </el-radio-group>
          <el-button
            v-if="showAnalysisButton"
            type="primary"
            plain
            size="small"
            @click="emit('analyze')"
          >
            分析
          </el-button>
        </div>
      </div>
      <div class="kline-panel__legend">
        <button
          v-for="item in legendItems"
          :key="item.key"
          type="button"
          class="dot"
          :class="[item.cssClass, { 'is-off': isLegendOff(item.key) }]"
          :title="isLegendOff(item.key) ? `显示${item.label}` : `隐藏${item.label}`"
          @click="toggleLegend(item.key)"
        >
          {{ item.label }}
        </button>
      </div>
    </header>
    <div class="kline-panel__body">
      <div
        ref="chartRef"
        class="kline-panel__chart"
        :class="{ 'kline-panel__chart--with-vpr': showVolumePriceRatioChart }"
      />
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
/** 量价比 = |成交量 / ((高−低)/低)| / 该除数 */
const VOLUME_PRICE_RATIO_DIVISOR = 1000;
/** 默认信号窗口长度（15m 详情）；实际以详情 signalBarCount 为准 */
const DEFAULT_SIGNAL_WINDOW_BARS = 201;

type ChartBarType = '1d' | '1h' | '15m' | '5m';
/** 三格布局：K 线 60% / 成交量 20% / 量价比 20%（仅 showVolumePriceRatioChart 时） */
const CHART_GRID_LEFT = 56;
const CHART_GRID_RIGHT = 28;
const CHART_HEAD_TOP = 44;
const CHART_SLIDER_BOTTOM = 32;
const VPR_BAR_COLOR = '#7c5cfc';
const OPEN_CLOSE_LINK = '#fcaf17';
const PEAK_HIGH_LINE_COLOR = '#f6465d';
const PEAK_LOW_LINE_COLOR = '#0ecb81';
const HIGH_SPREAD_PEAK_COLOR = '#e6a23c';
/** 前端峰谷折线摆动窗口（左右各 N 根） */
const PEAK_ZIGZAG_SWING = 3;
/** 峰/谷点价差聚类：|Δprice| / ATR ≤ 该值视为同簇（越小越敏感、带越细） */
const SR_PIVOT_CLUSTER_ATR = 0.22;
/** 并入后簇内最高-最低跨度不得超过 ATR × 该值，防止并成一大块 */
const SR_PIVOT_CLUSTER_MAX_SPAN_ATR = 0.35;
/** 同簇至少几个点才画支撑/阻力 */
const SR_PIVOT_CLUSTER_MIN = 3;
/** 画图时：簇内按时间排序，相邻两点间隔 ≥ 该值则拆段绘制（聚类仍按价差） */
const SR_PIVOT_DRAW_MAX_BAR_GAP = 96;
const EMA_COLORS = {
  5: '#8b5cf6',
  10: '#e65c8a',
  20: '#3aa0ff',
  50: '#ffaa00',
} as const;
const EMA_PERIODS = [5, 10, 20, 50] as const;
/** 默认展示更宽区间，避免进入页面时K线过于放大 */
const DEFAULT_VISIBLE_RATIO = 1;

type LegendItem = {
  key: string;
  label: string;
  cssClass: string;
  /** 对应 ECharts series.name，任一隐藏则整组隐藏 */
  seriesNames: string[];
};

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
  peakSpread?: number | string;
  avgPeakSpread?: number | string;
  spreadMean?: number | string;
}

interface TradeDetail {
  openTime?: string | null;
  closeTime?: string | null;
  openPrice?: number | string | null;
  closePrice?: number | string | null;
  barType?: string | null;
  /** 开仓前信号窗口 K 根数（klineData 前段） */
  signalBarCount?: number | string | null;
  klineData?: DetailKlineItem[];
  allPeaks?: DetailPeakItem[];
  allValleys?: DetailPeakItem[];
  peakValleys?: DetailPeakItem[];
  peaksAndValleys?: DetailPeakItem[];
  allPeakValleys?: DetailPeakItem[];
  lastThreePeaks?: DetailPeakItem[];
  /** 大峰峰顶（交易记录详情） */
  largePeaks?: DetailPeakItem[];
  /** @deprecated 使用 largePeaks */
  highSpreadPeaks?: DetailPeakItem[];
  avgPeakSpread?: number | string;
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
    /** 是否在成交量下方展示量价比柱状图（前端按 vol 与 (高−低)/低 计算） */
    showVolumePriceRatioChart?: boolean;
    /** 交易记录：绘制大峰（峰谷差>均峰）折线 */
    showLargePeakLine?: boolean;
    /** 起止点标注文案：trade=开/平，rally=起/终 */
    markerLabelMode?: 'trade' | 'rally';
    /** 交易记录：展示 1d/1h/15m/5m 切换 */
    showBarTypeSwitcher?: boolean;
    /** 当前 K 线周期 */
    barType?: ChartBarType;
  }>(),
  {
    chartTitle: '行情走势',
    hideOpenCloseMarkers: false,
    showAnalysisButton: false,
    historyQueryDate: '',
    showVolumePriceRatioChart: true,
    showLargePeakLine: false,
    markerLabelMode: 'trade',
    showBarTypeSwitcher: false,
    barType: '15m',
  },
);

const markerOpenLegend = computed(() => (props.markerLabelMode === 'rally' ? '起点' : '开仓'));
const markerCloseLegend = computed(() => (props.markerLabelMode === 'rally' ? '终点' : '平仓'));

const legendItems = computed<LegendItem[]>(() => {
  const openName = props.markerLabelMode === 'rally' ? '起点' : '开仓';
  const closeName = props.markerLabelMode === 'rally' ? '终点' : '平仓';
  const linkName = props.markerLabelMode === 'rally' ? '起止连线' : '开平仓连线';
  const items: LegendItem[] = [
    { key: 'kline', label: 'K线', cssClass: 'kline', seriesNames: ['K线'] },
    { key: 'ema5', label: 'EMA5', cssClass: 'ema5', seriesNames: ['EMA5'] },
    { key: 'ema10', label: 'EMA10', cssClass: 'ema10', seriesNames: ['EMA10'] },
    { key: 'ema20', label: 'EMA20', cssClass: 'ema20', seriesNames: ['EMA20'] },
    { key: 'ema50', label: 'EMA50', cssClass: 'ema50', seriesNames: ['EMA50'] },
    {
      key: 'peak-high',
      label: '高峰谷线',
      cssClass: 'peak-high',
      seriesNames: ['高峰谷线'],
    },
    {
      key: 'peak-low',
      label: '低峰谷线',
      cssClass: 'peak-low',
      seriesNames: ['低峰谷线'],
    },
    {
      key: 'support',
      label: '支撑',
      cssClass: 'sr-support',
      seriesNames: ['支撑'],
    },
    {
      key: 'resistance',
      label: '阻力',
      cssClass: 'sr-resistance',
      seriesNames: ['阻力'],
    },
  ];
  if (props.showLargePeakLine) {
    items.push({
      key: 'large-peak',
      label: '大峰连线',
      cssClass: 'large-peak',
      seriesNames: ['大峰连线'],
    });
  }
  items.push(
    { key: 'vol-up', label: '量涨', cssClass: 'vol-up', seriesNames: ['成交量'] },
    { key: 'vol-down', label: '量跌', cssClass: 'vol-down', seriesNames: ['成交量'] },
    { key: 'rise-up', label: '涨', cssClass: 'rise-up', seriesNames: ['K线'] },
    { key: 'rise-down', label: '跌', cssClass: 'rise-down', seriesNames: ['K线'] },
  );
  if (props.showVolumePriceRatioChart) {
    items.push(
      { key: 'vpr', label: '量价比', cssClass: 'vpr', seriesNames: ['量价比'] },
      { key: 'vpr-mean', label: '量价比均值', cssClass: 'vpr-mean', seriesNames: ['量价比均值'] },
    );
  }
  if (!props.hideOpenCloseMarkers) {
    items.push(
      {
        key: 'open',
        label: markerOpenLegend.value,
        cssClass: 'open',
        seriesNames: [openName, linkName],
      },
      {
        key: 'close',
        label: markerCloseLegend.value,
        cssClass: 'close',
        seriesNames: [closeName, linkName],
      },
    );
  }
  return items;
});

/** 图例 key → 隐藏（默认：全部 EMA、高峰谷/低峰谷、大峰连线、阻力关闭；支撑开启） */
const legendHidden = ref<Record<string, boolean>>({
  ema5: true,
  ema10: true,
  ema20: true,
  ema50: true,
  'peak-high': true,
  'peak-low': true,
  'large-peak': true,
  resistance: true,
});

function isLegendOff(key: string): boolean {
  return Boolean(legendHidden.value[key]);
}

function isSeriesHidden(seriesName: string): boolean {
  for (const item of legendItems.value) {
    if (!item.seriesNames.includes(seriesName)) continue;
    // 同一 series 被多个图例控制时：任一相关图例开启则显示（量涨/量跌、涨/跌）
    const related = legendItems.value.filter((x) => x.seriesNames.includes(seriesName));
    if (related.some((x) => !legendHidden.value[x.key])) return false;
    return true;
  }
  return false;
}

function toggleLegend(key: string) {
  const item = legendItems.value.find((x) => x.key === key);
  if (!item) return;
  const nextHidden = !legendHidden.value[key];
  const next = { ...legendHidden.value };
  const sig = [...item.seriesNames].sort().join('\0');
  // 同一 series 组（如 量涨/量跌、K线/涨/跌）一并切换，避免点一个却看不见变化
  for (const related of legendItems.value) {
    const relatedSig = [...related.seriesNames].sort().join('\0');
    if (related.key === key || relatedSig === sig) {
      next[related.key] = nextHidden;
    }
  }
  legendHidden.value = next;
  scheduleRender();
}

function buildLegendSelected(): Record<string, boolean> {
  const selected: Record<string, boolean> = {};
  for (const item of legendItems.value) {
    for (const name of item.seriesNames) {
      selected[name] = !isSeriesHidden(name);
    }
  }
  for (const p of EMA_PERIODS) {
    const name = `EMA${p}`;
    if (selected[name] == null) selected[name] = !isSeriesHidden(name);
  }
  return selected;
}

/** 标准 EMA：首值 SMA(period)，其后递推 */
function calcEma(closes: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(closes.length).fill(null);
  if (period <= 0 || closes.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) {
    const v = closes[i];
    if (!Number.isFinite(v)) return out;
    sum += v;
  }
  let ema = sum / period;
  out[period - 1] = ema;
  const k = 2 / (period + 1);
  for (let i = period; i < closes.length; i++) {
    const v = closes[i];
    if (!Number.isFinite(v)) {
      out[i] = null;
      continue;
    }
    ema = v * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

const emit = defineEmits<{
  analyze: [];
  'update:barType': [value: ChartBarType];
}>();

function onBarTypeChange(v: string | number | boolean | undefined) {
  const next = String(v ?? '');
  if (next === '1d' || next === '1h' || next === '15m' || next === '5m') {
    emit('update:barType', next);
  }
}

const signalWindowBars = computed(() => {
  const raw = props.detail?.signalBarCount;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (Number.isFinite(n) && n > 0) return Math.floor(n);
  return DEFAULT_SIGNAL_WINDOW_BARS;
});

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

function formatSignedRisePct(risePct: number): string {
  const pct = risePct * 100;
  if (Math.abs(pct) < 1e-12) return '0.00%';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

function risePctCssClass(risePct: number): string {
  if (Math.abs(risePct) < 1e-12) return 'kline-tip__rise-flat';
  return risePct > 0 ? 'kline-tip__rise-up' : 'kline-tip__rise-down';
}

function closePriceCssClass(open: number, close: number): string {
  if (Math.abs(close - open) < 1e-12) return 'kline-tip__val';
  return close > open ? 'kline-tip__rise-up' : 'kline-tip__rise-down';
}

/** (高−低)/低；低≤0 或振幅≈0 时无法计算量价比 */
function computeHlAmplitudeRatio(low: number, high: number): number | null {
  if (!Number.isFinite(low) || !Number.isFinite(high) || low <= 0) {
    return null;
  }
  const amp = (high - low) / low;
  if (!Number.isFinite(amp) || Math.abs(amp) < 1e-12) {
    return null;
  }
  return amp;
}

function computeVolumePriceRatio(vol: number, low: number, high: number): number | null {
  const amp = computeHlAmplitudeRatio(low, high);
  if (amp == null || !Number.isFinite(vol)) {
    return null;
  }
  return Math.abs(vol / amp) / VOLUME_PRICE_RATIO_DIVISOR;
}

function formatVolumePriceRatio(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return formatVolumeCompact(value);
}

/** K 线 / 成交量共用的 HTML tooltip（须配合 tooltip.renderMode=html） */
function buildKlineTooltipHtml(
  bars: { date: string; open: number; close: number; low: number; high: number; volume: number }[],
  dataIndex: number,
  vprMean?: number | null,
): string {
  if (dataIndex < 0 || dataIndex >= bars.length) return '';
  const { date, open: op, close: cl, low: lo, high: hi, volume: vol } = bars[dataIndex];
  const parts: string[] = [`<div class="kline-tip"><p class="kline-tip__time">${date}</p>`];
  parts.push(
    `<p class="kline-tip__ohlc">开 ${formatPrice(op)} 收 <span class="${closePriceCssClass(op, cl)}">${formatPrice(cl)}</span> · 低 ${formatPrice(lo)} 高 ${formatPrice(hi)}</p>`,
  );
  parts.push(
    `<p class="kline-tip__row"><span class="kline-tip__label">成交量</span><span class="kline-tip__val">${formatVolumeCompact(vol)}</span></p>`,
  );

  if (op !== 0 && Number.isFinite(op) && Number.isFinite(cl)) {
    const risePct = (cl - op) / op;
    parts.push(
      `<p class="kline-tip__row"><span class="kline-tip__label">涨幅</span><span class="${risePctCssClass(risePct)}">${formatSignedRisePct(risePct)}</span><span class="kline-tip__hint">（收−开）/开</span></p>`,
    );
  }

  const amp = computeHlAmplitudeRatio(lo, hi);
  if (amp != null) {
    parts.push(
      `<p class="kline-tip__row"><span class="kline-tip__label">振幅</span><span class="kline-tip__val">${formatSignedRisePct(amp)}</span><span class="kline-tip__hint">（高−低）/低</span></p>`,
    );
    const volumePriceRatio = computeVolumePriceRatio(vol, lo, hi);
    if (volumePriceRatio != null) {
      parts.push(
        `<p class="kline-tip__row"><span class="kline-tip__label">量价比</span><span class="kline-tip__vpr">${formatVolumePriceRatio(volumePriceRatio)}</span><span class="kline-tip__hint">|量/振幅|÷${VOLUME_PRICE_RATIO_DIVISOR}</span></p>`,
      );
    }
  } else {
    parts.push(
      `<p class="kline-tip__row"><span class="kline-tip__label">量价比</span><span class="kline-tip__hint">—（低≤0 或高=低，无法计算）</span></p>`,
    );
  }

  if (vprMean != null && Number.isFinite(vprMean)) {
    parts.push(
      `<p class="kline-tip__row"><span class="kline-tip__label">量价比均值</span><span class="kline-tip__vpr">${formatVolumePriceRatio(vprMean)}</span><span class="kline-tip__hint">（前 ${signalWindowBars.value} 根信号 K，不含开仓后 K）</span></p>`,
    );
  }

  parts.push('</div>');
  return parts.join('');
}

function toAxisTime(value?: string | number | null): string {
  if (value == null || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    const d = dayjs(value);
    return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : '';
  }
  const raw = String(value).trim();
  if (/^\d{13,}$/.test(raw)) {
    const d = dayjs(Number(raw));
    return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : '';
  }
  const d = dayjs(raw);
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : raw;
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
  const openPrefix = props.markerLabelMode === 'rally' ? '起点' : '开仓';
  const closePrefix = props.markerLabelMode === 'rally' ? '终点' : '平仓';
  const openText = props.detail?.openTime ? `${openPrefix}：${props.detail.openTime}` : `下单：${o.timeLabel}`;
  const closeText = props.detail?.closeTime ? ` ｜ ${closePrefix}：${props.detail.closeTime}` : ' ｜ 未平仓';
  return `${openText}${closeText}`;
});

/** 初始 dataZoom 锚点：交易记录对齐开仓时刻；历史曲线对齐区间末端（通常为当日收盘附近） */
const focusAnchorTime = computed(() => {
  if (props.hideOpenCloseMarkers) {
    return props.detail?.closeTime ?? props.detail?.openTime ?? null;
  }
  return props.detail?.openTime ?? null;
});

interface AxisTimeIndex {
  dates: string[];
  /** 与 dates 同序，用于二分定位最近 K */
  ms: number[];
}

function buildAxisTimeIndex(dates: string[]): AxisTimeIndex {
  const ms = new Array<number>(dates.length);
  for (let i = 0; i < dates.length; i++) {
    ms[i] = dayjs(dates[i]).valueOf();
  }
  return { dates, ms };
}

/** O(log n) 找最近刻度，避免峰谷点多时反复全表扫描 */
function snapToNearestAxisTime(targetTime: string, axis: AxisTimeIndex): string {
  const { dates, ms } = axis;
  if (!targetTime || !dates.length) return '';
  const target = dayjs(targetTime).valueOf();
  if (!Number.isFinite(target)) return '';

  let lo = 0;
  let hi = ms.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ms[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  let best = lo;
  let minDiff = Math.abs(ms[lo] - target);
  if (lo > 0) {
    const d = Math.abs(ms[lo - 1] - target);
    if (d < minDiff) {
      minDiff = d;
      best = lo - 1;
    }
  }
  if (lo + 1 < ms.length) {
    const d = Math.abs(ms[lo + 1] - target);
    if (d < minDiff) best = lo + 1;
  }
  return dates[best];
}

interface PeakLinePoint {
  time: string;
  value: number;
  name?: string;
  ratio?: number | null;
  peakSpread?: number | null;
  spreadMean?: number | null;
  avgPeakSpread?: number | null;
}

const AVG_PEAK_SPREAD_POOL = 10;

interface ParsedPeakValleyPair {
  marker: string;
  peakTime: string;
  valleyTime: string;
  peakValue: number;
  valleyValue: number;
  spread: number;
}

/** 从 allPeaks（A峰/A谷…）解析峰谷对，用于接口未返回 largePeaks 时的前端兜底。 */
function parsePeakValleyPairsFromAllPeaks(allPeaks: DetailPeakItem[]): ParsedPeakValleyPair[] {
  const map = new Map<
    string,
    { marker: string; peakTime?: string; valleyTime?: string; peakValue?: number; valleyValue?: number }
  >();
  for (const row of allPeaks) {
    const name = String(row.name ?? '').trim();
    const m = name.match(/^(.+)(峰|谷)$/);
    if (!m) continue;
    const marker = m[1];
    const kind = m[2];
    const val = normalizeNumber(row.value ?? row.peakValue ?? row.valleyValue);
    if (val === null) continue;
    const entry = map.get(marker) ?? { marker };
    if (kind === '峰') {
      entry.peakValue = val;
      entry.peakTime = toAxisTime(row.dtime ?? row.peakTime ?? '');
    } else {
      entry.valleyValue = val;
      entry.valleyTime = toAxisTime(row.dtime ?? row.valleyTime ?? '');
    }
    map.set(marker, entry);
  }
  const pairs: ParsedPeakValleyPair[] = [];
  for (const entry of map.values()) {
    if (entry.peakValue == null || entry.valleyValue == null || !entry.peakTime) continue;
    const valleyTime = entry.valleyTime || entry.peakTime;
    pairs.push({
      marker: entry.marker,
      peakTime: entry.peakTime,
      valleyTime,
      peakValue: entry.peakValue,
      valleyValue: entry.valleyValue,
      spread: entry.peakValue - entry.valleyValue,
    });
  }
  pairs.sort((a, b) => dayjs(a.peakTime).valueOf() - dayjs(b.peakTime).valueOf());
  return pairs;
}

interface SrZone {
  kind: 'support' | 'resistance';
  label: string;
  t0: string;
  t1: string;
  y0: number;
  y1: number;
  score: number;
  touchCount: number;
}

type SrBar = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

const SR_ATR_PERIOD = 14;
/** 影线长度为 0 时的最小兜底半宽 = ATR × 该值 */
const SR_ZONE_WIDTH_ATR = 0.08;

/** Wilder ATR */
function calcAtr(bars: SrBar[], period = SR_ATR_PERIOD): number[] {
  const n = bars.length;
  const tr = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const h = bars[i].high;
    const l = bars[i].low;
    if (i === 0) {
      tr[i] = Math.max(0, h - l);
      continue;
    }
    const prev = bars[i - 1].close;
    tr[i] = Math.max(h - l, Math.abs(h - prev), Math.abs(l - prev));
  }
  const atr = new Array<number>(n).fill(0);
  if (n === 0) return atr;
  let sum = 0;
  const warm = Math.min(period, n);
  for (let i = 0; i < warm; i++) sum += tr[i];
  atr[warm - 1] = sum / warm;
  for (let i = 0; i < warm - 1; i++) atr[i] = atr[warm - 1];
  for (let i = warm; i < n; i++) {
    atr[i] = (atr[i - 1] * (period - 1) + tr[i]) / period;
  }
  return atr;
}

type ZigZagPivot = PeakLinePoint & { idx: number; kind: 'peak' | 'valley' };

/**
 * 在给定价格序列上算峰谷折线（局部高低点交替连接）。
 * 高峰谷线传入 high[]，低峰谷线传入 low[]。
 */
function buildZigZagPeakValley(
  dates: string[],
  prices: number[],
  swing = PEAK_ZIGZAG_SWING,
): ZigZagPivot[] {
  const n = prices.length;
  if (n < swing * 2 + 1 || dates.length !== n) return [];

  type Pivot = { idx: number; value: number; kind: 'peak' | 'valley' };
  const raw: Pivot[] = [];
  for (let i = swing; i < n - swing; i++) {
    const v = prices[i];
    if (!Number.isFinite(v)) continue;
    let isPeak = true;
    let isValley = true;
    for (let k = 1; k <= swing; k++) {
      if (!(v > prices[i - k] && v >= prices[i + k])) isPeak = false;
      if (!(v < prices[i - k] && v <= prices[i + k])) isValley = false;
      if (!isPeak && !isValley) break;
    }
    if (isPeak) raw.push({ idx: i, value: v, kind: 'peak' });
    else if (isValley) raw.push({ idx: i, value: v, kind: 'valley' });
  }

  const alt: Pivot[] = [];
  for (const p of raw) {
    if (!alt.length) {
      alt.push(p);
      continue;
    }
    const last = alt[alt.length - 1];
    if (last.kind === p.kind) {
      if (p.kind === 'peak' && p.value >= last.value) alt[alt.length - 1] = p;
      else if (p.kind === 'valley' && p.value <= last.value) alt[alt.length - 1] = p;
    } else {
      alt.push(p);
    }
  }

  return alt.map((p) => ({
    time: dates[p.idx],
    value: p.value,
    idx: p.idx,
    kind: p.kind,
    name: p.kind === 'peak' ? '峰' : '谷',
  }));
}

/** 簇内按时间拆段：相邻点间隔 ≥96 根则断开 */
function splitPivotClusterByBarGap(members: ZigZagPivot[]): ZigZagPivot[][] {
  const byTime = [...members].sort((a, b) => a.idx - b.idx);
  if (!byTime.length) return [];
  const segments: ZigZagPivot[][] = [[byTime[0]]];
  for (let i = 1; i < byTime.length; i++) {
    const prev = byTime[i - 1];
    const cur = byTime[i];
    if (cur.idx - prev.idx >= SR_PIVOT_DRAW_MAX_BAR_GAP) segments.push([cur]);
    else segments[segments.length - 1].push(cur);
  }
  return segments;
}

/**
 * 峰/谷点价差聚类画支撑或阻力：
 * 1) 按价差聚类  2) 画图时按时间拆段（≥96 根断开）  3) 每段≥3 点，高度=段内最低~最高
 */
function buildZonesFromZigZagClusters(
  bars: SrBar[],
  priceOf: (b: SrBar) => number,
  pivotKind: 'peak' | 'valley',
  zoneKind: 'support' | 'resistance',
  labelPrefix: string,
): SrZone[] {
  const n = bars.length;
  if (n < PEAK_ZIGZAG_SWING * 2 + 3) return [];

  const dates = bars.map((b) => b.date);
  const atr = calcAtr(bars, SR_ATR_PERIOD);
  const atrSorted = atr.filter((v) => v > 0).sort((a, b) => a - b);
  const refAtr = atrSorted.length ? atrSorted[Math.floor(atrSorted.length / 2)] : 0;
  if (!(refAtr > 0)) return [];
  const atrAt = (i: number) => (atr[i] > 0 ? atr[i] : refAtr);

  const pivots = buildZigZagPeakValley(
    dates,
    bars.map(priceOf),
  ).filter((p) => p.kind === pivotKind && p.idx >= 0 && p.idx < n);

  if (pivots.length < SR_PIVOT_CLUSTER_MIN) return [];

  const sorted = [...pivots].sort((a, b) => a.value - b.value);
  type Cluster = { members: ZigZagPivot[] };
  const clusters: Cluster[] = [];

  for (const v of sorted) {
    const a = atrAt(v.idx);
    let hit: Cluster | null = null;
    for (const c of clusters) {
      const center = c.members.reduce((s, m) => s + m.value, 0) / c.members.length;
      const nearCenter = Math.abs(v.value - center) / a <= SR_PIVOT_CLUSTER_ATR;
      const nearAny = c.members.some(
        (m) => Math.abs(v.value - m.value) / Math.max(atrAt(m.idx), a) <= SR_PIVOT_CLUSTER_ATR,
      );
      if (!nearCenter && !nearAny) continue;
      // 并入后整簇价差跨度不能过大，避免并成一整块「满屏支撑」
      let lo = v.value;
      let hi = v.value;
      for (const m of c.members) {
        if (m.value < lo) lo = m.value;
        if (m.value > hi) hi = m.value;
      }
      const spanAtr = Math.max(a, ...c.members.map((m) => atrAt(m.idx)));
      if ((hi - lo) / spanAtr > SR_PIVOT_CLUSTER_MAX_SPAN_ATR) continue;
      hit = c;
      break;
    }
    if (hit) hit.members.push(v);
    else clusters.push({ members: [v] });
  }

  const out: SrZone[] = [];
  let seq = 1;
  for (const c of clusters) {
    if (c.members.length < SR_PIVOT_CLUSTER_MIN) continue;
    for (const seg of splitPivotClusterByBarGap(c.members)) {
      if (seg.length < SR_PIVOT_CLUSTER_MIN) continue;
      let y0 = Infinity;
      let y1 = -Infinity;
      for (const m of seg) {
        if (m.value < y0) y0 = m.value;
        if (m.value > y1) y1 = m.value;
      }
      if (!(y1 > y0)) {
        const a = atrAt(seg[0].idx);
        const pad = Math.max(a * SR_ZONE_WIDTH_ATR, 1e-12);
        y0 = seg[0].value - pad;
        y1 = seg[0].value + pad;
      }
      out.push({
        kind: zoneKind,
        label: labelPrefix + seq,
        t0: bars[seg[0].idx].date,
        t1: bars[seg[seg.length - 1].idx].date,
        y0,
        y1,
        score: Math.min(100, 40 + seg.length * 15),
        touchCount: seg.length,
      });
      seq += 1;
    }
  }

  out.sort((a, b) => dayjs(a.t0).valueOf() - dayjs(b.t0).valueOf());
  return out.filter((z) => z.t0 && z.t1 && z.y1 > z.y0);
}

/** 低峰谷线谷点 → 支撑 */
function buildSupportZonesFromLowValleyClusters(bars: SrBar[]): SrZone[] {
  return buildZonesFromZigZagClusters(bars, (b) => b.low, 'valley', 'support', '支撑');
}

/** 高峰谷线峰点 → 阻力 */
function buildResistanceZonesFromHighPeakClusters(bars: SrBar[]): SrZone[] {
  return buildZonesFromZigZagClusters(bars, (b) => b.high, 'peak', 'resistance', '阻力');
}

function computeLargePeakRowsFromAllPeaks(allPeaks: DetailPeakItem[]): DetailPeakItem[] {
  const pairs = parsePeakValleyPairsFromAllPeaks(allPeaks);
  if (pairs.length === 0) return [];
  const k = Math.min(AVG_PEAK_SPREAD_POOL, pairs.length);
  const avg = pairs.slice(-k).reduce((s, p) => s + p.spread, 0) / k;
  return pairs
    .filter((p) => p.spread > avg + 1e-12)
    .map((p) => ({
      name: `${p.marker}大峰`,
      dtime: p.peakTime,
      value: p.peakValue,
      peakSpread: p.spread,
      avgPeakSpread: avg,
    }));
}

function resolveLargePeakSourceRows(detail: TradeDetail | null): DetailPeakItem[] {
  const fromApi = detail?.largePeaks ?? detail?.highSpreadPeaks;
  if (Array.isArray(fromApi) && fromApi.length > 0) return fromApi;
  if (Array.isArray(detail?.allPeaks) && detail.allPeaks.length > 0) {
    return computeLargePeakRowsFromAllPeaks(detail.allPeaks);
  }
  return [];
}

function buildLargePeakLineData(detail: TradeDetail | null, axis: AxisTimeIndex): PeakLinePoint[] {
  const source = resolveLargePeakSourceRows(detail);
  if (source.length === 0) return [];
  const points: PeakLinePoint[] = [];
  for (const row of source) {
    const rawTime = toAxisTime(row.dtime ?? row.peakTime ?? '');
    const t = rawTime ? snapToNearestAxisTime(rawTime, axis) : '';
    const v = normalizeNumber(row.value ?? row.peakValue);
    if (!t || v === null) continue;
    points.push({
      time: t,
      value: v,
      name: row.name,
      ratio: normalizeNumber(row.ratio),
      peakSpread: normalizeNumber(row.peakSpread),
      spreadMean: normalizeNumber(row.avgPeakSpread ?? row.spreadMean ?? detail?.avgPeakSpread),
      avgPeakSpread: normalizeNumber(row.avgPeakSpread ?? row.spreadMean ?? detail?.avgPeakSpread),
    });
  }
  points.sort((a, b) => dayjs(a.time).valueOf() - dayjs(b.time).valueOf());
  return points;
}

function formatLargePeakTip(pt: PeakLinePoint | undefined): string {
  if (!pt) return '';
  const parts: string[] = [];
  if (pt.peakSpread != null && Number.isFinite(pt.peakSpread)) {
    parts.push(`峰谷差 ${formatPrice(pt.peakSpread)}`);
  }
  const avg = pt.avgPeakSpread ?? pt.spreadMean;
  if (avg != null && Number.isFinite(avg)) {
    parts.push(`均峰 ${formatPrice(avg)}`);
  }
  return parts.length ? `<br/><span style="color:#707a8a">${parts.join(' · ')}</span>` : '';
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

type KlineBarRow = {
  date: string;
  open: number;
  close: number;
  low: number;
  high: number;
  volume: number;
};

function buildVolumePriceRatioBarData(bars: KlineBarRow[]) {
  return bars.map((b) => {
    const vpr = computeVolumePriceRatio(b.volume, b.low, b.high);
    if (vpr == null) return null;
    return {
      value: vpr,
      itemStyle: {
        color: VPR_BAR_COLOR,
        borderRadius: [1, 1, 0, 0],
      },
    };
  });
}

function extractVprValue(item: { value: number } | null | undefined): number | null {
  if (item == null) return null;
  const v = Number(item.value);
  return Number.isFinite(v) ? v : null;
}

/** 信号窗口（klineData 前 signalBarCount 根）内有效量价比算术平均，不含开仓后追加 K */
function computeVprMeanFromSignalWindow(bars: KlineBarRow[]): number | null {
  const head = bars.slice(0, Math.min(signalWindowBars.value, bars.length));
  return computeVprMean(buildVolumePriceRatioBarData(head));
}

/** 有效量价比的算术平均（无有效值时返回 null） */
function computeVprMean(vprBarData: Array<{ value: number } | null>): number | null {
  let sum = 0;
  let count = 0;
  for (const item of vprBarData) {
    const v = extractVprValue(item);
    if (v == null) continue;
    sum += v;
    count += 1;
  }
  return count > 0 ? sum / count : null;
}

function buildOption(detail: TradeDetail | null) {
  const showVpr = props.showVolumePriceRatioChart;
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
  const closes = bars.map((b) => b.close);
  const axis = buildAxisTimeIndex(dates);
  const ohlc = bars.map((b) => [b.open, b.close, b.low, b.high]);
  const emaSeriesByPeriod = Object.fromEntries(
    EMA_PERIODS.map((p) => [p, calcEma(closes, p)]),
  ) as Record<(typeof EMA_PERIODS)[number], Array<number | null>>;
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
  const vprBarData = showVpr ? buildVolumePriceRatioBarData(bars) : [];
  const vprMean = showVpr ? computeVprMeanFromSignalWindow(bars) : null;

  // 高峰谷线：用最高价算峰谷；低峰谷线：用最低价算峰谷
  const peakHighPoints = buildZigZagPeakValley(
    dates,
    bars.map((b) => b.high),
  );
  const peakLowPoints = buildZigZagPeakValley(
    dates,
    bars.map((b) => b.low),
  );
  const peakHighSeriesData = peakHighPoints.map((item) => ({
    value: [item.time, item.value] as [string, number],
    label: {
      show: Boolean(item.name),
      position: 'top' as const,
      color: PEAK_HIGH_LINE_COLOR,
      fontSize: 10,
      formatter: item.name ?? '',
    },
  }));
  const peakLowSeriesData = peakLowPoints.map((item) => ({
    value: [item.time, item.value] as [string, number],
    label: {
      show: Boolean(item.name),
      position: 'bottom' as const,
      color: PEAK_LOW_LINE_COLOR,
      fontSize: 10,
      formatter: item.name ?? '',
    },
  }));
  const srZones = [
    ...buildSupportZonesFromLowValleyClusters(bars),
    ...buildResistanceZonesFromHighPeakClusters(bars),
  ];
  const toSrMarkArea = (zones: SrZone[]) =>
    zones.map((z) => {
      const isSup = z.kind === 'support';
      // Score 50~100 → 透明度约 0.16~0.30
      const alpha = 0.16 + Math.min(1, Math.max(0, (z.score - 50) / 50)) * 0.14;
      const borderW = z.score >= 70 ? 1.5 : 1;
      return [
        {
          name: z.label,
          xAxis: z.t0,
          yAxis: z.y0,
          itemStyle: {
            color: isSup ? `rgba(14, 203, 129, ${alpha})` : `rgba(246, 70, 93, ${alpha})`,
            borderColor: isSup ? '#0ecb81' : '#f6465d',
            borderWidth: borderW,
          },
          label: {
            show: true,
            position: 'insideTopLeft',
            color: isSup ? '#0a8f5c' : '#c23445',
            fontSize: 10,
            fontWeight: z.score >= 70 ? 700 : 500,
            formatter: z.label,
          },
        },
        { xAxis: z.t1, yAxis: z.y1 },
      ];
    });
  const supportMarkAreaData = toSrMarkArea(srZones.filter((z) => z.kind === 'support'));
  const resistanceMarkAreaData = toSrMarkArea(srZones.filter((z) => z.kind === 'resistance'));

  const showLargePeak = props.showLargePeakLine;
  const largePeakLine = showLargePeak ? buildLargePeakLineData(detail, axis) : [];
  const largePeakLineSeriesData = largePeakLine.map((item) => ({
    value: [item.time, item.value],
    label: {
      show: Boolean(item.name),
      position: 'top',
      color: HIGH_SPREAD_PEAK_COLOR,
      fontSize: 10,
      fontWeight: 600,
      formatter: item.name ?? '',
    },
  }));

  const showOrderMarks = !props.hideOpenCloseMarkers;
  const isRallyMarkers = props.markerLabelMode === 'rally';
  const openTag = isRallyMarkers ? '起' : '开';
  const closeTag = isRallyMarkers ? '终' : '平';
  const openTime = snapToNearestAxisTime(toAxisTime(detail?.openTime ?? ''), axis);
  const closeTime = snapToNearestAxisTime(toAxisTime(detail?.closeTime ?? ''), axis);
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
              formatter: `${openTag} ${formatPrice(openPrice)}`,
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
              formatter: `${closeTag} ${formatPrice(closePrice)}`,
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
  const xZoomIndices = showVpr ? [0, 1, 2] : [0, 1];
  /** K 线 60% + 成交量/量价比各 20%（自底向上叠放，预留底部 dataZoom） */
  const chartGrids = showVpr
    ? [
        { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, top: CHART_HEAD_TOP, bottom: '40%' },
        { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, bottom: '20%', height: '20%' },
        { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, bottom: CHART_SLIDER_BOTTOM, height: '20%' },
      ]
    : [
        { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, top: CHART_HEAD_TOP, bottom: 308 },
        { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, height: 224, bottom: 56 },
      ];
  const chartXAxis = [
    {
      type: 'category' as const,
      gridIndex: 0,
      data: dates,
      boundaryGap: true,
      axisLine: { lineStyle: { color: '#ebedf0' } },
      axisLabel: { show: false },
      splitLine: { show: false },
    },
    {
      type: 'category' as const,
      gridIndex: 1,
      data: dates,
      boundaryGap: true,
      axisLine: { lineStyle: { color: '#ebedf0' } },
      axisLabel: showVpr ? { show: false } : { color: '#707a8a', fontSize: 11, margin: 10 },
      splitLine: { show: false },
    },
  ];
  if (showVpr) {
    chartXAxis.push({
      type: 'category' as const,
      gridIndex: 2,
      data: dates,
      boundaryGap: true,
      axisLine: { lineStyle: { color: '#ebedf0' } },
      axisLabel: { color: '#707a8a', fontSize: 11, margin: 10 },
      splitLine: { show: false },
    });
  }
  const chartYAxis = [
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
  ];
  if (showVpr) {
    chartYAxis.push({
      gridIndex: 2,
      scale: true,
      splitNumber: 2,
      axisLine: { show: false },
      splitLine: { lineStyle: { color: '#ebedf0', type: 'dashed' } },
      axisLabel: {
        color: VPR_BAR_COLOR,
        fontSize: 10,
        formatter: (v: string | number) => formatVolumePriceRatio(Number(v)),
      },
    });
  }

  const chartSeries: Record<string, unknown>[] = [
    {
      name: 'K线',
      type: 'candlestick',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: ohlc,
      itemStyle: {
        color: OKX_RISE,
        color0: OKX_FALL,
        borderColor: OKX_RISE,
        borderColor0: OKX_FALL,
      },
    },
    ...EMA_PERIODS.map((p) => ({
      name: `EMA${p}`,
      type: 'line' as const,
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: emaSeriesByPeriod[p],
      showSymbol: false,
      connectNulls: false,
      smooth: false,
      lineStyle: { width: 1.25, color: EMA_COLORS[p] },
      itemStyle: { color: EMA_COLORS[p] },
      z: 4,
      tooltip: { show: false },
    })),
    {
      name: '支撑',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: [],
      symbol: 'none',
      silent: true,
      lineStyle: { opacity: 0, width: 0 },
      z: 1,
      tooltip: { show: false },
      markArea: {
        silent: true,
        data: supportMarkAreaData,
      },
    },
    {
      name: '阻力',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: [],
      symbol: 'none',
      silent: true,
      lineStyle: { opacity: 0, width: 0 },
      z: 1,
      tooltip: { show: false },
      markArea: {
        silent: true,
        data: resistanceMarkAreaData,
      },
    },
    {
      name: '高峰谷线',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: peakHighSeriesData,
      connectNulls: true,
      showSymbol: true,
      symbol: 'circle',
      symbolSize: 7,
      lineStyle: { width: 1.75, color: PEAK_HIGH_LINE_COLOR, type: 'solid' },
      itemStyle: { color: PEAK_HIGH_LINE_COLOR },
      z: 5,
      tooltip: { show: true, trigger: 'item' },
    },
    {
      name: '低峰谷线',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: peakLowSeriesData,
      connectNulls: true,
      showSymbol: true,
      symbol: 'circle',
      symbolSize: 7,
      lineStyle: { width: 1.75, color: PEAK_LOW_LINE_COLOR, type: 'solid' },
      itemStyle: { color: PEAK_LOW_LINE_COLOR },
      z: 5,
      tooltip: { show: true, trigger: 'item' },
    },
    ...(showLargePeak && largePeakLine.length > 0
      ? [
          {
            name: '大峰连线',
            type: 'line',
            xAxisIndex: 0,
            yAxisIndex: 0,
            data: largePeakLineSeriesData,
            connectNulls: false,
            showSymbol: true,
            symbol: 'diamond',
            symbolSize: 9,
            lineStyle: { width: 2.5, color: HIGH_SPREAD_PEAK_COLOR, type: 'solid' },
            itemStyle: { color: HIGH_SPREAD_PEAK_COLOR, borderColor: '#fff', borderWidth: 1 },
            z: 6,
            tooltip: {
              show: true,
              trigger: 'item',
              backgroundColor: 'rgba(255, 255, 255, 0.96)',
              borderColor: '#ebedf0',
              textStyle: { color: '#121214', fontSize: 12 },
              extraCssText: 'box-shadow:0 4px 16px rgba(18,18,20,0.08);',
              formatter(params: { dataIndex?: number; value?: unknown }) {
                let idx =
                  typeof params.dataIndex === 'number' &&
                  params.dataIndex >= 0 &&
                  params.dataIndex < largePeakLine.length
                    ? params.dataIndex
                    : -1;
                if (idx < 0 && Array.isArray(params.value) && params.value.length >= 2) {
                  const t = String(params.value[0]);
                  const y = Number(params.value[1]);
                  idx = largePeakLine.findIndex((p) => p.time === t && p.value === y);
                }
                if (idx < 0 || idx >= largePeakLine.length) return '';
                const pt = largePeakLine[idx];
                const nm = pt.name ?? '';
                const title = nm ? `<div style="font-weight:600;margin-bottom:4px">${nm}</div>` : '';
                return `${title}<div style="margin-bottom:2px">${pt.time}</div>峰顶 ${formatPrice(pt.value)}${formatLargePeakTip(pt)}`;
              },
            },
          },
        ]
      : []),
    {
      name: isRallyMarkers ? '起止连线' : '开平仓连线',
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
      name: isRallyMarkers ? '起点' : '开仓',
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
      name: isRallyMarkers ? '终点' : '平仓',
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
      tooltip: { show: false },
    },
  ];
  if (showVpr) {
    chartSeries.push({
      name: '量价比',
      type: 'bar',
      xAxisIndex: 2,
      yAxisIndex: 2,
      data: vprBarData,
      barMaxWidth: 14,
      emphasis: { focus: 'series' },
      tooltip: { show: false },
      z: 2,
    });
    if (vprMean != null && Number.isFinite(vprMean)) {
      chartSeries.push({
        name: '量价比均值',
        type: 'line',
        xAxisIndex: 2,
        yAxisIndex: 2,
        data: dates.map(() => vprMean),
        connectNulls: true,
        showSymbol: false,
        smooth: false,
        silent: true,
        lineStyle: {
          color: VPR_BAR_COLOR,
          type: 'dashed',
          width: 1.5,
          opacity: 0.9,
        },
        endLabel: {
          show: true,
          formatter: `均值 ${formatVolumePriceRatio(vprMean)}`,
          color: VPR_BAR_COLOR,
          fontSize: 10,
          fontWeight: 600,
        },
        z: 3,
        tooltip: { show: false },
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
      renderMode: 'html',
      className: 'kline-chart-tooltip',
      backgroundColor: 'rgba(255, 255, 255, 0.98)',
      borderColor: '#ebedf0',
      textStyle: { fontSize: 12 },
      extraCssText: 'box-shadow:0 4px 16px rgba(18,18,20,0.08);padding:10px 12px;',
      formatter(params: unknown) {
        const list = Array.isArray(params) ? params : [params];
        const kParam = list.find((p) => (p as { seriesName?: string }).seriesName === 'K线') as
          | { dataIndex?: number }
          | undefined;
        const volParam = list.find((p) => (p as { seriesName?: string }).seriesName === '成交量') as
          | { dataIndex?: number }
          | undefined;
        const dataIndex =
          typeof kParam?.dataIndex === 'number' && kParam.dataIndex >= 0
            ? kParam.dataIndex
            : typeof volParam?.dataIndex === 'number' && volParam.dataIndex >= 0
              ? volParam.dataIndex
              : -1;
        return buildKlineTooltipHtml(bars, dataIndex, vprMean);
      },
    },
    legend: {
      show: false,
      selected: buildLegendSelected(),
    },
    grid: chartGrids,
    dataZoom: [
      {
        type: 'inside',
        xAxisIndex: xZoomIndices,
        filterMode: 'filter',
        zoomOnMouseWheel: true,
        moveOnMouseMove: true,
        moveOnMouseWheel: false,
      },
      {
        type: 'slider',
        xAxisIndex: xZoomIndices,
        bottom: 6,
        height: 20,
        borderColor: '#ebedf0',
        backgroundColor: '#f2f3f5',
        fillerColor: 'rgba(14, 203, 129, 0.22)',
        handleStyle: { color: '#fff', borderColor: '#c9cdd4' },
        textStyle: { color: '#707a8a' },
      },
    ],
    xAxis: chartXAxis,
    yAxis: chartYAxis,
    series: chartSeries.filter((s) => !isSeriesHidden(String((s as { name?: string }).name ?? ''))),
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

let renderRaf = 0;

function render() {
  const c = chart.value;
  if (!c) return;
  c.setOption(buildOption(props.detail), {
    notMerge: true,
    lazyUpdate: true,
    silent: true,
  });
}

function scheduleRender() {
  if (renderRaf) cancelAnimationFrame(renderRaf);
  renderRaf = requestAnimationFrame(() => {
    renderRaf = 0;
    render();
    focusBarByTime(focusAnchorTime.value ?? undefined);
  });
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
  if (renderRaf) cancelAnimationFrame(renderRaf);
  renderRaf = 0;
  ro?.disconnect();
  ro = null;
  chart.value?.dispose();
  chart.value = null;
});

watch(
  () => props.detail,
  () => {
    scheduleRender();
  },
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

.kline-panel__bar-switch {
  flex-shrink: 0;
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
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  user-select: none;

  &::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 2px;
  }

  &.is-off {
    opacity: 0.35;
    text-decoration: line-through;
  }

  &.kline::before {
    background: #9aa1ae;
  }

  &.ema5::before {
    background: #8b5cf6;
    height: 3px;
    border-radius: 1px;
  }

  &.ema10::before {
    background: #e65c8a;
    height: 3px;
    border-radius: 1px;
  }

  &.ema20::before {
    background: #3aa0ff;
    height: 3px;
    border-radius: 1px;
  }

  &.ema50::before {
    background: #ffaa00;
    height: 3px;
    border-radius: 1px;
  }

  &.open::before {
    background: var(--okx-rise);
    clip-path: polygon(50% 0%, 0% 100%, 100% 100%);
  }

  &.close::before {
    background: var(--okx-fall);
    clip-path: polygon(0% 0%, 100% 0%, 50% 100%);
  }

  &.sr-support::before {
    background: rgba(14, 203, 129, 0.55);
    width: 12px;
    height: 8px;
    border-radius: 2px;
  }

  &.sr-resistance::before {
    background: rgba(246, 70, 93, 0.55);
    width: 12px;
    height: 8px;
    border-radius: 2px;
  }

  &.peak-high::before {
    background: #f6465d;
    height: 3px;
    border-radius: 1px;
  }

  &.peak-low::before {
    background: #0ecb81;
    height: 3px;
    border-radius: 1px;
  }

  &.large-peak::before {
    background: #e6a23c;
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

  &.rise-up::before {
    background: var(--okx-rise);
    border-radius: 2px;
  }

  &.rise-down::before {
    background: var(--okx-fall);
    border-radius: 2px;
  }

  &.vpr::before {
    background: #7c5cfc;
    border-radius: 2px;
  }

  &.vpr-mean::before {
    background: transparent;
    border: 1.5px dashed #7c5cfc;
    border-radius: 0;
    height: 0;
    width: 14px;
    top: 50%;
    transform: translateY(-50%);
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

  &--with-vpr {
    min-height: 440px;
  }
}
</style>

<style lang="less">
/* ECharts html tooltip：涨幅涨跌色、量价比（挂载在 body，不可 scoped） */
.kline-chart-tooltip {
  .kline-tip {
    margin: 0;
    line-height: 1.5;
    color: #121214;
  }

  .kline-tip__time {
    margin: 0 0 6px;
    font-weight: 600;
    font-size: 12px;
  }

  .kline-tip__ohlc {
    margin: 0 0 8px;
    font-size: 12px;
    color: #121214;
  }

  .kline-tip__row {
    margin: 0 0 4px;
    font-size: 12px;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px;
  }

  .kline-tip__label {
    color: #707a8a;
    min-width: 3em;
  }

  .kline-tip__val {
    font-weight: 600;
    color: #121214;
  }

  .kline-tip__hint {
    color: #707a8a;
    font-size: 11px;
  }

  .kline-tip__rise-up {
    color: #0ecb81 !important;
    font-weight: 700;
  }

  .kline-tip__rise-down {
    color: #f5465c !important;
    font-weight: 700;
  }

  .kline-tip__rise-flat {
    color: #707a8a !important;
    font-weight: 600;
  }

  .kline-tip__vpr {
    color: #7c5cfc !important;
    font-weight: 700;
  }
}
</style>
