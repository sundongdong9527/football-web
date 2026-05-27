<template>
  <div class="rally-stats-page">
    <el-card shadow="never" class="rally-filter-card">
      <div class="rally-filter-row">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
          class="rally-filter-row__range"
        />
        <div class="rally-filter-row__actions">
          <el-button type="primary" :loading="scanStarting" @click="onScanClick">
            {{ scanActionLabel }}
          </el-button>
          <el-button @click="loadBatches">刷新批次</el-button>
        </div>
      </div>
      <p class="rally-filter-hint">
        规则：15m K 线，自某根<strong>检验价</strong>（低→高 80%，与回测一致）起 <strong>12 小时内</strong>检验价涨幅
        <strong>≥ 6%</strong>，且途中相对运行检验价高点的回撤 ≤ <strong>3%</strong>；起点须在「以<strong>结束点</strong>为锚向前 201 根」峰谷结构中的<strong>谷底或谷底左右 1 根 K</strong>。扫描多线程执行。
      </p>
    </el-card>

    <section v-if="lastScanSummary" class="rally-summary">
      <el-card shadow="hover" class="rally-summary-card">
        <div class="rally-summary-card__label">最近扫描批次</div>
        <div class="rally-summary-card__value">#{{ lastScanSummary.batchId }}</div>
      </el-card>
      <el-card shadow="hover" class="rally-summary-card">
        <div class="rally-summary-card__label">命中代币数</div>
        <div class="rally-summary-card__value rise">{{ lastScanSummary.hitTokenCount }}</div>
      </el-card>
      <el-card shadow="hover" class="rally-summary-card">
        <div class="rally-summary-card__label">命中事件数</div>
        <div class="rally-summary-card__value">{{ lastScanSummary.hitEventCount }}</div>
      </el-card>
      <el-card shadow="hover" class="rally-summary-card">
        <div class="rally-summary-card__label">扫描合约数</div>
        <div class="rally-summary-card__value">{{ lastScanSummary.processedInst }}/{{ lastScanSummary.totalInst }}</div>
      </el-card>
    </section>

    <div class="rally-panels">
      <el-card shadow="never" class="rally-panel">
        <template #header>扫描批次</template>
        <el-table
          :data="batches"
          stripe
          highlight-current-row
          height="320"
          empty-text="暂无批次，请选择日期后扫描"
          @current-change="onBatchSelect"
        >
          <el-table-column prop="id" label="批次" width="72" />
          <el-table-column label="区间" min-width="200">
            <template #default="{ row }">
              {{ row.startTime }} ～ {{ row.endTime }}
            </template>
          </el-table-column>
          <el-table-column prop="hitTokenCount" label="代币数" width="80" align="right" />
          <el-table-column prop="hitEventCount" label="事件数" width="80" align="right" />
          <el-table-column prop="status" label="状态" width="80" />
          <el-table-column prop="createdAt" label="创建时间" min-width="160" />
        </el-table>
      </el-card>

      <el-card shadow="never" class="rally-panel">
        <template #header>
          <div class="rally-panel__head">
            <span>命中明细{{ selectedBatchId ? `（批次 #${selectedBatchId}）` : '' }}</span>
            <el-input
              v-model="instFilter"
              clearable
              placeholder="筛选合约"
              class="rally-panel__filter"
              @change="loadHits"
              @clear="loadHits"
            />
          </div>
        </template>
        <el-table
          :data="hits"
          stripe
          height="320"
          empty-text="请选择左侧批次"
          class="rally-hit-table"
          @row-click="openHistoryCurve"
        >
          <el-table-column prop="instId" label="合约" min-width="140" show-overflow-tooltip />
          <el-table-column prop="startDtime" label="起点" min-width="158" />
          <el-table-column prop="endDtime" label="终点" min-width="158" />
          <el-table-column label="涨幅" width="88" align="right">
            <template #default="{ row }">{{ formatPct(row.risePct) }}</template>
          </el-table-column>
          <el-table-column label="最大回撤" width="96" align="right">
            <template #default="{ row }">{{ formatPct(row.maxDrawdownPct) }}</template>
          </el-table-column>
          <el-table-column prop="barCount" label="K数" width="64" align="right" />
          <el-table-column label="操作" width="88" fixed="right">
            <template #default="{ row }">
              <el-button type="primary" link @click.stop="openHistoryCurve(row)">看曲线</el-button>
            </template>
          </el-table-column>
        </el-table>
        <div v-if="selectedBatchId" class="rally-hit-pager">
          <el-pagination
            v-model:current-page="hitPage"
            v-model:page-size="hitPageSize"
            :total="hitTotal"
            layout="total, prev, pager, next"
            @current-change="loadHits"
          />
        </div>
      </el-card>
    </div>

    <el-dialog
      v-model="scanProgressVisible"
      title="拉升扫描进度"
      width="720px"
      append-to-body
      align-center
      :close-on-click-modal="false"
      :z-index="4000"
      class="rally-progress-dialog"
    >
      <p class="rally-progress-dialog__range">
        {{ scanProgress.startTime || '—' }} 至 {{ scanProgress.endTime || '—' }}
      </p>
      <div class="rally-progress-dialog__bar-wrap">
        <el-progress
          v-if="scanProgressIndeterminate"
          :percentage="100"
          :stroke-width="26"
          :indeterminate="true"
          :duration="2"
        />
        <el-progress
          v-else
          :percentage="scanProgressPercent"
          :status="scanProgressStatus"
          :stroke-width="26"
          :text-inside="true"
          striped
          :striped-flow="scanProgress.running"
        />
      </div>
      <p class="rally-progress-dialog__percent">{{ scanProgressPercentLabel }}</p>
      <p class="rally-progress-dialog__detail">{{ scanProgressDetailText }}</p>
      <template #footer>
        <el-button
          v-if="scanProgress.running"
          type="danger"
          plain
          :loading="scanInterrupting"
          @click="interruptScan"
        >
          中断扫描
        </el-button>
        <el-button v-if="scanProgress.running && scanProgressPolling" @click="closeScanProgressPanel">
          关闭进度（后台继续）
        </el-button>
        <el-button v-else type="primary" @click="scanProgressVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs';
import { ElMessage } from 'element-plus';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { post } from '@/utils/http/axios';

interface ApiEnvelope<T> {
  result?: boolean;
  msg?: string;
  data?: T;
}

interface RallyBatchRow {
  id: number;
  startTime: string;
  endTime: string;
  hitTokenCount: number;
  hitEventCount: number;
  status: string;
  createdAt: string;
}

interface RallyHitRow {
  id: number;
  batchId: number;
  instId: string;
  startDtime: string;
  endDtime: string;
  risePct: number | string;
  maxDrawdownPct: number | string;
  barCount: number;
}

interface ScanProgressData {
  running?: boolean;
  finished?: boolean;
  cancelled?: boolean;
  percent?: number;
  processedInst?: number;
  totalInst?: number;
  batchId?: number | null;
  startTime?: string;
  endTime?: string;
  currentInstId?: string;
  hitTokenCount?: number;
  hitEventCount?: number;
}

interface ScanRunResponse {
  result?: boolean;
  msg?: string;
  data?: {
    started?: boolean;
    msg?: string;
    startTime?: string;
    endTime?: string;
  };
}

interface ScanInterruptResponse {
  result?: boolean;
  msg?: string;
  data?: { interrupted?: boolean; msg?: string };
}

interface ScanSummary {
  batchId: number;
  hitTokenCount: number;
  hitEventCount: number;
  processedInst: number;
  totalInst: number;
}

const router = useRouter();
const dateRange = ref<[string, string]>([
  dayjs().subtract(7, 'day').format('YYYY-MM-DD'),
  dayjs().format('YYYY-MM-DD'),
]);
const scanStarting = ref(false);
const scanInterrupting = ref(false);
const scanProgressVisible = ref(false);
const scanProgressPolling = ref(false);
const scanProgress = reactive({
  running: false,
  finished: false,
  cancelled: false,
  percent: 0,
  processedInst: 0,
  totalInst: 0,
  batchId: null as number | null,
  startTime: '',
  endTime: '',
  currentInstId: '',
  hitTokenCount: 0,
  hitEventCount: 0,
});
let scanPollTimer: ReturnType<typeof setInterval> | null = null;
let scanWasRunning = false;
let scanLaunching = false;

const batches = ref<RallyBatchRow[]>([]);
const hits = ref<RallyHitRow[]>([]);
const selectedBatchId = ref<number | null>(null);
const instFilter = ref('');
const hitPage = ref(1);
const hitPageSize = ref(50);
const hitTotal = ref(0);
const lastScanSummary = ref<ScanSummary | null>(null);

const scanProgressPercent = computed(() => {
  const p = Number(scanProgress.percent);
  if (!Number.isFinite(p)) return 0;
  return Math.min(100, Math.max(0, Math.round(p)));
});

const scanProgressIndeterminate = computed(
  () => scanProgress.running && scanProgress.totalInst <= 0,
);

const scanProgressPercentLabel = computed(() => {
  if (scanProgressIndeterminate.value) return '正在初始化扫描…';
  if (scanProgress.cancelled && !scanProgress.running) return `已中断 ${scanProgressPercent.value}%`;
  return `${scanProgressPercent.value}%`;
});

const scanProgressStatus = computed(() => {
  if (scanProgress.running) return undefined;
  if (scanProgress.cancelled) return 'warning';
  if (scanProgress.finished || scanProgressPercent.value >= 100) return 'success';
  return undefined;
});

const scanActionLabel = computed(() =>
  scanProgress.running || scanProgressPolling.value ? '查看扫描进度' : '开始扫描',
);

const scanProgressDetailText = computed(() => {
  const { processedInst, totalInst, currentInstId, running, hitTokenCount, hitEventCount } =
    scanProgress;
  const tickPart =
    totalInst > 0
      ? `进度：${processedInst} / ${totalInst} 个合约（${scanProgressPercent.value}%）`
      : '正在加载合约列表…';
  const hitPart = `已发现：${hitTokenCount} 代币 / ${hitEventCount} 事件`;
  const cur = currentInstId ? `当前：${currentInstId}` : '';
  const state = running
    ? '运行中（12 线程）'
    : scanProgress.cancelled
      ? '已中断'
      : scanProgress.finished
        ? '已完成'
        : '未运行';
  return [tickPart, hitPart, cur, `状态：${state}`].filter(Boolean).join(' · ');
});

function formatPct(v: number | string | null | undefined): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return `${(n * 100).toFixed(2)}%`;
}

function coerceDateRange(): [string, string] | null {
  const range = dateRange.value;
  if (!range || range.length !== 2) return null;
  let s = String(range[0] ?? '').trim();
  let e = String(range[1] ?? '').trim();
  if (!dayjs(s, 'YYYY-MM-DD', true).isValid() || !dayjs(e, 'YYYY-MM-DD', true).isValid()) {
    return null;
  }
  if (dayjs(s).isAfter(e, 'day')) {
    const t = s;
    s = e;
    e = t;
  }
  return [s, e];
}

async function loadBatches() {
  try {
    const res = await post<ApiEnvelope<RallyBatchRow[]>>({
      url: '/okx/okxSmoothRallyBatchList',
      data: { page: 1, pageSize: 30 },
    });
    if (res?.result === false) {
      ElMessage.warning(String(res?.msg ?? '加载批次失败'));
      return;
    }
    batches.value = Array.isArray(res?.data) ? res.data : [];
    if (batches.value.length > 0 && !selectedBatchId.value) {
      selectedBatchId.value = batches.value[0].id;
      await loadHits();
    }
  } catch {
    ElMessage.error('无法加载扫描批次');
  }
}

async function loadHits() {
  const batchId = selectedBatchId.value;
  if (!batchId) {
    hits.value = [];
    hitTotal.value = 0;
    return;
  }
  try {
    const res = await post<
      ApiEnvelope<{ list: RallyHitRow[]; total: number; page: number; pageSize: number }>
    >({
      url: '/okx/okxSmoothRallyHitList',
      data: {
        batchId,
        page: hitPage.value,
        pageSize: hitPageSize.value,
        instId: instFilter.value.trim() || undefined,
      },
    });
    if (res?.result === false) {
      ElMessage.warning(String(res?.msg ?? '加载明细失败'));
      return;
    }
    const payload = res?.data;
    hits.value = Array.isArray(payload?.list) ? payload.list : [];
    hitTotal.value = Number(payload?.total ?? 0) || 0;
  } catch {
    ElMessage.error('无法加载命中明细');
  }
}

function onBatchSelect(row: RallyBatchRow | null | undefined) {
  if (!row?.id) return;
  selectedBatchId.value = row.id;
  hitPage.value = 1;
  void loadHits();
}

function stopScanPolling() {
  scanProgressPolling.value = false;
  if (scanPollTimer != null) {
    clearInterval(scanPollTimer);
    scanPollTimer = null;
  }
}

function applyScanProgress(d: ScanProgressData | undefined) {
  if (!d) return;
  if (scanLaunching && !d.running) return;
  scanProgress.running = Boolean(d.running);
  scanProgress.finished = Boolean(d.finished);
  scanProgress.cancelled = Boolean(d.cancelled);
  scanProgress.percent = Number(d.percent ?? 0) || 0;
  scanProgress.processedInst = Number(d.processedInst ?? 0) || 0;
  scanProgress.totalInst = Number(d.totalInst ?? 0) || 0;
  scanProgress.batchId = d.batchId != null ? Number(d.batchId) : null;
  if (d.startTime) scanProgress.startTime = String(d.startTime);
  if (d.endTime) scanProgress.endTime = String(d.endTime);
  scanProgress.currentInstId = d.currentInstId ? String(d.currentInstId) : '';
  scanProgress.hitTokenCount = Number(d.hitTokenCount ?? 0) || 0;
  scanProgress.hitEventCount = Number(d.hitEventCount ?? 0) || 0;
}

async function fetchScanProgressSnapshot(): Promise<ScanProgressData | undefined> {
  try {
    const res = await post<{ result?: boolean; data?: ScanProgressData; msg?: string }>({
      url: '/okx/okxSmoothRallyScanProgress',
      data: {},
    });
    if (res?.result === false) return undefined;
    const data = res?.data;
    applyScanProgress(data);
    return data;
  } catch {
    return undefined;
  }
}

function resetScanProgressUi(start: string, end: string) {
  scanProgress.startTime = `${start} 00:00:00`;
  scanProgress.endTime = `${end} 23:59:59`;
  scanProgress.percent = 0;
  scanProgress.processedInst = 0;
  scanProgress.totalInst = 0;
  scanProgress.running = true;
  scanProgress.finished = false;
  scanProgress.cancelled = false;
  scanProgress.currentInstId = '';
  scanProgress.batchId = null;
  scanProgress.hitTokenCount = 0;
  scanProgress.hitEventCount = 0;
}

async function showScanProgressPanel() {
  scanProgressVisible.value = true;
  await nextTick();
  if (!scanProgressPolling.value) {
    startScanPolling();
  } else {
    void pollScanProgressOnce(true);
  }
}

async function pollScanProgressOnce(force = false) {
  if (!force && !scanProgressPolling.value) return;
  const data = await fetchScanProgressSnapshot();
  if (!data) return;
  const running = Boolean(data.running);
  if (scanWasRunning && !running) {
    if (data.cancelled) {
      ElMessage.warning('扫描已中断');
    } else if (data.finished) {
      ElMessage.success('扫描已完成');
    }
    if (data.batchId) {
      lastScanSummary.value = {
        batchId: Number(data.batchId),
        hitTokenCount: Number(data.hitTokenCount ?? 0),
        hitEventCount: Number(data.hitEventCount ?? 0),
        processedInst: Number(data.processedInst ?? 0),
        totalInst: Number(data.totalInst ?? 0),
      };
      selectedBatchId.value = Number(data.batchId);
      await loadBatches();
      await loadHits();
    }
  }
  scanWasRunning = running;
  if (!running && scanProgress.finished) {
    stopScanPolling();
  }
}

function startScanPolling() {
  if (scanPollTimer != null) {
    clearInterval(scanPollTimer);
    scanPollTimer = null;
  }
  scanProgressPolling.value = true;
  scanWasRunning = true;
  void pollScanProgressOnce(true);
  scanPollTimer = setInterval(() => void pollScanProgressOnce(), 1500);
}

function closeScanProgressPanel() {
  scanProgressVisible.value = false;
}

async function interruptScan() {
  if (!scanProgress.running || scanInterrupting.value) return;
  scanInterrupting.value = true;
  try {
    const res = await post<ScanInterruptResponse>({
      url: '/okx/okxSmoothRallyScanInterrupt',
      data: {},
    });
    const interrupted = res?.data?.interrupted === true;
    if (res?.result === false || !interrupted) {
      ElMessage.warning(res?.data?.msg ?? res?.msg ?? '未能中断扫描');
      return;
    }
    ElMessage.info(res?.data?.msg ?? '已请求中断，请稍候…');
    await pollScanProgressOnce(true);
  } catch {
    ElMessage.error('中断请求失败');
  } finally {
    scanInterrupting.value = false;
  }
}

async function onScanClick() {
  if (scanProgress.running || scanProgressPolling.value) {
    await showScanProgressPanel();
    return;
  }
  const data = await fetchScanProgressSnapshot();
  if (data?.running) {
    await showScanProgressPanel();
    return;
  }
  const range = coerceDateRange();
  if (!range) {
    ElMessage.warning('请选择统计区间');
    return;
  }
  const [startTime, endTime] = range;
  resetScanProgressUi(startTime, endTime);
  scanProgressVisible.value = true;
  scanStarting.value = true;
  scanLaunching = true;
  try {
    const res = await post<ScanRunResponse>({
      url: '/okx/okxSmoothRallyScanRun',
      data: { startTime, endTime },
    });
    if (res?.result === false) {
      scanProgressVisible.value = false;
      scanProgress.running = false;
      ElMessage.warning(res?.msg ?? res?.data?.msg ?? '扫描未启动');
      return;
    }
    if (res?.data?.startTime) scanProgress.startTime = res.data.startTime;
    if (res?.data?.endTime) scanProgress.endTime = res.data.endTime;
    startScanPolling();
    ElMessage.success(`扫描已启动（${startTime} 至 ${endTime}）`);
  } catch {
    scanProgressVisible.value = false;
    scanProgress.running = false;
    ElMessage.error('扫描启动失败');
  } finally {
    scanLaunching = false;
    scanStarting.value = false;
  }
}

function openHistoryCurve(row: RallyHitRow) {
  if (!row?.instId || !row.startDtime || !row.endDtime) return;
  const qDate = dayjs(row.endDtime).isValid()
    ? dayjs(row.endDtime).format('YYYY-MM-DD')
    : dayjs().format('YYYY-MM-DD');
  const resolved = router.resolve({
    name: 'token-history',
    query: {
      date: qDate,
      instId: row.instId,
      rallyStart: row.startDtime,
      rallyEnd: row.endDtime,
    },
  });
  window.open(resolved.href, '_blank');
}

async function syncScanProgressIfRunning() {
  const data = await fetchScanProgressSnapshot();
  if (!data?.running) return;
  await showScanProgressPanel();
}

onMounted(() => {
  void loadBatches();
  void syncScanProgressIfRunning();
});

onBeforeUnmount(() => {
  stopScanPolling();
});
</script>

<style scoped lang="less">
.rally-stats-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
  min-height: 0;
  padding: 16px;
  box-sizing: border-box;
  overflow: auto;
  background: #fff;
}

.rally-filter-card {
  flex-shrink: 0;
}

.rally-filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;

  &__range {
    min-width: 280px;
  }

  &__actions {
    display: flex;
    gap: 8px;
  }
}

.rally-filter-hint {
  margin: 12px 0 0;
  font-size: 13px;
  color: #707a8a;
  line-height: 1.5;
}

.rally-summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.rally-summary-card {
  &__label {
    font-size: 13px;
    color: #707a8a;
  }

  &__value {
    margin-top: 8px;
    font-size: 22px;
    font-weight: 600;
    color: #121214;

    &.rise {
      color: #0ecb81;
    }
  }
}

.rally-panels {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 16px;
  min-height: 400px;
}

.rally-panel {
  min-width: 0;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  &__filter {
    width: 200px;
  }
}

.rally-hit-table {
  cursor: pointer;
}

.rally-hit-pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.rally-progress-dialog__range {
  margin: 0 0 16px;
  font-size: 14px;
  color: #707a8a;
}

.rally-progress-dialog__bar-wrap {
  margin-bottom: 12px;
}

.rally-progress-dialog__percent {
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 600;
  color: #121214;
}

.rally-progress-dialog__detail {
  margin: 0;
  font-size: 13px;
  color: #707a8a;
  line-height: 1.5;
}

@media (max-width: 1100px) {
  .rally-summary {
    grid-template-columns: repeat(2, 1fr);
  }

  .rally-panels {
    grid-template-columns: 1fr;
  }
}
</style>
