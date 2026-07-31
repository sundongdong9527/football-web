<template>
  <div class="hist-sync-page">
    <el-card shadow="never" class="hist-sync-card">
      <template #header>
        <div class="hist-sync-card__head">
          <span>OKX SWAP K 线拉取</span>
          <el-tag :type="statusTagType" size="small">{{ statusLabel }}</el-tag>
        </div>
      </template>

      <div class="hist-sync-form">
        <div class="hist-sync-toolbar">
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始"
            end-placeholder="结束"
            value-format="YYYY-MM-DD"
            :disabled="running"
            :clearable="false"
            class="hist-sync-toolbar__range"
          />
          <el-checkbox-group v-model="barTypes" :disabled="running" class="hist-sync-toolbar__bars">
            <el-checkbox value="1m">1m</el-checkbox>
            <el-checkbox value="5m">5m</el-checkbox>
            <el-checkbox value="15m">15m</el-checkbox>
            <el-checkbox value="1H">1H</el-checkbox>
            <el-checkbox value="1D">1D</el-checkbox>
          </el-checkbox-group>
          <div class="hist-sync-toolbar__vol">
            <span class="hist-sync-toolbar__muted">门槛</span>
            <el-input-number
              v-model="minQuoteVolM"
              :min="1"
              :max="500"
              :step="5"
              :disabled="running"
              controls-position="right"
              size="default"
            />
            <span class="hist-sync-toolbar__muted">百万/24h</span>
          </div>
          <el-checkbox v-model="includeLiveTraded" :disabled="running || selectMode === 'manual'">
            并入 LIVE
          </el-checkbox>
          <el-radio-group v-model="selectMode" :disabled="running" size="small">
            <el-radio-button value="auto">自动</el-radio-button>
            <el-radio-button value="manual">手动</el-radio-button>
          </el-radio-group>
          <el-button size="default" :disabled="running" :loading="candidatesLoading" @click="loadCandidates">
            刷新候选
          </el-button>
          <span class="hist-sync-toolbar__hint">
            {{ candidates.length }} / 选 {{ effectiveSelectedCount }}
          </span>
          <div class="hist-sync-toolbar__actions">
            <el-button type="primary" :loading="starting" :disabled="running" @click="onStart">
              开始拉取
            </el-button>
            <el-button type="danger" plain :loading="stopping" :disabled="!running" @click="onStop">
              停止
            </el-button>
            <el-button :loading="statusLoading" @click="refreshStatus(true)">刷新状态</el-button>
          </div>
        </div>

        <div v-if="selectMode === 'manual'" class="hist-sync-form__inst">
          <div class="hist-sync-form__inst-tools">
            <el-input
              v-model="instFilter"
              clearable
              placeholder="筛选合约名"
              class="hist-sync-form__inst-filter"
            />
            <el-button link type="primary" :disabled="running" @click="selectAllFiltered">全选当前</el-button>
            <el-button link :disabled="running" @click="clearSelection">清空</el-button>
          </div>
          <el-checkbox-group v-model="selectedInstIds" :disabled="running" class="hist-sync-inst-grid">
            <el-checkbox
              v-for="c in filteredCandidates"
              :key="c.instId"
              :value="c.instId"
              class="hist-sync-inst-item"
            >
              <span>{{ c.instId }}</span>
              <span class="hist-sync-inst-item__vol">{{ formatVol(c.quoteVol24h) }}</span>
              <el-tag v-if="c.fromLive" size="small" type="warning" effect="plain">LIVE</el-tag>
            </el-checkbox>
          </el-checkbox-group>
        </div>
      </div>
    </el-card>

    <el-dialog
      v-model="confirmVisible"
      title="确认拉取"
      width="420px"
      align-center
      append-to-body
      :close-on-click-modal="false"
      :z-index="4000"
      class="hist-sync-confirm-dialog"
    >
      <p class="hist-sync-confirm-dialog__text">{{ confirmText }}</p>
      <template #footer>
        <el-button @click="confirmVisible = false">取消</el-button>
        <el-button type="primary" :loading="starting" @click="doStart">开始</el-button>
      </template>
    </el-dialog>

    <el-card shadow="never" class="hist-sync-card">
      <template #header>拉取进度</template>
      <div class="hist-sync-progress">
        <el-progress
          :percentage="progressPercent"
          :status="progressStatus"
          :stroke-width="22"
          :text-inside="true"
          striped
          :striped-flow="running"
        />
        <p class="hist-sync-progress__meta">
          {{ progressDetail }}
        </p>
        <div class="hist-sync-stats">
          <div class="hist-sync-stats__item">
            <span class="hist-sync-stats__label">合约进度</span>
            <span>{{ status.processedInst }}/{{ status.totalInst }}</span>
          </div>
          <div class="hist-sync-stats__item">
            <span class="hist-sync-stats__label">成功 / 失败</span>
            <span>{{ status.okInst }} / {{ status.failInst }}</span>
          </div>
          <div class="hist-sync-stats__item">
            <span class="hist-sync-stats__label">写入行数≈</span>
            <span>{{ status.insertedRows }}</span>
          </div>
          <div class="hist-sync-stats__item">
            <span class="hist-sync-stats__label">已跳过序列</span>
            <span>{{ status.skippedSeries }}</span>
          </div>
          <div class="hist-sync-stats__item">
            <span class="hist-sync-stats__label">当前</span>
            <span>{{ status.currentInstId || '—' }} {{ status.currentBar || '' }}</span>
          </div>
          <div class="hist-sync-stats__item">
            <span class="hist-sync-stats__label">区间</span>
            <span>{{ status.startTime || '—' }} ～ {{ status.endTime || '—' }}</span>
          </div>
          <div class="hist-sync-stats__item">
            <span class="hist-sync-stats__label">起止</span>
            <span>{{ status.startedAt || '—' }} → {{ status.finishedAt || '—' }}</span>
          </div>
        </div>
        <div v-if="status.failedInstIds?.length" class="hist-sync-failed">
          失败合约：{{ status.failedInstIds.join(', ') }}
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="hist-sync-card">
      <template #header>
        <div class="hist-sync-card__head">
          <span>拉取日志</span>
          <el-button link type="primary" @click="scrollLogsToBottom">滚到底</el-button>
        </div>
      </template>
      <pre ref="logBoxRef" class="hist-sync-logs">{{ logText }}</pre>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs';
import { ElMessage } from 'element-plus';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { post } from '@/utils/http/axios';

type Candidate = {
  instId: string;
  quoteVol24h: number;
  fromLiquid?: boolean;
  fromLive?: boolean;
};

type SyncStatus = {
  running?: boolean;
  interruptRequested?: boolean;
  phase?: string;
  message?: string;
  startTime?: string;
  endTime?: string;
  barTypes?: string[];
  minQuoteVol?: number;
  totalInst?: number;
  processedInst?: number;
  okInst?: number;
  failInst?: number;
  currentInstId?: string;
  currentBar?: string;
  insertedRows?: number;
  skippedSeries?: number;
  startedAt?: string;
  finishedAt?: string;
  percent?: number;
  failedInstIds?: string[];
  recentLogs?: string[];
};

const dateRange = ref<[string, string]>([
  dayjs().subtract(27, 'day').format('YYYY-MM-DD'),
  dayjs().format('YYYY-MM-DD'),
]);
const barTypes = ref<string[]>(['5m', '15m', '1H']);
const minQuoteVolM = ref(20);
const includeLiveTraded = ref(true);
const selectMode = ref<'auto' | 'manual'>('auto');
const candidates = ref<Candidate[]>([]);
const selectedInstIds = ref<string[]>([]);
const instFilter = ref('');
const candidatesLoading = ref(false);
const starting = ref(false);
const stopping = ref(false);
const statusLoading = ref(false);
const confirmVisible = ref(false);
const confirmText = ref('');
const logBoxRef = ref<HTMLElement | null>(null);

const status = reactive<SyncStatus>({
  running: false,
  phase: 'idle',
  message: '空闲',
  totalInst: 0,
  processedInst: 0,
  okInst: 0,
  failInst: 0,
  insertedRows: 0,
  skippedSeries: 0,
  failedInstIds: [],
  recentLogs: [],
});

let pollTimer: ReturnType<typeof setInterval> | null = null;

const running = computed(() => !!status.running);
const progressPercent = computed(() => {
  const p = Number(status.percent ?? 0);
  if (Number.isFinite(p) && p > 0) return Math.min(100, Math.round(p));
  const total = Number(status.totalInst ?? 0);
  const done = Number(status.processedInst ?? 0);
  if (total <= 0) return running.value ? 2 : 0;
  return Math.min(100, Math.round((done * 100) / total));
});
const progressStatus = computed(() => {
  if (status.phase === 'error') return 'exception';
  if (status.phase === 'stopped') return 'warning';
  if (status.phase === 'done') return 'success';
  return undefined;
});
const statusTagType = computed(() => {
  if (running.value) return 'primary';
  if (status.phase === 'error') return 'danger';
  if (status.phase === 'stopped') return 'warning';
  if (status.phase === 'done') return 'success';
  return 'info';
});
const statusLabel = computed(() => {
  if (running.value) return status.interruptRequested ? '停止中' : '运行中';
  return status.message || status.phase || '空闲';
});
const progressDetail = computed(() => {
  const msg = status.message || '';
  if (running.value && status.currentInstId) {
    return `${msg} · ${status.currentInstId} / ${status.currentBar || ''}`;
  }
  return msg || '—';
});
const logText = computed(() => (status.recentLogs?.length ? status.recentLogs.join('\n') : '暂无日志'));
const filteredCandidates = computed(() => {
  const q = instFilter.value.trim().toUpperCase();
  if (!q) return candidates.value;
  return candidates.value.filter((c) => c.instId.toUpperCase().includes(q));
});
const effectiveSelectedCount = computed(() => {
  if (selectMode.value === 'manual') return selectedInstIds.value.length;
  return candidates.value.length;
});

function formatVol(v: number) {
  const n = Number(v) || 0;
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}K`;
  return String(Math.round(n));
}

function applyStatus(data?: SyncStatus) {
  if (!data) return;
  Object.assign(status, {
    running: !!data.running,
    interruptRequested: !!data.interruptRequested,
    phase: data.phase ?? 'idle',
    message: data.message ?? '',
    startTime: data.startTime ?? '',
    endTime: data.endTime ?? '',
    barTypes: data.barTypes ?? [],
    minQuoteVol: data.minQuoteVol,
    totalInst: Number(data.totalInst ?? 0) || 0,
    processedInst: Number(data.processedInst ?? 0) || 0,
    okInst: Number(data.okInst ?? 0) || 0,
    failInst: Number(data.failInst ?? 0) || 0,
    currentInstId: data.currentInstId ?? '',
    currentBar: data.currentBar ?? '',
    insertedRows: Number(data.insertedRows ?? 0) || 0,
    skippedSeries: Number(data.skippedSeries ?? 0) || 0,
    startedAt: data.startedAt ?? '',
    finishedAt: data.finishedAt ?? '',
    percent: Number(data.percent ?? 0) || 0,
    failedInstIds: Array.isArray(data.failedInstIds) ? data.failedInstIds : [],
    recentLogs: Array.isArray(data.recentLogs) ? data.recentLogs : [],
  });
}

async function refreshStatus(showLoading = false) {
  if (showLoading) statusLoading.value = true;
  try {
    const res = await post<{ result?: boolean; data?: SyncStatus }>({
      url: '/okx/okxHistorySyncStatus',
      data: {},
    });
    applyStatus(res?.data);
    await nextTick();
    scrollLogsToBottom();
  } catch {
    /* ignore */
  } finally {
    if (showLoading) statusLoading.value = false;
  }
}

async function loadCandidates() {
  candidatesLoading.value = true;
  try {
    const res = await post<{ result?: boolean; data?: Candidate[]; msg?: string }>({
      url: '/okx/okxHistorySyncCandidates',
      data: {
        minQuoteVol: minQuoteVolM.value * 1_000_000,
        includeLiveTraded: includeLiveTraded.value,
      },
    });
    if (res?.result === false) {
      ElMessage.error(res.msg || '加载候选失败');
      return;
    }
    candidates.value = Array.isArray(res?.data) ? res.data : [];
    if (selectMode.value === 'auto') {
      selectedInstIds.value = candidates.value.map((c) => c.instId);
    } else {
      const set = new Set(candidates.value.map((c) => c.instId));
      selectedInstIds.value = selectedInstIds.value.filter((id) => set.has(id));
    }
  } catch {
    ElMessage.error('加载候选失败');
  } finally {
    candidatesLoading.value = false;
  }
}

function selectAllFiltered() {
  const set = new Set(selectedInstIds.value);
  for (const c of filteredCandidates.value) set.add(c.instId);
  selectedInstIds.value = [...set];
}

function clearSelection() {
  selectedInstIds.value = [];
}

function scrollLogsToBottom() {
  const el = logBoxRef.value;
  if (el) el.scrollTop = el.scrollHeight;
}

const POLL_MS = 5000;

/** 从后端进度快照恢复表单条件（页面刷新后接回未完成任务） */
function restoreFormFromStatus(data?: SyncStatus) {
  if (!data) return;
  const start = data.startTime ? String(data.startTime).slice(0, 10) : '';
  const end = data.endTime ? String(data.endTime).slice(0, 10) : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end)) {
    dateRange.value = [start, end];
  }
  if (Array.isArray(data.barTypes) && data.barTypes.length) {
    barTypes.value = data.barTypes.map((b) => String(b));
  }
  const vol = Number(data.minQuoteVol ?? 0);
  if (vol > 0) {
    minQuoteVolM.value = Math.max(1, Math.round(vol / 1_000_000));
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(() => {
    void refreshStatus().then(() => {
      if (!status.running) stopPolling();
    });
  }, POLL_MS);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function onStart() {
  if (!dateRange.value?.[0] || !dateRange.value?.[1]) {
    ElMessage.warning('请选择日期区间');
    return;
  }
  if (!barTypes.value.length) {
    ElMessage.warning('请至少选择一个 K 线周期');
    return;
  }
  if (selectMode.value === 'manual' && selectedInstIds.value.length === 0) {
    ElMessage.warning('请至少选择一个合约');
    return;
  }
  if (selectMode.value === 'auto' && candidates.value.length === 0) {
    await loadCandidates();
    if (candidates.value.length === 0) {
      ElMessage.warning('当前条件下无候选合约');
      return;
    }
  }

  const start = dateRange.value[0];
  const end = dateRange.value[1];
  const count =
    selectMode.value === 'manual' ? selectedInstIds.value.length : candidates.value.length;
  confirmText.value = `将拉取 ${start} ～ ${end}，周期 ${barTypes.value.join(',')}，约 ${count} 个合约。确认开始？`;
  confirmVisible.value = true;
}

async function doStart() {
  if (!dateRange.value?.[0] || !dateRange.value?.[1]) {
    confirmVisible.value = false;
    return;
  }
  const start = dateRange.value[0];
  const end = dateRange.value[1];
  starting.value = true;
  try {
    const body: Record<string, unknown> = {
      startTime: `${start} 00:00:00`,
      endTime: `${end} 23:59:59`,
      barTypes: [...barTypes.value],
      minQuoteVol: minQuoteVolM.value * 1_000_000,
      includeLiveTraded: includeLiveTraded.value,
    };
    if (selectMode.value === 'manual') {
      body.instIds = [...selectedInstIds.value];
    }
    const res = await post<{ result?: boolean; data?: { started?: boolean }; msg?: string }>({
      url: '/okx/okxHistorySyncStart',
      data: body,
    });
    if (res?.result === false) {
      ElMessage.error(res.msg || '启动失败');
      return;
    }
    confirmVisible.value = false;
    ElMessage.success('已启动拉取');
    await refreshStatus();
    startPolling();
  } catch {
    ElMessage.error('启动失败');
  } finally {
    starting.value = false;
  }
}

async function onStop() {
  stopping.value = true;
  try {
    await post({ url: '/okx/okxHistorySyncStop', data: {} });
    ElMessage.info('已请求停止');
    await refreshStatus();
  } catch {
    ElMessage.error('停止失败');
  } finally {
    stopping.value = false;
  }
}

watch(minQuoteVolM, () => {
  if (!running.value) void loadCandidates();
});
watch(includeLiveTraded, () => {
  if (!running.value) void loadCandidates();
});

onMounted(async () => {
  await refreshStatus();
  if (status.running) {
    restoreFormFromStatus(status);
    ElMessage.info('已接回未完成的拉取任务');
    startPolling();
  }
  await loadCandidates();
});

onBeforeUnmount(() => {
  stopPolling();
});
</script>

<style scoped>
.hist-sync-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  min-height: 100%;
  box-sizing: border-box;
}

.hist-sync-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.hist-sync-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hist-sync-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.hist-sync-toolbar__range {
  width: 260px;
  flex: 0 0 260px;
}

.hist-sync-toolbar__range :deep(.el-date-editor) {
  width: 260px !important;
  max-width: 100%;
  box-sizing: border-box;
}

.hist-sync-toolbar__bars {
  display: inline-flex;
  flex-wrap: nowrap;
  gap: 4px;
}

.hist-sync-toolbar__bars :deep(.el-checkbox) {
  margin-right: 8px;
}

.hist-sync-toolbar__vol {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.hist-sync-toolbar__vol :deep(.el-input-number) {
  width: 110px;
}

.hist-sync-toolbar__muted {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.hist-sync-toolbar__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.hist-sync-toolbar__actions {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-left: auto;
}

.hist-sync-form__inst {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.hist-sync-form__inst-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.hist-sync-form__inst-filter {
  width: 200px;
  max-width: 100%;
}

.hist-sync-inst-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 4px 8px;
  max-height: 280px;
  overflow: auto;
  padding: 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-blank);
}

.hist-sync-inst-item {
  margin-right: 0 !important;
  height: auto;
  align-items: flex-start;
}

.hist-sync-inst-item :deep(.el-checkbox__label) {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  white-space: normal;
  line-height: 1.3;
}

.hist-sync-inst-item__vol {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.hist-sync-progress {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hist-sync-progress__meta {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.hist-sync-stats {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 8px 16px;
}

.hist-sync-stats__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
}

.hist-sync-stats__label {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.hist-sync-failed {
  font-size: 12px;
  color: var(--el-color-danger);
  word-break: break-all;
}

.hist-sync-logs {
  margin: 0;
  max-height: 320px;
  overflow: auto;
  padding: 10px 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  background: #1e1e1e;
  color: #d4d4d4;
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-all;
}

.hist-sync-confirm-dialog__text {
  margin: 0;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

@media (max-width: 768px) {
  .hist-sync-toolbar__range {
    width: 100%;
    flex: 1 1 100%;
  }

  .hist-sync-toolbar__range :deep(.el-date-editor) {
    width: 100% !important;
  }

  .hist-sync-toolbar__actions {
    margin-left: 0;
    width: 100%;
  }
}
</style>
