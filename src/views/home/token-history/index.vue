<template>
  <div
    v-loading="pageLoading"
    class="token-history-page"
    element-loading-text="数据加载中..."
    element-loading-background="rgba(255,255,255,0.72)"
  >
    <div
      class="token-history-page__list"
      v-loading="listLoading || catalogBuilding"
      :element-loading-text="catalogLoadingText"
      element-loading-background="rgba(255,255,255,0.65)"
    >
      <OrderListPanel
        v-model="selectedId"
        v-model:query-date="queryDate"
        variant="history"
        hide-date-picker
        :orders="orders"
      />
      <div v-if="listHydrated && !listLoading && !catalogBuilding && orders.length === 0" class="token-history-page__empty">
        合约目录为空，请点右上角「刷新合约目录」（只扫每月 1 号写入缓存表）
      </div>
    </div>
    <div class="token-history-page__main">
      <div class="token-history-page__toolbar">
        <el-button
          size="small"
          :loading="catalogBuilding"
          @click="refreshCatalog"
        >
          刷新合约目录
        </el-button>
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
        <el-button
          v-if="!rallyHighlightMode"
          size="small"
          type="primary"
          plain
          :loading="detailLoading"
          :disabled="!selectedInstId"
          @click="reloadCurve"
        >
          加载
        </el-button>
        <span v-if="catalogBuilding" class="token-history-page__catalog-tip">{{ catalogProgressText }}</span>
      </div>
      <div
        class="token-history-page__chart"
        v-loading="detailLoading && chartHydrated"
        element-loading-text="加载 K 线…"
        element-loading-background="rgba(255,255,255,0.55)"
      >
        <TradeKlinePanel
          :chart-title="chartTitle"
          :hide-open-close-markers="!rallyHighlightMode"
          :marker-label-mode="rallyHighlightMode ? 'rally' : 'trade'"
          show-volume-price-ratio-chart
          enable-gestures
          :gesture-session="chartSession"
          :orders="orders"
          :selected-order-id="selectedId"
          :detail="selectedDetail"
          @extend-nulls="onExtendNulls"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 左侧：固定合约目录（okx_history_inst，月首 distinct 缓存）
 * 右侧：日期范围 + 周期 + 追加；最多 384 根；初始左半真实 K、右半占位，追加时填入/滑动窗口
 */
import dayjs from 'dayjs';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import OrderListPanel from '../trade-record/components/OrderListPanel.vue';
import TradeKlinePanel from '../trade-record/components/TradeKlinePanel.vue';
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
/** 页面最多展示的 K 根数（含占位） */
const MAX_BARS = 96 * 4;
/** 初始真实 K 最多占一半，右侧用 null 占位 */
const INIT_REAL_CAP = Math.floor(MAX_BARS / 2);
/** 追加预加载缓存根数：点追加时先吃本地，用完再请求后端 */
const PRELOAD_SIZE = 200;

function makeHistoryRowId(instId: string): string {
  return `hist|${instId}`;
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

function rangeKey(range: [string, string] | null | undefined): string {
  if (!range || range.length < 2) return '';
  return `${range[0]}|${range[1]}`;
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
/** 真实 K（不含右侧占位） */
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
const catalogBuilding = ref(false);
const catalogProgressText = ref('');
const detailLoading = ref(false);
const listHydrated = ref(false);
const chartHydrated = ref(false);
const pageLoading = computed(
  () =>
    ((listLoading.value || catalogBuilding.value) && !listHydrated.value) ||
    (detailLoading.value && !chartHydrated.value),
);
const catalogLoadingText = computed(() => {
  if (catalogBuilding.value) {
    return catalogProgressText.value || '正在按月首构建合约目录…';
  }
  return '加载合约列表…';
});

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
let suppressAutoReload = false;

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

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
      if (!instId) return null;
      return toHistoryTradeRow(instId, i, row?.dataStartTime ?? null);
    })
    .filter((x): x is TradeOrder => Boolean(x));

  if (rallyInstId.value) {
    applyRouteRallySelection();
  } else if (!orders.value.some((o) => o.id === selectedId.value)) {
    selectedId.value = orders.value[0]?.id ?? null;
    applyStartTimeFromSelected(false);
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

/** 按每月 1 号 distinct 写入缓存表，写完再重载列表 */
async function refreshCatalog() {
  catalogBuilding.value = true;
  catalogProgressText.value = '按月首写入合约目录…';
  try {
    await post({ url: '/okx/okxHistoryInstCatalogRefresh', data: {} });
    const maxRounds = 120;
    for (let i = 0; i < maxRounds; i++) {
      const progRes = await post<
        ApiEnvelope<{
          running?: boolean;
          monthsScanned?: number;
          monthsTotal?: number;
          upserted?: number;
          error?: string;
        }>
      >({
        url: '/okx/okxHistoryInstCatalogRefreshProgress',
        data: {},
      });
      const p = progRes?.data;
      const scanned = Number(p?.monthsScanned ?? 0);
      const total = Number(p?.monthsTotal ?? 0);
      const upserted = Number(p?.upserted ?? 0);
      catalogProgressText.value =
        total > 0
          ? `月首扫描 ${scanned}/${total}（已写入 ${upserted}）…`
          : `月首扫描中…（${scanned}）`;
      if (p?.error) throw new Error(String(p.error));
      if (p && p.running === false && i > 0) break;
      await sleep(1000);
    }
    await fetchInstCatalog();
  } catch {
    catalogProgressText.value = '刷新目录失败';
  } finally {
    catalogBuilding.value = false;
    catalogProgressText.value = '';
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
  if (padCount.value > 0) {
    padCount.value = Math.max(0, padCount.value - extra.length);
  }
  const total = leftPadCount.value + next.length + padCount.value;
  if (total > MAX_BARS) {
    const drop = total - MAX_BARS;
    // 追加向右：优先丢掉左侧占位，再丢最早真 K
    let remain = drop;
    const dropLeft = Math.min(leftPadCount.value, remain);
    leftPadCount.value -= dropLeft;
    remain -= dropLeft;
    if (remain > 0) {
      next = next.slice(remain);
    }
  } else if (padCount.value === 0 && leftPadCount.value === 0 && next.length > MAX_BARS) {
    next = next.slice(next.length - MAX_BARS);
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

function trimToMaxBars(preferDrop: 'left' | 'right') {
  let total = leftPadCount.value + realKlines.value.length + padCount.value;
  if (total <= MAX_BARS) return;
  let overflow = total - MAX_BARS;
  if (preferDrop === 'left') {
    const dropLeft = Math.min(leftPadCount.value, overflow);
    leftPadCount.value -= dropLeft;
    overflow -= dropLeft;
    if (overflow > 0) {
      const dropReal = Math.min(realKlines.value.length, overflow);
      realKlines.value = realKlines.value.slice(dropReal);
      overflow -= dropReal;
    }
    if (overflow > 0) {
      padCount.value = Math.max(0, padCount.value - overflow);
    }
  } else {
    const dropRight = Math.min(padCount.value, overflow);
    padCount.value -= dropRight;
    overflow -= dropRight;
    if (overflow > 0) {
      const dropReal = Math.min(realKlines.value.length, overflow);
      realKlines.value = realKlines.value.slice(0, realKlines.value.length - dropReal);
      overflow -= dropReal;
    }
    if (overflow > 0) {
      leftPadCount.value = Math.max(0, leftPadCount.value - overflow);
    }
  }
}

function onExtendNulls(payload: { side: 'left' | 'right'; count: number }) {
  const n = Math.max(0, Math.min(48, Math.floor(Number(payload.count) || 0)));
  if (!n) return;
  if (payload.side === 'left') {
    leftPadCount.value += n;
    trimToMaxBars('right');
  } else {
    padCount.value += n;
    trimToMaxBars('left');
  }
  syncDisplayDetail();
}

function applyLoadedKlines(detail: OkxOrderDetail | null) {
  const raw = Array.isArray(detail?.klineData) ? detail!.klineData! : [];
  const capped = raw.slice(0, INIT_REAL_CAP);
  realKlines.value = capped;
  leftPadCount.value = 0;
  padCount.value = Math.min(capped.length, MAX_BARS - capped.length);
  chartSession.value += 1;
  clearPreload();
  syncDisplayDetail(detail);
  // 后台预拉后续 200 根，供追加按钮即时消费
  void ensurePreloadBuffer(true);
}

function applyStartTimeFromSelected(triggerReload: boolean) {
  const row = orders.value.find((o) => o.id === selectedId.value);
  const next = defaultDateRange(row?.historyDataStartTime);
  if (rangeKey(dateRange.value) === rangeKey(next)) {
    if (triggerReload) void reloadCurve();
    return;
  }
  suppressAutoReload = !triggerReload;
  dateRange.value = next;
  if (!triggerReload) {
    queueMicrotask(() => {
      suppressAutoReload = false;
    });
  }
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
    applyExtraToChart(taken.slice(0, count));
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
  if (suppressAutoReload || rallyHighlightMode.value) return;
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
      return;
    }
    if (rallyHighlightMode.value) {
      void reloadCurve();
      return;
    }
    applyStartTimeFromSelected(true);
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
</script>

<style scoped lang="less">
.token-history-page {
  --tr-bg: #ffffff;
  --tr-surface: #f7f8fa;
  --tr-border: #ebedf0;
  --tr-text: #121214;
  --tr-muted: #707a8a;

  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--tr-bg);
  color: var(--tr-text);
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
  gap: 10px 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--tr-border);
  background: var(--tr-surface);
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

.token-history-page__catalog-tip {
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
