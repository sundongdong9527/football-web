<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="880px"
    destroy-on-close
    append-to-body
    class="no-trade-analysis-dialog"
    :close-on-click-modal="true"
    @closed="onClosed"
  >
    <div v-loading="loading" class="analysis-body">
      <p v-if="simulationTimeLine" class="analysis-meta">{{ simulationTimeLine }}</p>
      <p v-if="summary" class="analysis-summary">{{ summary }}</p>

      <div v-if="checks.length" class="analysis-grid">
        <div class="analysis-col analysis-col--pass">
          <h4 class="analysis-block__title analysis-block__title--pass">已通过（{{ passedChecks.length }}）</h4>
          <ul class="analysis-list">
            <li
              v-for="(row, idx) in passedChecks"
              :key="'p-' + idx"
              class="analysis-row is-pass"
            >
              <div class="analysis-row__head">
                <span class="analysis-row__name">{{ row.label }}</span>
                <el-tag type="success" size="small" effect="plain">通过</el-tag>
              </div>
              <p v-if="row.detail" class="analysis-row__detail">{{ row.detail }}</p>
            </li>
          </ul>
        </div>
        <div class="analysis-col analysis-col--fail">
          <h4 class="analysis-block__title analysis-block__title--fail">未通过（{{ failedChecks.length }}）</h4>
          <ul class="analysis-list">
            <li
              v-for="(row, idx) in failedChecks"
              :key="'f-' + idx"
              class="analysis-row is-fail"
            >
              <div class="analysis-row__head">
                <span class="analysis-row__name">{{ row.label }}</span>
                <el-tag type="danger" size="small" effect="plain">未通过</el-tag>
              </div>
              <p v-if="row.detail" class="analysis-row__detail">{{ row.detail }}</p>
            </li>
          </ul>
        </div>
      </div>
      <el-alert
        v-else-if="!loading"
        type="info"
        :closable="false"
        show-icon
        title="暂无分析项"
        description="接口未返回 checks，请检查后端 /okx/okxHistoryNoTradeAnalysis。"
      />
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { post } from '@/utils/http/axios';

export interface StrategyCheckRow {
  key?: string;
  label: string;
  passed: boolean;
  detail?: string;
}

interface ApiEnvelope<T> {
  result?: boolean;
  msg?: string;
  data?: T;
}

const props = defineProps<{
  modelValue: boolean;
  instId: string;
  queryDate: string;
  /** 仿真截止 yyyy-MM-dd HH:mm:ss，与 K 线页选择器一致 */
  signalDateTime: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [v: boolean];
}>();

const visible = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v),
});

const loading = ref(false);
const summary = ref('');
const checks = ref<StrategyCheckRow[]>([]);
const responseSignalAt = ref('');

const passedChecks = computed(() => checks.value.filter((c) => c.passed));
const failedChecks = computed(() => checks.value.filter((c) => !c.passed));

const dialogTitle = computed(() => `策略仿真分析 · ${props.instId || '-'}`);

const simulationTimeLine = computed(() => {
  const t = (responseSignalAt.value || props.signalDateTime || '').trim();
  if (!t) return '';
  return `仿真截止时刻：${t}`;
});

function onClosed() {
  summary.value = '';
  checks.value = [];
  responseSignalAt.value = '';
}

function toPassed(raw: unknown): boolean {
  if (raw === true || raw === 1) return true;
  if (raw === false || raw === 0) return false;
  if (typeof raw === 'string') {
    const s = raw.trim().toLowerCase();
    if (s === 'true' || s === '1') return true;
    if (s === 'false' || s === '0' || s === '') return false;
  }
  return Boolean(raw);
}

function normalizeChecks(raw: unknown): StrategyCheckRow[] {
  if (!Array.isArray(raw)) return [];
  const out: StrategyCheckRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const label = String(o.label ?? o.name ?? o.key ?? '未命名项').trim();
    if (!label) continue;
    const passed = toPassed(o.passed ?? o.pass ?? o.ok);
    const detail = o.detail != null ? String(o.detail).trim() : o.reason != null ? String(o.reason).trim() : '';
    out.push({ key: o.key != null ? String(o.key) : undefined, label, passed, detail: detail || undefined });
  }
  return out;
}

async function loadAnalysis() {
  if (!props.instId || !props.queryDate) return;
  const signal = (props.signalDateTime || '').trim();
  loading.value = true;
  summary.value = '';
  checks.value = [];
  responseSignalAt.value = '';
  try {
    const res = await post<ApiEnvelope<{ summary?: string; checks?: unknown; strategies?: unknown; signalDateTime?: string }>>({
      url: '/okx/okxHistoryNoTradeAnalysis',
      data: {
        instId: props.instId,
        queryDate: props.queryDate,
        ...(signal ? { signalDateTime: signal } : {}),
      },
    });
    if (res?.result === false) {
      summary.value = res?.msg?.trim() || '分析接口返回失败';
      return;
    }
    const d = res?.data;
    const rawChecks = d?.checks ?? d?.strategies;
    checks.value = normalizeChecks(rawChecks);
    summary.value = (d?.summary && String(d.summary).trim()) || '';
    responseSignalAt.value = (d?.signalDateTime && String(d.signalDateTime).trim()) || signal;
  } catch {
    summary.value = '无法连接分析接口（/okx/okxHistoryNoTradeAnalysis）';
  } finally {
    loading.value = false;
  }
}

watch(
  () => [props.modelValue, props.instId, props.queryDate, props.signalDateTime] as const,
  ([open]) => {
    if (open) void loadAnalysis();
  },
);
</script>

<style scoped lang="less">
.analysis-body {
  min-height: 120px;
}

.analysis-meta {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-color-primary);
  font-variant-numeric: tabular-nums;
}

.analysis-summary {
  margin: 0 0 14px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
}

.analysis-grid {
  display: flex;
  align-items: stretch;
  gap: 16px;
  margin-top: 4px;
}

.analysis-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.analysis-block__title {
  flex-shrink: 0;
  margin: 0 0 10px;
  font-size: 13px;
  font-weight: 700;

  &--fail {
    color: var(--el-color-danger);
  }

  &--pass {
    color: var(--el-color-success);
  }
}

.analysis-col--pass {
  padding-right: 8px;
  border-right: 1px solid var(--el-border-color-lighter);
}

@media (max-width: 720px) {
  .analysis-grid {
    flex-direction: column;
  }

  .analysis-col--pass {
    padding-right: 0;
    padding-bottom: 12px;
    border-right: none;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
}

.analysis-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.analysis-row {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-blank);

  &.is-pass {
    border-color: rgba(14, 203, 129, 0.35);
    background: rgba(14, 203, 129, 0.06);
  }

  &.is-fail {
    border-color: rgba(245, 70, 92, 0.35);
    background: rgba(245, 70, 92, 0.05);
  }
}

.analysis-row__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.analysis-row__name {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  line-height: 1.4;
  min-width: 0;
}

.analysis-row__detail {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
}
</style>

<!-- 弹窗 teleport 到 body，单独块覆盖 Element Plus 对 dialog body 的 max-height/滚动 -->
<style lang="less">
.no-trade-analysis-dialog.el-dialog .el-dialog__body {
  max-height: none !important;
  overflow: visible !important;
}
</style>
