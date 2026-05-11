<template>
  <div
    v-loading="pageLoading"
    class="token-history-page"
    element-loading-text="数据加载中..."
    element-loading-background="rgba(255,255,255,0.72)"
  >
    <div class="token-history-page__row">
      <OrderListPanel
        v-model="selectedId"
        v-model:query-date="queryDate"
        variant="history"
        :orders="orders"
      />
      <TradeKlinePanel
        v-model:analysis-signal-at="analysisSignalAt"
        chart-title="代币历史走势"
        hide-open-close-markers
        show-analysis-button
        :history-query-date="queryDate"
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
      :signal-date-time="analysisSignalAt"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 左侧列表：拆两个接口
 * - POST /okx/okxHistoryAllDistinctInstIds { barType } → data: string[] 全表 distinct instId（结果写入 sessionStorage 缓存）
 * - POST /okx/okxHistoryInstIdsTradedOnDate { queryDate } → data: string[] 所选自然日有成交的 instId
 * 分析：POST /okx/okxHistoryNoTradeAnalysis { instId, queryDate, signalDateTime? }
 */
import dayjs from 'dayjs';
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import OrderListPanel from '../trade-record/components/OrderListPanel.vue';
import TradeKlinePanel from '../trade-record/components/TradeKlinePanel.vue';
import { type TradeOrder } from '../trade-record/mockData';
import { post } from '@/utils/http/axios';
import NoTradeAnalysisDialog from './NoTradeAnalysisDialog.vue';

interface OkxKlineItem {
  dtime: string;
  open: number | string;
  high: number | string;
  low: number | string;
  close: number | string;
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
  klineData?: OkxKlineItem[];
  lastThreePeaks?: OkxPeakItem[];
}

interface ApiEnvelope<T> {
  result?: boolean;
  msg?: string;
  data?: T;
}

/** 全量 instId 列表持久缓存（不按日筛选列表，仅加速首屏） */
const SESSION_ALL_INST_KEY = 'football_okx_hist_all_inst_ids_v1';

function readSessionAllInstIds(): string[] | null {
  try {
    const raw = sessionStorage.getItem(SESSION_ALL_INST_KEY);
    if (!raw) return null;
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return null;
    const ids = arr.map((x) => String(x).trim()).filter(Boolean);
    return ids.length ? ids : null;
  } catch {
    return null;
  }
}

function writeSessionAllInstIds(ids: string[]) {
  try {
    sessionStorage.setItem(SESSION_ALL_INST_KEY, JSON.stringify(ids));
  } catch {
    /* quota / 隐私模式 */
  }
}

function normalizeStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x).trim()).filter(Boolean);
}

function resolveQueryDate(q: unknown): string {
  const raw = typeof q === 'string' ? q : Array.isArray(q) ? String(q[0] ?? '') : '';
  const t = raw.trim();
  if (t && dayjs(t, 'YYYY-MM-DD', true).isValid()) return dayjs(t, 'YYYY-MM-DD').format('YYYY-MM-DD');
  return dayjs().format('YYYY-MM-DD');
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

function toHistoryTradeRow(instId: string, index: number, tradedOnDay: boolean): TradeOrder {
  return {
    id: makeHistoryRowId(instId),
    name: instId,
    historyInstId: instId,
    closeReasonText: '',
    pnl: null,
    timeLabel: tradedOnDay ? '所选日有成交' : '所选日无成交',
    timestamp: dayjs().valueOf() + index,
    side: 'buy',
    status: 'CLOSED',
    barIndex: 0,
    price: 0,
    historyTradedOnSelectedDate: tradedOnDay,
  };
}

/** 全量 instId：优先读 session；没有则请求 AllDistinct 并写回 session */
async function loadAllDistinctInstIds(): Promise<string[]> {
  const fromSession = readSessionAllInstIds();
  if (fromSession?.length) return fromSession;

  const res = await post<ApiEnvelope<unknown>>({
    url: '/okx/okxHistoryAllDistinctInstIds',
    data: { barType: '15m' },
  });
  if (res?.result === false) throw new Error(String(res?.msg ?? 'allDistinct failed'));
  const ids = normalizeStringArray(res?.data);
  if (!ids.length) throw new Error('empty inst list');
  writeSessionAllInstIds(ids);
  return ids;
}

/** 所选日有成交的 instId */
async function loadInstIdsTradedOnSelectedDate(): Promise<Set<string>> {
  try {
    const res = await post<ApiEnvelope<unknown>>({
      url: '/okx/okxHistoryInstIdsTradedOnDate',
      data: { queryDate: queryDate.value },
    });
    if (res?.result === false) return new Set();
    return new Set(normalizeStringArray(res?.data));
  } catch {
    return new Set();
  }
}

const route = useRoute();
const orders = ref<TradeOrder[]>([]);
const selectedId = ref<string | null>(null);
const selectedDetail = ref<OkxOrderDetail | null>(null);
const queryDate = ref(resolveQueryDate(route.query.date));
const listLoading = ref(false);
const detailLoading = ref(false);
const pageLoading = computed(() => listLoading.value || detailLoading.value);
const analysisVisible = ref(false);
/** 分析仿真截止时刻（传给后端 signalDateTime） */
const analysisSignalAt = ref('');

watch(
  () => queryDate.value,
  (d) => {
    analysisSignalAt.value = `${d} 23:45:00`;
  },
  { immediate: true },
);

const selectedInstIdForAnalysis = computed(() => {
  const id = selectedId.value;
  if (!id) return '';
  return orders.value.find((o) => o.id === id)?.historyInstId ?? parseHistoryRowId(id)?.instId ?? '';
});

async function fetchInstList() {
  listLoading.value = true;
  try {
    let instIds: string[] = [];
    try {
      instIds = await loadAllDistinctInstIds();
    } catch {
      const fallback = readSessionAllInstIds();
      if (!fallback?.length) {
        orders.value = [];
        selectedId.value = null;
        return;
      }
      instIds = fallback;
    }

    const traded = await loadInstIdsTradedOnSelectedDate();
    orders.value = instIds.map((instId, i) => toHistoryTradeRow(instId, i, traded.has(instId)));

    if (!orders.value.some((o) => o.id === selectedId.value)) {
      selectedId.value = orders.value[0]?.id ?? null;
    }
  } catch {
    orders.value = [];
    selectedId.value = null;
  } finally {
    listLoading.value = false;
  }
}

async function fetchCurveDetail(orderId: string) {
  const row = orders.value.find((o) => o.id === orderId);
  const instId = row?.historyInstId ?? parseHistoryRowId(orderId)?.instId;
  if (!instId) {
    selectedDetail.value = null;
    return;
  }
  detailLoading.value = true;
  try {
    const res = await post<ApiEnvelope<OkxOrderDetail>>({
      url: '/okx/okxHistoryCurveDetail',
      data: { instId, queryDate: queryDate.value },
    });
    selectedDetail.value = res?.result === false ? null : (res?.data ?? null);
  } catch {
    selectedDetail.value = null;
  } finally {
    detailLoading.value = false;
  }
}

watch(
  () => route.query.date,
  () => {
    queryDate.value = resolveQueryDate(route.query.date);
  },
);

watch(
  () => queryDate.value,
  () => {
    void fetchInstList();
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
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--tr-bg);
  color: var(--tr-text);
}

.token-history-page__row {
  display: flex;
  flex: 1;
  min-height: 0;
  width: 100%;
}

.token-history-page__row > :first-child {
  flex: 0 0 320px;
  max-width: 380px;
}

.token-history-page__row > :last-child {
  flex: 1;
  min-width: 0;
}
</style>
