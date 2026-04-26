<template>
  <div class="trade-stats-page" v-loading="loading">
    <el-card shadow="never" class="stats-filter-card">
      <div class="stats-filter-row">
        <el-select v-model="filters.instId" clearable placeholder="合约ID筛选" class="filter-item">
          <el-option label="全部合约" value="" />
          <el-option v-for="id in instOptions" :key="id" :label="id" :value="id" />
        </el-select>
        <el-select v-model="filters.side" clearable placeholder="方向筛选" class="filter-item">
          <el-option label="全部方向" value="" />
          <el-option label="LONG" value="LONG" />
          <el-option label="SHORT" value="SHORT" />
        </el-select>
        <el-select v-model="filters.status" clearable placeholder="状态筛选" class="filter-item">
          <el-option label="全部状态" value="" />
          <el-option label="OPEN" value="OPEN" />
          <el-option label="CLOSED" value="CLOSED" />
        </el-select>
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
          class="filter-item filter-item--range"
        />
        <div class="filter-actions">
          <el-button type="primary" @click="fetchStats">筛选</el-button>
          <el-button @click="resetFilters">重置</el-button>
        </div>
      </div>
    </el-card>

    <section class="stats-cards">
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">已平仓订单数</div>
        <div class="stats-card__value">{{ summary.closedTrades }}</div>
      </el-card>
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">总盈亏</div>
        <div class="stats-card__value" :class="summary.totalPnl >= 0 ? 'rise' : 'fall'">
          {{ formatMoney(summary.totalPnl) }}
        </div>
      </el-card>
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">手续费</div>
        <div class="stats-card__value fall">{{ formatCost(summary.totalFee) }}</div>
      </el-card>
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">滑点费用</div>
        <div class="stats-card__value fall">{{ formatCost(summary.totalSlip) }}</div>
      </el-card>
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">净利润</div>
        <div class="stats-card__value" :class="summary.netProfit >= 0 ? 'rise' : 'fall'">
          {{ formatMoney(summary.netProfit) }}
        </div>
      </el-card>
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">胜率</div>
        <div class="stats-card__value">{{ summary.winRate.toFixed(2) }}%</div>
      </el-card>
    </section>

    <section class="charts-grid">
      <el-card shadow="never" class="chart-card">
        <template #header>盈亏占比</template>
        <div ref="pnlRatioPieRef" class="chart"></div>
      </el-card>
      <el-card shadow="never" class="chart-card">
        <template #header>平仓原因占比</template>
        <div ref="closeReasonPieRef" class="chart"></div>
      </el-card>
      <el-card shadow="never" class="chart-card">
        <template #header>盈亏趋势（按日期）</template>
        <div ref="trendRef" class="chart"></div>
      </el-card>
      <el-card shadow="never" class="chart-card">
        <template #header>每日交易次数</template>
        <div ref="dailyCountRef" class="chart"></div>
      </el-card>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import dayjs from 'dayjs';
import { post } from '@/utils/http/axios';
import echarts from '@/common/echarts';
import type { ECharts } from 'echarts/core';

interface TradeStatRow {
  instId?: string;
  side?: string;
  status?: string;
  closeReason?: string | null;
  pnl?: number | string | null;
  notional?: number | string | null;
  feeOpen?: number | string | null;
  feeClose?: number | string | null;
  slipOpen?: number | string | null;
  slipClose?: number | string | null;
  openTime?: string | null;
  closeTime?: string | null;
}

interface TradeStatsResponse {
  result?: boolean;
  data?: TradeStatRow[];
}

const loading = ref(false);
const rows = ref<TradeStatRow[]>([]);
const allRows = ref<TradeStatRow[]>([]);
const instOptions = ref<string[]>([]);
const dateRange = ref<[string, string] | []>([]);

const filters = reactive({
  instId: '',
  side: '',
  status: '',
});

const trendRef = ref<HTMLElement | null>(null);
const closeReasonPieRef = ref<HTMLElement | null>(null);
const pnlRatioPieRef = ref<HTMLElement | null>(null);
const dailyCountRef = ref<HTMLElement | null>(null);

let trendChart: ECharts | null = null;
let closeReasonPieChart: ECharts | null = null;
let pnlRatioPieChart: ECharts | null = null;
let dailyCountChart: ECharts | null = null;
let resizeObserver: ResizeObserver | null = null;

function parseNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatMoney(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}`;
}

function formatCost(v: number): string {
  return `-${Math.abs(v).toFixed(2)}`;
}

const summary = computed(() => {
  const totalTrades = rows.value.length;
  let totalPnl = 0;
  let closedTrades = 0;
  let closedWin = 0;
  let totalFee = 0;
  let totalSlip = 0;
  for (const r of rows.value) {
    const pnl = parseNum(r.pnl);
    totalPnl += pnl;
    totalFee += parseNum(r.feeOpen) + parseNum(r.feeClose);
    totalSlip += parseNum(r.slipOpen) + parseNum(r.slipClose);
    if ((r.status ?? '').toUpperCase() === 'CLOSED') {
      closedTrades += 1;
      if (pnl > 0) closedWin += 1;
    }
  }
  const winRate = closedTrades ? (closedWin * 100) / closedTrades : 0;
  const netProfit = totalPnl - totalFee - totalSlip;
  return { totalTrades, totalPnl, closedTrades, winRate, totalFee, totalSlip, netProfit };
});

function buildDailyPnlSeries() {
  const map = new Map<string, number>();
  for (const r of rows.value) {
    const d = dayjs(r.closeTime || r.openTime).format('YYYY-MM-DD');
    if (!d || d === 'Invalid Date') continue;
    map.set(d, (map.get(d) ?? 0) + parseNum(r.pnl));
  }
  const dates = Array.from(map.keys()).sort();
  return { dates, values: dates.map((d) => map.get(d) ?? 0) };
}

function normalizeCloseReason(reason?: string | null): string {
  const v = (reason ?? '').trim().toUpperCase();
  const reasonMap: Record<string, string> = {
    TP: '止盈',
    TAKE_PROFIT: '止盈',
    SL: '止损',
    STOP_LOSS: '止损',
    MANUAL: '手动平仓',
    SIGNAL: '信号平仓',
    TIMEOUT: '超时平仓',
    RISK: '风控平仓',
    LIQUIDATION: '强平',
  };
  return reasonMap[v] ?? (reason?.trim() || '未知原因');
}

function buildCloseReasonPie() {
  const map = new Map<string, number>();
  for (const r of rows.value) {
    if ((r.status ?? '').toUpperCase() !== 'CLOSED') continue;
    const reason = normalizeCloseReason(r.closeReason);
    map.set(reason, (map.get(reason) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 12);
}

function buildPnlRatioPie() {
  let profit = 0;
  let loss = 0;
  let flat = 0;
  for (const r of rows.value) {
    const pnl = parseNum(r.pnl);
    if (pnl > 0) profit += pnl;
    else if (pnl < 0) loss += Math.abs(pnl);
    else flat += 1;
  }
  const out = [
    { name: '盈利', value: profit },
    { name: '亏损', value: loss },
  ];
  if (flat > 0) out.push({ name: '持平单数', value: flat });
  return out.filter((x) => x.value > 0);
}

function buildDailyCount() {
  const map = new Map<string, number>();
  for (const r of rows.value) {
    const d = dayjs(r.openTime || r.closeTime).format('YYYY-MM-DD');
    if (!d || d === 'Invalid Date') continue;
    map.set(d, (map.get(d) ?? 0) + 1);
  }
  const dates = Array.from(map.keys()).sort();
  return { dates, values: dates.map((d) => map.get(d) ?? 0) };
}

function renderCharts() {
  if (!trendChart || !closeReasonPieChart || !pnlRatioPieChart || !dailyCountChart) return;

  const trend = buildDailyPnlSeries();
  const trendHasData = trend.dates.length > 0;
  trendChart.setOption({
    tooltip: { trigger: 'axis' },
    color: ['#5b8ff9'],
    grid: { left: 40, right: 20, top: 20, bottom: 30 },
    xAxis: { type: 'category', data: trend.dates },
    yAxis: { type: 'value' },
    series: [{ type: 'line', smooth: true, showSymbol: false, data: trend.values, areaStyle: { opacity: 0.18 } }],
    graphic: trendHasData
      ? []
      : [{ type: 'text', left: 'center', top: 'middle', style: { text: '暂无数据', fill: '#909399', fontSize: 14 } }],
  });

  const closeReasonData = buildCloseReasonPie();
  const closeReasonHasData = closeReasonData.length > 0;
  closeReasonPieChart.setOption({
    tooltip: { trigger: 'item' },
    legend: { type: 'scroll', bottom: 0, textStyle: { color: '#606266' } },
    series: [
      {
        type: 'pie',
        radius: ['35%', '65%'],
        center: ['50%', '42%'],
        data: closeReasonData,
        label: { formatter: '{b}: {d}%' },
      },
    ],
    graphic: closeReasonHasData
      ? []
      : [{ type: 'text', left: 'center', top: 'middle', style: { text: '暂无数据', fill: '#909399', fontSize: 14 } }],
  });

  const pnlRatioData = buildPnlRatioPie();
  const pnlRatioHasData = pnlRatioData.length > 0;
  pnlRatioPieChart.setOption({
    tooltip: { trigger: 'item' },
    legend: { type: 'plain', bottom: 0, textStyle: { color: '#606266' } },
    color: ['#0ecb81', '#f5465c', '#909399'],
    series: [
      {
        type: 'pie',
        radius: ['38%', '68%'],
        center: ['50%', '42%'],
        data: pnlRatioData,
        label: { formatter: '{b}: {d}%' },
      },
    ],
    graphic: pnlRatioHasData
      ? []
      : [{ type: 'text', left: 'center', top: 'middle', style: { text: '暂无数据', fill: '#909399', fontSize: 14 } }],
  });

  const dailyCount = buildDailyCount();
  const dailyCountHasData = dailyCount.dates.length > 0;
  dailyCountChart.setOption({
    tooltip: { trigger: 'axis' },
    grid: { left: 40, right: 20, top: 20, bottom: 30 },
    xAxis: { type: 'category', data: dailyCount.dates },
    yAxis: { type: 'value' },
    series: [{ type: 'bar', data: dailyCount.values, itemStyle: { color: '#409eff' } }],
    graphic: dailyCountHasData
      ? []
      : [{ type: 'text', left: 'center', top: 'middle', style: { text: '暂无数据', fill: '#909399', fontSize: 14 } }],
  });
}

async function fetchStats() {
  loading.value = true;
  try {
    const [startTime, endTime] = Array.isArray(dateRange.value) ? dateRange.value : [];
    const res = await post<TradeStatsResponse>({
      url: '/okx/okxPaperOrdersStats',
      data: {
        instId: filters.instId || undefined,
        side: filters.side || undefined,
        status: filters.status || undefined,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
      },
    });
    rows.value = Array.isArray(res?.data) ? res.data : [];
  } finally {
    loading.value = false;
  }
}

async function initBaseData() {
  const res = await post<TradeStatsResponse>({ url: '/okx/okxPaperOrdersStats', data: {} });
  allRows.value = Array.isArray(res?.data) ? res.data : [];
  instOptions.value = Array.from(new Set(allRows.value.map((r) => r.instId).filter(Boolean) as string[])).sort();
  rows.value = allRows.value;
}

function resetFilters() {
  filters.instId = '';
  filters.side = '';
  filters.status = '';
  dateRange.value = [];
  void fetchStats();
}

onMounted(async () => {
  await initBaseData();
  await nextTick();
  if (trendRef.value) trendChart = echarts.init(trendRef.value);
  if (closeReasonPieRef.value) closeReasonPieChart = echarts.init(closeReasonPieRef.value);
  if (pnlRatioPieRef.value) pnlRatioPieChart = echarts.init(pnlRatioPieRef.value);
  if (dailyCountRef.value) dailyCountChart = echarts.init(dailyCountRef.value);
  renderCharts();
  resizeObserver = new ResizeObserver(() => {
    trendChart?.resize();
    closeReasonPieChart?.resize();
    pnlRatioPieChart?.resize();
    dailyCountChart?.resize();
  });
  [trendRef.value, closeReasonPieRef.value, pnlRatioPieRef.value, dailyCountRef.value].forEach((el) => el && resizeObserver?.observe(el));
});

watch(
  () => rows.value,
  () => {
    renderCharts();
  },
  { deep: true },
);

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  trendChart?.dispose();
  closeReasonPieChart?.dispose();
  pnlRatioPieChart?.dispose();
  dailyCountChart?.dispose();
});
</script>

<style scoped lang="less">
.trade-stats-page {
  padding: 8px;
  display: grid;
  gap: 8px;
  background: #f4f6fa;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  align-content: start;
  grid-template-rows: auto auto minmax(0, 1fr);
}

.stats-filter-card {
  border: 1px solid #e9edf3;
  border-radius: 10px;
  width: 100%;
  :deep(.el-card__body) {
    padding: 10px;
  }
}

.stats-filter-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(140px, 1fr)) minmax(170px, auto);
  gap: 8px;
  align-items: center;
}

.filter-item {
  width: 100%;
  :deep(.el-input__wrapper) {
    border-radius: 8px;
    min-height: 34px;
  }
  :deep(.el-input__inner) {
    text-align: center;
  }
}

.filter-item--range {
  min-width: 240px;
}

.filter-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.stats-cards {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
  width: 100%;
}

.stats-card {
  border: 1px solid #e9edf3;
  border-radius: 10px;
  :deep(.el-card__body) {
    padding: 9px;
  }
}

.stats-card__label {
  font-size: 12px;
  color: #707a8a;
  text-align: center;
}

.stats-card__value {
  margin-top: 4px;
  font-size: 19px;
  font-weight: 700;
  color: #111827;
  text-align: center;
}

.stats-card__sub {
  margin-top: 3px;
  font-size: 12px;
  font-weight: 600;
  color: #303133;
  text-align: center;
}

.rise {
  color: #0ecb81;
}

.fall {
  color: #f5465c;
}

.charts-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  min-height: 0;
  height: 100%;
}

.chart-card {
  border: 1px solid #e9edf3;
  border-radius: 10px;
  :deep(.el-card__header) {
    padding: 10px 10px 6px;
    font-size: 13px;
    font-weight: 700;
    color: #374151;
    text-align: center;
  }
  :deep(.el-card__body) {
    padding: 4px 6px 6px;
  }
}

.chart {
  height: 100%;
  min-height: 220px;
}

@media (max-width: 1400px) {
  .stats-cards {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 960px) {
  .stats-filter-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .filter-actions {
    justify-content: flex-start;
  }
  .charts-grid {
    grid-template-columns: 1fr;
    grid-template-rows: unset;
    height: auto;
  }
  .stats-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 760px) {
  .stats-cards {
    grid-template-columns: 1fr;
  }
  .charts-grid {
    grid-template-columns: 1fr;
  }
}
</style>

