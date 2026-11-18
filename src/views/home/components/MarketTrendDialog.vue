<template>
  <el-dialog
    :model-value="modelValue"
    width="760px"
    top="6vh"
    append-to-body
    destroy-on-close
    :class="['atr-orders-dialog', 'lp-scan-dialog', 'lp-glass-dialog', 'lp-trend-dialog']"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #header>
      <div class="lp-scan-dialog__title">
        <div class="lp-scan-dialog__title-main">
          <span>大盘趋势</span>
          <span v-if="data?.asOf" class="lp-scan-dialog__gen">
            {{ data.asOf }}（Asia/Shanghai）
          </span>
        </div>
        <el-button
          class="lp-trend-refresh"
          circle
          :icon="Refresh"
          :loading="loading"
          title="刷新"
          aria-label="刷新"
          @click="emit('refresh')"
        />
      </div>
    </template>

    <div v-loading="loading" class="lp-trend">
      <div v-if="error" class="lp-scan-banner lp-scan-banner--error">{{ error }}</div>
      <template v-else-if="data">
        <div class="lp-trend-summary">
          <div class="lp-trend-stat">
            <span class="lp-trend-stat__label">上涨</span>
            <span class="lp-trend-stat__value is-up">{{ summary.upCount ?? 0 }}</span>
          </div>
          <div class="lp-trend-stat">
            <span class="lp-trend-stat__label">下跌</span>
            <span class="lp-trend-stat__value is-down">{{ summary.downCount ?? 0 }}</span>
          </div>
          <div class="lp-trend-stat">
            <span class="lp-trend-stat__label">平盘</span>
            <span class="lp-trend-stat__value">{{ summary.flatCount ?? 0 }}</span>
          </div>
          <div class="lp-trend-stat">
            <span class="lp-trend-stat__label">平均涨跌</span>
            <span class="lp-trend-stat__value" :class="pctClass(summary.avgChangePct)">
              {{ formatPct(summary.avgChangePct) }}
            </span>
          </div>
          <div class="lp-trend-stat">
            <span class="lp-trend-stat__label">合计成交额</span>
            <span class="lp-trend-stat__value">{{ formatTurnover(summary.totalTurnover) }}</span>
          </div>
        </div>
        <p v-if="summary.breadth" class="lp-trend-breadth">{{ summary.breadth }}</p>
        <el-table :data="data.items || []" stripe empty-text="暂无行情" class="lp-trend-table">
          <el-table-column type="index" label="#" width="48" />
          <el-table-column label="代币" min-width="110">
            <template #default="{ row }">
              <div class="lp-trend-sym">
                <button
                  type="button"
                  class="lp-trend-sym__name"
                  :disabled="!row.instId && !row.symbol"
                  :title="row.instId || row.symbol ? '查看 4h 曲线' : ''"
                  @click="emit('open-curve', row)"
                >
                  <b>{{ row.symbol || shortInst(row.instId) }}</b>
                </button>
                <span>{{ row.instId }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="最新价" min-width="110" align="right">
            <template #default="{ row }">{{ formatPx(row.last) }}</template>
          </el-table-column>
          <el-table-column label="今日涨跌" min-width="110" align="right">
            <template #default="{ row }">
              <span :class="pctClass(row.changePct)">{{ formatPct(row.changePct) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="24h 成交额" min-width="120" align="right">
            <template #default="{ row }">{{ formatTurnover(row.turnover) }}</template>
          </el-table-column>
        </el-table>
      </template>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Refresh } from '@element-plus/icons-vue';

type TrendItem = {
  instId?: string;
  symbol?: string;
  last?: number | null;
  changePct?: number | null;
  turnover?: number | null;
};

type TrendSummary = {
  upCount?: number;
  downCount?: number;
  flatCount?: number;
  avgChangePct?: number | null;
  totalTurnover?: number | null;
  breadth?: string;
};

type TrendPayload = {
  asOf?: string;
  items?: TrendItem[];
  summary?: TrendSummary;
};

const props = defineProps<{
  modelValue: boolean;
  data: TrendPayload | null;
  loading?: boolean;
  error?: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  refresh: [];
  'open-curve': [row: TrendItem & { asOf?: string }];
}>();

const summary = computed<TrendSummary>(() => props.data?.summary || {});

function shortInst(instId?: string) {
  const id = String(instId || '');
  return id.replace(/-USDT-SWAP$/i, '') || id || '—';
}

function formatPx(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (abs >= 1) return n.toFixed(4);
  return n.toPrecision(4);
}

function formatPct(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

function formatTurnover(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e8) return `${(n / 1e8).toFixed(2)} 亿`;
  if (abs >= 1e4) return `${(n / 1e4).toFixed(2)} 万`;
  return n.toFixed(2);
}

function pctClass(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n) || n === 0) return '';
  return n > 0 ? 'is-up' : 'is-down';
}
</script>

<style scoped lang="less">
.lp-scan-dialog__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding-right: 52px;
  box-sizing: border-box;
}
.lp-scan-dialog__title-main {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-width: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.lp-scan-dialog__gen {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lp-trend {
  min-height: 180px;
}
.lp-trend-refresh {
  flex: none;
  width: 40px;
  height: 40px;
  padding: 0;
  :deep(.el-icon) {
    font-size: 22px;
  }
}
.lp-trend-summary {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 10px;
}
.lp-trend-stat {
  border-radius: 14px;
  padding: 10px 12px;
  background: rgba(255, 255, 255, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.7);
}
.lp-trend-stat__label {
  display: block;
  font-size: 12px;
  color: #8a7a70;
}
.lp-trend-stat__value {
  display: block;
  margin-top: 4px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--lp-ink, #3a2c24);
}
.lp-trend-stat__value.is-up,
:deep(.is-up) {
  color: #2e8f7c;
}
.lp-trend-stat__value.is-down,
:deep(.is-down) {
  color: #c45b4d;
}
.lp-trend-breadth {
  margin: 0 0 12px;
  font-size: 13px;
  color: #5c4a40;
}
.lp-trend-sym {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
  span {
    font-size: 11px;
    color: #8a7a70;
  }
}
.lp-trend-sym__name {
  appearance: none;
  border: 0;
  padding: 0;
  margin: 0;
  background: none;
  cursor: pointer;
  text-align: left;
  width: fit-content;
  max-width: 100%;
  b {
    font-weight: 700;
    color: #2e8f7c;
    border-bottom: 1px dashed rgba(46, 143, 124, 0.45);
  }
  &:hover b,
  &:focus-visible b {
    color: #247866;
    border-bottom-color: #247866;
  }
  &:disabled {
    cursor: default;
    b {
      color: var(--lp-ink, #3a2c24);
      border-bottom: 0;
    }
  }
}
.lp-trend-table {
  width: 100%;
}
@media (max-width: 720px) {
  .lp-trend-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
