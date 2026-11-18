<template>
  <div class="trade-record-page lp-glass-page">
    <!-- 详情只由下方 watch(selectedId) 拉取，避免与 @select 重复请求 -->
    <OrderListPanel
      v-model="selectedId"
      v-model:query-date="queryDate"
      v-loading="listLoading"
      :orders="orders"
      element-loading-text="加载订单列表…"
      element-loading-background="rgba(255, 250, 245, 0.55)"
    />
    <div
      class="trade-record-page__chart"
      v-loading="detailLoading"
      element-loading-text="绘制 K 线…"
      element-loading-background="rgba(255, 250, 245, 0.55)"
    >
      <TradeKlinePanel
        v-model:bar-type="barType"
        v-model:selected-chart-time="chartSelectedTime"
        :orders="orders"
        :selected-order-id="selectedId"
        :detail="selectedDetail"
        show-bar-type-switcher
        show-volume-price-ratio-chart
        show-large-peak-line
        show-analysis-button
        @analyze="openAnalysis"
      />
    </div>
    <NoTradeAnalysisDialog
      v-model="analysisVisible"
      :inst-id="selectedInstIdForAnalysis"
      :query-date="analysisQueryDate"
      :default-signal-date-time="analysisSignalDateTime"
    />
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs';
import { computed, nextTick, ref, watch } from 'vue';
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
  barType?: string | null;
  signalBarCount?: number | string | null;
  klineData?: OkxKlineItem[];
  lastThreePeaks?: OkxPeakItem[];
}

interface OkxOrderDetailResponse {
  result?: boolean;
  data?: OkxOrderDetail;
}

type ChartBarType = '1d' | '1h' | '15m' | '5m';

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

const route = useRoute();
const orders = ref<TradeOrder[]>([]);
const selectedId = ref<string | null>(null);
const selectedDetail = ref<OkxOrderDetail | null>(null);
const barType = ref<ChartBarType>('15m');
const chartSelectedTime = ref<string | null>(null);
const queryDate = ref(resolveQueryDate(route.query.date));
const listLoading = ref(false);
const detailLoading = ref(false);
const analysisVisible = ref(false);

function pickSelectedId(list: TradeOrder[]): string | null {
  const orderId = resolveQueryString(route.query.orderId);
  if (orderId) {
    const hit = list.find((o) => o.id === orderId);
    if (hit) return hit.id;
  }
  const instId = resolveQueryString(route.query.instId);
  if (instId) {
    const hit = list.find((o) => (o.instId ?? '').trim() === instId);
    if (hit) return hit.id;
  }
  return list[0]?.id ?? null;
}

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
  const fromChart = formatSignalDateTime(chartSelectedTime.value);
  if (fromChart) return fromChart;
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
    let mapped = list.map(toTradeOrder).sort((a, b) => b.timestamp - a.timestamp);
    mapped = await ensurePinnedOrderInList(mapped);
    orders.value = mapped;
    selectedId.value = pickSelectedId(orders.value);
  } catch {
    orders.value = [];
    selectedId.value = null;
  } finally {
    listLoading.value = false;
  }
}

/**
 * URL 带 orderId 时（如从持仓跳转的 OPEN 单），当日 CLOSED 列表可能没有该单；
 * 用详情接口补一条到列表顶部，便于选中并画 K 线。
 */
async function ensurePinnedOrderInList(list: TradeOrder[]): Promise<TradeOrder[]> {
  const orderId = resolveQueryString(route.query.orderId);
  if (!orderId || list.some((o) => o.id === orderId)) return list;
  try {
    const res = await post<OkxOrderDetailResponse>({
      url: '/okx/okxPaperOrderDetail',
      data: { id: orderId, barType: barType.value },
    });
    const data = res?.data as (OkxOrderDetail & Record<string, unknown>) | null | undefined;
    if (!data) return list;
    const item: OkxPaperOrderItem = {
      id: data.id ?? orderId,
      idStr: data.idStr,
      instId: String(data.instId ?? resolveQueryString(route.query.instId) ?? '').trim() || undefined,
      side: data.side != null ? String(data.side) : undefined,
      status: data.status != null ? String(data.status) : 'OPEN',
      type: data.type != null ? String(data.type) : 'MULTITF',
      openTime: data.openTime ?? undefined,
      closeTime: data.closeTime ?? undefined,
      openPrice: data.openPrice,
      pnl: data.pnl as number | string | null | undefined,
      closeReason: data.closeReason != null ? String(data.closeReason) : null,
    };
    return [toTradeOrder(item, 0), ...list];
  } catch {
    const instId = resolveQueryString(route.query.instId);
    const stub: TradeOrder = {
      id: orderId,
      name: `${instId || '未知标的'} · OPEN`,
      instId: instId || undefined,
      closeReasonText: 'OPEN',
      timeLabel: queryDate.value,
      timestamp: Date.now(),
      side: 'buy',
      status: 'OPEN',
      barIndex: 0,
      price: 0,
      openTime: `${queryDate.value} 00:00:00`,
    };
    return [stub, ...list];
  }
}

async function fetchOrderDetail(orderId: string, type: ChartBarType) {
  // 右侧图表详情接口：返回 klineData + lastThreePeaks + openTime/closeTime
  detailLoading.value = true;
  try {
    const res = await post<OkxOrderDetailResponse>({
      url: '/okx/okxPaperOrderDetail',
      data: { id: orderId, barType: type },
    });
    selectedDetail.value = res?.data ?? null;
  } catch {
    selectedDetail.value = null;
  } finally {
    // 等 Vue 提交 + 图表 rAF 绘制后再关 loading，避免接口已返回仍长时间白屏
    await nextTick();
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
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
  [() => selectedId.value, () => barType.value],
  ([id]) => {
    chartSelectedTime.value = null;
    if (!id) {
      selectedDetail.value = null;
      return;
    }
    void fetchOrderDetail(id, barType.value);
  },
  { immediate: true },
);
</script>

<style scoped lang="less">
.trade-record-page {
  --tr-bg: transparent;
  --tr-surface: rgba(255, 255, 255, 0.46);
  --tr-border: rgba(224, 200, 176, 0.4);
  --tr-text: #3c322b;
  --tr-muted: #8a7c72;
  --okx-rise: #3d8b7a;
  --okx-fall: #d4746a;
  --okx-path: #576178;

  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--tr-bg);
  color: var(--tr-text);
  gap: 12px;
}

.trade-record-page > :first-child {
  flex: 0 0 320px;
  max-width: 380px;
  min-width: 0;
  min-height: 0;
}

.trade-record-page__chart {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;

  :deep(.kline-panel) {
    flex: 1;
    min-height: 0;
    height: 100%;
  }
}
</style>
