<template>
  <aside ref="orderPanelRoot" class="order-panel" :class="{ 'order-panel--history': variant === 'history' }">
    <header class="order-panel__head">
      <div class="order-panel__head-main">
        <div class="order-panel__title-row">
          <span class="order-panel__title">{{ listTitle }}</span>
          <el-date-picker
            v-if="!hideDatePicker"
            ref="datePickerRef"
            v-model="localQueryDate"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            :clearable="false"
            :teleported="true"
            class="order-panel__date"
            @change="handleDateChange"
          />
          <span v-if="variant === 'history'" class="order-panel__count-badge">{{ tokenCountLine }}</span>
        </div>
        <span v-if="variant !== 'history'" class="order-panel__sub">{{ sidebarCountLine }}</span>
      </div>
      <div v-if="variant === 'default'" class="order-panel__filters">
        <select v-model="sideFilter" class="order-panel__filter">
          <option value="ALL">全部方向</option>
          <option value="buy">做多</option>
          <option value="sell">做空</option>
        </select>
        <select v-model="closeReasonFilter" class="order-panel__filter">
          <option value="ALL">全部平仓原因</option>
          <option v-for="reason in closeReasonOptions" :key="reason" :value="reason">
            {{ reason }}
          </option>
        </select>
      </div>
      <div v-else-if="variant === 'history'" class="order-panel__filters order-panel__filters--history">
        <el-input
          v-model="historyKeyword"
          clearable
          size="small"
          placeholder="搜索合约，如 BTC"
          class="order-panel__history-search"
        />
      </div>
    </header>
    <ul class="order-list" role="list">
      <li
        v-for="item in filteredOrders"
        :key="item.id"
        class="order-item"
        :class="{
          'is-active': item.id === modelValue,
          'order-item--history': variant === 'history',
        }"
        role="button"
        tabindex="0"
        @click="handleSelect(item.id)"
        @keydown.enter="handleSelect(item.id)"
      >
        <template v-if="variant === 'history'">
          <div class="order-item__hist-main">
            <span class="order-item__hist-symbol">{{ historySymbol(item) }}</span>
            <span class="order-item__hist-inst">{{ item.name }}</span>
          </div>
          <div v-if="item.historyDataStartTime || item.timeLabel" class="order-item__hist-meta">
            <span class="order-item__hist-meta-label">数据起</span>
            <span class="order-item__hist-meta-time">{{
              formatHistoryStart(item.historyDataStartTime || item.timeLabel)
            }}</span>
          </div>
        </template>
        <template v-else>
          <div class="order-item__name-row">
            <span class="order-item__name">{{ item.name }}</span>
          </div>
          <div class="order-item__reason-row">
            <span class="order-item__reason">{{ item.closeReasonText || item.status || '-' }}</span>
            <span
              v-if="item.pnl !== null && item.pnl !== undefined"
              class="order-item__pnl"
              :class="{ 'is-profit': item.pnl >= 0, 'is-loss': item.pnl < 0 }"
            >
              {{ item.pnl >= 0 ? '+' : '' }}{{ Number(item.pnl).toFixed(2) }}
            </span>
          </div>
          <div class="order-item__meta">
            <span class="order-item__time">{{ item.timeLabel }}</span>
            <span class="order-item__tag" :data-side="item.side">
              {{ item.side === 'buy' ? '做多' : '做空' }}
            </span>
          </div>
        </template>
      </li>
    </ul>
  </aside>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { TradeOrder } from '../mockData';

const props = withDefaults(
  defineProps<{
    orders: TradeOrder[];
    modelValue: string | null;
    queryDate: string;
    /** default：成交订单；history：合约列表 + 与交易记录一致的方向/原因筛选与成交展示 */
    variant?: 'default' | 'history';
    /** 为 true 时隐藏左侧日期选择（由父组件固定 queryDate，如历史曲线页用「今日」） */
    hideDatePicker?: boolean;
    /**
     * 仅 history：所选自然日是否存在任意模拟平仓（头部最右侧绿/红点）；未定义时不显示该点
     */
    historyDayHasTrade?: boolean;
  }>(),
  { variant: 'default', hideDatePicker: false },
);

const listTitle = computed(() => (props.variant === 'history' ? '合约列表' : '成交订单'));

const historyKeyword = ref('');

function historyFiltersActive(): boolean {
  return historyKeyword.value.trim().length > 0;
}

/** BTC-USDT-SWAP → BTC */
function historySymbol(item: TradeOrder): string {
  const raw = (item.historyInstId || item.name || '').trim();
  if (!raw) return '-';
  const i = raw.indexOf('-');
  return i > 0 ? raw.slice(0, i) : raw;
}

function formatHistoryStart(v?: string): string {
  const t = (v ?? '').trim();
  if (!t) return '-';
  // 展示到分钟即可，列表更干净
  return t.length >= 16 ? t.slice(0, 16) : t;
}

/** 与交易记录副标题同一结构：数量 + 单位（此处为合约/代币个数） */
const tokenCountLine = computed(() => {
  const total = props.orders.length;
  const shown = filteredOrders.value.length;
  if (props.variant !== 'history' || (!historyFiltersActive() && shown === total)) {
    return `${shown}`;
  }
  return `${shown}/${total}`;
});

const sidebarCountLine = computed(() => `${filteredOrders.value.length} 笔`);

const emit = defineEmits<{
  'update:modelValue': [id: string | null];
  'update:queryDate': [date: string];
}>();

const sideFilter = ref<'ALL' | 'buy' | 'sell'>('ALL');
const closeReasonFilter = ref<string>('ALL');
const orderPanelRoot = ref<HTMLElement | null>(null);
const datePickerRef = ref<{ handleClose?: () => void } | null>(null);
const localQueryDate = ref(props.queryDate);

/** 去掉日期输入焦点，避免 v-loading 结束后浏览器把焦点还回输入框导致面板再次弹出 */
function blurDatePickerInput() {
  nextTick(() => {
    const root = orderPanelRoot.value;
    if (!root) return;
    const inner =
      (root.querySelector('.order-panel__date .el-input__inner') as HTMLInputElement | null) ??
      (root.querySelector('.order-panel__date input') as HTMLInputElement | null);
    inner?.blur();
    const ae = document.activeElement as HTMLElement | undefined;
    if (ae && root.contains(ae)) ae.blur();
  });
}

const closeReasonOptions = computed(() => {
  const set = new Set<string>();
  for (const item of props.orders) {
    if (props.variant === 'history' && !item.historyHasPaperTradeOnDate) continue;
    if (props.variant === 'default' && (item.status ?? '').toUpperCase() !== 'CLOSED') continue;
    const text = (item.closeReasonText ?? '').trim();
    if (!text) continue;
    set.add(text);
  }
  return Array.from(set);
});

const filteredOrders = computed(() => {
  if (props.variant === 'history') {
    const kw = historyKeyword.value.trim().toLowerCase();
    return props.orders.filter((item) => {
      if (!kw) return true;
      const name = (item.name ?? item.historyInstId ?? '').toLowerCase();
      return name.includes(kw);
    });
  }
  return props.orders.filter((item) => {
    const sideMatched = sideFilter.value === 'ALL' || item.side === sideFilter.value;
    if (!sideMatched) return false;
    if (closeReasonFilter.value === 'ALL') return true;
    return (item.closeReasonText ?? '').trim() === closeReasonFilter.value;
  });
});

watch(
  () => [filteredOrders.value, props.modelValue] as const,
  ([list, currentId]) => {
    if (!list.length) {
      if (currentId !== null) emit('update:modelValue', null);
      return;
    }
    const exists = list.some((item) => item.id === currentId);
    if (!exists) {
      emit('update:modelValue', list[0].id);
    }
  },
  { immediate: true },
);

watch(
  () => props.queryDate,
  (val) => {
    if (val && val !== localQueryDate.value) {
      localQueryDate.value = val;
    }
    if (props.variant === 'history') {
      historyKeyword.value = '';
      sideFilter.value = 'ALL';
      closeReasonFilter.value = 'ALL';
    }
  },
);

watch(
  () => props.orders,
  () => {
    blurDatePickerInput();
    requestAnimationFrame(() => blurDatePickerInput());
  },
  { flush: 'post' },
);

function handleSelect(id: string) {
  emit('update:modelValue', id);
}

function handleDateChange(date: string | null) {
  if (!date) return;
  localQueryDate.value = date;
  datePickerRef.value?.handleClose?.();
  emit('update:queryDate', date);
  blurDatePickerInput();
  requestAnimationFrame(() => blurDatePickerInput());
}
</script>

<style scoped lang="less">
.order-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  min-height: 0;
  position: relative;
  isolation: isolate;
  border-right: none;
  border-radius: 22px;
  border: 1px solid rgba(255, 255, 255, 0.72);
  box-shadow: 0 10px 28px rgba(90, 58, 36, 0.08);
  background: transparent;
  overflow: hidden;
}

.order-panel::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  border-radius: inherit;
  background: var(--lp-glass, rgba(255, 250, 245, 0.58));
  backdrop-filter: blur(18px) saturate(1.15);
  -webkit-backdrop-filter: blur(18px) saturate(1.15);
}

.order-panel > * {
  position: relative;
  z-index: 1;
}

.order-panel__head {
  flex-shrink: 0;
  display: grid;
  gap: 10px;
  padding: 16px 18px 12px;
  border-bottom: 1px solid rgba(224, 200, 176, 0.35);
  background: transparent;
}

.order-panel__filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.order-panel__filters--history {
  grid-template-columns: 1fr;
}

.order-panel__history-search,
.order-panel__history-trade-filter {
  width: 100%;
}

.order-panel__count-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #2a8f7c;
  background: rgba(58, 175, 154, 0.16);
  letter-spacing: 0.02em;
}

/* —— 历史曲线：合约列表专属样式 —— */
.order-panel--history {
  background: transparent;

  .order-panel__head {
    gap: 12px;
    padding: 14px 14px 12px;
    border-bottom-color: rgba(224, 200, 176, 0.35);
    background: transparent;
  }

  .order-panel__title {
    font-size: 16px;
    font-weight: 700;
    letter-spacing: 0.04em;
  }

  .order-panel__title-row {
    justify-content: space-between;
    width: 100%;
  }

  .order-list {
    padding: 8px 10px 14px;
    background: transparent;
  }

  .order-item--history {
    position: relative;
    margin-bottom: 4px;
    padding: 10px 12px 10px 14px;
    border-radius: 12px;
    border: 1px solid rgba(255, 255, 255, 0.55);
    background: rgba(255, 255, 255, 0.42);
    box-shadow: none;
    overflow: hidden;

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 10px;
      bottom: 10px;
      width: 3px;
      border-radius: 0 3px 3px 0;
      background: transparent;
      transition: background 0.18s ease;
    }

    &:hover {
      background: rgba(255, 255, 255, 0.7);
      border-color: rgba(58, 175, 154, 0.28);
      box-shadow: 0 1px 2px rgba(90, 58, 36, 0.06);
    }

    &.is-active {
      background: rgba(58, 175, 154, 0.14);
      border-color: rgba(58, 175, 154, 0.45);
      box-shadow: 0 0 0 1px rgba(58, 175, 154, 0.1);

      &::before {
        background: #3AAF9A;
      }

      .order-item__hist-symbol {
        color: #2a8f7c;
      }
    }
  }

  .order-item__hist-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .order-item__hist-symbol {
    font-size: 14px;
    font-weight: 700;
    color: var(--tr-text);
    letter-spacing: 0.03em;
    line-height: 1.3;
  }

  .order-item__hist-inst {
    font-size: 11px;
    color: #8b95a5;
    line-height: 1.35;
    word-break: break-all;
  }

  .order-item__hist-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 6px;
  }

  .order-item__hist-meta-label {
    flex-shrink: 0;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.04em;
    color: #8a7c72;
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.55);
  }

  .order-item__hist-meta-time {
    font-size: 11px;
    color: #707a8a;
    font-variant-numeric: tabular-nums;
  }

  :deep(.order-panel__history-search .el-input__wrapper) {
    border-radius: 10px;
    box-shadow: 0 0 0 1px rgba(224, 200, 176, 0.45) inset;
    background: rgba(255, 255, 255, 0.28);
    backdrop-filter: blur(14px) saturate(1.2);
    -webkit-backdrop-filter: blur(14px) saturate(1.2);
    min-height: 34px;
    transition:
      box-shadow 0.18s ease,
      background 0.18s ease;

    &:hover {
      box-shadow: 0 0 0 1px rgba(196, 168, 144, 0.7) inset;
    }

    &.is-focus {
      box-shadow: 0 0 0 1px rgba(58, 175, 154, 0.55) inset, 0 0 0 3px rgba(58, 175, 154, 0.12);
    }
  }
}

.order-panel__head-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  width: 100%;
}

.order-panel__title-row {
  display: flex;
  align-items: center;
  min-height: 30px;
  flex: 1;
  min-width: 0;
  gap: 8px;
}

.order-panel__title {
  font-size: 15px;
  font-weight: 600;
  color: var(--tr-text);
  letter-spacing: 0.02em;
  white-space: nowrap;
  flex-shrink: 0;
}

.order-panel__date {
  height: 30px;
  width: 140px;
  min-width: 140px;
  border: 1px solid rgba(224, 200, 176, 0.5);
  border-radius: 10px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 700;
  color: var(--tr-text);
  background: rgba(255, 255, 255, 0.28);
    backdrop-filter: blur(14px) saturate(1.2);
    -webkit-backdrop-filter: blur(14px) saturate(1.2);
  font-variant-numeric: tabular-nums;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    background-color 0.2s ease;
  flex-shrink: 0;

  &:hover {
    border-color: #b9c2d0;
    background: rgba(255, 255, 255, 0.42);
  }

  &:focus {
    outline: none;
    border-color: rgba(58, 175, 154, 0.55);
    box-shadow: 0 0 0 3px rgba(58, 175, 154, 0.14);
    background: rgba(255, 255, 255, 0.5);
  }
}

:deep(.order-panel__date.el-date-editor) {
  width: 140px !important;
  min-width: 140px !important;
}

:deep(.order-panel__date .el-input__wrapper) {
  box-shadow: none;
  border: 1px solid rgba(224, 200, 176, 0.5);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.28);
    backdrop-filter: blur(14px) saturate(1.2);
    -webkit-backdrop-filter: blur(14px) saturate(1.2);
  min-height: 30px;
  padding-right: 8px;
}

:deep(.order-panel__date .el-input__inner) {
  font-size: 12px;
  font-weight: 700;
  color: var(--tr-text);
  text-align: center;
  text-align-last: center;
  letter-spacing: 0.01em;
}

:deep(.order-panel__date .el-input__suffix) {
  right: 6px;
}

/** 隐藏日期选择器时仍展示当前查询日，避免历史曲线左侧「日期/时间」整块消失 */
.order-panel__date-readonly {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 30px;
  min-width: 100px;
  padding: 0 10px;
  border: 1px solid rgba(224, 200, 176, 0.5);
  border-radius: 10px;
  font-size: 12px;
  font-weight: 700;
  color: var(--tr-text);
  background: rgba(255, 255, 255, 0.28);
    backdrop-filter: blur(14px) saturate(1.2);
    -webkit-backdrop-filter: blur(14px) saturate(1.2);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.order-panel__sub {
  font-size: 12px;
  color: var(--tr-muted);
  white-space: nowrap;
  flex-shrink: 0;
}

.order-panel__filter {
  width: 100%;
  height: 30px;
  border: 1px solid rgba(224, 200, 176, 0.5);
  border-radius: 10px;
  font-size: 12px;
  color: var(--tr-text);
  background: rgba(255, 255, 255, 0.28);
    backdrop-filter: blur(14px) saturate(1.2);
    -webkit-backdrop-filter: blur(14px) saturate(1.2);
  padding: 0 30px 0 8px;
  outline: none;
  appearance: none;
  -webkit-appearance: none;
  -moz-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath fill='%23707a8a' d='M1 1l4 4 4-4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  background-size: 10px 6px;
  text-align: center;
  text-align-last: center;
}

.order-list {
  flex: 1;
  margin: 0;
  padding: 10px 8px 16px;
  overflow-y: auto;
  list-style: none;
  background: transparent;
}

.order-item {
  margin-bottom: 6px;
  padding: 12px 14px;
  border-radius: 12px;
  cursor: pointer;
  border: 1px solid rgba(255, 255, 255, 0.55);
  background: rgba(255, 255, 255, 0.42);
  box-shadow: none;
  transition:
    background 0.18s ease,
    border-color 0.18s ease,
    transform 0.12s ease,
    box-shadow 0.18s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.7);
    border-color: rgba(58, 175, 154, 0.28);
  }

  &.is-active {
    background: rgba(58, 175, 154, 0.14);
    border-color: rgba(58, 175, 154, 0.5);
    box-shadow: 0 0 0 1px rgba(58, 175, 154, 0.12);
  }

  &:active {
    transform: scale(0.99);
  }
}

.order-item__name-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}

.order-item__name {
  font-size: 13px;
  color: var(--tr-text);
  line-height: 1.45;
  min-width: 0;
  word-break: break-all;
}

.order-item__trade-dot {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  box-sizing: border-box;
}

.order-item__trade-dot--yes {
  background: var(--okx-rise, #0ecb81);
  box-shadow: 0 0 0 2px rgba(14, 203, 129, 0.28);
}

.order-item__trade-dot--no {
  background: var(--okx-fall, #f5465c);
  box-shadow: 0 0 0 2px rgba(245, 70, 92, 0.22);
}

.order-panel__day-trade-dot {
  flex-shrink: 0;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  cursor: default;
}

.order-panel__day-trade-dot--yes {
  background: var(--okx-rise, #0ecb81);
  box-shadow: 0 0 0 2px rgba(14, 203, 129, 0.3);
}

.order-panel__day-trade-dot--no {
  background: var(--okx-fall, #f5465c);
  box-shadow: 0 0 0 2px rgba(245, 70, 92, 0.24);
}

.order-item__reason {
  font-size: 12px;
  color: var(--tr-muted);
  line-height: 1.4;
}

.order-item__reason-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.order-item__pnl {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.order-item__pnl.is-profit {
  color: var(--okx-rise);
}

.order-item__pnl.is-loss {
  color: var(--okx-fall);
}

.order-item__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.order-item__meta--history {
  margin-top: 6px;
}

.order-item__time {
  font-size: 12px;
  color: var(--tr-muted);
  font-variant-numeric: tabular-nums;
}

.order-item__tag {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 4px;
  letter-spacing: 0.06em;

  &[data-side='buy'] {
    color: var(--okx-rise);
    background: rgba(14, 203, 129, 0.12);
  }

  &[data-side='sell'] {
    color: var(--okx-fall);
    background: rgba(245, 70, 92, 0.1);
  }
}
</style>
