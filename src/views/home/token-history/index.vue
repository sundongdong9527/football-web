<template>
  <div
    v-loading="pageLoading"
    class="token-history-page lp-glass-page"
    element-loading-text="数据加载中..."
    element-loading-background="rgba(255, 250, 245, 0.55)"
  >
    <div
      class="token-history-page__list"
      v-loading="listLoading"
      :element-loading-text="catalogLoadingText"
      element-loading-background="rgba(255, 250, 245, 0.55)"
    >
      <OrderListPanel
        v-model="selectedId"
        v-model:query-date="queryDate"
        variant="history"
        hide-date-picker
        :orders="orders"
      />
      <div v-if="listHydrated && !listLoading && orders.length === 0" class="token-history-page__empty">
        合约目录为空
      </div>
    </div>
    <div class="token-history-page__main">
      <div class="token-history-page__toolbar">
        <div class="token-history-page__toolbar-left">
          <div class="token-history-page__range-wrap">
            <el-date-picker
              v-model="dateRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              value-format="YYYY-MM-DD"
              :clearable="false"
              class="token-history-page__range"
            />
          </div>
          <el-radio-group v-model="barType" size="small" class="token-history-page__bars">
            <el-radio-button value="1d">1d</el-radio-button>
            <el-radio-button value="1h">1h</el-radio-button>
            <el-radio-button value="15m">15m</el-radio-button>
            <el-radio-button value="5m">5m</el-radio-button>
          </el-radio-group>
          <div class="token-history-page__append">
            <span class="token-history-page__append-label">追加</span>
            <el-button
              v-for="n in APPEND_COUNTS"
              :key="n"
              size="small"
              :loading="appendLoading === n"
              :disabled="!canAppend || appendLoading !== 0"
              @click="appendBars(n)"
            >
              {{ n }}根
            </el-button>
          </div>
        </div>
        <div class="token-history-page__toolbar-right">
          <template v-if="!rallyHighlightMode">
            <span class="token-history-page__wallet">
              模拟资金
              <b>{{ walletBalanceText }}</b>
            </span>
            <el-button
              size="small"
              type="primary"
              plain
              :loading="detailLoading"
              :disabled="!selectedInstId"
              @click="reloadCurve"
            >
              加载
            </el-button>
          </template>
        </div>
      </div>
      <div
        class="token-history-page__chart"
        v-loading="detailLoading && chartHydrated"
        element-loading-text="加载 K 线…"
        element-loading-background="rgba(255,255,255,0.55)"
      >
        <TradeKlinePanel
          ref="klinePanelRef"
          :chart-title="chartTitle"
          :hide-open-close-markers="!rallyHighlightMode"
          :marker-label-mode="rallyHighlightMode ? 'rally' : 'trade'"
          :bar-type="barType"
          show-volume-price-ratio-chart
          enable-gestures
          hide-gesture-toolbar
          enable-manual-trade
          :manual-orders="manualOrders"
          :manual-draft-orders="manualDraftOrders"
          :manual-confirming="manualConfirming"
          :overlay-trade-fills="rallyHighlightMode ? [] : overlayTradeFills"
          :gesture-session="chartSession"
          :orders="orders"
          :selected-order-id="selectedId"
          :detail="selectedDetail"
          @extend-nulls="onExtendNulls"
          @manual-draft="onManualDraft"
          @manual-confirm="onManualConfirm"
          @manual-cancel="onManualCancel"
          @manual-close="onManualClose"
          @manual-leverage="onManualLeverage"
          @manual-bracket-change="onManualBracketChange"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 左侧：固定合约目录（okx_history_inst，月首 distinct 缓存，仅 USDT 计价）
 * 右侧：日期范围 + 周期 + 追加（最多 480 根，超出丢最前）+ 撑压手绘 / 加载
 */
import dayjs from 'dayjs';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import OrderListPanel from '../trade-record/components/OrderListPanel.vue';
import TradeKlinePanel from '../trade-record/components/TradeKlinePanel.vue';
import {
  DEFAULT_MANUAL_LEVERAGE,
  MANUAL_LEVERAGES,
  type ManualBracketOrder,
} from '../trade-record/components/ManualBracketOverlay.vue';
import type { OverlayTradeFill } from '../trade-record/components/TradeKlinePanel.vue';
import { type TradeOrder } from '../trade-record/mockData';
import { post } from '@/utils/http/axios';

interface OkxKlineItem {
  dtime: string;
  open: number | string | null;
  high: number | string | null;
  low: number | string | null;
  close: number | string | null;
  vol?: number | string | null;
}

interface OkxPeakItem {
  peakTime?: string;
  peakValue?: number | string;
}

interface OkxOrderDetail {
  id?: string | number;
  idStr?: string;
  openTime?: string | null;
  closeTime?: string | null;
  openPrice?: number | string | null;
  closePrice?: number | string | null;
  rallyStart?: string | null;
  rallyEnd?: string | null;
  klineData?: OkxKlineItem[];
  lastThreePeaks?: OkxPeakItem[];
  allPeaks?: OkxPeakItem[];
  /** 所选区间超过图表上限时，后端已截成末段 */
  truncated?: boolean;
}

interface CatalogItem {
  instId?: string;
  dataStartTime?: string | null;
}

interface ApiEnvelope<T> {
  result?: boolean;
  msg?: string;
  data?: T;
}

type BarType = '1d' | '1h' | '15m' | '5m';

const APPEND_COUNTS = [1, 5, 10, 20] as const;
/** 轴线固定长度（含左右 null 占位），拖动只对调占位，绝不改轴长 */
const MAX_BARS = 96 * 5;
/** 始终预留的占位根数，追加满真 K 后仍可向左拖 */
const PAN_PAD_RESERVE = 96;
/** 真 K 上限：为左右拖动留出占位 */
const MAX_REAL_BARS = MAX_BARS - PAN_PAD_RESERVE;
/** 追加预加载缓存根数：点追加时先吃本地，用完再请求后端 */
const PRELOAD_SIZE = 200;

function makeHistoryRowId(instId: string): string {
  return `hist|${instId}`;
}

/** OKX instId：BASE-QUOTE[-TYPE]。只保留 USDT 计价，排除 USD 币本位、USDC 等 */
function isUsdtInst(instId: string): boolean {
  const parts = instId.toUpperCase().split('-');
  return parts.length >= 2 && parts[1] === 'USDT';
}

function parseHistoryRowId(id: string): { instId: string } | null {
  const prefix = 'hist|';
  if (!id.startsWith(prefix)) return null;
  const rest = id.slice(prefix.length);
  const i = rest.indexOf('|');
  if (i > 0) {
    const head = rest.slice(0, i);
    if (/^\d{4}-\d{2}-\d{2}$/.test(head)) {
      return { instId: rest.slice(i + 1) };
    }
  }
  return { instId: rest };
}

function formatStartTime(v: unknown): string {
  const d = dayjs(v as string | number | Date | null | undefined);
  if (d.isValid()) return d.format('YYYY-MM-DD HH:mm:ss');
  return dayjs().startOf('day').format('YYYY-MM-DD HH:mm:ss');
}

/** 默认自然日区间：起点日起 2 天（不超过今天） */
function defaultDateRange(from?: string | null): [string, string] {
  const start = dayjs(from || undefined);
  const s = (start.isValid() ? start : dayjs()).format('YYYY-MM-DD');
  let end = dayjs(s).add(2, 'day');
  const today = dayjs().startOf('day');
  if (end.isAfter(today)) end = today;
  if (end.isBefore(dayjs(s))) end = dayjs(s);
  return [s, end.format('YYYY-MM-DD')];
}

function barStepMs(bt: BarType): number {
  if (bt === '5m') return 5 * 60 * 1000;
  if (bt === '1h') return 60 * 60 * 1000;
  if (bt === '1d') return 24 * 60 * 60 * 1000;
  return 15 * 60 * 1000;
}

function isPlaceholderBar(row: OkxKlineItem | undefined): boolean {
  if (!row) return true;
  const o = row.open;
  const h = row.high;
  const l = row.low;
  const c = row.close;
  return (
    (o == null || o === '') &&
    (h == null || h === '') &&
    (l == null || l === '') &&
    (c == null || c === '')
  );
}

function makePlaceholder(dtime: string): OkxKlineItem {
  return {
    dtime,
    open: null as unknown as number,
    high: null as unknown as number,
    low: null as unknown as number,
    close: null as unknown as number,
    vol: null,
  };
}

function buildPlaceholders(afterDtime: string, count: number, bt: BarType): OkxKlineItem[] {
  if (count <= 0) return [];
  const step = barStepMs(bt);
  let t = dayjs(afterDtime).valueOf();
  if (!Number.isFinite(t)) t = Date.now();
  const out: OkxKlineItem[] = [];
  for (let i = 0; i < count; i++) {
    t += step;
    out.push(makePlaceholder(dayjs(t).format('YYYY-MM-DD HH:mm:ss')));
  }
  return out;
}

function buildPlaceholdersBefore(beforeDtime: string, count: number, bt: BarType): OkxKlineItem[] {
  if (count <= 0) return [];
  const step = barStepMs(bt);
  let t = dayjs(beforeDtime).valueOf();
  if (!Number.isFinite(t)) t = Date.now();
  const out: OkxKlineItem[] = [];
  for (let i = 0; i < count; i++) {
    t -= step;
    out.unshift(makePlaceholder(dayjs(t).format('YYYY-MM-DD HH:mm:ss')));
  }
  return out;
}

function firstRealKlineDtime(rows: OkxKlineItem[] | undefined): string {
  if (!rows?.length) return '';
  for (let i = 0; i < rows.length; i++) {
    if (!isPlaceholderBar(rows[i])) {
      return formatStartTime(rows[i].dtime);
    }
  }
  return '';
}

function lastRealKlineDtime(rows: OkxKlineItem[] | undefined): string {
  if (!rows?.length) return '';
  for (let i = rows.length - 1; i >= 0; i--) {
    if (!isPlaceholderBar(rows[i])) {
      return formatStartTime(rows[i].dtime);
    }
  }
  return '';
}

function toHistoryTradeRow(
  instId: string,
  index: number,
  dataStartTime?: string | null,
): TradeOrder {
  const start = dataStartTime ? formatStartTime(dataStartTime) : '';
  return {
    id: makeHistoryRowId(instId),
    name: instId,
    historyInstId: instId,
    historyDataStartTime: start || undefined,
    closeReasonText: '',
    pnl: null,
    timeLabel: start,
    timestamp: dayjs(start || undefined).valueOf() + index,
    side: 'buy',
    status: 'CLOSED',
    barIndex: 0,
    price: 0,
  };
}

const route = useRoute();

function resolveQueryString(q: unknown): string {
  const raw = typeof q === 'string' ? q : Array.isArray(q) ? String(q[0] ?? '') : '';
  return raw.trim();
}

const orders = ref<TradeOrder[]>([]);
const selectedId = ref<string | null>(null);
const selectedDetail = ref<OkxOrderDetail | null>(null);
/** 真实 K（不含左右占位） */
const realKlines = ref<OkxKlineItem[]>([]);
/** 左侧 null 占位（拖拽越界向前） */
const leftPadCount = ref(0);
/** 右侧待追加的空位数量 */
const padCount = ref(0);
/** 全量重载时递增，重置图表手势状态 */
const chartSession = ref(0);
/** 追加预加载队列（尚未画上图的后续真 K） */
const preloadBuffer = ref<OkxKlineItem[]>([]);
let preloadInFlight: Promise<void> | null = null;
/** OrderListPanel 仍要求 queryDate；本页不展示日期选择 */
const queryDate = ref(dayjs().format('YYYY-MM-DD'));
const dateRange = ref<[string, string]>(defaultDateRange());
const barType = ref<BarType>('15m');
const appendLoading = ref(0);
const walletBalance = ref<number | null>(null);
const manualOrders = ref<ManualBracketOrder[]>([]);
const overlayTradeFills = ref<OverlayTradeFill[]>([]);
const manualDraftOrders = ref<ManualBracketOrder[]>([]);
const manualConfirming = ref(false);
const lastManualLeverage = ref(DEFAULT_MANUAL_LEVERAGE);
const klinePanelRef = ref<{
  clearManualSrZones: () => void;
  lockZoomForNextRender: () => void;
  playAppendLoadAnimation: () => void;
} | null>(null);

const walletBalanceText = computed(() => {
  const v = walletBalance.value;
  if (v == null || !Number.isFinite(v)) return '—';
  return v.toFixed(2);
});

const rallyInstId = ref(resolveQueryString(route.query.instId));
const rallyStart = ref(resolveQueryString(route.query.rallyStart));
const rallyEnd = ref(resolveQueryString(route.query.rallyEnd));

const rallyHighlightMode = computed(
  () => Boolean(rallyInstId.value && rallyStart.value && rallyEnd.value),
);

const chartTitle = computed(() =>
  rallyHighlightMode.value ? '平滑拉升区间走势' : '代币历史走势',
);
const listLoading = ref(false);
const detailLoading = ref(false);
const listHydrated = ref(false);
const chartHydrated = ref(false);
const pageLoading = computed(
  () =>
    (listLoading.value && !listHydrated.value) ||
    (detailLoading.value && !chartHydrated.value),
);
const catalogLoadingText = '加载合约列表…';

const selectedInstId = computed(() => {
  const id = selectedId.value;
  if (!id) return '';
  return orders.value.find((o) => o.id === id)?.historyInstId ?? parseHistoryRowId(id)?.instId ?? '';
});

const canAppend = computed(
  () =>
    Boolean(
      selectedInstId.value &&
        lastRealKlineDtime(realKlines.value) &&
        !rallyHighlightMode.value,
    ),
);

let reloadTimer: ReturnType<typeof setTimeout> | null = null;

async function loadCatalogOnce(): Promise<CatalogItem[]> {
  const res = await post<ApiEnvelope<CatalogItem[]>>({
    url: '/okx/okxHistoryInstCatalog',
    data: {},
  });
  if (res?.result === false) {
    throw new Error(String(res?.msg ?? 'catalog failed'));
  }
  return Array.isArray(res?.data) ? res.data : [];
}

function applyCatalogRows(list: CatalogItem[]) {
  orders.value = list
    .map((row, i) => {
      const instId = String(row?.instId ?? '').trim();
      if (!instId || !isUsdtInst(instId)) return null;
      return toHistoryTradeRow(instId, i, row?.dataStartTime ?? null);
    })
    .filter((x): x is TradeOrder => Boolean(x));

  if (rallyInstId.value) {
    applyRouteRallySelection();
  } else if (!orders.value.some((o) => o.id === selectedId.value)) {
    selectedId.value = orders.value[0]?.id ?? null;
    // 不改动当前日期区间，避免切币/首载把区间打回「数据起点～+2天」
  }
  listHydrated.value = true;
}

/** 列表只读 okx_history_inst，不扫历史大表 */
async function fetchInstCatalog() {
  listLoading.value = true;
  try {
    const list = await loadCatalogOnce();
    applyCatalogRows(list);
  } catch {
    orders.value = [];
    selectedId.value = null;
    listHydrated.value = false;
  } finally {
    listLoading.value = false;
  }
}

function clearPreload() {
  preloadBuffer.value = [];
  preloadInFlight = null;
}

function mergeUniqueByDtime(base: OkxKlineItem[], extra: OkxKlineItem[]): OkxKlineItem[] {
  if (!extra.length) return base;
  const seen = new Set(base.map((b) => formatStartTime(b.dtime)));
  const out = [...base];
  for (const row of extra) {
    const key = formatStartTime(row.dtime);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

async function fetchAppendFromServer(instId: string, afterDtime: string, count: number): Promise<OkxKlineItem[]> {
  if (!instId || !afterDtime || count <= 0) return [];
  const res = await post<ApiEnvelope<OkxOrderDetail>>({
    url: '/okx/okxHistoryCurveAppend',
    data: {
      instId,
      barType: barType.value,
      afterDtime,
      count,
    },
  });
  if (res?.result === false) return [];
  return Array.isArray(res?.data?.klineData) ? res.data!.klineData! : [];
}

/** 在最后一根已展示真 K（或缓存末尾）之后，补满预加载队列到 PRELOAD_SIZE */
async function ensurePreloadBuffer(force = false) {
  const instId = selectedInstId.value;
  if (!instId || rallyHighlightMode.value) return;
  if (!force && preloadBuffer.value.length >= PRELOAD_SIZE) return;
  if (preloadInFlight) {
    await preloadInFlight;
    if (!force && preloadBuffer.value.length >= PRELOAD_SIZE) return;
  }

  const run = (async () => {
    const need = PRELOAD_SIZE - preloadBuffer.value.length;
    if (need <= 0 && !force) return;
    const after =
      lastRealKlineDtime(preloadBuffer.value) ||
      lastRealKlineDtime(realKlines.value);
    if (!after) return;
    try {
      const rows = await fetchAppendFromServer(instId, after, force ? PRELOAD_SIZE : need);
      if (!rows.length) return;
      // 若期间合约/周期已变，丢弃
      if (selectedInstId.value !== instId) return;
      preloadBuffer.value = force
        ? rows.slice(0, PRELOAD_SIZE)
        : mergeUniqueByDtime(preloadBuffer.value, rows).slice(0, PRELOAD_SIZE);
    } catch {
      // 预加载失败不打扰主流程
    }
  })();

  preloadInFlight = run.finally(() => {
    if (preloadInFlight === run) preloadInFlight = null;
  });
  await preloadInFlight;
}

function applyExtraToChart(extra: OkxKlineItem[]) {
  if (!extra.length) return;
  let next = [...realKlines.value, ...extra];
  // 追加优先吃掉右侧占位，但绝不吃光 PAN_PAD_RESERVE
  if (padCount.value > 0) {
    const keepRight = Math.max(0, PAN_PAD_RESERVE - leftPadCount.value);
    const consumable = Math.max(0, padCount.value - keepRight);
    const use = Math.min(consumable, extra.length);
    padCount.value -= use;
  }
  // 真 K 不得超过 MAX_REAL_BARS（多出的从最旧丢掉）
  if (next.length > MAX_REAL_BARS) {
    next = next.slice(next.length - MAX_REAL_BARS);
  }
  let total = leftPadCount.value + next.length + padCount.value;
  if (total > MAX_BARS) {
    const drop = total - MAX_BARS;
    let remain = drop;
    const dropLeft = Math.min(leftPadCount.value, remain);
    leftPadCount.value -= dropLeft;
    remain -= dropLeft;
    if (remain > 0) {
      next = next.slice(remain);
    }
  }
  // 补齐到固定轴长，并保证总占位 ≥ 预留（优先补在右侧便于向左拖）
  total = leftPadCount.value + next.length + padCount.value;
  if (total < MAX_BARS) {
    padCount.value += MAX_BARS - total;
  }
  const pads = leftPadCount.value + padCount.value;
  if (pads < PAN_PAD_RESERVE && next.length > 1) {
    const need = PAN_PAD_RESERVE - pads;
    const drop = Math.min(need, next.length - 1);
    next = next.slice(drop);
    padCount.value += drop;
  }
  realKlines.value = next;
  syncDisplayDetail();
}

function syncDisplayDetail(base?: OkxOrderDetail | null) {
  const real = realKlines.value;
  const anchorStart =
    firstRealKlineDtime(real) || formatStartTime(dateRange.value?.[0]);
  const leftPads = buildPlaceholdersBefore(anchorStart, leftPadCount.value, barType.value);
  const pads = buildPlaceholders(
    lastRealKlineDtime(real) || anchorStart,
    padCount.value,
    barType.value,
  );
  const prev = base ?? selectedDetail.value;
  selectedDetail.value = {
    ...(prev ?? {}),
    klineData: [...leftPads, ...real, ...pads],
  };
}

/**
 * 平移越界：只左右对调 null 占位，轴长恒为 MAX_BARS，绝不改真 K。
 * side=restore：视口已离开左侧占位时，把左侧占位全部还回右侧（拖回来恢复初始布局）。
 */
function onExtendNulls(payload: {
  side: 'left' | 'right' | 'restore';
  count?: number;
  viewStartIdx?: number;
  result?: {
    prepended: number;
    appended: number;
    restored?: number;
    axisLength?: number;
  };
}) {
  const axisLen = () => leftPadCount.value + realKlines.value.length + padCount.value;
  const emptyResult = () => {
    if (payload.result) {
      payload.result.prepended = 0;
      payload.result.appended = 0;
      payload.result.restored = 0;
      payload.result.axisLength = axisLen();
    }
  };

  if (payload.side === 'restore') {
    const left = leftPadCount.value;
    const viewStart = Number(payload.viewStartIdx);
    if (!(left > 0) || !Number.isFinite(viewStart) || viewStart < left - 0.01) {
      emptyResult();
      return;
    }
    padCount.value += left;
    leftPadCount.value = 0;
    if (payload.result) {
      payload.result.prepended = 0;
      payload.result.appended = 0;
      payload.result.restored = left;
      payload.result.axisLength = axisLen();
    }
    syncDisplayDetail();
    return;
  }

  const n = Math.max(0, Math.min(48, Math.floor(Number(payload.count) || 0)));
  if (!n) {
    emptyResult();
    return;
  }
  const left0 = leftPadCount.value;
  const right0 = padCount.value;
  if (payload.side === 'left') {
    const move = Math.min(n, right0);
    if (move <= 0) {
      emptyResult();
      return;
    }
    leftPadCount.value += move;
    padCount.value -= move;
  } else {
    const move = Math.min(n, left0);
    if (move <= 0) {
      emptyResult();
      return;
    }
    padCount.value += move;
    leftPadCount.value -= move;
  }
  if (payload.result) {
    payload.result.prepended = Math.max(0, leftPadCount.value - left0);
    payload.result.appended = Math.max(0, padCount.value - right0);
    payload.result.restored = 0;
    payload.result.axisLength = axisLen();
  }
  if (
    (payload.side === 'left' && payload.result && payload.result.prepended === 0) ||
    (payload.side === 'right' && payload.result && payload.result.appended === 0)
  ) {
    return;
  }
  syncDisplayDetail();
}

function applyLoadedKlines(detail: OkxOrderDetail | null) {
  const raw = Array.isArray(detail?.klineData) ? detail!.klineData! : [];
  // 按所选日期区间尽量一次载满；超上限时只留区间末尾最后一段真 K
  let capped = raw;
  const overflow = raw.length > MAX_REAL_BARS || Boolean(detail?.truncated);
  if (raw.length > MAX_REAL_BARS) {
    capped = raw.slice(raw.length - MAX_REAL_BARS);
  }
  if (overflow && capped.length) {
    const first = formatStartTime(capped[0]?.dtime);
    const last = formatStartTime(capped[capped.length - 1]?.dtime);
    ElMessage.warning(
      `区间内 K 线超过 ${MAX_REAL_BARS} 根上限，已只显示最后 ${capped.length} 根（${first} ~ ${last}），更早部分请缩小日期或改用更大周期`,
    );
  }
  realKlines.value = capped;
  leftPadCount.value = 0;
  // 右侧补满到固定轴长（含拖动预留）
  padCount.value = Math.max(0, MAX_BARS - capped.length);
  chartSession.value += 1;
  clearPreload();
  syncDisplayDetail(detail);
  void ensurePreloadBuffer(true);
}

async function reloadCurve() {
  const instId = selectedInstId.value;
  if (!instId) {
    selectedDetail.value = null;
    realKlines.value = [];
    leftPadCount.value = 0;
    padCount.value = 0;
    clearPreload();
    return;
  }
  detailLoading.value = true;
  try {
    if (rallyHighlightMode.value && instId === rallyInstId.value) {
      const res = await post<ApiEnvelope<OkxOrderDetail>>({
        url: '/okx/okxSmoothRallyCurveDetail',
        data: {
          instId,
          rallyStart: rallyStart.value,
          rallyEnd: rallyEnd.value,
        },
      });
      const detail = res?.result === false ? null : (res?.data ?? null);
      realKlines.value = Array.isArray(detail?.klineData) ? [...detail!.klineData!] : [];
      leftPadCount.value = 0;
      padCount.value = 0;
      chartSession.value += 1;
      clearPreload();
      selectedDetail.value = detail;
    } else {
      const [startDay, endDay] = dateRange.value ?? defaultDateRange();
      const res = await post<ApiEnvelope<OkxOrderDetail>>({
        url: '/okx/okxHistoryCurveDetailByStart',
        data: {
          instId,
          startTime: `${startDay} 00:00:00`,
          endTime: `${endDay} 23:59:59`,
          barType: barType.value,
          limit: MAX_REAL_BARS,
        },
      });
      const detail = res?.result === false ? null : (res?.data ?? null);
      applyLoadedKlines(detail);
    }
  } catch {
    selectedDetail.value = null;
    realKlines.value = [];
    leftPadCount.value = 0;
    padCount.value = 0;
    clearPreload();
  } finally {
    detailLoading.value = false;
    chartHydrated.value = true;
  }
}

async function fetchManualWallet() {
  try {
    const res = await post<ApiEnvelope<{ balance?: number | string }>>({
      url: '/okx/okxManualCurveWallet',
      data: {},
    });
    if (res?.result === false) return;
    const bal = Number(res?.data?.balance);
    walletBalance.value = Number.isFinite(bal) ? bal : null;
  } catch {
    /* ignore */
  }
}

async function fetchManualOpenOrders() {
  const instId = selectedInstId.value;
  if (!instId || rallyHighlightMode.value) {
    manualOrders.value = [];
    overlayTradeFills.value = [];
    return;
  }
  try {
    const res = await post<
      ApiEnvelope<
        Array<{
          id?: string;
          side?: string;
          status?: string;
          openPrice?: number;
          closePrice?: number;
          tpPrice?: number;
          slPrice?: number;
          leverage?: number;
          notional?: number;
          openTime?: string | number;
          closeTime?: string | number;
        }>
      >
    >({
      url: '/okx/okxManualCurveOrders',
      data: { instId },
    });
    if (res?.result === false) {
      manualOrders.value = [];
      overlayTradeFills.value = [];
      return;
    }
    const rows = Array.isArray(res?.data) ? res.data : [];
    type RowOrder = {
      id: string;
      side: 'LONG' | 'SHORT';
      openPrice: number;
      tpPrice: number;
      slPrice: number;
      status: 'PENDING' | 'OPEN';
      leverage: number;
    };
    const fills: OverlayTradeFill[] = [];
    const active: RowOrder[] = [];
    for (const r of rows) {
      const id = String(r.id ?? '').trim();
      if (!id) continue;
      const side = String(r.side ?? '').toUpperCase() === 'SHORT' ? 'SHORT' : 'LONG';
      const st = String(r.status ?? '').toUpperCase();
      const openPrice = Number(r.openPrice);
      const tpPrice = Number(r.tpPrice);
      const slPrice = Number(r.slPrice);
      if (st === 'OPEN' || st === 'CLOSED') {
        fills.push({
          id,
          side,
          status: st,
          openTime: r.openTime ?? null,
          openPrice: Number.isFinite(openPrice) ? openPrice : null,
          closeTime: r.closeTime ?? null,
          closePrice: r.closePrice ?? null,
        });
      }
      if ((st === 'PENDING' || st === 'OPEN') && openPrice > 0 && tpPrice > 0 && slPrice > 0) {
        active.push({
          id,
          side,
          openPrice,
          tpPrice,
          slPrice,
          status: st === 'PENDING' ? 'PENDING' : 'OPEN',
          leverage: parseManualLeverage(r.leverage ?? r.notional),
        });
      }
    }
    overlayTradeFills.value = fills;
    manualOrders.value = active;
  } catch {
    manualOrders.value = [];
    overlayTradeFills.value = [];
  }
}

function parseManualLeverage(raw: unknown): number {
  const n = Number(raw);
  if (MANUAL_LEVERAGES.includes(n as (typeof MANUAL_LEVERAGES)[number])) return n;
  // 兼容只回传 notional：保证金 100 × 杠杆
  if (n > 100) {
    const lev = Math.round(n / 100);
    if (MANUAL_LEVERAGES.includes(lev as (typeof MANUAL_LEVERAGES)[number])) return lev;
  }
  return lastManualLeverage.value || DEFAULT_MANUAL_LEVERAGE;
}

function onManualDraft(payload: {
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  tpPrice?: number;
  slPrice?: number;
  time: string;
}) {
  const entry = Number(payload.entryPrice);
  if (!(entry > 0)) return;
  const side = payload.side;
  let tp = Number(payload.tpPrice);
  let sl = Number(payload.slPrice);
  // 无像素价时回退：止损 1%、止盈 2% → 盈亏 2:1
  if (!(tp > 0) || !(sl > 0)) {
    const slOff = entry * 0.01;
    const tpOff = slOff * 2;
    tp = side === 'LONG' ? entry + tpOff : entry - tpOff;
    sl = side === 'LONG' ? entry - slOff : entry + slOff;
  }
  if (side === 'LONG') {
    tp = Math.max(tp, entry * 1.001);
    sl = Math.min(sl, entry * 0.999);
  } else {
    tp = Math.min(tp, entry * 0.999);
    sl = Math.max(sl, entry * 1.001);
  }
  if (!(tp > 0) || !(sl > 0)) return;
  manualDraftOrders.value = [
    {
      id: `draft-${Date.now()}`,
      side,
      openPrice: entry,
      tpPrice: tp,
      slPrice: sl,
      draft: true,
      leverage: lastManualLeverage.value,
    },
  ];
}

function onManualLeverage(payload: { id: string; leverage: number; draft?: boolean }) {
  const lev = parseManualLeverage(payload.leverage);
  lastManualLeverage.value = lev;
  if (payload.draft) {
    manualDraftOrders.value = manualDraftOrders.value.map((o) =>
      o.id === payload.id ? { ...o, leverage: lev } : o,
    );
  }
}

function onManualBracketChange(payload: {
  id: string;
  openPrice: number;
  tpPrice: number;
  slPrice: number;
  draft?: boolean;
}) {
  if (payload.draft) {
    manualDraftOrders.value = manualDraftOrders.value.map((o) =>
      o.id === payload.id
        ? { ...o, openPrice: payload.openPrice, tpPrice: payload.tpPrice, slPrice: payload.slPrice }
        : o,
    );
    return;
  }
  manualOrders.value = manualOrders.value.map((o) =>
    o.id === payload.id
      ? { ...o, openPrice: payload.openPrice, tpPrice: payload.tpPrice, slPrice: payload.slPrice }
      : o,
  );
  void persistBracket(payload.id, payload.openPrice, payload.tpPrice, payload.slPrice);
}

let bracketSaveTimer: ReturnType<typeof setTimeout> | null = null;
function persistBracket(id: string, openPrice: number, tpPrice: number, slPrice: number) {
  if (bracketSaveTimer) clearTimeout(bracketSaveTimer);
  bracketSaveTimer = setTimeout(async () => {
    bracketSaveTimer = null;
    try {
      const res = await post<ApiEnvelope<unknown>>({
        url: '/okx/okxManualCurveUpdateBracket',
        data: { id, entryPrice: openPrice, tpPrice, slPrice },
      });
      if (res?.result === false) {
        ElMessage.warning(String(res?.msg ?? '更新止盈止损失败'));
        void fetchManualOpenOrders();
      }
    } catch {
      ElMessage.error('更新止盈止损失败');
    }
  }, 280);
}

async function onManualCancel(id: string) {
  const draft = manualDraftOrders.value.find((o) => o.id === id);
  if (draft) {
    manualDraftOrders.value = manualDraftOrders.value.filter((o) => o.id !== id);
    return;
  }
  const pending = manualOrders.value.find((o) => o.id === id && o.status === 'PENDING');
  if (!pending) return;
  try {
    const res = await post<ApiEnvelope<{ wallet?: { balance?: number | string } }>>({
      url: '/okx/okxManualCurveCancel',
      data: { id },
    });
    if (res?.result === false) {
      ElMessage.warning(String(res?.msg ?? '取消挂单失败'));
      return;
    }
    await fetchManualOpenOrders();
    ElMessage.success('已取消挂单');
  } catch {
    ElMessage.error('取消挂单失败');
  }
}

async function onManualConfirm(id: string) {
  const draft = manualDraftOrders.value.find((o) => o.id === id);
  const instId = selectedInstId.value;
  if (!draft || !instId || manualConfirming.value) return;
  const lastTime = lastRealKlineDtime(realKlines.value);
  const leverage = parseManualLeverage(draft.leverage ?? lastManualLeverage.value);
  lastManualLeverage.value = leverage;
  manualConfirming.value = true;
  try {
    const res = await post<
      ApiEnvelope<{
        order?: {
          id?: string;
          side?: string;
          status?: string;
          openPrice?: number;
          tpPrice?: number;
          slPrice?: number;
        };
        wallet?: { balance?: number | string };
      }>
    >({
      url: '/okx/okxManualCurveCreate',
      data: {
        instId,
        side: draft.side,
        entryPrice: draft.openPrice,
        tpPrice: draft.tpPrice,
        slPrice: draft.slPrice,
        leverage,
        openTime: lastTime || undefined,
      },
    });
    if (res?.result === false) {
      ElMessage.warning(String(res?.msg ?? '挂单失败'));
      return;
    }
    manualDraftOrders.value = [];
    const bal = Number(res?.data?.wallet?.balance);
    if (Number.isFinite(bal)) walletBalance.value = bal;
    await fetchManualOpenOrders();
    ElMessage.success('已挂限价单，追加 K 线触及后成交');
  } catch {
    ElMessage.error('挂单失败');
  } finally {
    manualConfirming.value = false;
  }
}

async function onManualClose(id: string) {
  const order = manualOrders.value.find((o) => o.id === id && o.status !== 'PENDING');
  if (!order) return;
  const bars = selectedDetail.value?.klineData ?? [];
  let closePrice = order.openPrice;
  for (let i = bars.length - 1; i >= 0; i--) {
    const c = Number(bars[i]?.close);
    if (Number.isFinite(c) && c > 0) {
      closePrice = c;
      break;
    }
  }
  try {
    const res = await post<ApiEnvelope<{ wallet?: { balance?: number | string } }>>({
      url: '/okx/okxManualCurveClose',
      data: { id, closePrice, reason: '手动平仓' },
    });
    if (res?.result === false) {
      ElMessage.warning(String(res?.msg ?? '平仓失败'));
      return;
    }
    const bal = Number(res?.data?.wallet?.balance);
    if (Number.isFinite(bal)) walletBalance.value = bal;
    await fetchManualOpenOrders();
    ElMessage.success('已平仓');
  } catch {
    ElMessage.error('平仓失败');
  }
}

type ManualApplyEvent = {
  type?: string;
  reason?: string;
  price?: number | string;
  pnl?: number | string;
  side?: string;
};

async function applyManualBars(bars: OkxKlineItem[]) {
  const instId = selectedInstId.value;
  if (!instId || !bars.length || rallyHighlightMode.value) return;
  if (!manualOrders.value.length) return;
  const payload = bars
    .filter((b) => !isPlaceholderBar(b))
    .map((b) => ({
      dtime: formatStartTime(b.dtime),
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
    }));
  if (!payload.length) return;
  try {
    const res = await post<
      ApiEnvelope<{
        wallet?: { balance?: number | string };
        events?: ManualApplyEvent[];
      }>
    >({
      url: '/okx/okxManualCurveApplyBars',
      data: { instId, bars: payload },
    });
    if (res?.result === false) {
      ElMessage.warning(String(res?.msg ?? '追加撮合失败'));
      return;
    }
    const bal = Number(res?.data?.wallet?.balance);
    if (Number.isFinite(bal)) walletBalance.value = bal;
    const events = Array.isArray(res?.data?.events) ? res.data.events : [];
    notifyManualEvents(events);
    await fetchManualOpenOrders();
  } catch {
    ElMessage.error('追加撮合失败');
  }
}

function notifyManualEvents(events: ManualApplyEvent[]) {
  for (const ev of events) {
    const type = String(ev.type ?? '').toUpperCase();
    const reason = String(ev.reason ?? '');
    const px = Number(ev.price);
    const pxText = Number.isFinite(px) ? px.toFixed(px >= 1 ? 4 : 6) : '';
    if (type === 'FILL') {
      ElMessage.success(`限价成交 ${ev.side ?? ''} @ ${pxText}`.trim());
    } else if (type === 'TP') {
      const pnl = Number(ev.pnl);
      const pnlText = Number.isFinite(pnl) ? ` 盈亏 ${pnl.toFixed(2)}` : '';
      ElMessage.success(`${reason || '止盈'} @ ${pxText}${pnlText}`);
    } else if (type === 'SL') {
      const pnl = Number(ev.pnl);
      const pnlText = Number.isFinite(pnl) ? ` 盈亏 ${pnl.toFixed(2)}` : '';
      ElMessage.warning(`${reason || '止损'} @ ${pxText}${pnlText}`);
    } else if (type === 'FILL_SKIP') {
      ElMessage.warning(reason || '余额不足未成交');
    }
  }
}

async function appendBars(count: number) {
  const instId = selectedInstId.value;
  const after = lastRealKlineDtime(realKlines.value);
  if (!instId || !after || rallyHighlightMode.value || count <= 0) return;
  appendLoading.value = count;
  try {
    // 1) 先吃预加载
    let taken: OkxKlineItem[] = [];
    if (preloadBuffer.value.length > 0) {
      taken = preloadBuffer.value.slice(0, count);
      preloadBuffer.value = preloadBuffer.value.slice(taken.length);
    }
    // 2) 不够再请求后端补齐本次缺口
    const shortage = count - taken.length;
    if (shortage > 0) {
      const afterNeed =
        lastRealKlineDtime(taken) ||
        lastRealKlineDtime(realKlines.value) ||
        after;
      const rows = await fetchAppendFromServer(instId, afterNeed, shortage);
      if (rows.length) {
        taken = mergeUniqueByDtime(taken, rows);
      }
    }
    if (!taken.length) return;
    klinePanelRef.value?.lockZoomForNextRender();
    applyExtraToChart(taken.slice(0, count));
    klinePanelRef.value?.playAppendLoadAnimation();
    await applyManualBars(taken.slice(0, count));
    // 3) 异步把预加载补回 200
    void ensurePreloadBuffer();
  } finally {
    appendLoading.value = 0;
  }
}

function applyRouteRallySelection() {
  if (!rallyInstId.value) return;
  const targetId = makeHistoryRowId(rallyInstId.value);
  if (orders.value.some((o) => o.id === targetId)) {
    selectedId.value = targetId;
    return;
  }
  const extra = toHistoryTradeRow(rallyInstId.value, orders.value.length, rallyStart.value);
  orders.value = [extra, ...orders.value];
  selectedId.value = extra.id;
}

function syncFromRouteQuery() {
  rallyInstId.value = resolveQueryString(route.query.instId);
  rallyStart.value = resolveQueryString(route.query.rallyStart);
  rallyEnd.value = resolveQueryString(route.query.rallyEnd);
  if (rallyStart.value && dayjs(rallyStart.value).isValid()) {
    const end =
      rallyEnd.value && dayjs(rallyEnd.value).isValid()
        ? dayjs(rallyEnd.value).format('YYYY-MM-DD')
        : defaultDateRange(rallyStart.value)[1];
    dateRange.value = [dayjs(rallyStart.value).format('YYYY-MM-DD'), end];
  }
}

function scheduleReload() {
  if (rallyHighlightMode.value) return;
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    void reloadCurve();
  }, 280);
}

watch(
  () => [route.query.instId, route.query.rallyStart, route.query.rallyEnd],
  () => {
    syncFromRouteQuery();
    if (listHydrated.value) {
      applyRouteRallySelection();
      void reloadCurve();
    }
  },
);

watch(
  () => selectedId.value,
  (id) => {
    if (!id) {
      selectedDetail.value = null;
      realKlines.value = [];
      leftPadCount.value = 0;
      padCount.value = 0;
      clearPreload();
      manualOrders.value = [];
      overlayTradeFills.value = [];
      manualDraftOrders.value = [];
      return;
    }
    // 切换代币保留当前日期区间，只重载该币 K 线
    overlayTradeFills.value = [];
    manualOrders.value = [];
    manualDraftOrders.value = [];
    void reloadCurve();
    if (!rallyHighlightMode.value) {
      void fetchManualOpenOrders();
    }
  },
);

watch(
  () => [dateRange.value?.[0], dateRange.value?.[1], barType.value],
  () => {
    scheduleReload();
  },
);

onUnmounted(() => {
  if (reloadTimer) {
    clearTimeout(reloadTimer);
    reloadTimer = null;
  }
});

syncFromRouteQuery();
void fetchInstCatalog().then(() => {
  if (selectedId.value) void reloadCurve();
});
void fetchManualWallet();
void fetchManualOpenOrders();
</script>

<style scoped lang="less">
.token-history-page {
  --tr-bg: transparent;
  --tr-surface: rgba(255, 255, 255, 0.46);
  --tr-border: rgba(224, 200, 176, 0.4);
  --tr-text: #3c322b;
  --tr-muted: #8a7c72;

  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--tr-bg);
  color: var(--tr-text);
  gap: 12px;
}

.token-history-page__list {
  flex: 0 0 320px;
  max-width: 380px;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}

.token-history-page__list :deep(.order-panel) {
  flex: 1 1 auto;
  height: 100%;
}

.token-history-page__empty {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 16px;
  z-index: 2;
  font-size: 12px;
  line-height: 1.5;
  color: var(--tr-muted);
  pointer-events: none;
}

.token-history-page__main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.token-history-page__toolbar {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--tr-border);
  background: var(--tr-surface);
}

.token-history-page__toolbar-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 12px;
  min-width: 0;
}

.token-history-page__toolbar-right {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-left: auto;
}

.token-history-page__wallet {
  font-size: 12px;
  color: var(--tr-muted);
  b {
    margin-left: 4px;
    color: var(--tr-text);
    font-weight: 700;
  }
}

.token-history-page__range-wrap {
  width: 260px;
  flex: 0 0 260px;
  max-width: 260px;
}

.token-history-page__range-wrap :deep(.el-date-editor) {
  width: 260px !important;
  max-width: 260px !important;
  box-sizing: border-box;
}

.token-history-page__range-wrap :deep(.el-range-editor.el-input__wrapper) {
  width: 260px !important;
  max-width: 260px !important;
  border-radius: 8px;
  min-height: 34px;
}

.token-history-page__append {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.token-history-page__append-label {
  font-size: 12px;
  color: var(--tr-muted);
}

.token-history-page__chart {
  flex: 1;
  min-width: 0;
  min-height: 0;
  position: relative;
  display: flex;
  flex-direction: column;

  > * {
    flex: 1;
    min-height: 0;
  }
}
</style>
