<template>
  <div class="hist-sync-page lp-glass-page">
    <el-card shadow="never" class="hist-sync-card">
      <template #header>
        <div class="hist-sync-card__head">
          <span>OKX SWAP K 线拉取</span>
          <el-tag :type="statusTagType" size="large" class="hist-sync-status-tag">{{ statusLabel }}</el-tag>
        </div>
      </template>

      <div class="hist-sync-form">
        <div class="hist-sync-toolbar hist-sync-toolbar--logs">
          <el-date-picker
            v-model="logDateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="日志开始"
            end-placeholder="日志结束"
            value-format="YYYY-MM-DD"
            :clearable="true"
            size="default"
            class="hist-sync-toolbar__range"
          />
          <el-select v-model="logSourceDraft" clearable placeholder="来源" size="default" class="hist-sync-filter-select">
            <el-option label="全部来源" value="" />
            <el-option label="定时" value="scheduled" />
            <el-option label="手动" value="manual" />
          </el-select>
          <el-select v-model="logActionDraft" clearable placeholder="动作" size="default" class="hist-sync-filter-select">
            <el-option label="全部动作" value="" />
            <el-option v-for="a in logActionOptions" :key="a" :label="a" :value="a" />
          </el-select>
          <el-select v-model="logBarDraft" clearable placeholder="周期" size="default" class="hist-sync-filter-select hist-sync-filter-select--bar">
            <el-option label="全部周期" value="" />
            <el-option v-for="b in logBarOptions" :key="b" :label="b" :value="b" />
          </el-select>
          <el-input
            v-model="logSymbolDraft"
            clearable
            size="default"
            placeholder="代币名称"
            class="hist-sync-filter-symbol"
            @keyup.enter="applyLogQuery"
          />
          <div class="hist-sync-toolbar__actions">
            <button type="button" class="lp-pill-btn" @click="applyLogQuery">查询</button>
            <button type="button" class="lp-pill-btn" :disabled="starting" @click="openPullDialog">拉取 K 线</button>
          </div>
        </div>
        <div class="hist-sync-toolbar__hint">
          显示 {{ logPageStart }}–{{ logPageEnd }} 条，共 {{ displayLogRows.length }} / {{ logRows.length }} 条
        </div>
      </div>
    </el-card>

    <el-dialog
      v-model="pullDialogVisible"
      title="拉取 K 线"
      width="920px"
      align-center
      append-to-body
      :close-on-click-modal="false"
      :z-index="3900"
      class="hist-sync-pull-dialog lp-glass-dialog"
    >
      <div class="hist-sync-pull">
        <section class="hist-sync-panel">
          <h3 class="hist-sync-panel__title">拉取条件</h3>
          <div class="hist-sync-fields">
            <div class="hist-sync-field">
              <span class="hist-sync-field__label">日期区间</span>
              <el-date-picker
                v-model="dateRange"
                type="daterange"
                range-separator="至"
                start-placeholder="开始"
                end-placeholder="结束"
                value-format="YYYY-MM-DD"
                :disabled="running"
                :clearable="false"
                size="default"
                class="hist-sync-toolbar__range"
              />
            </div>
            <div class="hist-sync-field">
              <span class="hist-sync-field__label">K 线周期</span>
              <el-checkbox-group v-model="barTypes" :disabled="running" class="hist-sync-toolbar__bars">
                <el-checkbox value="1m">1m</el-checkbox>
                <el-checkbox value="5m">5m</el-checkbox>
                <el-checkbox value="15m">15m</el-checkbox>
                <el-checkbox value="1H">1H</el-checkbox>
                <el-checkbox value="4H">4H</el-checkbox>
                <el-checkbox value="1D">1D</el-checkbox>
              </el-checkbox-group>
            </div>
            <div class="hist-sync-field">
              <span class="hist-sync-field__label">成交额门槛</span>
              <div class="hist-sync-field__inline">
                <el-input-number
                  v-model="minQuoteVolM"
                  :min="1"
                  :max="500"
                  :step="5"
                  :disabled="running"
                  controls-position="right"
                  size="default"
                />
                <span class="hist-sync-toolbar__muted">百万 / 24h</span>
                <el-tooltip
                  content="把实盘已经交易过的合约也加入候选，即使 24 小时成交额没到门槛"
                  placement="top"
                  effect="light"
                  teleported
                  popper-class="lp-overflow-tooltip"
                >
                  <el-checkbox v-model="includeLiveTraded" :disabled="running">
                    并入 LIVE
                  </el-checkbox>
                </el-tooltip>
              </div>
            </div>
            <div class="hist-sync-field">
              <span class="hist-sync-field__label">选币方式</span>
              <div class="hist-sync-field__inline">
                <el-radio-group v-model="selectMode" :disabled="running" size="default" class="hist-sync-mode">
                  <el-radio-button value="auto">自动</el-radio-button>
                  <el-radio-button value="manual">手动</el-radio-button>
                </el-radio-group>
                <el-button size="default" :disabled="running" :loading="candidatesLoading" @click="loadCandidates">
                  刷新候选
                </el-button>
                <span class="hist-sync-toolbar__hint">候选 {{ candidates.length }} · 选 {{ effectiveSelectedCount }}</span>
              </div>
            </div>
          </div>

          <div v-if="selectMode === 'manual'" class="hist-sync-form__inst">
            <div class="hist-sync-form__inst-tools">
              <el-input
                v-model="instFilter"
                clearable
                size="default"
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
        </section>

        <section class="hist-sync-panel">
          <div class="hist-sync-panel__head">
            <h3 class="hist-sync-panel__title">拉取进度</h3>
            <el-tag :type="dialogStatusTagType" size="large" class="hist-sync-status-tag">{{ dialogStatusLabel }}</el-tag>
          </div>
          <div class="hist-sync-progress">
            <div class="hist-sync-progress__bar">
              <el-progress
                :percentage="dialogPercent"
                :status="dialogProgressStatus"
                :stroke-width="12"
                :show-text="false"
                striped
                :striped-flow="running"
              />
              <span class="hist-sync-progress__pct">{{ dialogPercentLabel }}</span>
            </div>
            <p class="hist-sync-progress__meta">{{ dialogProgressDetail }}</p>
            <div class="hist-sync-stats">
              <div class="hist-sync-stats__item">
                <span class="hist-sync-stats__label">合约进度</span>
                <span>{{ dialogStat(status.processedInst, status.totalInst) }}</span>
              </div>
              <div class="hist-sync-stats__item">
                <span class="hist-sync-stats__label">成功 / 失败</span>
                <span>{{ dialogStat(status.okInst, status.failInst, ' / ') }}</span>
              </div>
              <div class="hist-sync-stats__item">
                <span class="hist-sync-stats__label">写入行数≈</span>
                <span>{{ dialogNum(status.insertedRows) }}</span>
              </div>
              <div class="hist-sync-stats__item">
                <span class="hist-sync-stats__label">已跳过序列</span>
                <span>{{ dialogNum(status.skippedSeries) }}</span>
              </div>
              <div class="hist-sync-stats__item">
                <span class="hist-sync-stats__label">当前</span>
                <span>{{ dialogShowsJob ? ((status.currentInstId || '—') + ' ' + (status.currentBar || '')).trim() : '—' }}</span>
              </div>
              <div class="hist-sync-stats__item">
                <span class="hist-sync-stats__label">区间</span>
                <span>{{ dialogShowsJob ? ((status.startTime || '—') + ' ～ ' + (status.endTime || '—')) : '—' }}</span>
              </div>
              <div class="hist-sync-stats__item">
                <span class="hist-sync-stats__label">起止</span>
                <span>{{ dialogShowsJob ? ((status.startedAt || '—') + ' → ' + (status.finishedAt || '—')) : '—' }}</span>
              </div>
            </div>
            <div v-if="dialogShowsJob && status.failedInstIds?.length" class="hist-sync-failed">
              失败合约：{{ status.failedInstIds.join(', ') }}
            </div>
          </div>
        </section>
      </div>
      <template #footer>
        <el-button size="default" :loading="statusLoading" @click="refreshStatus(true)">刷新状态</el-button>
        <el-button size="default" type="danger" plain :loading="stopping" :disabled="!running" @click="onStop">
          停止
        </el-button>
        <el-button size="default" @click="pullDialogVisible = false">关闭</el-button>
        <el-button size="default" type="primary" :loading="starting" :disabled="running" @click="onStart">
          开始拉取
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="confirmVisible"
      title="确认拉取"
      width="420px"
      align-center
      append-to-body
      :close-on-click-modal="false"
      :z-index="4100"
      class="hist-sync-confirm-dialog"
    >
      <p class="hist-sync-confirm-dialog__text">{{ confirmText }}</p>
      <template #footer>
        <el-button @click="confirmVisible = false">取消</el-button>
        <el-button type="primary" :loading="starting" @click="doStart">开始</el-button>
      </template>
    </el-dialog>

    <el-card id="hist-sync-logs" shadow="never" class="hist-sync-card hist-sync-card--logs">
      <template #header>
        <div class="hist-sync-card__head">
          <span>拉取日志</span>
          <span class="hist-sync-toolbar__muted">定时任务与手动拉取共用，已入库 · {{ logRows.length }} 条</span>
        </div>
      </template>
      <div ref="logBoxRef" class="hist-sync-logs">
        <el-table
          ref="logTableRef"
          :data="pagedLogRows"
          stripe
          height="100%"
          class="hist-sync-log-table"
          empty-text="暂无日志"
          style="width: 100%"
          :default-sort="{ prop: 'time', order: 'descending' }"
          @sort-change="onLogSortChange"
        >
          <el-table-column prop="time" label="时间" min-width="190" sortable="custom" />
          <el-table-column label="来源" min-width="100" align="center">
            <template #default="{ row }">
              <el-tag size="small" effect="plain" :type="row.source === 'scheduled' ? 'success' : 'info'">
                {{ row.source === 'scheduled' ? '定时' : '手动' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="动作" min-width="100" align="center">
            <template #default="{ row }">
              <el-tag v-if="row.action" size="small" effect="plain" :type="logActionType(row.action)">
                {{ row.action }}
              </el-tag>
              <span v-else>—</span>
            </template>
          </el-table-column>
          <el-table-column label="代币" min-width="170" show-overflow-tooltip>
            <template #default="{ row }">{{ row.symbol || '—' }}</template>
          </el-table-column>
          <el-table-column label="周期" min-width="100" align="center">
            <template #default="{ row }">{{ row.bar || '—' }}</template>
          </el-table-column>
          <el-table-column label="已有 / 应有" min-width="140" align="right">
            <template #default="{ row }">{{ row.ratio || '—' }}</template>
          </el-table-column>
          <el-table-column label="成功" min-width="90" align="right">
            <template #default="{ row }">{{ row.ok || '—' }}</template>
          </el-table-column>
          <el-table-column label="失败" min-width="90" align="right">
            <template #default="{ row }">{{ row.fail || '—' }}</template>
          </el-table-column>
          <el-table-column label="写入" min-width="110" align="right">
            <template #default="{ row }">{{ row.inserted || '—' }}</template>
          </el-table-column>
          <el-table-column label="跳过" min-width="90" align="right">
            <template #default="{ row }">{{ row.skipped || '—' }}</template>
          </el-table-column>
          <el-table-column prop="detail" label="说明" min-width="280" show-overflow-tooltip />
        </el-table>
      </div>
      <div class="hist-sync-pager">
        <el-pagination
          v-model:current-page="logPage.current"
          v-model:page-size="logPage.size"
          :total="displayLogRows.length"
          :page-sizes="[20, 50, 100, 200]"
          layout="total, sizes, prev, pager, next, jumper"
          background
        />
      </div>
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
  recentLogRows?: LogRow[];
};

type LogRow = {
  id?: number;
  time: string;
  source: string;
  level?: string;
  message: string;
};

const dateRange = ref<[string, string]>([
  dayjs().subtract(27, 'day').format('YYYY-MM-DD'),
  dayjs().format('YYYY-MM-DD'),
]);
const barTypes = ref<string[]>(['5m', '15m', '1H', '4H', '1D']);
const minQuoteVolM = ref(1);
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
const pullDialogVisible = ref(false);
const logBoxRef = ref<HTMLElement | null>(null);
const logTableRef = ref<{ doLayout?: () => void } | null>(null);
let logTableRo: ResizeObserver | null = null;

function relayoutLogTable() {
  void nextTick(() => logTableRef.value?.doLayout?.());
}
const logDateRange = ref<[string, string] | null>(null);
const logSourceDraft = ref('');
const logActionDraft = ref('');
const logBarDraft = ref('');
const logSymbolDraft = ref('');
const logQuery = ref({
  dateRange: null as [string, string] | null,
  source: '',
  action: '',
  bar: '',
  symbol: '',
});
const logActionOptions = ['开始', '拉取', '跳过', '进度', '完成', '失败', '停止'];
const logBarOptions = ['1m', '5m', '15m', '1H', '4H', '1D'];
const logPage = reactive({ current: 1, size: 20 });
const logSortOrder = ref<'ascending' | 'descending'>('descending');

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
  recentLogRows: [],
});

let pollTimer: ReturnType<typeof setTimeout> | null = null;

const running = computed(() => !!status.running);
const pinProgress = ref(false);
const dialogShowsJob = computed(() => running.value || pinProgress.value);
const progressPercent = computed(() => {
  const p = Number(status.percent ?? 0);
  if (Number.isFinite(p) && p > 0) return Math.min(100, Math.round(p));
  const total = Number(status.totalInst ?? 0);
  const done = Number(status.processedInst ?? 0);
  if (total <= 0) return running.value ? 2 : 0;
  return Math.min(100, Math.round((done * 100) / total));
});
const dialogPercent = computed(() => (dialogShowsJob.value ? progressPercent.value : 0));
const dialogPercentLabel = computed(() => (dialogShowsJob.value ? `${dialogPercent.value}%` : '未开始'));
const dialogProgressStatus = computed(() => (dialogShowsJob.value ? progressStatus.value : undefined));
const dialogStatusTagType = computed(() => (dialogShowsJob.value ? statusTagType.value : 'info'));
const dialogStatusLabel = computed(() => (dialogShowsJob.value ? statusLabel.value : '未开始'));
const dialogProgressDetail = computed(() =>
  dialogShowsJob.value ? progressDetail.value : '设置条件后点击「开始拉取」',
);
function dialogNum(v: unknown) {
  if (!dialogShowsJob.value) return '—';
  if (v === 0 || v === '0') return '0';
  return v == null || v === '' ? '—' : String(v);
}
function dialogStat(a: unknown, b: unknown, sep = '/') {
  if (!dialogShowsJob.value) return '—';
  return `${a ?? 0}${sep}${b ?? 0}`;
}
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
const logRows = computed<LogView[]>(() => {
  if (Array.isArray(status.recentLogRows) && status.recentLogRows.length) {
    return status.recentLogRows.map((r, i) =>
      toLogView({
        id: r.id ?? i,
        time: r.time || '',
        source: r.source === 'scheduled' ? 'scheduled' : 'manual',
        level: r.level || 'info',
        message: r.message || '',
      }),
    );
  }
  const lines = status.recentLogs || [];
  return lines
    .map((line, i) => {
      const m = String(line || '').match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}|\d{2}:\d{2}:\d{2})\s+(.*)$/);
      const time = m ? m[1] : '';
      const message = m ? m[2] : String(line || '');
      const scheduled = /定时/.test(message);
      return toLogView({
        id: i,
        time,
        source: scheduled ? 'scheduled' : 'manual',
        level: 'info',
        message,
      });
    })
    .filter((r) => r.message);
});

const displayLogRows = computed(() => {
  const q = logQuery.value;
  const rows = logRows.value.filter((row) => {
    if (q.source && row.source !== q.source) return false;
    if (q.action && row.action !== q.action) return false;
    if (q.bar && row.bar !== q.bar) return false;
    const sym = (q.symbol || '').trim().toUpperCase();
    if (sym) {
      const hay = `${row.symbol || ''} ${row.instId || ''}`.toUpperCase();
      if (!hay.includes(sym)) return false;
    }
    if (q.dateRange && q.dateRange[0] && q.dateRange[1]) {
      const day = String(row.time || '').slice(0, 10);
      if (day && (day < q.dateRange[0] || day > q.dateRange[1])) return false;
    }
    return true;
  });
  const ascending = logSortOrder.value === 'ascending';
  return [...rows].sort((a, b) => compareLogRows(a, b, ascending));
});

const logPageStart = computed(() => {
  if (!displayLogRows.value.length) return 0;
  return (logPage.current - 1) * logPage.size + 1;
});
const logPageEnd = computed(() =>
  Math.min(logPage.current * logPage.size, displayLogRows.value.length),
);
const pagedLogRows = computed(() => {
  const start = (logPage.current - 1) * logPage.size;
  return displayLogRows.value.slice(start, start + logPage.size);
});

function compareLogRows(a: LogView, b: LogView, ascending: boolean) {
  const ta = String(a.time || '');
  const tb = String(b.time || '');
  let cmp = ta < tb ? -1 : ta > tb ? 1 : 0;
  if (cmp === 0) {
    cmp = Number(a.id ?? 0) - Number(b.id ?? 0);
  }
  return ascending ? cmp : -cmp;
}

function onLogSortChange(payload: { prop?: string; order?: string | null }) {
  if (payload.prop && payload.prop !== 'time') return;
  logSortOrder.value = payload.order === 'ascending' ? 'ascending' : 'descending';
  logPage.current = 1;
}

function applyLogQuery() {
  logQuery.value = {
    dateRange: logDateRange.value ? [...logDateRange.value] as [string, string] : null,
    source: logSourceDraft.value,
    action: logActionDraft.value,
    bar: logBarDraft.value,
    symbol: logSymbolDraft.value,
  };
  logPage.current = 1;
}
const filteredCandidates = computed(() => {
  const q = instFilter.value.trim().toUpperCase();
  if (!q) return candidates.value;
  return candidates.value.filter((c) => c.instId.toUpperCase().includes(q));
});
const effectiveSelectedCount = computed(() => {
  if (selectMode.value === 'manual') return selectedInstIds.value.length;
  return candidates.value.length;
});

type LogView = LogRow & {
  action: string;
  instId: string;
  symbol: string;
  bar: string;
  ratio: string;
  ok: string;
  fail: string;
  inserted: string;
  skipped: string;
  detail: string;
};

function shortInst(inst: string) {
  return String(inst || '').replace(/-USDT-SWAP$/i, '');
}

function formatBar(bar: string) {
  const raw = String(bar || '');
  const key = raw.toLowerCase();
  if (key === '1h') return '1H';
  if (key === '4h') return '4H';
  if (key === '1d') return '1D';
  return raw || '';
}

function logActionType(action: string) {
  if (action === '完成') return 'success';
  if (action === '失败') return 'danger';
  if (action === '停止' || action === '跳过') return 'warning';
  if (action === '拉取' || action === '进度') return 'primary';
  return 'info';
}

function parseLogMessage(message: string): Omit<LogView, keyof LogRow> {
  const msg = String(message || '');
  const empty = {
    action: '',
    instId: '',
    symbol: '',
    bar: '',
    ratio: '',
    ok: '',
    fail: '',
    inserted: '',
    skipped: '',
    detail: msg,
  };
  let m = msg.match(/^跳过\s+(\S+)\s+(\S+)\s+已有\s+(\d+)\/(\d+)/);
  if (m) {
    return {
      ...empty,
      action: '跳过',
      instId: m[1],
      symbol: shortInst(m[1]),
      bar: formatBar(m[2]),
      ratio: `${m[3]} / ${m[4]}`,
      detail: '库内已齐，未再拉',
    };
  }
  m = msg.match(/^拉取\s+(\S+)\s+(\S+)\s+库内\s+(\d+)\/(\d+)/);
  if (m) {
    return {
      ...empty,
      action: '拉取',
      instId: m[1],
      symbol: shortInst(m[1]),
      bar: formatBar(m[2]),
      ratio: `${m[3]} / ${m[4]}`,
      detail: '开始补齐缺口',
    };
  }
  m = msg.match(/^进度\s+(\d+)\/(\d+)\s+ok=(\d+)\s+fail=(\d+)\s+insert≈(\d+)\s+skip=(\d+)\s+current=(\S+)/);
  if (m) {
    return {
      ...empty,
      action: '进度',
      instId: m[7],
      symbol: shortInst(m[7]),
      bar: '',
      ratio: `${m[1]} / ${m[2]}`,
      ok: m[3],
      fail: m[4],
      inserted: m[5],
      skipped: m[6],
      detail: `合约进度 ${m[1]}/${m[2]}`,
    };
  }
  m = msg.match(/^完成：ok=(\d+)\s+fail=(\d+)\s+insertIgnore≈(\d+)\s+skippedSeries=(\d+)/);
  if (m) {
    return {
      ...empty,
      action: '完成',
      ok: m[1],
      fail: m[2],
      inserted: m[3],
      skipped: m[4],
      detail: '本轮同步结束',
    };
  }
  m = msg.match(/^失败\s+(\S+):\s*(.*)$/);
  if (m) {
    return {
      ...empty,
      action: '失败',
      instId: m[1],
      symbol: shortInst(m[1]),
      detail: m[2] || '拉取失败',
    };
  }
  m = msg.match(/^开始同步\s+(.+?)\s+~\s+(.+?)\s+bars=(\S+)\s+insts=(\d+)\s+minVol=([\d.]+)/);
  if (m) {
    return {
      ...empty,
      action: '开始',
      ok: '',
      detail: `${m[1]} ～ ${m[2]} · ${m[3]} · ${m[4]} 个合约`,
    };
  }
  m = msg.match(/^已停止于\s+(\d+)\/(\d+)/);
  if (m) {
    return {
      ...empty,
      action: '停止',
      ratio: `${m[1]} / ${m[2]}`,
      detail: msg,
    };
  }
  if (msg.includes('开始新的 K 线拉取任务')) {
    return { ...empty, action: '开始', detail: '手动启动' };
  }
  if (msg.includes('定时任务') || msg.includes('定时拉取')) {
    return { ...empty, action: '开始', detail: msg.replace(/=+/g, '').trim() };
  }
  if (msg.includes('收到停止请求')) {
    return { ...empty, action: '停止', detail: msg };
  }
  if (msg.includes('无符合条件') || msg.includes('未选择') || msg.includes('时间非法') || msg.startsWith('异常')) {
    return { ...empty, action: '失败', detail: msg };
  }
  return empty;
}

function toLogView(row: LogRow): LogView {
  return { ...row, ...parseLogMessage(row.message || '') };
}

function openPullDialog() {
  pinProgress.value = !!status.running;
  pullDialogVisible.value = true;
  if (!candidates.value.length && !candidatesLoading.value) {
    void loadCandidates();
  }
}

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
    recentLogRows: Array.isArray(data.recentLogRows) ? data.recentLogRows : [],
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
  if (!el) return;
  const wrap = el.querySelector('.el-scrollbar__wrap, .el-table__body-wrapper') as HTMLElement | null;
  const target = wrap || el;
  target.scrollTop = target.scrollHeight;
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
  const schedule = () => {
    pollTimer = setTimeout(() => {
      void refreshStatus().finally(() => schedule());
    }, status.running ? POLL_MS : 15000);
  };
  schedule();
}

function stopPolling() {
  if (pollTimer) {
    clearTimeout(pollTimer);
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
    pinProgress.value = true;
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

watch(
  () => [displayLogRows.value.length, logPage.size] as const,
  () => {
    const maxPage = Math.max(1, Math.ceil(displayLogRows.value.length / logPage.size) || 1);
    if (logPage.current > maxPage) logPage.current = maxPage;
  },
);
watch(running, (v) => {
  if (v) pinProgress.value = true;
});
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
    pinProgress.value = true;
    pullDialogVisible.value = true;
    ElMessage.info('已接回未完成的拉取任务');
  }
  startPolling();
  await loadCandidates();
  relayoutLogTable();
  if (typeof ResizeObserver !== 'undefined' && logBoxRef.value) {
    logTableRo = new ResizeObserver(() => relayoutLogTable());
    logTableRo.observe(logBoxRef.value);
  }
});

onBeforeUnmount(() => {
  stopPolling();
  logTableRo?.disconnect();
  logTableRo = null;
});
</script>

<style scoped>
.hist-sync-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  overflow: hidden;
}

.hist-sync-card {
  flex: 0 0 auto;
}

.hist-sync-card--logs {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.hist-sync-card--logs :deep(.el-card__body) {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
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
  gap: 10px 12px;
}

.hist-sync-toolbar :deep(.el-date-editor.el-input__wrapper),
.hist-sync-toolbar :deep(.el-date-editor .el-input__wrapper),
.hist-sync-toolbar :deep(.el-input-number .el-input__wrapper) {
  min-height: 36px;
  height: 36px;
  box-sizing: border-box;
}

.hist-sync-toolbar .lp-pill-btn,
.hist-sync-status-tag {
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.hist-sync-status-tag {
  line-height: 34px;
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
  border: 1px solid rgba(255, 255, 255, 0.72);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.28);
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

.hist-sync-filter-select {
  width: 140px;
}

.hist-sync-filter-select--bar {
  width: 120px;
}

.hist-sync-filter-symbol {
  width: 180px;
}

.hist-sync-toolbar--logs :deep(.el-select__wrapper),
.hist-sync-toolbar--logs :deep(.el-date-editor .el-input__wrapper),
.hist-sync-toolbar--logs :deep(.el-input__wrapper) {
  min-height: 36px;
  height: 36px;
  box-sizing: border-box;
}

.hist-sync-toolbar--pull :deep(.el-date-editor .el-input__wrapper),
.hist-sync-toolbar--pull :deep(.el-input-number .el-input__wrapper) {
  min-height: 36px;
  height: 36px;
  box-sizing: border-box;
}

.hist-sync-pager {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
  padding: 10px 2px 0;
}

.hist-sync-logs {
  margin: 0;
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  width: 100%;
  height: 100%;
  max-height: none;
  overflow: hidden;
  padding: 8px;
  box-sizing: border-box;
  color: var(--lp-ink, #3A2C24);
  background: rgba(255, 250, 245, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.72);
  border-radius: 16px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.55);
}

.hist-sync-log-table {
  width: 100% !important;
  height: 100%;
  --el-table-bg-color: transparent;
  --el-table-tr-bg-color: transparent;
  --el-table-header-bg-color: rgba(255, 252, 248, 0.55);
  --el-table-row-hover-bg-color: rgba(58, 175, 154, 0.10);
  --el-table-border-color: rgba(224, 200, 176, 0.28);
  background: transparent;
}

.hist-sync-log-table :deep(.el-table__inner-wrapper),
.hist-sync-log-table :deep(.el-table__header-wrapper),
.hist-sync-log-table :deep(.el-table__body-wrapper),
.hist-sync-log-table :deep(.el-table__header),
.hist-sync-log-table :deep(.el-table__body),
.hist-sync-log-table :deep(table) {
  width: 100% !important;
  background: transparent;
}

.hist-sync-log-table :deep(th.el-table__cell) {
  font-weight: 650;
  color: #3A2C24;
  background: transparent !important;
}

.hist-sync-log-table :deep(td.el-table__cell) {
  font-size: 12px;
  color: #5a4e45;
}

.hist-sync-log-table :deep(.el-table__row--striped td.el-table__cell) {
  background: rgba(255, 255, 255, 0.28);
}

.hist-sync-log-table :deep(.el-table__empty-block) {
  background: transparent;
}


.hist-sync-confirm-dialog__text {
  margin: 0;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

.hist-sync-pull {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.hist-sync-panel {
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.72);
  background: rgba(255, 250, 245, 0.48);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.62);
  padding: 16px 18px 14px;
}

.hist-sync-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.hist-sync-panel__title {
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 650;
  letter-spacing: 0.04em;
  color: #3A2C24;
}

.hist-sync-panel__head .hist-sync-panel__title {
  margin: 0;
}

.hist-sync-fields {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hist-sync-field {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 8px 14px;
  align-items: center;
}

.hist-sync-field__label {
  font-size: 13px;
  color: #6b5c52;
  line-height: 1.3;
}

.hist-sync-field__inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  min-width: 0;
}

.hist-sync-field__inline :deep(.el-radio-button__inner),
.hist-sync-field__inline :deep(.el-button) {
  height: 36px;
  min-height: 36px;
  padding: 0 16px;
  display: inline-flex;
  align-items: center;
  box-sizing: border-box;
  line-height: 1;
}

.hist-sync-form__inst {
  margin-top: 12px;
}

.hist-sync-progress {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hist-sync-progress__bar {
  display: flex;
  align-items: center;
  gap: 12px;
}

.hist-sync-progress__bar :deep(.el-progress) {
  flex: 1 1 auto;
  min-width: 0;
}

.hist-sync-progress__pct {
  flex: 0 0 auto;
  min-width: 52px;
  text-align: right;
  font-size: 13px;
  font-weight: 650;
  color: #3A2C24;
}

.hist-sync-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px 16px;
}

.hist-sync-pull__cond {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-left: auto;
  white-space: nowrap;
}

@media (max-width: 900px) {
  .hist-sync-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .hist-sync-field {
    grid-template-columns: 1fr;
    gap: 4px;
  }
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

<style>
.hist-sync-pull-dialog.el-dialog {
  background: transparent !important;
}
.hist-sync-pull-dialog .el-dialog__header {
  margin-right: 0;
  padding: 18px 22px 8px;
  font-weight: 650;
}
.hist-sync-pull-dialog .el-dialog__body {
  padding: 8px 22px 16px;
}
.hist-sync-pull-dialog .el-dialog__footer {
  padding: 8px 22px 18px;
}
.hist-sync-pull-dialog .el-dialog__footer .el-button {
  height: 36px;
  min-height: 36px;
  padding: 0 16px;
}
</style>

