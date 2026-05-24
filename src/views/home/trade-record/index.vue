<template>
  <div
    v-loading="pageLoading"
    class="trade-record-page"
    element-loading-text="数据加载中..."
    element-loading-background="rgba(255,255,255,0.72)"
  >
    <!-- 详情只由下方 watch(selectedId) 拉取，避免与 @select 重复请求 -->
    <OrderListPanel v-model="selectedId" v-model:query-date="queryDate" :orders="orders" />
    <TradeKlinePanel
      :orders="orders"
      :selected-order-id="selectedId"
      :detail="selectedDetail"
      show-volume-price-ratio-chart
      show-analysis-button
      @analyze="openAnalysis"
    />
    <NoTradeAnalysisDialog
      v-model="analysisVisible"
      :inst-id="selectedInstIdForAnalysis"
      :query-date="analysisQueryDate"
    />
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs';
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import OrderListPanel from './components/OrderListPanel.vue';
import TradeKlinePanel from './components/TradeKlinePanel.vue';
import { type TradeOrder } from './mockData';
import {
  buildCloseTimeBetween,
  toTradeOrder,
  type OkxPaperOrderItem,
} from './paperOrderUtils';
import { post } from '@/utils/http/axios';
import NoTradeAnalysisDialog from '../token-history/NoTradeAnalysisDialog.vue';

interface OkxPaperOrderResponse {
  result?: boolean;
  data?: OkxPaperOrderItem[];
}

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
  klineData?: OkxKlineItem[];
  lastThreePeaks?: OkxPeakItem[];
}

interface OkxOrderDetailResponse {
  result?: boolean;
  data?: OkxOrderDetail;
}

function resolveQueryDate(q: unknown): string {
  const raw = typeof q === 'string' ? q : Array.isArray(q) ? String(q[0] ?? '') : '';
  const t = raw.trim();
  if (t && dayjs(t, 'YYYY-MM-DD', true).isValid()) return dayjs(t, 'YYYY-MM-DD').format('YYYY-MM-DD');
  return dayjs().format('YYYY-MM-DD');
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

function formatSignalDateTime(raw: string | null | undefined): string {
  if (!raw) return '';
  const d = dayjs(raw);
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : '';
}

const selectedInstIdForAnalysis = computed(() => {
  const row = orders.value.find((o) => o.id === selectedId.value);
  return (row?.instId ?? '').trim();
});

const analysisSignalDateTime = computed(() => {
  const fromDetail = formatSignalDateTime(selectedDetail.value?.openTime);
  if (fromDetail) return fromDetail;
  const row = orders.value.find((o) => o.id === selectedId.value);
  return formatSignalDateTime(row?.openTime);
});

/** 仿真分析用自然日：优先按开仓日，与 signalDateTime 一致 */
const analysisQueryDate = computed(() => {
  const t = analysisSignalDateTime.value;
  if (t) {
    const d = dayjs(t, 'YYYY-MM-DD HH:mm:ss', true);
    if (d.isValid()) return d.format('YYYY-MM-DD');
  }
  return queryDate.value;
});

function openAnalysis() {
  if (!selectedInstIdForAnalysis.value) return;
  analysisVisible.value = true;
}

async function fetchOrderList() {
  listLoading.value = true;
  try {
    const closeTimeBetween = buildCloseTimeBetween(queryDate.value);
    const res = await post<OkxPaperOrderResponse>({
      url: '/okx/okxPaperOrdersWeek',
      data: {
        queryDate: queryDate.value,
        closeTimeBetween,
      },
    });
    const list = Array.isArray(res?.data) ? res.data : [];
    orders.value = list.map(toTradeOrder).sort((a, b) => b.timestamp - a.timestamp);
    selectedId.value = orders.value[0]?.id ?? null;
  } catch {
    orders.value = [];
    selectedId.value = null;
  } finally {
    listLoading.value = false;
  }
}

async function fetchOrderDetail(orderId: string) {
  // 右侧图表详情接口：返回 klineData + lastThreePeaks + openTime/closeTime
  detailLoading.value = true;
  try {
    const res = await post<OkxOrderDetailResponse>({
      url: '/okx/okxPaperOrderDetail',
      data: { id: orderId },
    });
    selectedDetail.value = res?.data ?? null;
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
    void fetchOrderList();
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
    void fetchOrderDetail(id);
  },
  { immediate: true },
);
</script>

<style scoped lang="less">
.trade-record-page {
  /* 白底 + OKX 常用二级色（与 App/Web 图表「绿涨红跌」一致） */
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

.trade-record-page > :first-child {
  flex: 0 0 320px;
  max-width: 380px;
}

.trade-record-page > :last-child {
  flex: 1;
  min-width: 0;
}
</style>
