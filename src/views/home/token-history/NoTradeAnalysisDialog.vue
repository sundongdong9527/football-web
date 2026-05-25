<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="960px"
    destroy-on-close
    append-to-body
    class="no-trade-analysis-dialog"
    :close-on-click-modal="true"
    @closed="onClosed"
  >
    <div v-loading="loading" class="analysis-body">
      <el-form class="analysis-slot-form" label-width="108px" @submit.prevent>
        <el-form-item label="15m 断面">
          <el-select
            v-model="selectedSlot"
            clearable
            placeholder="不选：全日各断面汇总"
            filterable
            style="width: 100%; max-width: 320px"
          >
            <el-option label="全日汇总（各条件通过/未通过次数）" value="" />
            <el-option v-for="o in slotOptions" :key="o.value" :label="o.label" :value="o.value" />
          </el-select>
        </el-form-item>
      </el-form>

      <p v-if="simulationTimeLine" class="analysis-meta">{{ simulationTimeLine }}</p>
      <p v-if="summary" class="analysis-summary">{{ summary }}</p>

      <div
        v-if="!isAggregate && detailContext && !loading"
        class="analysis-detail-context"
      >
        <h4 class="analysis-detail-context__title">本断面价格与筛选条件</h4>
        <p class="analysis-detail-context__price">
          <span class="analysis-detail-context__label">当前检验价</span>
          <strong>{{ detailContext.effectiveLastPriceText }}</strong>
          <span v-if="detailContext.priceModeLabel" class="analysis-detail-context__mode">
            （{{ detailContext.priceModeLabel }}）
          </span>
        </p>
        <el-table
          v-if="detailContext.metrics.length"
          :data="detailContext.metrics"
          border
          stripe
          size="small"
          class="analysis-detail-context__table"
        >
          <el-table-column prop="label" label="指标" min-width="160" show-overflow-tooltip />
          <el-table-column prop="threshold" label="筛选条件 / 阈值" min-width="200" show-overflow-tooltip />
          <el-table-column prop="actual" label="本断面实测值" min-width="160" show-overflow-tooltip />
        </el-table>
      </div>

      <div
        v-if="isAggregate && aggregateViewReady && !loading"
        class="analysis-full-pass-wrap"
      >
        <el-collapse
          v-if="fullPassSlots.length"
          v-model="fullPassCollapse"
          class="analysis-full-pass"
        >
          <el-collapse-item name="slots">
            <template #title>
              <span class="analysis-full-pass__title">
                点击查看：全部条件通过的 15m 断面（共 {{ fullPassSlots.length }} 个）
              </span>
            </template>
            <p class="analysis-full-pass__hint">点击下方某一时刻可查看该断面明细</p>
            <div class="analysis-full-pass__tags">
              <el-tag
                v-for="t in fullPassSlots"
                :key="t"
                type="success"
                effect="plain"
                class="analysis-full-pass__tag"
                @click.stop="openSlotDetail(t)"
              >
                {{ t }}
              </el-tag>
            </div>
          </el-collapse-item>
        </el-collapse>
        <p v-else class="analysis-full-pass--empty">
          全日已统计的 15m 断面中，<strong>没有</strong>任一时刻满足「全部条件同时通过」。请结合下方各条件的通过/未通过次数判断；也可在上方「15m
          断面」中选择具体时刻查看该点明细。
        </p>
      </div>

      <div v-if="isAggregate && reasonStats.length" class="analysis-aggregate">
        <el-table
          :data="reasonStats"
          border
          stripe
          size="small"
          class="reason-stats-table"
          :row-class-name="aggregateRowClassName"
        >
          <el-table-column prop="label" label="条件" min-width="220" show-overflow-tooltip />
          <el-table-column prop="passCount" label="通过次数" width="110" align="right" />
          <el-table-column prop="failCount" label="未通过次数" width="120" align="right" />
        </el-table>
      </div>

      <div v-else-if="!isAggregate && checks.length" class="analysis-grid">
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
        v-else-if="
          !loading &&
          !(
            (isAggregate && (aggregateViewReady || reasonStats.length || fullPassSlots.length)) ||
            (!isAggregate && checks.length)
          )
        "
        type="info"
        :closable="false"
        show-icon
        title="暂无分析数据"
        description="请确认已选合约，且后端 /okx/okxHistoryNoTradeAnalysis 可用。"
      />
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import dayjs from 'dayjs';
import { computed, ref, watch } from 'vue';
import { post } from '@/utils/http/axios';

export interface StrategyCheckRow {
  key?: string;
  label: string;
  passed: boolean;
  detail?: string;
}

export interface ReasonStatRow {
  key?: string;
  label: string;
  passCount: number;
  failCount: number;
}

export interface AnalysisDetailMetricRow {
  label: string;
  threshold: string;
  actual: string;
}

export interface AnalysisDetailContext {
  effectiveLastPriceText: string;
  priceModeLabel: string;
  metrics: AnalysisDetailMetricRow[];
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
const reasonStats = ref<ReasonStatRow[]>([]);
const fullPassSlots = ref<string[]>([]);
const fullPassCollapse = ref<string[]>([]);
/** 最近一次请求为全日汇总且已成功解析（用于展示「全部通过」说明，含 0 条时的一行提示） */
const aggregateViewReady = ref(false);
const responseMode = ref<'aggregate' | 'detail' | ''>('');
const responseSignalAt = ref('');
const selectedSlot = ref('');
const detailContext = ref<AnalysisDetailContext | null>(null);

/** 与后端 LocalHistoryBacktestTest#LONG_ENTRY_CHECK_KEY_ORDER 一致：数据验证在前 */
const LONG_ENTRY_CHECK_KEY_ORDER = [
  'bars201',
  'ohlc',
  'lastBarOhlc',
  'peakCount',
  'lastThreePeaksRise',
  'lastPeakFromNow',
  'lastTwoPeaksLeftValleyRise',
  'allPeaksBelowLast',
  'volBand10',
  'peakRatioMean',
  'peakEmaTrend',
  'lastBarYang',
  'closeInBand',
  'lastBarVprRank',
  'lastBarVprTop2SinceLastPeak',
  'lastThreePeakValleyRatio',
] as const;

function checkSortKey(c: StrategyCheckRow): string {
  return String(c.key ?? c.label ?? '').trim();
}

function checkDisplayOrder(c: StrategyCheckRow): number {
  const k = checkSortKey(c);
  const i = LONG_ENTRY_CHECK_KEY_ORDER.indexOf(k as (typeof LONG_ENTRY_CHECK_KEY_ORDER)[number]);
  return i >= 0 ? i : LONG_ENTRY_CHECK_KEY_ORDER.length;
}

function statSortKey(r: ReasonStatRow): string {
  return String(r.key ?? r.label ?? '').trim();
}

function statDisplayOrder(r: ReasonStatRow): number {
  const k = statSortKey(r);
  const i = LONG_ENTRY_CHECK_KEY_ORDER.indexOf(k as (typeof LONG_ENTRY_CHECK_KEY_ORDER)[number]);
  return i >= 0 ? i : LONG_ENTRY_CHECK_KEY_ORDER.length;
}

/** 明细：已通过优先，同组内按后端约定顺序（数据验证项在前） */
const passedChecks = computed(() =>
  checks.value
    .filter((c) => c.passed)
    .slice()
    .sort((a, b) => checkDisplayOrder(a) - checkDisplayOrder(b)),
);

const failedChecks = computed(() =>
  checks.value
    .filter((c) => !c.passed)
    .slice()
    .sort((a, b) => checkDisplayOrder(a) - checkDisplayOrder(b)),
);
const isAggregate = computed(() => responseMode.value === 'aggregate');

const dialogTitle = computed(() => `策略仿真分析 · ${props.instId || '-'}`);

const slotOptions = computed(() => {
  const d = (props.queryDate ?? '').trim();
  if (!d || !dayjs(d, 'YYYY-MM-DD', true).isValid()) return [];
  const opts: { label: string; value: string }[] = [];
  for (let i = 0; i < 24 * 4; i++) {
    const h = Math.floor(i / 4);
    const m = (i % 4) * 15;
    const hh = String(h).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    const value = `${d} ${hh}:${mm}:00`;
    opts.push({ label: `${d} ${hh}:${mm}`, value });
  }
  return opts;
});

const simulationTimeLine = computed(() => {
  if (isAggregate.value) {
    const d = (props.queryDate || '').trim();
    const n = fullPassSlots.value.length;
    const tail =
      aggregateViewReady.value && n > 0
        ? `；全日全部通过的断面 ${n} 个（见下方可展开）`
        : aggregateViewReady.value && n === 0
          ? '；全日全部通过的断面 0 个（见下方说明）'
          : '';
    return d ? `统计日：${d}（全日断面汇总，检查项顺序：数据验证在前）${tail}` : '';
  }
  const t = (responseSignalAt.value || selectedSlot.value || '').trim();
  if (!t) return '';
  return `仿真截止时刻：${t}`;
});

function onClosed() {
  summary.value = '';
  checks.value = [];
  reasonStats.value = [];
  fullPassSlots.value = [];
  fullPassCollapse.value = [];
  aggregateViewReady.value = false;
  responseMode.value = '';
  responseSignalAt.value = '';
  selectedSlot.value = '';
  detailContext.value = null;
}

/** 「本断面价格与筛选条件」数值展示：保留 2 位小数 */
function formatDetailDecimalText(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s || s === '—' || s === '无效') return s || '—';
  if (!/\d/.test(s)) return s;

  const lone = Number(s);
  if (Number.isFinite(lone) && /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)) {
    return lone.toFixed(2);
  }

  return s.replace(/-?\d+\.\d+/g, (m) => {
    const n = Number(m);
    return Number.isFinite(n) ? n.toFixed(2) : m;
  });
}

function normalizeDetailContext(raw: unknown): AnalysisDetailContext | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const ep = o.effectiveLastPrice;
  const effectiveLastPriceText =
    ep != null && Number.isFinite(Number(ep)) ? formatDetailDecimalText(ep) : '—';
  const priceModeLabel = o.priceModeLabel != null ? String(o.priceModeLabel).trim() : '';
  const metrics: AnalysisDetailMetricRow[] = [];
  if (Array.isArray(o.metrics)) {
    for (const item of o.metrics) {
      if (!item || typeof item !== 'object') continue;
      const m = item as Record<string, unknown>;
      const label = String(m.label ?? '').trim();
      if (!label) continue;
      metrics.push({
        label,
        threshold: formatDetailDecimalText(m.threshold ?? '—'),
        actual: formatDetailDecimalText(m.actual ?? '—'),
      });
    }
  }
  return { effectiveLastPriceText, priceModeLabel, metrics };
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

function normalizeReasonStats(raw: unknown): ReasonStatRow[] {
  if (!Array.isArray(raw)) return [];
  const out: ReasonStatRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const label = String(o.label ?? o.key ?? '').trim();
    if (!label) continue;
    const passCount = Number(o.passCount ?? 0) || 0;
    const failCount = Number(o.failCount ?? 0) || 0;
    out.push({
      key: o.key != null ? String(o.key) : undefined,
      label,
      passCount,
      failCount,
    });
  }
  out.sort((a, b) => statDisplayOrder(a) - statDisplayOrder(b));
  return out;
}

function normalizeFullPassSlots(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const arr = raw.map((x) => String(x).trim()).filter(Boolean);
  arr.sort();
  return arr;
}

function openSlotDetail(t: string) {
  const s = t.trim();
  if (!s) return;
  selectedSlot.value = s;
}

function aggregateRowClassName({ row }: { row: ReasonStatRow }) {
  if (row.passCount > 0 && row.failCount === 0) return 'reason-stat-row reason-stat-row--full-pass';
  if (row.passCount === 0 && row.failCount > 0) return 'reason-stat-row reason-stat-row--never-pass';
  return 'reason-stat-row reason-stat-row--mixed';
}

async function loadAnalysis() {
  if (!props.instId || !props.queryDate) return;
  const slot = (selectedSlot.value ?? '').trim();
  loading.value = true;
  summary.value = '';
  checks.value = [];
  reasonStats.value = [];
  fullPassSlots.value = [];
  aggregateViewReady.value = false;
  responseMode.value = '';
  responseSignalAt.value = '';
  detailContext.value = null;
  try {
    const res = await post<
      ApiEnvelope<{
        mode?: string;
        summary?: string;
        checks?: unknown;
        strategies?: unknown;
        reasonStats?: unknown;
        signalDateTime?: string;
        fullPassSlots?: unknown;
        detailContext?: unknown;
      }>
    >({
      url: '/okx/okxHistoryNoTradeAnalysis',
      data: {
        instId: props.instId,
        queryDate: props.queryDate,
        ...(slot ? { signalDateTime: slot } : {}),
      },
    });
    if (res?.result === false) {
      summary.value = res?.msg?.trim() || '分析接口返回失败';
      aggregateViewReady.value = false;
      return;
    }
    const d = res?.data;
    const mode = (d?.mode && String(d.mode).trim()) || '';
    responseMode.value = mode === 'aggregate' ? 'aggregate' : 'detail';
    summary.value = (d?.summary && String(d.summary).trim()) || '';
    if (mode === 'aggregate') {
      reasonStats.value = normalizeReasonStats(d?.reasonStats);
      fullPassSlots.value = normalizeFullPassSlots(d?.fullPassSlots);
      aggregateViewReady.value = true;
      detailContext.value = null;
    } else {
      fullPassSlots.value = [];
      aggregateViewReady.value = false;
      const rawChecks = d?.checks ?? d?.strategies;
      checks.value = normalizeChecks(rawChecks);
      responseSignalAt.value = (d?.signalDateTime && String(d.signalDateTime).trim()) || slot;
      detailContext.value = normalizeDetailContext(d?.detailContext);
    }
  } catch {
    summary.value = '无法连接分析接口（/okx/okxHistoryNoTradeAnalysis）';
    aggregateViewReady.value = false;
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      /** 打开弹窗默认全日汇总（不传 signalDateTime） */
      selectedSlot.value = '';
    }
  },
);

/**
 * 仅在弹窗打开（modelValue=true）时请求 /okx/okxHistoryNoTradeAnalysis。
 * 点左侧列表不会走此处；列表切换只会改 instId，若弹窗未打开则不会请求分析接口。
 */
watch(
  () => [props.modelValue, props.instId, props.queryDate, selectedSlot.value] as const,
  ([open]) => {
    if (open && props.instId) void loadAnalysis();
  },
);
</script>

<style scoped lang="less">
.analysis-body {
  min-height: 120px;
  padding: 4px 2px 8px;
}

.analysis-slot-form {
  margin-bottom: 14px;
  padding: 12px 14px;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(64, 158, 255, 0.06) 0%, rgba(14, 203, 129, 0.04) 100%);
  border: 1px solid rgba(64, 158, 255, 0.12);
}

.analysis-meta {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 600;
  color: #0a7a52;
  font-variant-numeric: tabular-nums;
  padding: 6px 10px;
  border-radius: 6px;
  background: rgba(14, 203, 129, 0.08);
  border: 1px solid rgba(14, 203, 129, 0.2);
  display: inline-block;
}

.analysis-summary {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-primary);
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--el-fill-color-light);
  border-left: 4px solid var(--el-color-primary);
}

.analysis-full-pass-wrap {
  margin: 0 0 14px;
}

.analysis-full-pass {
  margin: 0;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid rgba(14, 203, 129, 0.25);
  background: rgba(14, 203, 129, 0.04);
}

.analysis-full-pass__title {
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.analysis-full-pass__hint {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.analysis-full-pass__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-height: 200px;
  overflow-y: auto;
}

.analysis-full-pass__tag {
  cursor: pointer;
  font-variant-numeric: tabular-nums;
}

.analysis-full-pass--empty {
  margin: 0;
  padding: 12px 14px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--el-text-color-secondary);
  border-radius: 10px;
  border: 1px dashed rgba(64, 158, 255, 0.35);
  background: var(--el-fill-color-light);
}

.analysis-aggregate {
  margin-top: 4px;
}

.reason-stats-table {
  width: 100%;
  border-radius: 10px;
  overflow: hidden;
}

.analysis-grid {
  display: flex;
  align-items: stretch;
  gap: 18px;
  margin-top: 6px;
}

.analysis-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 12px 12px 14px;
  border-radius: 12px;
}

.analysis-block__title {
  flex-shrink: 0;
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;

  &--fail {
    color: #c41e3a;
  }

  &--pass {
    color: #0a7a52;
  }
}

.analysis-col--pass {
  padding-right: 14px;
  border-right: none;
  background: linear-gradient(180deg, rgba(14, 203, 129, 0.1) 0%, rgba(14, 203, 129, 0.02) 100%);
  border: 1px solid rgba(14, 203, 129, 0.28);
  box-shadow: 0 2px 8px rgba(14, 203, 129, 0.06);
}

.analysis-col--fail {
  background: linear-gradient(180deg, rgba(245, 70, 92, 0.08) 0%, rgba(245, 70, 92, 0.02) 100%);
  border: 1px solid rgba(245, 70, 92, 0.25);
  box-shadow: 0 2px 8px rgba(245, 70, 92, 0.05);
}

@media (max-width: 720px) {
  .analysis-grid {
    flex-direction: column;
  }

  .analysis-col--pass {
    padding-right: 12px;
    padding-bottom: 4px;
    border-right: none;
    border-bottom: none;
    margin-bottom: 8px;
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
  padding: 11px 14px;
  border-radius: 10px;
  border: 1px solid var(--el-border-color-lighter);
  background: #fff;

  &.is-pass {
    border-color: rgba(14, 203, 129, 0.45);
    background: linear-gradient(135deg, rgba(14, 203, 129, 0.12) 0%, #fff 55%);
    box-shadow: 0 1px 0 rgba(14, 203, 129, 0.12);
  }

  &.is-fail {
    border-color: rgba(245, 70, 92, 0.4);
    background: linear-gradient(135deg, rgba(245, 70, 92, 0.1) 0%, #fff 55%);
    box-shadow: 0 1px 0 rgba(245, 70, 92, 0.08);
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

.analysis-detail-context {
  margin: 12px 0 16px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--el-border-color-lighter);
  background: linear-gradient(135deg, rgba(64, 158, 255, 0.06) 0%, #fff 60%);
}

.analysis-detail-context__title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.analysis-detail-context__price {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.analysis-detail-context__label {
  margin-right: 6px;
  color: var(--el-text-color-secondary);
}

.analysis-detail-context__mode {
  margin-left: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.analysis-detail-context__table {
  width: 100%;
}
</style>

<style lang="less">
.no-trade-analysis-dialog.el-dialog .el-dialog__header {
  padding: 16px 20px 12px;
  margin-right: 0;
  background: linear-gradient(90deg, rgba(64, 158, 255, 0.1) 0%, rgba(14, 203, 129, 0.08) 100%);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.no-trade-analysis-dialog.el-dialog .el-dialog__title {
  font-weight: 700;
  font-size: 16px;
  letter-spacing: 0.02em;
}

.no-trade-analysis-dialog.el-dialog .el-dialog__body {
  max-height: none !important;
  overflow: visible !important;
  padding-top: 12px;
}

.no-trade-analysis-dialog .el-table .reason-stat-row--full-pass > td.el-table__cell {
  background: rgba(14, 203, 129, 0.14) !important;
}

.no-trade-analysis-dialog .el-table .reason-stat-row--never-pass > td.el-table__cell {
  background: rgba(245, 70, 92, 0.12) !important;
}

.no-trade-analysis-dialog .el-table .reason-stat-row--mixed > td.el-table__cell {
  background: rgba(250, 173, 20, 0.08) !important;
}

.no-trade-analysis-dialog .el-table .reason-stat-row td.el-table__cell:first-child {
  font-weight: 600;
}
</style>
