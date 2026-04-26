<template>
  <aside class="order-panel">
    <header class="order-panel__head">
      <div class="order-panel__head-main">
        <div class="order-panel__title-row">
          <span class="order-panel__title">成交订单</span>
          <el-date-picker
            ref="datePickerRef"
            v-model="localQueryDate"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            :clearable="false"
            class="order-panel__date"
            @change="handleDateChange"
          />
        </div>
        <span class="order-panel__sub">{{ filteredOrders.length }} 笔</span>
      </div>
      <div class="order-panel__filters">
        <select v-model="statusFilter" class="order-panel__filter">
          <option value="ALL">全部状态</option>
          <option value="OPEN">OPEN</option>
          <option value="CLOSED">CLOSED</option>
        </select>
        <select v-model="closeReasonFilter" class="order-panel__filter">
          <option value="ALL">全部平仓原因</option>
          <option v-for="reason in closeReasonOptions" :key="reason" :value="reason">
            {{ reason }}
          </option>
        </select>
      </div>
    </header>
    <ul class="order-list" role="list">
      <li
        v-for="item in filteredOrders"
        :key="item.id"
        class="order-item"
        :class="{ 'is-active': item.id === modelValue }"
        role="button"
        tabindex="0"
        @click="handleSelect(item.id)"
        @keydown.enter="handleSelect(item.id)"
      >
        <div class="order-item__name">{{ item.name }}</div>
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
            {{ item.side === 'buy' ? '买' : '卖' }}
          </span>
        </div>
      </li>
    </ul>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { TradeOrder } from '../mockData';

const props = defineProps<{
  orders: TradeOrder[];
  modelValue: string | null;
  queryDate: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [id: string | null];
  'update:queryDate': [date: string];
}>();

const statusFilter = ref<'ALL' | 'OPEN' | 'CLOSED'>('CLOSED');
const closeReasonFilter = ref<string>('ALL');
const datePickerRef = ref<{ handleClose?: () => void } | null>(null);
const localQueryDate = ref(props.queryDate);

const closeReasonOptions = computed(() => {
  const set = new Set<string>();
  for (const item of props.orders) {
    if ((item.status ?? '').toUpperCase() !== 'CLOSED') continue;
    const text = (item.closeReasonText ?? '').trim();
    if (!text) continue;
    set.add(text);
  }
  return Array.from(set);
});

const filteredOrders = computed(() => {
  return props.orders.filter((item) => {
    const statusMatched =
      statusFilter.value === 'ALL' || (item.status ?? '').toUpperCase() === statusFilter.value;
    if (!statusMatched) return false;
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
  },
);

function handleSelect(id: string) {
  emit('update:modelValue', id);
}

function handleDateChange(date: string | null) {
  if (!date) return;
  localQueryDate.value = date;
  datePickerRef.value?.handleClose?.();
  setTimeout(() => {
    emit('update:queryDate', date);
  }, 0);
}
</script>

<style scoped lang="less">
.order-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  border-right: 1px solid var(--tr-border);
  /* 左侧整块白底，与顶栏一致 */
  background: #ffffff;
}

.order-panel__head {
  flex-shrink: 0;
  display: grid;
  gap: 10px;
  padding: 16px 18px 12px;
  border-bottom: 1px solid var(--tr-border);
}

.order-panel__filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.order-panel__head-main {
  display: flex;
  align-items: center;
  gap: 8px;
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
  border: 1px solid #d7dce5;
  border-radius: 8px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 700;
  color: var(--tr-text);
  background: linear-gradient(180deg, #fff 0%, #fbfcfe 100%);
  font-variant-numeric: tabular-nums;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    background-color 0.2s ease;
  flex-shrink: 0;

  &:hover {
    border-color: #b9c2d0;
    background: #fff;
  }

  &:focus {
    outline: none;
    border-color: rgba(14, 203, 129, 0.55);
    box-shadow: 0 0 0 3px rgba(14, 203, 129, 0.14);
    background: #fff;
  }
}

:deep(.order-panel__date.el-date-editor) {
  width: 140px !important;
  min-width: 140px !important;
}

:deep(.order-panel__date .el-input__wrapper) {
  box-shadow: none;
  border: 1px solid #d7dce5;
  border-radius: 8px;
  background: linear-gradient(180deg, #fff 0%, #fbfcfe 100%);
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

.order-panel__sub {
  font-size: 12px;
  color: var(--tr-muted);
  white-space: nowrap;
  flex-shrink: 0;
}

.order-panel__filter {
  width: 100%;
  height: 30px;
  border: 1px solid var(--tr-border);
  border-radius: 6px;
  font-size: 12px;
  color: var(--tr-text);
  background: #fff;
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
  background: #ffffff;
}

.order-item {
  margin-bottom: 6px;
  padding: 12px 14px;
  border-radius: 8px;
  cursor: pointer;
  border: 1px solid transparent;
  background: #fff;
  box-shadow: 0 1px 0 rgba(18, 18, 20, 0.04);
  transition:
    background 0.18s ease,
    border-color 0.18s ease,
    transform 0.12s ease,
    box-shadow 0.18s ease;

  &:hover {
    background: #fafbfc;
    border-color: rgba(14, 203, 129, 0.22);
  }

  &.is-active {
    background: rgba(14, 203, 129, 0.08);
    border-color: rgba(14, 203, 129, 0.45);
    box-shadow: 0 0 0 1px rgba(14, 203, 129, 0.12);
  }

  &:active {
    transform: scale(0.99);
  }
}

.order-item__name {
  font-size: 13px;
  color: var(--tr-text);
  line-height: 1.45;
  margin-bottom: 4px;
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
