<template>
  <div
    v-loading="pageLoading"
    class="trade-record-page"
    element-loading-text="数据加载中..."
    element-loading-background="rgba(255,255,255,0.72)"
  >
    <!-- 详情只由下方 watch(selectedId) 拉取，避免与 @select 重复请求 -->
    <OrderListPanel v-model="selectedId" v-model:query-date="queryDate" :orders="orders" />
    <TradeKlinePanel :orders="orders" :selected-order-id="selectedId" :detail="selectedDetail" />
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs';
import { computed, onMounted, ref, watch } from 'vue';
import OrderListPanel from './components/OrderListPanel.vue';
import TradeKlinePanel from './components/TradeKlinePanel.vue';
import { type TradeOrder } from './mockData';
import { post } from '@/utils/http/axios';

interface OkxPaperOrderItem {
  id?: string | number;
  idStr?: string;
  instId?: string;
  side?: string;
  status?: string;
  type?: string;
  closeReason?: string | null;
  openTime?: string;
  closeTime?: string | null;
  openPrice?: number | string | null;
  pnl?: number | string | null;
}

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

const orders = ref<TradeOrder[]>([]);
const selectedId = ref<string | null>(null);
const selectedDetail = ref<OkxOrderDetail | null>(null);
const queryDate = ref(dayjs().format('YYYY-MM-DD'));
const listLoading = ref(false);
const detailLoading = ref(false);
const pageLoading = computed(() => listLoading.value || detailLoading.value);

function normalizeSide(side?: string): TradeOrder['side'] {
  const v = (side ?? '').toUpperCase();
  if (v === 'LONG' || v === 'BUY') return 'buy';
  return 'sell';
}

function resolveStatusText(item: OkxPaperOrderItem): string {
  const status = (item.status ?? '').toUpperCase();
  if (status !== 'CLOSED') return status || '-';

  const reason = (item.closeReason ?? '').toUpperCase();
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
  return reasonMap[reason] ?? (item.closeReason || '已平仓');
}

function toTradeOrder(item: OkxPaperOrderItem, index: number): TradeOrder {
  const id = String(item.idStr ?? item.id ?? index);
  const openTime = item.openTime ?? '';
  const closeTime = item.closeTime ?? '';
  const displayTime = closeTime || openTime;
  const timestamp = dayjs(displayTime).isValid() ? dayjs(displayTime).valueOf() : Date.now() + index;
  const parsedOpenPrice = Number(item.openPrice);
  const price = Number.isFinite(parsedOpenPrice) ? parsedOpenPrice : 0;
  const parsedPnl = Number(item.pnl);
  const pnl = Number.isFinite(parsedPnl) ? parsedPnl : null;

  return {
    id,
    name: `${item.instId ?? '未知标的'} · ${item.type ?? '未知类型'}`,
    closeReasonText: resolveStatusText(item),
    pnl,
    timeLabel: displayTime || dayjs(timestamp).format('YYYY-MM-DD HH:mm:ss'),
    timestamp,
    side: normalizeSide(item.side),
    status: (item.status ?? '').toUpperCase(),
    barIndex: 0,
    price,
  };
}

async function fetchOrderList() {
  listLoading.value = true;
  try {
    const res = await post<OkxPaperOrderResponse>({
      url: '/okx/okxPaperOrdersWeek',
      data: { queryDate: queryDate.value },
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

onMounted(() => {
  void fetchOrderList();
});

watch(
  () => queryDate.value,
  () => {
    void fetchOrderList();
  },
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
