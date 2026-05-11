<template>
  <div
    v-loading="pageLoading"
    class="token-history-page"
    element-loading-text="数据加载中..."
    element-loading-background="rgba(255,255,255,0.72)"
  >
    <OrderListPanel
      v-model="selectedId"
      v-model:query-date="queryDate"
      variant="history"
      :orders="orders"
    />
    <TradeKlinePanel
      chart-title="代币历史走势"
      hide-open-close-markers
      :orders="orders"
      :selected-order-id="selectedId"
      :detail="selectedDetail"
    />
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs';
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import OrderListPanel from '../trade-record/components/OrderListPanel.vue';
import TradeKlinePanel from '../trade-record/components/TradeKlinePanel.vue';
import { type TradeOrder } from '../trade-record/mockData';
import { post } from '@/utils/http/axios';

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


/** 按自然日缓存 okx_history DISTINCT 的 instId 列表（与后端一致） */
const DAY_INST_CACHE_MAX = 40;
const instIdsByDayCache = new Map<string, string[]>();

function resolveQueryDate(q: unknown): string {
  const raw = typeof q === 'string' ? q : Array.isArray(q) ? String(q[0] ?? '') : '';
  const t = raw.trim();
  if (t && dayjs(t, 'YYYY-MM-DD', true).isValid()) return dayjs(t, 'YYYY-MM-DD').format('YYYY-MM-DD');
  return dayjs().format('YYYY-MM-DD');
}

function rememberInstIdList(dateKey: string, ids: string[]) {
  instIdsByDayCache.set(dateKey, ids);
  while (instIdsByDayCache.size > DAY_INST_CACHE_MAX) {
    const oldest = instIdsByDayCache.keys().next().value;
    if (oldest === undefined) break;
    instIdsByDayCache.delete(oldest);
  }
}

/** id 与 instId 均不含竖线时可逆解析；instId 本身可含 '-' */
function makeHistoryRowId(dateKey: string, instId: string): string {
  return `hist|${dateKey}|${instId}`;
}

function parseHistoryRowId(id: string): { dateKey: string; instId: string } | null {
  const prefix = 'hist|';
  if (!id.startsWith(prefix)) return null;
  const rest = id.slice(prefix.length);
  const i = rest.indexOf('|');
  if (i <= 0) return null;
  return { dateKey: rest.slice(0, i), instId: rest.slice(i + 1) };
}

function toHistoryTradeRow(instId: string, dateKey: string, index: number): TradeOrder {
  return {
    id: makeHistoryRowId(dateKey, instId),
    name: instId,
    historyInstId: instId,
    closeReasonText: '',
    pnl: null,
    timeLabel: `${dateKey} · 本地 K 线`,
    timestamp: dayjs(dateKey).valueOf() + index,
    side: 'buy',
    status: 'CLOSED',
    barIndex: 0,
    price: 0,
  };
}

const route = useRoute();
const orders = ref<TradeOrder[]>([]);
const selectedId = ref<string | null>(null);
const selectedDetail = ref<OkxOrderDetail | null>(null);
const queryDate = ref(resolveQueryDate(route.query.date));
const listLoading = ref(false);
const detailLoading = ref(false);
const pageLoading = computed(() => listLoading.value || detailLoading.value);

async function fetchInstList() {
  const dateKey = queryDate.value;
  const cached = instIdsByDayCache.get(dateKey);
  if (cached) {
    orders.value = cached.map((instId, i) => toHistoryTradeRow(instId, dateKey, i));
    if (!orders.value.some((o) => o.id === selectedId.value)) {
      selectedId.value = orders.value[0]?.id ?? null;
    }
    return;
  }

  listLoading.value = true;
  try {
    const res = await post<ApiEnvelope<string[]>>({
      url: '/okx/okxHistoryDistinctInstIds',
      data: { queryDate: dateKey, barType: '15m' },
    });
    const ids =
      res?.result !== false && Array.isArray(res?.data)
        ? res.data.filter((x) => typeof x === 'string' && x.trim())
        : [];
    rememberInstIdList(dateKey, ids);
    orders.value = ids.map((instId, i) => toHistoryTradeRow(instId.trim(), dateKey, i));
    selectedId.value = orders.value[0]?.id ?? null;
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
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--tr-bg);
  color: var(--tr-text);
}

.token-history-page > :first-child {
  flex: 0 0 320px;
  max-width: 380px;
}

.token-history-page > :last-child {
  flex: 1;
  min-width: 0;
}
</style>
