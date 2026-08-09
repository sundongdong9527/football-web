<template>
  <div class="trade-stats-root">
  <div
    class="trade-stats-page"
    v-loading="loading"
    element-loading-text="数据加载中..."
    element-loading-background="rgba(255,255,255,0.72)"
  >
    <el-card shadow="never" class="stats-filter-card">
      <div class="stats-filter-row">
        <el-select v-model="filters.instId" clearable placeholder="合约ID筛选" class="filter-item filter-item--select">
          <el-option label="全部合约" value="" />
          <el-option v-for="id in instOptions" :key="id" :label="id" :value="id" />
        </el-select>
        <el-select v-model="filters.side" clearable placeholder="方向筛选" class="filter-item filter-item--select">
          <el-option label="全部方向" value="" />
          <el-option label="LONG" value="LONG" />
          <el-option label="SHORT" value="SHORT" />
        </el-select>
        <el-select v-model="filters.status" clearable placeholder="状态筛选" class="filter-item filter-item--select">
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
          <el-button type="primary" @click="() => fetchStats()">筛选</el-button>
          <el-button @click="resetFilters">重置</el-button>
          <el-button type="warning" plain :loading="backtestStarting" @click="openBacktestFlow">
            {{ backtestActionLabel }}
          </el-button>
        </div>
      </div>
    </el-card>

    <section class="stats-cards">
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">已平仓订单数</div>
        <div class="stats-card__value">{{ summary.closedTrades }}</div>
      </el-card>
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">价差盈亏合计</div>
        <div class="stats-card__value" :class="summary.totalPnl >= 0 ? 'rise' : 'fall'">
          {{ formatMoney(summary.totalPnl) }}
        </div>
      </el-card>
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">手续费</div>
        <div class="stats-card__value fall">{{ formatCost(summary.totalFee) }}</div>
      </el-card>
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">平仓滑点</div>
        <div class="stats-card__value fall">{{ formatCost(summary.totalSlipClose) }}</div>
      </el-card>
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">扣费后合计</div>
        <div class="stats-card__value" :class="summary.netProfit >= 0 ? 'rise' : 'fall'">
          {{ formatMoney(summary.netProfit) }}
        </div>
      </el-card>
      <el-card shadow="hover" class="stats-card">
        <div class="stats-card__label">胜率</div>
        <div class="stats-card__value">{{ summary.winRate.toFixed(RATE_DECIMALS) }}%</div>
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
      <el-card shadow="never" class="chart-card chart-card--daily-count">
        <template #header>每日交易次数</template>
        <div ref="dailyCountRef" class="chart chart--bar-clickable"></div>
      </el-card>
      <el-card shadow="never" class="chart-card">
        <template #header>止盈时间分析</template>
        <div ref="takeProfitTimeRef" class="chart"></div>
      </el-card>
      <el-card shadow="never" class="chart-card">
        <template #header>多空胜率</template>
        <div ref="sideWinRateRef" class="chart"></div>
      </el-card>
    </section>
  </div>

  <el-dialog
    v-model="backtestConfirmVisible"
    title="回测策略与确认"
    width="560px"
    append-to-body
    align-center
    :close-on-click-modal="false"
    :z-index="3999"
    class="backtest-confirm-dialog"
    @open="onBacktestSetupDialogOpen"
    @closed="onBacktestConfirmClosed"
  >
    <p class="backtest-confirm-dialog__range">
      回测区间：{{ backtestConfirmRange.start }} 至 {{ backtestConfirmRange.end }}
    </p>
    <p class="backtest-confirm-dialog__hint">
      将清空全部本地回测订单，并把回测资金重置为初始本金 1000；仅按所选区间重新跑仓。
    </p>
    <div class="backtest-strategy-summary">
      <p><b>策略：1h 峰谷结构做多（暂不做空）</b></p>
      <ul>
        <li>时钟 15m；近 24h 成交额 ≥2000 万；最多 10 仓</li>
        <li>结构：72根1h峰谷；首末涨幅≥3%且日化≥1%/天；末峰≥窗口最高峰×92%；HH+HL对数须≥LH+LL</li>
        <li>最近 2 个峰谷须 HH+HL；最近峰至今不得跌破近 3 峰所在 K 的最低价</li>
        <li>买入用 5m：先 20% 价判止损；收盘须高于末个 1h 峰谷高低区间 50% 位；下一根 15m 开盘入场</li>
        <li>止损：近 3 峰 K 最低价；止盈：2R；单笔 100U×10x；最长 72h；同币当日冷却</li>
      </ul>
    </div>
    <template #footer>
      <el-button @click="backtestConfirmVisible = false">取消</el-button>
      <el-button type="warning" :loading="backtestStarting" @click="confirmBacktestAndRun">确认并启动回测</el-button>
    </template>
  </el-dialog>

  <el-dialog
    v-model="backtestProgressVisible"
    title="本地历史回测进度"
    width="720px"
    append-to-body
    align-center
    :close-on-click-modal="false"
    :z-index="4000"
    class="backtest-progress-dialog"
    @closed="onBacktestProgressDialogClosed"
  >
    <p class="backtest-progress-dialog__range">
      {{ backtestProgress.startTime || '—' }} 至 {{ backtestProgress.endTime || '—' }}
    </p>
    <div class="backtest-progress-dialog__bar-wrap">
      <el-progress
        v-if="backtestProgressIndeterminate"
        :percentage="100"
        :stroke-width="26"
        :indeterminate="true"
        :duration="2"
      />
      <el-progress
        v-else
        :percentage="backtestProgressPercent"
        :status="backtestProgressStatus"
        :stroke-width="26"
        :text-inside="true"
        striped
        :striped-flow="backtestProgress.running"
      />
    </div>
    <p class="backtest-progress-dialog__percent">{{ backtestProgressPercentLabel }}</p>
    <p class="backtest-progress-dialog__detail">{{ backtestProgressDetailText }}</p>
    <template #footer>
      <el-button
        v-if="backtestProgress.running"
        type="danger"
        plain
        :loading="backtestInterrupting"
        @click="interruptBacktest"
      >
        中断回测
      </el-button>
      <el-button v-if="backtestProgress.running && backtestProgressPolling" @click="closeBacktestProgressPanel">
        关闭进度（后台继续）
      </el-button>
      <el-button v-else type="primary" @click="backtestProgressVisible = false">关闭</el-button>
    </template>
  </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import dayjs from 'dayjs';
import { ElMessage } from 'element-plus';
import { useRouter } from 'vue-router';
import { post } from '@/utils/http/axios';
import echarts from '@/common/echarts';
import type { ECharts } from 'echarts/core';

/** 金额类展示统一保留小数位 */
const MONEY_DECIMALS = 2;
const RATE_DECIMALS = 2;

/** 每日交易次数堆叠柱：盈利蓝、亏损黄 */
const DAILY_STACK_WIN = '#409eff';
/** 堆叠柱：亏损笔数 */
const DAILY_STACK_LOSS = '#eab308';
const DAILY_STACK_FLAT = '#cbd5e1';

interface TradeStatRow {
  instId?: string;
  side?: string;
  status?: string;
  closeReason?: string | null;
  close_reason?: string | null;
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

interface BacktestRunResponse {
  result?: boolean;
  msg?: string;
  data?: {
    started?: boolean;
    msg?: string;
    startTime?: string;
    endTime?: string;
  };
}

interface BacktestProgressData {
  running?: boolean;
  finished?: boolean;
  cancelled?: boolean;
  percent?: number;
  processedTicks?: number;
  totalTicks?: number;
  startTime?: string;
  endTime?: string;
  currentTick?: string;
  openPositions?: number;
  capital?: number | string;
}

interface BacktestInterruptResponse {
  result?: boolean;
  msg?: string;
  data?: {
    interrupted?: boolean;
    msg?: string;
  };
}

const loading = ref(false);
const backtestStarting = ref(false);
const backtestInterrupting = ref(false);
const backtestConfirmVisible = ref(false);
const backtestConfirmRange = reactive({ start: '', end: '' });
const strategySwitchesLoading = ref(false);
interface StrategyCheckSwitchRow {
  checkKey: string;
  checkLabel: string;
  enabled: boolean;
  sortOrder?: number;
}

/** 接口返回的 enabled 可能是 boolean 或 0/1 */
interface StrategyCheckSwitchApiRow {
  checkKey?: string;
  checkLabel?: string;
  enabled?: boolean | number;
  sortOrder?: number;
}

function parseSwitchEnabled(v: boolean | number | undefined): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'boolean') return v;
  return v !== 0;
}

const strategySwitches = ref<StrategyCheckSwitchRow[]>([]);
const backtestProgressVisible = ref(false);
/** 关闭弹窗后是否仍轮询（关闭仅隐藏 UI，不停止回测） */
const backtestProgressPolling = ref(false);
const backtestProgress = reactive({
  running: false,
  finished: false,
  cancelled: false,
  percent: 0,
  processedTicks: 0,
  totalTicks: 0,
  startTime: '',
  endTime: '',
  currentTick: '',
});
let backtestPollTimer: ReturnType<typeof setInterval> | null = null;
let backtestWasRunning = false;
/** 启动回测 API 进行中：忽略服务端上一轮已结束的进度快照 */
let backtestLaunching = false;

const backtestProgressPercent = computed(() => {
  const p = Number(backtestProgress.percent);
  if (!Number.isFinite(p)) return 0;
  return Math.min(100, Math.max(0, Math.round(p)));
});

const backtestProgressIndeterminate = computed(
  () => backtestProgress.running && backtestProgress.totalTicks <= 0,
);

const backtestProgressPercentLabel = computed(() => {
  if (backtestProgressIndeterminate.value) return '正在启动回测…';
  if (backtestProgress.cancelled && !backtestProgress.running) return `已中断 ${backtestProgressPercent.value}%`;
  return `${backtestProgressPercent.value}%`;
});

const backtestProgressStatus = computed(() => {
  if (backtestProgress.running) return undefined;
  if (backtestProgress.cancelled) return 'warning';
  if (backtestProgress.finished || backtestProgressPercent.value >= 100) return 'success';
  return undefined;
});

/** 回测进行中或后台轮询中：主按钮改为「查看回测进度」 */
const backtestActionLabel = computed(() =>
  backtestProgress.running || backtestProgressPolling.value ? '查看回测进度' : '回测',
);

const backtestProgressDetailText = computed(() => {
  const { processedTicks, totalTicks, currentTick, running } = backtestProgress;
  const tickPart =
    totalTicks > 0 ? `进度：${processedTicks} / ${totalTicks} 根 15m（${backtestProgressPercent.value}%）` : '正在初始化回测…';
  const cur = currentTick ? `当前时刻：${currentTick}` : '';
  const state = running
    ? '运行中'
    : backtestProgress.cancelled
      ? '已中断'
      : backtestProgress.finished
        ? '已完成'
        : '未运行';
  return [tickPart, cur, `状态：${state}`].filter(Boolean).join(' · ');
});
const rows = ref<TradeStatRow[]>([]);
const instOptions = ref<string[]>([]);

/** 进入页面：默认查「本月 至 今天」 */
function defaultDateRange(): [string, string] {
  const end = dayjs().format('YYYY-MM-DD');
  const start = dayjs().startOf('month').format('YYYY-MM-DD');
  return [start, end];
}

const dateRange = ref<[string, string] | []>(defaultDateRange());

/** 请求统计用的起止日期（纠正非法与起止颠倒） */
function coerceStatsDateRange(): { start: string; end: string } {
  let s: string;
  let e: string;
  if (Array.isArray(dateRange.value) && dateRange.value.length >= 2) {
    s = String(dateRange.value[0] ?? '').trim();
    e = String(dateRange.value[1] ?? '').trim();
  } else {
    const d = defaultDateRange();
    s = d[0];
    e = d[1];
  }
  if (!dayjs(s, 'YYYY-MM-DD', true).isValid()) s = dayjs().startOf('month').format('YYYY-MM-DD');
  if (!dayjs(e, 'YYYY-MM-DD', true).isValid()) e = dayjs().format('YYYY-MM-DD');
  if (dayjs(s).isAfter(e, 'day')) {
    const t = s;
    s = e;
    e = t;
  }
  return { start: s, end: e };
}

const filters = reactive({
  instId: '',
  side: '',
  status: '',
});

const trendRef = ref<HTMLElement | null>(null);
const closeReasonPieRef = ref<HTMLElement | null>(null);
const pnlRatioPieRef = ref<HTMLElement | null>(null);
const dailyCountRef = ref<HTMLElement | null>(null);
const takeProfitTimeRef = ref<HTMLElement | null>(null);
const sideWinRateRef = ref<HTMLElement | null>(null);

const router = useRouter();

let trendChart: ECharts | null = null;
let closeReasonPieChart: ECharts | null = null;
let pnlRatioPieChart: ECharts | null = null;
let dailyCountChart: ECharts | null = null;
let takeProfitTimeChart: ECharts | null = null;
let sideWinRateChart: ECharts | null = null;
let resizeObserver: ResizeObserver | null = null;

function onDailyCountBarClick(params: unknown) {
  const p = params as { componentType?: string; seriesType?: string; name?: string };
  if (p.componentType !== 'series' || p.seriesType !== 'bar') return;
  const date = p.name?.trim();
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const resolved = router.resolve({ name: 'trade-record', query: { date } });
  window.open(resolved.href, '_blank', 'noopener,noreferrer');
}

function parseNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatMoney(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(MONEY_DECIMALS)}`;
}

function formatCost(v: number): string {
  return `-${Math.abs(v).toFixed(MONEY_DECIMALS)}`;
}

/** 有有效平仓时间才参与本页一切汇总与图表，与按平仓时间筛选一致 */
function hasValidCloseTime(r: TradeStatRow): boolean {
  const ct = r.closeTime;
  return !!ct && dayjs(ct).isValid();
}

const summary = computed(() => {
  const list = rows.value.filter(hasValidCloseTime);
  const closedTrades = list.length;
  let totalPnl = 0;
  let closedWin = 0;
  let totalFee = 0;
  let totalSlipClose = 0;
  for (const r of list) {
    const pnl = parseNum(r.pnl);
    totalPnl += pnl;
    totalFee += parseNum(r.feeOpen) + parseNum(r.feeClose);
    // 开仓滑点已打进成交价→价差盈亏，这里只扣平仓滑点，避免双计
    totalSlipClose += parseNum(r.slipClose);
    if (pnl > 0) closedWin += 1;
  }
  const winRate = closedTrades ? (closedWin * 100) / closedTrades : 0;
  const netProfit = totalPnl - totalFee - totalSlipClose;
  return { totalPnl, closedTrades, winRate, totalFee, totalSlipClose, netProfit };
});

function buildDailyPnlSeries() {
  const map = new Map<string, number>();
  for (const r of rows.value) {
    if (!hasValidCloseTime(r)) continue;
    const ct = r.closeTime!;
    const d = dayjs(ct).format('YYYY-MM-DD');
    if (!d || d === 'Invalid Date') continue;
    map.set(d, (map.get(d) ?? 0) + parseNum(r.pnl));
  }
  const dates = Array.from(map.keys()).sort();
  return { dates, values: dates.map((d) => map.get(d) ?? 0) };
}

function normalizeCloseReason(reason?: string | null): string {
  const raw = String(reason ?? '')
    .replace(/\u00a0/g, ' ')
    .trim();
  if (!raw) return '未知原因';
  const v = raw.toUpperCase();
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
  if (reasonMap[v]) return reasonMap[v];
  // 回测文案 + 兼容历史编码损坏
  if (/止盈/.test(raw) || /姝㈢泩/.test(raw) || v.includes('TAKE_PROFIT') || v === 'TP') return '止盈';
  if (/止损/.test(raw) || /姝㈡崯/.test(raw) || v.includes('STOP_LOSS') || v === 'SL') return '止损';
  if (/强平/.test(raw) || /寮哄钩/.test(raw)) return '强平';
  if ((/满/.test(raw) && /小时/.test(raw)) || /鎸佷粨/.test(raw) || /72/.test(raw)) return '超时平仓';
  return raw;
}

/** 平仓原因饼图：止盈用绿色，其余语义色 */
function colorForCloseReason(name: string): string {
  if (name === '止盈') return '#0ecb81';
  if (name === '止损') return '#f5465c';
  if (name === '强平') return '#ea580c';
  if (name === '超时平仓') return '#8b5cf6';
  if (name === '手动平仓') return '#64748b';
  if (name === '信号平仓') return '#0ea5e9';
  if (name === '风控平仓') return '#d946ef';
  if (name === '未知原因') return '#94a3b8';
  return '#409eff';
}

function buildCloseReasonPie() {
  const map = new Map<string, number>();
  for (const r of rows.value) {
    if (!hasValidCloseTime(r)) continue;
    if ((r.status ?? '').toUpperCase() !== 'CLOSED') continue;
    const reason = normalizeCloseReason(r.closeReason ?? r.close_reason);
    map.set(reason, (map.get(reason) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([name, value]) => ({
      name,
      value,
      itemStyle: { color: colorForCloseReason(name) },
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 12);
}

function buildPnlRatioPie() {
  let profit = 0;
  let loss = 0;
  let flat = 0;
  for (const r of rows.value) {
    if (!hasValidCloseTime(r)) continue;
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

/** 按平仓日统计：盈利 / 亏损 / 持平（pnl===0）笔数，用于堆叠柱 */
function buildDailyTradeStackCounts() {
  const winByDay = new Map<string, number>();
  const lossByDay = new Map<string, number>();
  const flatByDay = new Map<string, number>();
  for (const r of rows.value) {
    if (!hasValidCloseTime(r)) continue;
    const d = dayjs(r.closeTime!).format('YYYY-MM-DD');
    if (!d || d === 'Invalid Date') continue;
    const pnl = parseNum(r.pnl);
    if (pnl > 0) {
      winByDay.set(d, (winByDay.get(d) ?? 0) + 1);
    } else if (pnl < 0) {
      lossByDay.set(d, (lossByDay.get(d) ?? 0) + 1);
    } else {
      flatByDay.set(d, (flatByDay.get(d) ?? 0) + 1);
    }
  }
  const dateSet = new Set<string>();
  for (const m of [winByDay, lossByDay, flatByDay]) {
    for (const k of m.keys()) dateSet.add(k);
  }
  const dates = Array.from(dateSet).sort();
  return {
    dates,
    wins: dates.map((day) => winByDay.get(day) ?? 0),
    losses: dates.map((day) => lossByDay.get(day) ?? 0),
    flats: dates.map((day) => flatByDay.get(day) ?? 0),
  };
}

/** 按该批订单持仓时长 [0, max] 等宽切成 4 段；边界尽量取整小时，末段为「边界以上」 */
function buildFourAutoRanges(durationsHours: number[]): {
  labels: string[];
  bucketIndex: (hours: number) => number;
} {
  const maxH = Math.max(0, ...durationsHours);
  if (!(maxH > 0)) {
    return {
      labels: ['0小时'],
      bucketIndex: () => 0,
    };
  }

  // 向上取整到整数小时，再尽量均分出 3 个整数分界点
  const maxCeil = Math.max(1, Math.ceil(maxH));
  let e1 = Math.max(1, Math.round(maxCeil / 4));
  let e2 = Math.max(e1 + 1, Math.round(maxCeil / 2));
  let e3 = Math.max(e2 + 1, Math.round((maxCeil * 3) / 4));
  // 保证 0 < e1 < e2 < e3，且末段仍能盖住 max
  if (e3 >= maxCeil) {
    e3 = Math.max(e2 + 1, maxCeil);
  }
  if (e2 >= e3) {
    e2 = Math.max(e1 + 1, e3 - 1);
  }
  if (e1 >= e2) {
    e1 = Math.max(1, e2 - 1);
  }
  // 极短持仓（不足 1 小时）退化：用分钟整数边界
  if (maxH < 1) {
    const maxMin = Math.max(1, Math.ceil(maxH * 60));
    let m1 = Math.max(1, Math.round(maxMin / 4));
    let m2 = Math.max(m1 + 1, Math.round(maxMin / 2));
    let m3 = Math.max(m2 + 1, Math.round((maxMin * 3) / 4));
    if (m3 > maxMin) m3 = maxMin;
    if (m2 >= m3) m2 = Math.max(m1 + 1, m3 - 1);
    if (m1 >= m2) m1 = Math.max(1, m2 - 1);
    const labels = [`0-${m1}分钟`, `${m1}-${m2}分钟`, `${m2}-${m3}分钟`, `${m3}分钟以上`];
    return {
      labels,
      bucketIndex: (hours: number) => {
        const mins = hours * 60;
        if (mins <= m1) return 0;
        if (mins <= m2) return 1;
        if (mins <= m3) return 2;
        return 3;
      },
    };
  }

  const labels = [
    `0-${e1}小时`,
    `${e1}-${e2}小时`,
    `${e2}-${e3}小时`,
    `${e3}小时以上`,
  ];
  return {
    labels,
    bucketIndex: (hours: number) => {
      if (hours <= e1) return 0;
      if (hours <= e2) return 1;
      if (hours <= e3) return 2;
      return 3;
    },
  };
}

function collectReasonHoldHours(targetReason: '止盈' | '止损'): number[] {
  const out: number[] = [];
  for (const r of rows.value) {
    if (!hasValidCloseTime(r)) continue;
    if ((r.status ?? '').toUpperCase() !== 'CLOSED') continue;
    const reasonText = String(r.closeReason ?? r.close_reason ?? '');
    if (normalizeCloseReason(reasonText) !== targetReason) continue;
    if (!r.openTime || !dayjs(r.openTime).isValid()) continue;
    const durationMinutes = dayjs(r.closeTime!).diff(dayjs(r.openTime), 'minute', true);
    if (!Number.isFinite(durationMinutes) || durationMinutes < 0) continue;
    out.push(durationMinutes / 60);
  }
  return out;
}

function buildReasonDurationPie(targetReason: '止盈' | '止损') {
  const durations = collectReasonHoldHours(targetReason);
  if (durations.length === 0) {
    return [];
  }
  const ranges = buildFourAutoRanges(durations);
  const buckets = new Array<number>(ranges.labels.length).fill(0);
  for (const h of durations) {
    buckets[ranges.bucketIndex(h)] += 1;
  }
  return ranges.labels
    .map((name, idx) => ({ name, value: buckets[idx] }))
    .filter((item) => item.value > 0);
}

/** 已平仓多/空胜率（pnl > 0 计胜） */
function buildSideWinRate() {
  const buckets = {
    LONG: { wins: 0, total: 0 },
    SHORT: { wins: 0, total: 0 },
  };
  for (const r of rows.value) {
    if ((r.status ?? '').toUpperCase() !== 'CLOSED') continue;
    const side = (r.side ?? '').toUpperCase();
    const key =
      side === 'LONG' || side === 'BUY' ? 'LONG' : side === 'SHORT' || side === 'SELL' ? 'SHORT' : null;
    if (!key) continue;
    buckets[key].total += 1;
    if (parseNum(r.pnl) > 0) buckets[key].wins += 1;
  }
  return (
    [
      { key: 'LONG' as const, name: '多单', ...buckets.LONG },
      { key: 'SHORT' as const, name: '空单', ...buckets.SHORT },
    ]
      .filter((x) => x.total > 0)
      .map((x) => ({
        ...x,
        rate: (x.wins / x.total) * 100,
      }))
  );
}

function renderCharts() {
  if (
    !trendChart ||
    !closeReasonPieChart ||
    !pnlRatioPieChart ||
    !dailyCountChart ||
    !takeProfitTimeChart ||
    !sideWinRateChart
  ) {
    return;
  }

  const trend = buildDailyPnlSeries();
  const trendHasData = trend.dates.length > 0;
  trendChart.setOption({
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value: number | string) => Number(value).toFixed(MONEY_DECIMALS),
    },
    color: ['#5b8ff9'],
    grid: { left: 40, right: 20, top: 20, bottom: 30 },
    xAxis: { type: 'category', data: trend.dates },
    yAxis: { type: 'value', axisLabel: { formatter: (v: number) => v.toFixed(MONEY_DECIMALS) } },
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
        label: { formatter: (p: { name: string; percent: number }) => `${p.name}: ${p.percent.toFixed(RATE_DECIMALS)}%` },
      },
    ],
    graphic: closeReasonHasData
      ? []
      : [{ type: 'text', left: 'center', top: 'middle', style: { text: '暂无数据', fill: '#909399', fontSize: 14 } }],
  });

  const pnlRatioData = buildPnlRatioPie();
  const pnlRatioHasData = pnlRatioData.length > 0;
  pnlRatioPieChart.setOption({
    tooltip: {
      trigger: 'item',
      valueFormatter: (value: number | string) => Number(value).toFixed(MONEY_DECIMALS),
    },
    legend: { type: 'plain', bottom: 0, textStyle: { color: '#606266' } },
    color: ['#0ecb81', '#f5465c', '#909399'],
    series: [
      {
        type: 'pie',
        radius: ['38%', '68%'],
        center: ['50%', '42%'],
        data: pnlRatioData,
        label: { formatter: (p: { name: string; percent: number }) => `${p.name}: ${p.percent.toFixed(RATE_DECIMALS)}%` },
      },
    ],
    graphic: pnlRatioHasData
      ? []
      : [{ type: 'text', left: 'center', top: 'middle', style: { text: '暂无数据', fill: '#909399', fontSize: 14 } }],
  });

  const dailyStack = buildDailyTradeStackCounts();
  const dailyStackHasData = dailyStack.dates.length > 0;
  dailyCountChart.setOption({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
    },
    legend: {
      data: ['亏损', '盈利', '持平'],
      top: 0,
      textStyle: { color: '#606266' },
    },
    grid: { left: 40, right: 20, top: 36, bottom: 30 },
    xAxis: { type: 'category', data: dailyStack.dates },
    yAxis: { type: 'value', axisLabel: { formatter: (v: number) => v.toFixed(0) } },
    series: [
      {
        name: '亏损',
        type: 'bar',
        stack: 'daily',
        data: dailyStack.losses,
        itemStyle: { color: DAILY_STACK_LOSS, cursor: 'pointer' as const },
      },
      {
        name: '盈利',
        type: 'bar',
        stack: 'daily',
        data: dailyStack.wins,
        itemStyle: { color: DAILY_STACK_WIN, cursor: 'pointer' as const },
      },
      {
        name: '持平',
        type: 'bar',
        stack: 'daily',
        data: dailyStack.flats,
        itemStyle: { color: DAILY_STACK_FLAT, cursor: 'pointer' as const },
      },
    ],
    graphic: dailyStackHasData
      ? []
      : [{ type: 'text', left: 'center', top: 'middle', style: { text: '暂无数据', fill: '#909399', fontSize: 14 } }],
  });

  const tpDurationData = buildReasonDurationPie('止盈');
  const tpHasData = tpDurationData.length > 0;
  takeProfitTimeChart.setOption(
    {
      tooltip: { trigger: 'item' },
      legend: { type: 'scroll', bottom: 0, textStyle: { color: '#606266' } },
      color: ['#16a34a', '#22c55e', '#4ade80', '#65a30d'],
      series: [
        {
          type: 'pie',
          radius: ['35%', '65%'],
          center: ['50%', '42%'],
          data: tpDurationData,
          label: {
            formatter: (p: { name: string; percent: number }) =>
              `${p.name}: ${p.percent.toFixed(RATE_DECIMALS)}%`,
          },
        },
      ],
      graphic: tpHasData
        ? undefined
        : [
            {
              type: 'text',
              left: 'center',
              top: 'middle',
              style: { text: '暂无止盈数据', fill: '#909399', fontSize: 14 },
            },
          ],
    },
    { replaceMerge: ['series', 'graphic'] },
  );

  const sideWinRate = buildSideWinRate();
  const sideWinHasData = sideWinRate.length > 0;
  sideWinRateChart.setOption(
    {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const p = list[0] as { name?: string; dataIndex?: number; value?: number };
          const row = sideWinRate[p.dataIndex ?? -1];
          if (!row) return '';
          return `${row.name}<br/>胜率 ${row.rate.toFixed(RATE_DECIMALS)}%<br/>胜 ${row.wins} / 共 ${row.total}`;
        },
      },
      grid: { left: 48, right: 20, top: 28, bottom: 36 },
      xAxis: {
        type: 'category',
        data: sideWinRate.map((x) => x.name),
        axisLabel: { color: '#606266' },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        axisLabel: { formatter: '{value}%', color: '#606266' },
        splitLine: { lineStyle: { type: 'dashed', color: '#ebeef5' } },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 56,
          data: sideWinRate.map((x) => ({
            value: Number(x.rate.toFixed(RATE_DECIMALS)),
            itemStyle: {
              color: x.key === 'LONG' ? '#0ecb81' : '#f5465c',
              borderRadius: [4, 4, 0, 0],
            },
          })),
          label: {
            show: true,
            position: 'top',
            color: '#303133',
            formatter: (p: { value?: number }) => `${Number(p.value ?? 0).toFixed(RATE_DECIMALS)}%`,
          },
        },
      ],
      graphic: sideWinHasData
        ? undefined
        : [
            {
              type: 'text',
              left: 'center',
              top: 'middle',
              style: { text: '暂无已平仓数据', fill: '#909399', fontSize: 14 },
            },
          ],
    },
    { replaceMerge: ['series', 'graphic', 'xAxis', 'yAxis'] },
  );
}

/** 合约下拉：仅根据当前接口返回行生成，不再额外请求「全量订单」 */
function syncInstOptionsFromRows() {
  instOptions.value = Array.from(
    new Set(rows.value.map((r) => r.instId).filter(Boolean) as string[]),
  ).sort();
}

/** @param manageLoading 为 false 时由调用方控制 loading（如首屏 init + fetch 合并遮罩） */
async function fetchStats(manageLoading = true) {
  if (manageLoading) loading.value = true;
  try {
    const { start: startTime, end: endTime } = coerceStatsDateRange();
    const res = await post<TradeStatsResponse>({
      url: '/okx/okxPaperOrdersStats',
      data: {
        instId: filters.instId || undefined,
        side: filters.side || undefined,
        status: filters.status || undefined,
        startTime,
        endTime,
      },
    });
    rows.value = Array.isArray(res?.data) ? res.data : [];
    syncInstOptionsFromRows();
  } finally {
    if (manageLoading) loading.value = false;
  }
}

function resetFilters() {
  filters.instId = '';
  filters.side = '';
  filters.status = '';
  dateRange.value = defaultDateRange();
  void fetchStats();
}

function stopBacktestPolling() {
  backtestProgressPolling.value = false;
  if (backtestPollTimer != null) {
    clearInterval(backtestPollTimer);
    backtestPollTimer = null;
  }
}

function unwrapBacktestProgress(res: unknown): BacktestProgressData | undefined {
  if (!res || typeof res !== 'object') return undefined;
  const r = res as Record<string, unknown>;
  if (r.result === false) return undefined;
  const d = r.data;
  if (d && typeof d === 'object') return d as BacktestProgressData;
  return undefined;
}

function applyBacktestProgress(d: BacktestProgressData | undefined) {
  if (!d) return;
  if (backtestLaunching && !d.running) return;
  backtestProgress.running = Boolean(d.running);
  backtestProgress.finished = Boolean(d.finished);
  backtestProgress.cancelled = Boolean(d.cancelled);
  backtestProgress.percent = Number(d.percent ?? 0) || 0;
  backtestProgress.processedTicks = Number(d.processedTicks ?? 0) || 0;
  backtestProgress.totalTicks = Number(d.totalTicks ?? 0) || 0;
  if (d.startTime) backtestProgress.startTime = String(d.startTime);
  if (d.endTime) backtestProgress.endTime = String(d.endTime);
  backtestProgress.currentTick = d.currentTick ? String(d.currentTick) : '';
}

async function fetchBacktestProgressSnapshot(): Promise<BacktestProgressData | undefined> {
  try {
    const res = await post<{ result?: boolean; data?: BacktestProgressData; msg?: string }>({
      url: '/okx/okxLocalHistoryBacktestProgress',
      data: {},
    });
    if (res?.result === false) return undefined;
    const data = unwrapBacktestProgress(res) ?? res?.data;
    applyBacktestProgress(data);
    return data;
  } catch {
    return undefined;
  }
}

async function showBacktestProgressPanel() {
  backtestProgressVisible.value = true;
  await nextTick();
  if (!backtestProgressPolling.value) {
    startBacktestPolling();
  } else {
    void pollBacktestProgressOnce(true);
  }
}

async function pollBacktestProgressOnce(force = false) {
  if (!force && !backtestProgressPolling.value) return;
  const data = await fetchBacktestProgressSnapshot();
  if (!data) return;
  const running = Boolean(data.running);
  if (backtestWasRunning && !running) {
    if (data.cancelled) {
      ElMessage.warning('回测已中断，正在刷新统计…');
      void fetchStats(false);
    } else if (data.finished) {
      ElMessage.success('回测已完成，可点击「筛选」刷新统计数据');
      void fetchStats(false);
    }
  }
  backtestWasRunning = running;
  if (!running && backtestProgress.finished) {
    stopBacktestPolling();
  }
}

function startBacktestPolling() {
  if (backtestPollTimer != null) {
    clearInterval(backtestPollTimer);
    backtestPollTimer = null;
  }
  backtestProgressPolling.value = true;
  backtestWasRunning = true;
  void pollBacktestProgressOnce(true);
  backtestPollTimer = setInterval(() => void pollBacktestProgressOnce(), 1500);
}

function closeBacktestProgressPanel() {
  backtestProgressVisible.value = false;
}

async function interruptBacktest() {
  if (!backtestProgress.running || backtestInterrupting.value) return;
  backtestInterrupting.value = true;
  try {
    const res = await post<BacktestInterruptResponse>({
      url: '/okx/okxLocalHistoryBacktestInterrupt',
      data: {},
    });
    const interrupted = res?.data?.interrupted === true;
    if (res?.result === false || !interrupted) {
      ElMessage.warning(res?.data?.msg ?? res?.msg ?? '未能中断回测');
      return;
    }
    ElMessage.info(res?.data?.msg ?? '已请求中断，请稍候…');
    await pollBacktestProgressOnce(true);
  } catch {
    ElMessage.error('中断请求失败');
  } finally {
    backtestInterrupting.value = false;
  }
}

function onBacktestProgressDialogClosed() {
  /* 仅隐藏 UI；回测进行中保持后台轮询，便于再次打开进度 */
}

function onBacktestConfirmClosed() {
  backtestConfirmRange.start = '';
  backtestConfirmRange.end = '';
}

async function loadStrategySwitches() {
  strategySwitchesLoading.value = true;
  try {
    const res = await post<{ result?: boolean; data?: StrategyCheckSwitchApiRow[]; msg?: string }>({
      url: '/okx/okxStrategyCheckSwitchList',
      data: {},
    });
    if (res?.result === false) {
      ElMessage.warning(res?.msg ?? '加载策略开关失败');
      strategySwitches.value = [];
      return;
    }
    const list = Array.isArray(res?.data) ? res.data : [];
    strategySwitches.value = list.map((row) => ({
      checkKey: String(row.checkKey ?? ''),
      checkLabel: String(row.checkLabel ?? row.checkKey ?? ''),
      enabled: parseSwitchEnabled(row.enabled),
      sortOrder: Number(row.sortOrder ?? 0),
    }));
  } catch {
    strategySwitches.value = [];
    ElMessage.error('加载策略开关失败');
  } finally {
    strategySwitchesLoading.value = false;
  }
}

async function onBacktestSetupDialogOpen() {
  await loadStrategySwitches();
}

async function saveStrategySwitches() {
  await post({
    url: '/okx/okxStrategyCheckSwitchSave',
    data: {
      items: strategySwitches.value.map((row) => ({
        checkKey: row.checkKey,
        enabled: row.enabled,
      })),
    },
  });
}

function resetBacktestProgressUi(startTime: string, endTime: string) {
  backtestProgress.startTime = `${startTime} 00:00:00`;
  backtestProgress.endTime = `${endTime} 23:59:59`;
  backtestProgress.percent = 0;
  backtestProgress.processedTicks = 0;
  backtestProgress.totalTicks = 0;
  backtestProgress.running = true;
  backtestProgress.finished = false;
  backtestProgress.cancelled = false;
  backtestProgress.currentTick = '';
}

function clearStaleBacktestProgressUi() {
  if (backtestProgress.running || backtestProgressPolling.value || backtestLaunching) return;
  backtestProgress.percent = 0;
  backtestProgress.processedTicks = 0;
  backtestProgress.totalTicks = 0;
  backtestProgress.finished = false;
  backtestProgress.cancelled = false;
  backtestProgress.currentTick = '';
  backtestProgress.startTime = '';
  backtestProgress.endTime = '';
}

async function openBacktestFlow() {
  if (backtestProgress.running || backtestProgressPolling.value) {
    await showBacktestProgressPanel();
    return;
  }
  const data = await fetchBacktestProgressSnapshot();
  if (data?.running) {
    await showBacktestProgressPanel();
    return;
  }
  const { start: startTime, end: endTime } = coerceStatsDateRange();
  clearStaleBacktestProgressUi();
  backtestConfirmRange.start = startTime;
  backtestConfirmRange.end = endTime;
  backtestConfirmVisible.value = true;
}

async function confirmBacktestAndRun() {
  const startTime = backtestConfirmRange.start;
  const endTime = backtestConfirmRange.end;
  if (!startTime || !endTime) return;

  backtestStarting.value = true;
  backtestConfirmVisible.value = false;
  resetBacktestProgressUi(startTime, endTime);
  backtestProgressVisible.value = true;

  backtestLaunching = true;
  try {
    const res = await post<BacktestRunResponse>({
      url: '/okx/okxLocalHistoryBacktestRun',
      data: { startTime, endTime },
    });
    if (res?.result === false) {
      backtestProgressVisible.value = false;
      backtestProgress.running = false;
      ElMessage.warning(res?.msg ?? res?.data?.msg ?? '回测未启动');
      return;
    }
    if (res?.data?.startTime) backtestProgress.startTime = res.data.startTime;
    if (res?.data?.endTime) backtestProgress.endTime = res.data.endTime;
    startBacktestPolling();
    ElMessage.success(`回测已启动（${startTime} 至 ${endTime}）`);
  } catch (e: unknown) {
    backtestProgressVisible.value = false;
    backtestProgress.running = false;
    const err = e as { msg?: string };
    ElMessage.error(err?.msg ?? '回测启动失败');
  } finally {
    backtestLaunching = false;
    backtestStarting.value = false;
  }
}

async function syncBacktestProgressIfRunning() {
  const data = await fetchBacktestProgressSnapshot();
  if (!data?.running) return;
  await showBacktestProgressPanel();
}

function resizeAllCharts() {
  trendChart?.resize();
  closeReasonPieChart?.resize();
  pnlRatioPieChart?.resize();
  dailyCountChart?.resize();
  takeProfitTimeChart?.resize();
  sideWinRateChart?.resize();
}

onMounted(async () => {
  loading.value = true;
  await nextTick();
  if (trendRef.value) trendChart = echarts.init(trendRef.value);
  if (closeReasonPieRef.value) closeReasonPieChart = echarts.init(closeReasonPieRef.value);
  if (pnlRatioPieRef.value) pnlRatioPieChart = echarts.init(pnlRatioPieRef.value);
  if (dailyCountRef.value) {
    dailyCountChart = echarts.init(dailyCountRef.value);
    dailyCountChart.on('click', onDailyCountBarClick);
  }
  if (takeProfitTimeRef.value) takeProfitTimeChart = echarts.init(takeProfitTimeRef.value);
  if (sideWinRateRef.value) sideWinRateChart = echarts.init(sideWinRateRef.value);
  resizeObserver = new ResizeObserver(() => resizeAllCharts());
  [
    trendRef.value,
    closeReasonPieRef.value,
    pnlRatioPieRef.value,
    dailyCountRef.value,
    takeProfitTimeRef.value,
    sideWinRateRef.value,
  ].forEach((el) => el && resizeObserver?.observe(el));
  window.addEventListener('resize', resizeAllCharts);
  try {
    await fetchStats(false);
  } finally {
    loading.value = false;
  }
  await nextTick();
  renderCharts();
  resizeAllCharts();
  void syncBacktestProgressIfRunning();
});

watch(
  () => rows.value,
  () => {
    renderCharts();
  },
  { deep: true },
);

onBeforeUnmount(() => {
  stopBacktestPolling();
  window.removeEventListener('resize', resizeAllCharts);
  resizeObserver?.disconnect();
  dailyCountChart?.off('click', onDailyCountBarClick);
  trendChart?.dispose();
  closeReasonPieChart?.dispose();
  pnlRatioPieChart?.dispose();
  dailyCountChart?.dispose();
  takeProfitTimeChart?.dispose();
  sideWinRateChart?.dispose();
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
  flex: 1;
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
}

.filter-item--select {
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

.trade-stats-root {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.backtest-confirm-dialog__body {
  display: flex;
  gap: 14px;
  align-items: flex-start;
  padding: 4px 0 8px;
}

.backtest-confirm-dialog__icon {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--el-color-warning);
}

.backtest-confirm-dialog__text {
  flex: 1;
  min-width: 0;
}

.backtest-confirm-dialog__range {
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}

.backtest-confirm-dialog__hint {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: #606266;
}

.backtest-strategy-hint {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.5;
  color: #909399;
}

.backtest-strategy-summary {
  margin: 0;
  padding: 12px 14px;
  border-radius: 8px;
  background: #f5f7fa;
  font-size: 13px;
  line-height: 1.55;
  color: #303133;
}

.backtest-strategy-summary p {
  margin: 0 0 8px;
}

.backtest-strategy-summary ul {
  margin: 0;
  padding-left: 1.2em;
}

.backtest-strategy-summary li {
  margin: 4px 0;
}

.backtest-strategy-list {
  max-height: min(52vh, 420px);
  overflow-y: auto;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  padding: 4px 12px;
}

.backtest-strategy-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid #f0f2f5;
}

.backtest-strategy-row:last-child {
  border-bottom: none;
}

.backtest-strategy-row__label {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 1.45;
  color: #303133;
}

.backtest-strategy-empty {
  margin: 16px 0;
  text-align: center;
  font-size: 13px;
  color: #909399;
}

.backtest-progress-dialog__range {
  margin: 0 0 12px;
  font-size: 13px;
  color: #606266;
}

.backtest-progress-dialog__bar-wrap {
  width: 100%;
  min-height: 32px;
}

.backtest-progress-dialog__bar-wrap :deep(.el-progress) {
  width: 100%;
}

.backtest-progress-dialog__bar-wrap :deep(.el-progress-bar__outer) {
  min-height: 28px;
  border-radius: 8px;
  background-color: #ebeef5;
}

.backtest-progress-dialog__bar-wrap :deep(.el-progress-bar__inner) {
  border-radius: 8px;
}

.backtest-progress-dialog__percent {
  margin: 10px 0 0;
  font-size: 20px;
  font-weight: 700;
  text-align: center;
  color: #303133;
}

.backtest-progress-dialog__detail {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: #909399;
  text-align: center;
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
  grid-template-rows: repeat(3, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

.chart-card {
  border: 1px solid #e9edf3;
  border-radius: 10px;
  min-height: 0;
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  :deep(.el-card__header) {
    flex-shrink: 0;
    padding: 10px 10px 6px;
    font-size: 13px;
    font-weight: 700;
    color: #374151;
    text-align: center;
  }
  :deep(.el-card__body) {
    flex: 1;
    min-height: 0;
    overflow: hidden;
    padding: 4px 6px 6px;
    display: flex;
    flex-direction: column;
  }
}

.chart {
  flex: 1;
  width: 100%;
  min-height: 180px;
  height: auto;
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
    flex: none;
    height: auto;
    overflow: visible;
  }
  .chart-card {
    height: auto;
    min-height: 280px;
  }
  .chart {
    min-height: 220px;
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
