<template>
  <aside class="order-panel">
    <header class="order-panel__head">
      <div class="order-panel__head-main">
        <span class="order-panel__title">成交订单</span>
        <span class="order-panel__sub">{{ filteredOrders.length }} 笔</span>
      </div>
      <select v-model="statusFilter" class="order-panel__filter">
        <option value="ALL">全部</option>
        <option value="OPEN">OPEN</option>
        <option value="CLOSED">CLOSED</option>
      </select>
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
}>();

const emit = defineEmits<{
  'update:modelValue': [id: string | null];
  select: [id: string];
}>();

const statusFilter = ref<'ALL' | 'OPEN' | 'CLOSED'>('CLOSED');

const filteredOrders = computed(() => {
  if (statusFilter.value === 'ALL') return props.orders;
  return props.orders.filter((item) => (item.status ?? '').toUpperCase() === statusFilter.value);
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
      emit('select', list[0].id);
    }
  },
  { immediate: true },
);

function handleSelect(id: string) {
  emit('update:modelValue', id);
  emit('select', id);
}
</script>

<style scoped lang="less">
.order-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  border-right: 1px solid var(--tr-border);
  background: var(--tr-surface);
}

.order-panel__head {
  flex-shrink: 0;
  display: grid;
  gap: 10px;
  padding: 16px 18px 12px;
  border-bottom: 1px solid var(--tr-border);
}

.order-panel__head-main {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.order-panel__title {
  font-size: 15px;
  font-weight: 600;
  color: var(--tr-text);
  letter-spacing: 0.02em;
}

.order-panel__sub {
  font-size: 12px;
  color: var(--tr-muted);
}

.order-panel__filter {
  width: 100%;
  height: 30px;
  border: 1px solid var(--tr-border);
  border-radius: 6px;
  font-size: 12px;
  color: var(--tr-text);
  background: #fff;
  padding: 0 8px;
  outline: none;
}

.order-list {
  flex: 1;
  margin: 0;
  padding: 10px 8px 16px;
  overflow-y: auto;
  list-style: none;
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
