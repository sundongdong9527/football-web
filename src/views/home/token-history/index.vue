<template>
  <div
    v-loading="pageLoading"
    class="token-history-page"
    element-loading-text="数据加载中..."
    element-loading-background="rgba(255,255,255,0.72)"
  >
    <div
      class="token-history-page__list"
      v-loading="listLoading && listHydrated"
      element-loading-text="加载合约列表…"
      element-loading-background="rgba(255,255,255,0.65)"
    >
      <OrderListPanel
        v-model="selectedId"
        v-model:query-date="queryDate"
        variant="history"
        :orders="orders"
        :history-day-has-trade="historyDayHasTrade"
      />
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
        show-analysis-button
        :orders="orders"
        :selected-order-id="selectedId"
        :detail="selectedDetail"
        @analyze="analysisVisible = true"
      />
    </div>
    <NoTradeAnalysisDialog
      v-model="analysisVisible"
      :inst-id="selectedInstIdForAnalysis"
      :query-date="queryDate"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 左侧列表：所选自然日内在 okx_history 中有已确认 15m K 的合约（有数据，非模拟成交）
 * - POST /okx/okxHistoryInstIdsWithBarDataOnDate { queryDate, barType? } → data: string[] instId
 * - POST /okx/okxHistoryInstIdsTradedOnDate { queryDate } → 当日有模拟平仓的 instId，用于列表右侧「有成交 / 无」标注
 * 改日防抖后整表重拉 + 刷新当前合约 K 线。
 * 分析：POST /okx/okxHistoryNoTradeAnalysis { instId, queryDate } …
 */
import dayjs from 'dayjs';
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import OrderListPanel from '../trade-record/components/OrderListPanel.vue';
import TradeKlinePanel from '../trade-record/components/TradeKlinePanel.vue';
import { type TradeOrder } from '../trade-record/mockData';
import {
  buildCloseTimeBetween,
  mergePaperOrdersIntoHistoryRows,
  type OkxPaperOrderItem,
} from '../trade-record/paperOrderUtils';
import { post } from '@/utils/http/axios';
import NoTradeAnalysisDialog from './NoTradeAnalysisDialog.vue';

interface OkxKlineItem {
  dtime: string;
  open: number | string;
  high: number | string;
  low: number | string;
  close: number | string;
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
}

interface ApiEnvelope<T> {
  result?: boolean;
  msg?: string;
  data?: T;
}

function normalizeStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x).trim()).filter(Boolean);
}

/** 新：hist|{instId}；兼容旧：hist|{yyyy-MM-dd}|{instId} */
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

function toHistoryTradeRow(instId: string, index: number): TradeOrder {
  return {
    id: makeHistoryRowId(instId),
    name: instId,
    historyInstId: instId,
    closeReasonText: '',
    pnl: null,
    timeLabel: '',
    timestamp: dayjs().valueOf() + index,
    side: 'buy',
    status: 'CLOSED',
    barIndex: 0,
    price: 0,
  };
}

/** 所选日在 okx_history 中有已确认 15m K 的 instId（列表即「有数据」） */
async function loadInstIdsWithBarDataOnDate(): Promise<string[]> {
  const res = await post<ApiEnvelope<unknown>>({
    url: '/okx/okxHistoryInstIdsWithBarDataOnDate',
    data: { queryDate: queryDate.value, barType: '15m' },
  });
  if (res?.result === false) {
    throw new Error(String(res?.msg ?? 'withBarData failed'));
  }
  return normalizeStringArray(res?.data);
}

/** 所选自然日有模拟平仓成交的 instId（失败时返回空，不阻塞 K 线列表） */
async function loadInstIdsTradedOnDate(): Promise<string[]> {
  try {
    const res = await post<ApiEnvelope<unknown>>({
      url: '/okx/okxHistoryInstIdsTradedOnDate',
      data: { queryDate: queryDate.value },
    });
    if (res?.result === false) return [];
    return normalizeStringArray(res?.data);
  } catch {
    return [];
  }
}

const route = useRoute();

function resolveQueryDate(q: unknown): string {
  const raw = typeof q === 'string' ? q : Array.isArray(q) ? String(q[0] ?? '') : '';
  const t = raw.trim();
  if (t && dayjs(t, 'YYYY-MM-DD', true).isValid()) return dayjs(t, 'YYYY-MM-DD').format('YYYY-MM-DD');
  return dayjs().format('YYYY-MM-DD');
}

function resolveQueryString(q: unknown): string {
  const raw = typeof q === 'string' ? q : Array.isArray(q) ? String(q[0] ?? '') : '';
  return raw.trim();
}

const orders = ref<TradeOrder[]>([]);
const selectedId = ref<string | null>(null);
const selectedDetail = ref<OkxOrderDetail | null>(null);
/** 默认当天，可在左侧日期框修改；亦可通过路由 ?date= 注入 */
const queryDate = ref(resolveQueryDate(route.query.date));
/** 从拉升统计页跳转：?instId=&rallyStart=&rallyEnd= */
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
/** 已有合约列表后，改日不再全屏遮罩，仅左侧小 loading */
const listHydrated = ref(false);
/** 首条 K 线拉过后，后续改日仅在右侧区域 loading，避免全屏 */
const chartHydrated = ref(false);
const pageLoading = computed(
  () => (listLoading.value && !listHydrated.value) || (detailLoading.value && !chartHydrated.value),
);

/** 改日防抖（ms），减少日历连点时的接口与整表重算 */
const QUERY_DATE_DEBOUNCE_MS = 320;
let queryDateDebounceTimer: ReturnType<typeof setTimeout> | null = null;
const analysisVisible = ref(false);
/** 所选自然日是否存在任意模拟平仓（头部圆点）；加载中或未拉取时为 undefined 不显示 */
const historyDayHasTrade = ref<boolean | undefined>(undefined);

const selectedInstIdForAnalysis = computed(() => {
  const id = selectedId.value;
  if (!id) return '';
  return orders.value.find((o) => o.id === id)?.historyInstId ?? parseHistoryRowId(id)?.instId ?? '';
});

async function loadPaperOrdersOnDate(): Promise<OkxPaperOrderItem[]> {
  try {
    const closeTimeBetween = buildCloseTimeBetween(queryDate.value);
    const res = await post<ApiEnvelope<OkxPaperOrderItem[]>>({
      url: '/okx/okxPaperOrdersWeek',
      data: {
        queryDate: queryDate.value,
        closeTimeBetween,
      },
    });
    if (res?.result === false) return [];
    return Array.isArray(res?.data) ? res.data : [];
  } catch {
    return [];
  }
}

async function fetchInstList() {
  listLoading.value = true;
  historyDayHasTrade.value = undefined;
  try {
    const [instIds, tradedIds, paperOrders] = await Promise.all([
      loadInstIdsWithBarDataOnDate(),
      loadInstIdsTradedOnDate(),
      loadPaperOrdersOnDate(),
    ]);
    historyDayHasTrade.value = tradedIds.length > 0;
    const tradedSet = new Set(tradedIds);
    const baseRows = instIds.map((instId, i) => ({
      ...toHistoryTradeRow(instId, i),
      historyHasPaperTradeOnDate: tradedSet.has(instId),
    }));
    orders.value = mergePaperOrdersIntoHistoryRows(baseRows, paperOrders);

    if (rallyInstId.value) {
      applyRouteRallySelection();
    } else if (!orders.value.some((o) => o.id === selectedId.value)) {
      selectedId.value = orders.value[0]?.id ?? null;
    }
    listHydrated.value = orders.value.length > 0;
  } catch {
    orders.value = [];
    selectedId.value = null;
    listHydrated.value = false;
    historyDayHasTrade.value = undefined;
  } finally {
    listLoading.value = false;
  }
}

async function onQueryDateEffect() {
  await fetchInstList();
  const sid = selectedId.value;
  if (sid) {
    await fetchCurveDetail(sid);
  }
}

/** 左侧切换合约：历史日曲线或拉升区间曲线（与「分析」弹窗无关） */
async function fetchCurveDetail(orderId: string) {
  const row = orders.value.find((o) => o.id === orderId);
  const instId = row?.historyInstId ?? parseHistoryRowId(orderId)?.instId;
  if (!instId) {
    selectedDetail.value = null;
    return;
  }
  detailLoading.value = true;
  try {
    const useRally =
      rallyHighlightMode.value &&
      instId === rallyInstId.value &&
      rallyStart.value &&
      rallyEnd.value;
    const res = await post<ApiEnvelope<OkxOrderDetail>>({
      url: useRally ? '/okx/okxSmoothRallyCurveDetail' : '/okx/okxHistoryCurveDetail',
      data: useRally
        ? { instId, rallyStart: rallyStart.value, rallyEnd: rallyEnd.value }
        : { instId, queryDate: queryDate.value },
    });
    selectedDetail.value = res?.result === false ? null : (res?.data ?? null);
  } catch {
    selectedDetail.value = null;
  } finally {
    detailLoading.value = false;
    chartHydrated.value = true;
  }
}

function applyRouteRallySelection() {
  if (!rallyInstId.value) return;
  const targetId = makeHistoryRowId(rallyInstId.value);
  if (orders.value.some((o) => o.id === targetId)) {
    selectedId.value = targetId;
    return;
  }
  const extra = toHistoryTradeRow(rallyInstId.value, orders.value.length);
  orders.value = [extra, ...orders.value];
  selectedId.value = extra.id;
}

function syncFromRouteQuery() {
  const qDate = route.query.date;
  if (qDate) {
    queryDate.value = resolveQueryDate(qDate);
  }
  rallyInstId.value = resolveQueryString(route.query.instId);
  rallyStart.value = resolveQueryString(route.query.rallyStart);
  rallyEnd.value = resolveQueryString(route.query.rallyEnd);
  if (rallyEnd.value) {
    const d = dayjs(rallyEnd.value);
    if (d.isValid()) {
      queryDate.value = d.format('YYYY-MM-DD');
    }
  }
}

watch(
  () => [route.query.instId, route.query.rallyStart, route.query.rallyEnd, route.query.date],
  () => {
    syncFromRouteQuery();
    if (listHydrated.value) {
      applyRouteRallySelection();
      const sid = selectedId.value;
      if (sid) void fetchCurveDetail(sid);
    }
  },
);

watch(
  () => queryDate.value,
  () => {
    syncFromRouteQuery();
    if (!listHydrated.value) {
      void fetchInstList();
      return;
    }
    if (queryDateDebounceTimer) {
      clearTimeout(queryDateDebounceTimer);
      queryDateDebounceTimer = null;
    }
    queryDateDebounceTimer = setTimeout(() => {
      queryDateDebounceTimer = null;
      void onQueryDateEffect();
    }, QUERY_DATE_DEBOUNCE_MS);
  },
  { immediate: true },
);

watch(
  () => selectedId.value,
  (id) => {
    if (!id) {
      selectedDetail.value = null;
      return;
    }
    void fetchCurveDetail(id);
  },
  { immediate: true },
);

onUnmounted(() => {
  if (queryDateDebounceTimer) {
    clearTimeout(queryDateDebounceTimer);
    queryDateDebounceTimer = null;
  }
});

syncFromRouteQuery();
</script>

<style scoped lang="less">
.token-history-page {
  --tr-bg: #ffffff;
  --tr-surface: #f7f8fa;
  --tr-border: #ebedf0;
  --tr-text: #121214;
  --tr-muted: #707a8a;
  --okx-rise: #0ecb81;
  --okx-fall: #f5465c;
  --okx-path: #576178;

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
