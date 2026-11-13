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
        <strong>≥ 6%</strong>，且途中相对运行检验价高点的回撤 ≤ <strong>3%</strong>；命中段至少 <strong>4 根 K</strong>；起点须在「以<strong>结束点</strong>为锚向前 201 根」峰谷结构中的<strong>谷底或谷底左右 1 根 K</strong>。扫描多线程执行。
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
          :height="tableHeight"
          empty-text="暂无批次，请选择日期后扫描"
          class="rally-data-table"
          @current-change="onBatchSelect"
        >
          <el-table-column prop="id" label="批次" width="72" />
          <el-table-column label="区间" min-width="168" show-overflow-tooltip>
            <template #default="{ row }">
              {{ row.startTime }} ～ {{ row.endTime }}
            </template>
          </el-table-column>
          <el-table-column prop="hitTokenCount" label="代币" width="64" align="right" class-name="rally-col--hide-xs" />
          <el-table-column prop="hitEventCount" label="事件" width="64" align="right" />
          <el-table-column prop="status" label="状态" width="72" />
          <el-table-column prop="createdAt" label="创建时间" min-width="140" show-overflow-tooltip class-name="rally-col--hide-sm" />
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
          :height="tableHeight"
          empty-text="请选择左侧批次"
          class="rally-hit-table"
          @row-click="openHistoryCurve"
        >
          <el-table-column prop="instId" label="合约" min-width="120" show-overflow-tooltip />
          <el-table-column prop="startDtime" label="起点" min-width="140" show-overflow-tooltip class-name="rally-col--hide-sm" />
          <el-table-column prop="endDtime" label="终点" min-width="140" show-overflow-tooltip />
          <el-table-column label="涨幅" width="76" align="right">
            <template #default="{ row }">{{ formatPct(row.risePct) }}</template>
          </el-table-column>
          <el-table-column label="回撤" width="76" align="right" class-name="rally-col--hide-xs">
            <template #default="{ row }">{{ formatPct(row.maxDrawdownPct) }}</template>
          </el-table-column>
          <el-table-column prop="barCount" label="K" width="52" align="right" class-name="rally-col--hide-xs" />
          <el-table-column label="操作" :width="actionColWidth">
            <template #default="{ row }">
              <el-button type="primary" link @click.stop="openHistoryCurve(row)">曲线</el-button>
            </template>
          </el-table-column>
        </el-table>
        <div v-if="selectedBatchId" class="rally-hit-pager">
          <el-pagination
            v-model:current-page="hitPage"
            v-model:page-size="hitPageSize"
            :total="hitTotal"
            :layout="hitPagerLayout"
            :pager-count="pagerButtonCount"
            small
            @current-change="loadHits"
          />
        </div>
      </el-card>
    </div>

    <section v-if="selectedBatchId" class="rally-time-stats">
      <el-card shadow="never" class="rally-time-stats__card">
        <template #header>
          <div class="rally-time-stats__head">
            <span>结束点每日命中次数</span>
            <span class="rally-time-stats__hint">批次 #{{ selectedBatchId }} · 共 {{ hitTimeStatsTotal }} 条命中</span>
          </div>
        </template>
        <div ref="endDailyChartRef" class="rally-time-stats__chart"></div>
      </el-card>
      <el-card shadow="never" class="rally-time-stats__card">
        <template #header>
          <div class="rally-time-stats__head">
            <span>成交 K 线数量分布</span>
            <span class="rally-time-stats__hint">起点至终点 K 线根数</span>
          </div>
        </template>
        <div ref="barCountChartRef" class="rally-time-stats__chart"></div>
      </el-card>
    </section>

    <el-dialog
      v-model="scanProgressVisible"
      title="拉升扫描进度"
      :width="progressDialogWidth"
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
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useWindowSize } from '@vueuse/core';
import { useRouter } from 'vue-router';
import { post } from '@/utils/http/axios';
import echarts from '@/common/echarts';
import type { ECharts } from 'echarts/core';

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

interface HitTimeStatsData {
  days?: string[];
  endDailyCounts?: number[];
  barCountLabels?: string[];
  barCountCounts?: number[];
  total?: number;
}

const router = useRouter();
const { width: viewportWidth, height: viewportHeight } = useWindowSize();

const chartHeight = computed(() => {
  if (viewportWidth.value < 480) return 200;
  if (viewportWidth.value < 768) return 220;
  return 240;
});

const progressDialogWidth = computed(() => {
  if (viewportWidth.value < 480) return '96%';
  if (viewportWidth.value < 768) return '92%';
  return '720px';
});

const hitPagerLayout = computed(() =>
  viewportWidth.value < 640 ? 'total, prev, next' : 'total, prev, pager, next',
);

const pagerButtonCount = computed(() => (viewportWidth.value < 640 ? 5 : 7));

const actionColWidth = computed(() => (viewportWidth.value < 480 ? 56 : 64));

const chartHeightPx = computed(() => `${chartHeight.value}px`);

const isCompactChart = computed(() => viewportWidth.value < 640);

let lastChartPayload: {
  days: string[];
  endDailyCounts: number[];
  barCountLabels: string[];
  barCountCounts: number[];
} | null = null;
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

const tableHeight = computed(() => {
  let reserved = 64 + 16 + 128 + 44;
  if (lastScanSummary.value) reserved += 76;
  const h = viewportHeight.value - reserved;
  if (viewportWidth.value < 480) return Math.max(160, Math.min(260, h));
  if (viewportWidth.value < 768) return Math.max(180, Math.min(300, h));
  if (viewportWidth.value < 1100) return Math.max(200, Math.min(360, h));
  return Math.max(220, Math.min(420, h));
});

const hitTimeStatsTotal = ref(0);
const endDailyChartRef = ref<HTMLElement | null>(null);
const barCountChartRef = ref<HTMLElement | null>(null);
let endDailyChart: ECharts | null = null;
let barCountChart: ECharts | null = null;
let timeStatsResizeObserver: ResizeObserver | null = null;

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
    if (batches.value.length > 0) {
      const stillExists =
        selectedBatchId.value != null && batches.value.some((b) => b.id === selectedBatchId.value);
      if (!stillExists) {
        selectedBatchId.value = batches.value[0].id;
      }
      await loadHits();
      await loadHitTimeStats();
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
  void loadHitTimeStats();
}

async function ensureTimeChartsReady(): Promise<boolean> {
  await nextTick();
  if (!selectedBatchId.value) return false;
  if (endDailyChartRef.value && !endDailyChart) {
    endDailyChart = echarts.init(endDailyChartRef.value);
  }
  if (barCountChartRef.value && !barCountChart) {
    barCountChart = echarts.init(barCountChartRef.value);
  }
  if (!timeStatsResizeObserver) {
    timeStatsResizeObserver = new ResizeObserver(() => {
      endDailyChart?.resize();
      barCountChart?.resize();
    });
  }
  if (endDailyChartRef.value) timeStatsResizeObserver.observe(endDailyChartRef.value);
  if (barCountChartRef.value) timeStatsResizeObserver.observe(barCountChartRef.value);
  return Boolean(endDailyChart && barCountChart);
}

function renderHitTimeCharts(
  days: string[],
  endDailyCounts: number[],
  barCountLabels: string[],
  barCountCounts: number[],
) {
  if (!endDailyChart || !barCountChart) return;
  lastChartPayload = { days, endDailyCounts, barCountLabels, barCountCounts };
  const dayLabels = days.length > 0 ? days : [];
  const dayData = endDailyCounts.length > 0 ? endDailyCounts : [];
  const barLabels = barCountLabels.length > 0 ? barCountLabels : [];
  const barData = barCountCounts.length > 0 ? barCountCounts : [];
  const endDailyHas = dayData.some((n) => n > 0);
  const barHas = barData.some((n) => n > 0);
  const compact = isCompactChart.value;
  const grid = compact
    ? { left: 28, right: 8, top: 12, bottom: compact && viewportWidth.value < 520 ? 40 : 28 }
    : { left: 40, right: 16, top: 16, bottom: 28 };
  const axisLabel = {
    interval: compact ? 'auto' : 0,
    fontSize: compact ? 9 : 10,
    rotate: dayLabels.length > 14 || viewportWidth.value < 520 ? 45 : 0,
  };

  endDailyChart.setOption(
    {
      tooltip: {
        trigger: 'axis',
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [params];
          const first = items[0] as { axisValue?: string; value?: number } | undefined;
          if (!first) return '';
          return `${first.axisValue ?? ''}<br/>命中 ${first.value ?? 0} 次`;
        },
      },
      color: ['#409eff'],
      grid,
      xAxis: { type: 'category', data: dayLabels, axisLabel },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          type: 'line',
          smooth: true,
          showSymbol: dayLabels.length <= 60,
          data: dayData,
          areaStyle: { opacity: 0.18 },
        },
      ],
      graphic: endDailyHas
        ? []
        : [{ type: 'text', left: 'center', top: 'middle', style: { text: '暂无数据', fill: '#909399', fontSize: 14 } }],
    },
    { replaceMerge: ['series', 'graphic'] },
  );

  const barAxisLabel = {
    interval: compact ? 'auto' : 0,
    fontSize: compact ? 9 : 10,
    rotate: barLabels.length > 16 || viewportWidth.value < 520 ? 45 : 0,
  };

  const barGrid = {
    ...grid,
    bottom: compact ? 52 : 44,
  };

  barCountChart.setOption(
    {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [params];
          const first = items[0] as { axisValue?: string; value?: number } | undefined;
          if (!first) return '';
          return `${first.axisValue ?? ''} 根<br/>命中 ${first.value ?? 0} 次`;
        },
      },
      grid: barGrid,
      xAxis: {
        type: 'category',
        data: barLabels,
        axisLabel: barAxisLabel,
        name: 'K 线根数',
        nameLocation: 'middle',
        nameGap: compact ? 28 : 24,
        nameTextStyle: { fontSize: 11, color: '#909399' },
      },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          type: 'bar',
          data: barData,
          itemStyle: { color: '#0ecb81', borderRadius: [2, 2, 0, 0] },
        },
      ],
      graphic: barHas
        ? []
        : [{ type: 'text', left: 'center', top: 'middle', style: { text: '暂无数据', fill: '#909399', fontSize: 14 } }],
    },
    { replaceMerge: ['series', 'graphic'] },
  );
}

async function loadHitTimeStats() {
  const batchId = selectedBatchId.value;
  if (!batchId) {
    hitTimeStatsTotal.value = 0;
    renderHitTimeCharts([], [], [], []);
    return;
  }
  try {
    const res = await post<ApiEnvelope<HitTimeStatsData>>({
      url: '/okx/okxSmoothRallyHitTimeStats',
      data: { batchId },
    });
    if (res?.result === false) {
      hitTimeStatsTotal.value = 0;
      renderHitTimeCharts([], [], [], []);
      return;
    }
    const d = res?.data;
    const days = Array.isArray(d?.days) ? d!.days!.map(String) : [];
    const endDailyCounts = Array.isArray(d?.endDailyCounts)
      ? d!.endDailyCounts!.map((n) => Number(n) || 0)
      : [];
    const barCountLabels = Array.isArray(d?.barCountLabels)
      ? d!.barCountLabels!.map(String)
      : [];
    const barCountCounts = Array.isArray(d?.barCountCounts)
      ? d!.barCountCounts!.map((n) => Number(n) || 0)
      : [];
    hitTimeStatsTotal.value = Number(d?.total ?? 0) || 0;
    const ready = await ensureTimeChartsReady();
    if (!ready) return;
    renderHitTimeCharts(days, endDailyCounts, barCountLabels, barCountCounts);
    endDailyChart?.resize();
    barCountChart?.resize();
  } catch {
    hitTimeStatsTotal.value = 0;
    if (await ensureTimeChartsReady()) {
      renderHitTimeCharts([], [], [], []);
    }
  }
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
      await loadHitTimeStats();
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

watch(viewportWidth, () => {
  endDailyChart?.resize();
  barCountChart?.resize();
  if (lastChartPayload) {
    renderHitTimeCharts(
      lastChartPayload.days,
      lastChartPayload.endDailyCounts,
      lastChartPayload.barCountLabels,
      lastChartPayload.barCountCounts,
    );
  }
});

watch(chartHeight, () => {
  nextTick(() => {
    endDailyChart?.resize();
    barCountChart?.resize();
  });
});

onBeforeUnmount(() => {
  stopScanPolling();
  timeStatsResizeObserver?.disconnect();
  endDailyChart?.dispose();
  barCountChart?.dispose();
});
</script>

<style scoped lang="less">
.rally-stats-page {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 0;
  margin: 0;
  padding: 8px;
  overflow-x: hidden;
  overflow-y: auto;
  background: transparent;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rally-filter-card,
.rally-panel,
.rally-time-stats__card,
.rally-summary-card {
  min-width: 0;

  :deep(.el-card__header) {
    padding: 10px 12px;
  }

  :deep(.el-card__body) {
    padding: 12px;
  }
}

.rally-filter-card {
  flex-shrink: 0;
  min-width: 0;
}

.rally-filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 12px;

  &__range {
    flex: 1 1 240px;
    min-width: 0;
    max-width: 100%;

    :deep(.el-date-editor) {
      width: 100% !important;
      max-width: 100%;
      box-sizing: border-box;
    }
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    flex: 1 1 auto;
    align-items: center;
  }
}

.rally-filter-hint {
  margin: 8px 0 0;
  font-size: 13px;
  color: #707a8a;
  line-height: 1.5;
  word-break: break-word;
}

.rally-summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
  margin: 0;
}

.rally-summary-card {
  min-width: 0;

  &__label {
    font-size: 13px;
    color: #707a8a;
  }

  &__value {
    margin-top: 8px;
    font-size: 22px;
    font-weight: 600;
    color: #121214;
    word-break: break-all;

    &.rise {
      color: #0ecb81;
    }
  }
}

.rally-panels {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  gap: 8px;
  min-width: 0;
  min-height: 0;
  margin: 0;
  align-items: stretch;
}

.rally-panel {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;

  :deep(.el-card__body) {
    min-width: 0;
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  &__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    min-width: 0;

    > span {
      min-width: 0;
      word-break: break-word;
    }
  }

  &__filter {
    width: 200px;
    max-width: 100%;
    flex-shrink: 1;
  }
}

.rally-data-table,
.rally-hit-table {
  width: 100%;
  flex: 1;
  min-height: 0;
}

.rally-hit-table {
  cursor: pointer;
}

.rally-hit-pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
  flex-shrink: 0;

  :deep(.el-pagination) {
    flex-wrap: wrap;
    justify-content: flex-end;
    row-gap: 8px;
  }
}

.rally-time-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
  margin: 0;
}

.rally-time-stats__card {
  min-width: 0;
}

.rally-time-stats__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;

  > span:first-child {
    min-width: 0;
  }
}

.rally-time-stats__hint {
  font-size: 12px;
  font-weight: 400;
  color: #707a8a;
}

.rally-time-stats__chart {
  height: v-bind(chartHeightPx);
  width: 100%;
  min-width: 0;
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
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .rally-panels {
    grid-template-columns: 1fr;
  }

  .rally-time-stats {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .rally-stats-page {
    padding: 8px;
    gap: 8px;
  }

  .rally-filter-row__actions {
    width: 100%;

    .el-button {
      flex: 1 1 calc(50% - 4px);
      min-width: 0;
      padding-left: 8px;
      padding-right: 8px;
    }
  }

  .rally-panel__head {
    flex-direction: column;
    align-items: stretch;
  }

  .rally-panel__filter {
    width: 100%;
  }

  .rally-summary-card__value {
    font-size: 18px;
  }

  .rally-hit-pager {
    justify-content: center;

    :deep(.el-pagination) {
      justify-content: center;
    }
  }
}

@media (max-width: 640px) {
  :deep(.rally-col--hide-sm) {
    display: none;
  }
}

@media (max-width: 480px) {
  .rally-stats-page {
    padding: 6px;
    gap: 6px;
  }

  .rally-filter-hint {
    font-size: 12px;
  }

  .rally-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .rally-summary-card__label {
    font-size: 12px;
  }

  .rally-summary-card__value {
    font-size: 16px;
    margin-top: 4px;
  }

  :deep(.rally-col--hide-xs) {
    display: none;
  }
}
</style>

<style lang="less">
.rally-progress-dialog.el-dialog {
  max-width: calc(100vw - 16px);
}

@media (max-width: 768px) {
  .rally-progress-dialog.el-dialog {
    margin: 12px auto !important;
  }

  .rally-progress-dialog.el-dialog .el-dialog__body {
    padding: 12px 16px 16px;
  }

  .rally-progress-dialog.el-dialog .el-dialog__footer {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: flex-end;
  }
}
</style>
