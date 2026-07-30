<template>
  <div class="okx-account-page" v-loading="loading">
    <el-card shadow="never" class="okx-account-toolbar">
      <div class="okx-account-toolbar__row">
        <div class="okx-account-toolbar__meta">
          <el-tag :type="overview.simulated ? 'warning' : 'danger'" effect="plain">
            {{ overview.simulated ? '模拟盘请求' : '实盘请求' }}
          </el-tag>
          <el-tag :type="overview.hasCredentials ? 'success' : 'info'" effect="plain">
            {{ overview.hasCredentials ? '已加载凭证' : '缺少凭证' }}
          </el-tag>
          <span class="okx-account-toolbar__hint" v-if="overview.msg && overview.msg !== 'ok'">
            {{ overview.msg }}
          </span>
        </div>
        <div class="okx-account-toolbar__actions">
          <el-date-picker
            v-model="closedDateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            size="default"
            class="okx-account-date-range"
            @change="onClosedDateRangeChange"
          />
          <el-select
            v-model="filterInstId"
            clearable
            filterable
            placeholder="全部代币"
            size="default"
            class="okx-account-inst-select"
          >
            <el-option label="全部代币" value="" />
            <el-option
              v-for="id in closedInstOptions"
              :key="id"
              :label="id"
              :value="id"
            />
          </el-select>
          <el-button type="primary" :loading="loading" @click="refreshAll">查询</el-button>
        </div>
      </div>

      <div class="okx-account-pnl-bar">
        <div class="okx-account-pnl-bar__item">
          <span class="okx-account-pnl-bar__label">
            USDT 总价值
            <el-tag
              size="small"
              :type="overview.balanceOk ? 'success' : 'danger'"
              effect="plain"
              class="okx-account-pnl-bar__tag"
            >
              {{ overview.balanceOk ? 'OK' : overview.balanceCode || '—' }}
            </el-tag>
          </span>
          <span class="okx-account-pnl-bar__value okx-account-pnl-bar__value--plain">
            {{ formatMoney(usdtTotalEq) }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item">
          <span class="okx-account-pnl-bar__label">本地 CLOSED 已实现</span>
          <span class="okx-account-pnl-bar__value" :class="pnlClass(localClosedSummary.totalPnl)">
            {{ formatPnl(localClosedSummary.totalPnl) }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item">
          <span class="okx-account-pnl-bar__label">CLOSED 手续费</span>
          <span class="okx-account-pnl-bar__value" :class="pnlClass(localClosedFeeSummary.fee)">
            {{ formatFee2(localClosedFeeSummary.fee) }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item">
          <span class="okx-account-pnl-bar__label">CLOSED 资金费</span>
          <span
            class="okx-account-pnl-bar__value"
            :class="pnlClass(localClosedFeeSummary.funding)"
          >
            {{ formatFee2(localClosedFeeSummary.funding) }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item">
          <span class="okx-account-pnl-bar__label">胜率</span>
          <span class="okx-account-pnl-bar__value okx-account-pnl-bar__value--plain">
            {{ localClosedTradeStats.winRateText }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item">
          <span class="okx-account-pnl-bar__label">多单数量</span>
          <span class="okx-account-pnl-bar__value okx-account-pnl-bar__value--plain">
            {{ localClosedTradeStats.longCount }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item">
          <span class="okx-account-pnl-bar__label">空单数量</span>
          <span class="okx-account-pnl-bar__value okx-account-pnl-bar__value--plain">
            {{ localClosedTradeStats.shortCount }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item okx-account-pnl-bar__item--muted">
          <span class="okx-account-pnl-bar__label">持仓</span>
          <span class="okx-account-pnl-bar__value okx-account-pnl-bar__value--plain">
            {{ positionSummary.count }}/{{ maxOpenPositions }}
          </span>
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="okx-account-card okx-account-card--tabs">
      <el-tabs v-model="activeTab" class="okx-account-tabs">
        <el-tab-pane name="stats" label="交易统计">
          <div class="okx-account-tab-body okx-account-tab-body--stats">
            <div class="okx-account-tab-head">
              <div class="okx-account-tab-head__meta">
                <span class="okx-account-card__sub">
                  基于本地 CLOSED · {{ overview.simulated ? 'DEMO' : 'LIVE' }} · 与订单列表同筛选
                </span>
              </div>
              <div class="okx-account-tab-head__stats">
                <span class="stat-chip">样本 {{ localClosedSummary.count }}</span>
                <span class="stat-chip" :class="pnlClass(localClosedSummary.totalPnl)">
                  合计 {{ formatPnl(localClosedSummary.totalPnl) }}
                </span>
              </div>
            </div>
            <div class="okx-stats-grid">
              <div class="okx-stats-card">
                <div class="okx-stats-card__title">余额曲线</div>
                <div class="okx-stats-card__hint">
                  仅最近 3 天 · 由当前权益倒推 · 标注最高 / 最低金额
                </div>
                <div ref="equityChartRef" class="okx-stats-chart"></div>
              </div>
              <div class="okx-stats-card">
                <div class="okx-stats-card__title">每日交易次数</div>
                <div class="okx-stats-card__hint">
                  按日堆叠：开仓 / 平仓 · 点击柱子跳转交易记录
                </div>
                <div
                  ref="dailyCountChartRef"
                  class="okx-stats-chart okx-stats-chart--clickable"
                ></div>
              </div>
              <div class="okx-stats-card">
                <div class="okx-stats-card__title">当月每天盈亏</div>
                <div class="okx-stats-card__hint">
                  {{ monthlyPnlMonthLabel }} · 按平仓日合计已实现盈亏
                </div>
                <div ref="pnlRatioChartRef" class="okx-stats-chart"></div>
              </div>
              <div class="okx-stats-card">
                <div class="okx-stats-card__title">多空胜率</div>
                <div class="okx-stats-card__hint">多单 / 空单各自胜负笔数占比</div>
                <div class="okx-stats-dual-pie">
                  <div class="okx-stats-dual-pie__item">
                    <div class="okx-stats-dual-pie__label">多单胜率</div>
                    <div ref="longWinChartRef" class="okx-stats-chart okx-stats-chart--half"></div>
                  </div>
                  <div class="okx-stats-dual-pie__item">
                    <div class="okx-stats-dual-pie__label">空单胜率</div>
                    <div ref="shortWinChartRef" class="okx-stats-chart okx-stats-chart--half"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </el-tab-pane>
        <el-tab-pane name="localOrders">
          <template #label>
            <span class="okx-account-tabs__label">
              本地订单
              <el-badge
                :value="localClosedRows.length"
                :hidden="!localClosedRows.length"
                type="warning"
                class="okx-account-tabs__badge"
              />
            </span>
          </template>
          <div class="okx-account-tab-body">
            <div class="okx-account-tab-head">
              <div class="okx-account-tab-head__meta">
                <span class="okx-account-card__sub">
                  仅 CLOSED · {{ overview.simulated ? 'DEMO' : 'LIVE' }} · 不含回测 · 开仓时间倒序
                </span>
              </div>
              <div class="okx-account-tab-head__stats">
                <span class="stat-chip is-profit">盈 {{ localClosedSummary.profitCount }}</span>
                <span class="stat-chip is-loss">亏 {{ localClosedSummary.lossCount }}</span>
                <span class="stat-chip" :class="pnlClass(localClosedSummary.totalPnl)">
                  合计 {{ formatPnl(localClosedSummary.totalPnl) }}
                </span>
                <span class="stat-chip" :class="pnlClass(localClosedFeeSummary.fee)">
                  手续费 {{ formatFee2(localClosedFeeSummary.fee) }}
                </span>
                <span class="stat-chip" :class="pnlClass(localClosedFeeSummary.funding)">
                  资金费 {{ formatFee2(localClosedFeeSummary.funding) }}
                </span>
              </div>
            </div>
            <div class="okx-account-table-wrap">
              <el-table
                :data="pagedLocalOrders"
                stripe
                empty-text="暂无 CLOSED 订单"
                height="100%"
                :row-class-name="localOrderRowClass"
              >
            <el-table-column prop="tradeEnv" label="环境" width="88" />
            <el-table-column prop="instId" label="合约" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">
                <button
                  type="button"
                  class="okx-inst-link"
                  :disabled="!String(row.instId ?? '').trim()"
                  @click="openTradeRecord(row)"
                >
                  {{ row.instId || '—' }}
                </button>
              </template>
            </el-table-column>
            <el-table-column label="方向" width="96">
              <template #default="{ row }">
                <el-tag
                  size="small"
                  effect="plain"
                  :type="isLongSide(row.side) ? 'success' : 'danger'"
                >
                  {{ formatSide(row.side) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="开仓价" min-width="100">
              <template #default="{ row }">
                {{ formatDecimal4(row.openPrice) }}
              </template>
            </el-table-column>
            <el-table-column label="平仓价" min-width="110">
              <template #default="{ row }">
                {{ formatDecimal4(row.closePrice) }}
              </template>
            </el-table-column>
            <el-table-column label="平仓收益" min-width="110" sortable :sort-method="sortByClosingPnl">
              <template #default="{ row }">
                <span
                  v-if="rowClosingPnl(row) != null"
                  class="pnl-cell"
                  :class="pnlClass(rowClosingPnl(row))"
                >
                  {{ formatPnl(rowClosingPnl(row)) }}
                </span>
                <span v-else class="pnl-cell pnl-cell--muted">—</span>
              </template>
            </el-table-column>
            <el-table-column label="盈亏" min-width="120" sortable :sort-method="sortByDisplayPnl">
              <template #default="{ row }">
                <span
                  v-if="row.displayPnl != null"
                  class="pnl-cell pnl-cell--lg"
                  :class="pnlClass(row.displayPnl)"
                >
                  {{ formatPnl(row.displayPnl) }}
                </span>
                <span v-else class="pnl-cell pnl-cell--muted">—</span>
              </template>
            </el-table-column>
            <el-table-column label="手续费" min-width="110">
              <template #default="{ row }">
                <span class="pnl-cell" :class="pnlClass(rowFeeTotal(row))">
                  {{ formatFee(rowFeeTotal(row)) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="资金费" min-width="110">
              <template #default="{ row }">
                <span class="pnl-cell" :class="pnlClass(row.fundingFee)">
                  {{ formatFee(row.fundingFee) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column prop="closeReason" label="平仓原因" min-width="110" show-overflow-tooltip />
            <el-table-column prop="openTime" label="开仓时间" min-width="160" show-overflow-tooltip />
            <el-table-column prop="closeTime" label="平仓时间" min-width="160" show-overflow-tooltip />
              </el-table>
            </div>
            <div class="okx-account-pager">
              <el-pagination
                v-model:current-page="localPage.current"
                v-model:page-size="localPage.size"
                :total="sortedLocalClosedOrders.length"
                :page-sizes="[10, 20, 50, 100]"
                layout="total, sizes, prev, pager, next"
                background
              />
            </div>
          </div>
        </el-tab-pane>
        <el-tab-pane name="positions">
          <template #label>
            <span class="okx-account-tabs__label">
              交易所持仓
              <el-badge
                :value="positionSummary.count"
                :hidden="!positionSummary.count"
                type="primary"
                class="okx-account-tabs__badge"
              />
            </span>
          </template>
          <div class="okx-account-tab-body">
            <div class="okx-account-tab-head">
              <div class="okx-account-tab-head__meta">
                <el-tag size="small" :type="overview.positionsOk ? 'success' : 'danger'" effect="plain">
                  {{ overview.positionsOk ? 'OK' : overview.positionsCode || '—' }}
                </el-tag>
                <span class="okx-account-card__sub">SWAP 持仓 · 按盈亏绝对值排序</span>
              </div>
              <div class="okx-account-tab-head__stats">
                <span class="stat-chip is-profit">盈 {{ positionSummary.profitCount }}</span>
                <span class="stat-chip is-loss">亏 {{ positionSummary.lossCount }}</span>
                <span class="stat-chip" :class="pnlClass(positionSummary.totalUpl)">
                  合计 {{ formatPnl(positionSummary.totalUpl) }}
                </span>
              </div>
            </div>
            <div class="okx-account-table-wrap">
              <el-table
                :data="pagedPositions"
                stripe
                empty-text="交易所无持仓"
                height="100%"
                :row-class-name="positionRowClass"
              >
              <el-table-column prop="instId" label="合约" min-width="150" show-overflow-tooltip>
                <template #default="{ row }">
                  <button
                    type="button"
                    class="okx-inst-link"
                    :disabled="!String(row.instId ?? '').trim()"
                    @click="openPositionTradeRecord(row)"
                  >
                    {{ row.instId || '—' }}
                  </button>
                </template>
              </el-table-column>
              <el-table-column label="方向" width="96">
                <template #default="{ row }">
                  <el-tag
                    size="small"
                    effect="plain"
                    :type="isLongSide(row.posSide, row.pos) ? 'success' : 'danger'"
                  >
                    {{ formatSide(row.posSide, row.pos) }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="pos" label="仓位" width="100" />
              <el-table-column prop="avgPx" label="均价" min-width="110" />
              <el-table-column prop="markPx" label="标记价" min-width="110" />
              <el-table-column
                label="涨幅"
                min-width="100"
                sortable
                :sort-method="sortByPxChange"
              >
                <template #default="{ row }">
                  <span
                    v-if="positionPxChangeRatio(row) != null"
                    class="pnl-cell"
                    :class="pnlClass(positionPxChangeRatio(row))"
                  >
                    {{ formatRatio(positionPxChangeRatio(row)!) }}
                  </span>
                  <span v-else class="pnl-cell pnl-cell--muted">—</span>
                </template>
              </el-table-column>
              <el-table-column label="止盈涨幅" min-width="100">
                <template #default="{ row }">
                  <span
                    v-if="positionTpRatio(row) != null"
                    class="pnl-cell is-profit"
                  >
                    {{ formatRatio(positionTpRatio(row)!) }}
                  </span>
                  <span v-else class="pnl-cell pnl-cell--muted">—</span>
                </template>
              </el-table-column>
              <el-table-column label="预计盈利" min-width="110">
                <template #default="{ row }">
                  <span
                    v-if="positionExpectedProfit(row) != null"
                    class="pnl-cell is-profit"
                  >
                    {{ formatPnl(positionExpectedProfit(row)) }}
                  </span>
                  <span v-else class="pnl-cell pnl-cell--muted">—</span>
                </template>
              </el-table-column>
              <el-table-column label="未实现盈亏" min-width="140" sortable :sort-method="sortByUpl">
                <template #default="{ row }">
                  <div class="pnl-block">
                    <span class="pnl-cell pnl-cell--lg" :class="pnlClass(parseNum(row.upl))">
                      {{ formatPnl(parseNum(row.upl)) }}
                    </span>
                  </div>
                </template>
              </el-table-column>
              <el-table-column prop="lever" label="杠杆" width="72" />
              <el-table-column label="名义USD" min-width="110">
                <template #default="{ row }">
                  {{ formatNotional1(row.notionalUsd) }}
                </template>
              </el-table-column>
              <el-table-column label="开仓时间" min-width="160" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ formatOkxTs(row.cTime) }}
                </template>
              </el-table-column>
              </el-table>
            </div>
            <div class="okx-account-pager">
              <el-pagination
                v-model:current-page="posPage.current"
                v-model:page-size="posPage.size"
                :total="sortedPositions.length"
                :page-sizes="[10, 20, 50]"
                layout="total, sizes, prev, pager, next"
                background
              />
            </div>
          </div>
        </el-tab-pane>

      </el-tabs>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import dayjs from 'dayjs';
import { ElMessage } from 'element-plus';
import type { ECharts } from 'echarts/core';
import echarts from '@/common/echarts';
import { post } from '@/utils/http/axios';type AccountOverview = {
  ok?: boolean;
  msg?: string;
  simulated?: boolean;
  hasCredentials?: boolean;
  multiTfLiveEnabled?: boolean;
  totalEq?: string;
  /** USDT 权益，与 App 总资产一致 */
  usdtEq?: string;
  maxOpenPositions?: number;
  balanceOk?: boolean;
  balanceCode?: string;
  positionsOk?: boolean;
  positionsCode?: string;
  balances?: Record<string, string>[];
  exchangePositions?: Record<string, string>[];
  localOpenOrders?: Record<string, unknown>[];
  localClosedOrders?: Record<string, unknown>[];
};

type ClosedOrderItem = {
  id?: string | number;
  idStr?: string;
  instId?: string;
  side?: string;
  status?: string;
  type?: string;
  tradeEnv?: string;
  closeReason?: string | null;
  close_reason?: string | null;
  pnl?: number | string | null;
  /** OKX positions-history.pnl（平仓收益，不含费） */
  closePnl?: number | string | null;
  feeOpen?: number | string | null;
  feeClose?: number | string | null;
  slipClose?: number | string | null;
  notional?: number | string | null;
  openPrice?: number | string | null;
  closePrice?: number | string | null;
  size?: number | string | null;
  openTime?: string | null;
  closeTime?: string | null;
  exchangeOrdId?: string | null;
};

type LocalOrderRow = {
  status: 'OPEN' | 'CLOSED';
  id?: string;
  tradeEnv?: unknown;
  type?: unknown;
  instId?: unknown;
  side?: unknown;
  openPrice?: unknown;
  closePrice?: unknown;
  size?: unknown;
  notional?: unknown;
  closeReason?: unknown;
  openTime?: unknown;
  closeTime?: unknown;
  exchangeOrdId?: unknown;
  feeOpen?: number | null;
  feeClose?: number | null;
  /** DEMO CLOSED：资金费存在 slipClose（OKX fundingFee） */
  fundingFee?: number | null;
  /** OKX positions-history.pnl，平仓收益 */
  closePnl?: number | null;
  markPx?: number | null;
  estUplRatio?: number | null;
  /** OKX realizedPnl */
  displayPnl?: number | null;
};

const loading = ref(false);
const activeTab = ref<'positions' | 'localOrders' | 'stats'>('stats');
const closedOrders = ref<ClosedOrderItem[]>([]);
/** 空字符串=全部代币；筛选影响顶部汇总 / 统计图 / 本地订单 */
const filterInstId = ref('');
const router = useRouter();
const posPage = reactive({ current: 1, size: 20 });
const localPage = reactive({ current: 1, size: 20 });

const equityChartRef = ref<HTMLElement | null>(null);
const dailyCountChartRef = ref<HTMLElement | null>(null);
const pnlRatioChartRef = ref<HTMLElement | null>(null);
const longWinChartRef = ref<HTMLElement | null>(null);
const shortWinChartRef = ref<HTMLElement | null>(null);

let equityChart: ECharts | null = null;
let dailyCountChart: ECharts | null = null;
let pnlRatioChart: ECharts | null = null;
let longWinChart: ECharts | null = null;
let shortWinChart: ECharts | null = null;
function defaultClosedRange(): [string, string] {
  const end = dayjs().format('YYYY-MM-DD');
  const start = dayjs().startOf('month').format('YYYY-MM-DD');
  return [start, end];
}

const closedDateRange = ref<[string, string]>(defaultClosedRange());

const overview = reactive<AccountOverview>({
  balances: [],
  exchangePositions: [],
  localOpenOrders: [],
});

function parseNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function parseOptionalNum(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * 平仓收益 / 盈亏：OKX App 对正数是截断到 2 位（0.888→0.88），不是四舍五入（会变成 0.89）。
 */
function roundTowardZero2(v: number): number {
  return v >= 0 ? Math.floor(v * 100 + 1e-10) / 100 : Math.ceil(v * 100 - 1e-10) / 100;
}

function formatPnl(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const t = roundTowardZero2(v);
  return `${t >= 0 ? '+' : ''}${t.toFixed(2)}`;
}

/** 手续费 / 资金费：汇总栏 2 位四舍五入 */
function formatFee2(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const t = money2(v);
  return `${t >= 0 ? '+' : ''}${t.toFixed(2)}`;
}

/** 表格：最多 4 位小数（去尾零） */
function formatDecimal4(v: unknown): string {
  const n = parseOptionalNum(v);
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toFixed(4).replace(/\.?0+$/, '') || '0';
}

/** 表格行：手续费 / 资金费最多 4 位小数 */
function formatFee(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const fixed = v.toFixed(4).replace(/\.?0+$/, '') || '0';
  const n = Number(fixed);
  return `${n >= 0 ? '+' : ''}${fixed}`;
}

function formatMoney(v: unknown): string {
  const n = parseOptionalNum(v);
  if (n == null) return '—';
  return n.toFixed(2);
}

/** OKX 毫秒时间戳 → 本地可读时间 */
function formatOkxTs(raw: unknown): string {
  if (raw == null || raw === '') return '—';
  const ms = Number(raw);
  if (!Number.isFinite(ms) || ms <= 0) return String(raw);
  return dayjs(ms).format('YYYY-MM-DD HH:mm:ss');
}

function formatRatio(v: number): string {
  const pct = Math.abs(v) <= 2 ? v * 100 : v;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}

function formatNotional1(v: unknown): string {
  const n = parseOptionalNum(v);
  if (n == null) return '—';
  return n.toFixed(1);
}

/** 相对开仓均价的价格涨跌幅（多：(标记-均价)/均价；空反向） */
function positionPxChangeRatio(row: Record<string, unknown>): number | null {
  const avg = parseOptionalNum(row.avgPx);
  const mark = parseOptionalNum(row.markPx);
  if (avg == null || mark == null || avg === 0) return null;
  const long = isLongSide(row.posSide, row.pos);
  return long ? (mark - avg) / avg : (avg - mark) / avg;
}

/** 本地 OPEN 单的止盈涨幅（up 字段，小数） */
function positionTpRatio(row: Record<string, unknown>): number | null {
  const instId = String(row.instId ?? '').trim();
  if (!instId) return null;
  return tpRatioByInst.value.get(instId) ?? null;
}

/** 预计盈利 ≈ 名义USD × 止盈涨幅 */
function positionExpectedProfit(row: Record<string, unknown>): number | null {
  const tp = positionTpRatio(row);
  const notional = parseOptionalNum(row.notionalUsd);
  if (tp == null || notional == null) return null;
  return notional * tp;
}

function pnlClass(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v === 0) return '';
  return v > 0 ? 'is-profit' : 'is-loss';
}

function isLongSide(side: unknown, pos?: unknown): boolean {
  const s = String(side ?? '').toUpperCase();
  if (s === 'LONG' || s === 'BUY') return true;
  if (s === 'SHORT' || s === 'SELL') return false;
  if (s === 'NET') return parseNum(pos) >= 0;
  return true;
}

function formatSide(side: unknown, pos?: unknown): string {
  const s = String(side ?? '').toUpperCase();
  if (s === 'LONG' || s === 'BUY') return '做多';
  if (s === 'SHORT' || s === 'SELL') return '做空';
  if (s === 'NET') return parseNum(pos) >= 0 ? '净多' : '净空';
  return s || '—';
}

function money2(v: number | null | undefined): number {
  if (v == null || !Number.isFinite(v)) return 0;
  return Math.round(v * 100) / 100;
}

function summarizePnl(values: Array<number | null | undefined>) {
  let totalPnl = 0;
  let profitCount = 0;
  let lossCount = 0;
  let counted = 0;
  for (const v of values) {
    if (v == null || !Number.isFinite(v)) continue;
    counted += 1;
    // 与 OKX App 一致：单笔先保留 2 位再加总，避免合计漂移
    const rounded = money2(v);
    totalPnl = money2(totalPnl + rounded);
    if (rounded > 0) profitCount += 1;
    else if (rounded < 0) lossCount += 1;
  }
  return { totalPnl, profitCount, lossCount, counted };
}

/** 与 OKX App「USDT 资产」对齐：优先 details 里 USDT.eq，勿用账户 totalEq（含其它币折算，会差一截） */
const usdtTotalEq = computed(() => {
  const usdt = (overview.balances || []).find(
    (b) => String(b.ccy ?? '').toUpperCase() === 'USDT',
  );
  const eq = usdt?.eq;
  if (eq != null && String(eq).trim() !== '') return String(eq);
  const total = String(overview.totalEq ?? '').trim();
  return total || null;
});

const sortedPositions = computed(() => {
  const list = [...(overview.exchangePositions || [])];
  list.sort((a, b) => Math.abs(parseNum(b.upl)) - Math.abs(parseNum(a.upl)));
  return list;
});

const positionSummary = computed(() => {
  const list = overview.exchangePositions || [];
  const s = summarizePnl(list.map((p) => parseNum(p.upl)));
  return { count: list.length, totalUpl: s.totalPnl, profitCount: s.profitCount, lossCount: s.lossCount };
});

const maxOpenPositions = computed(() => {
  const n = Number(overview.maxOpenPositions);
  return Number.isFinite(n) && n > 0 ? n : 5;
});

const pagedPositions = computed(() => {
  const start = (posPage.current - 1) * posPage.size;
  return sortedPositions.value.slice(start, start + posPage.size);
});

/** 与当前 API 模式一致：simulated→DEMO，实盘→LIVE；排除回测 */
function isCurrentEnvPaperOrder(row: { tradeEnv?: unknown; type?: unknown }): boolean {
  const env = String(row.tradeEnv ?? '').trim().toUpperCase();
  const type = String(row.type ?? '').trim().toUpperCase();
  if (type === 'LOCAL_HISTORY_BACKTEST') return false;
  if (env === 'LOCAL') return false;
  const want = overview.simulated ? 'DEMO' : 'LIVE';
  return env === want;
}

function openTimeMs(row: { openTime?: unknown }): number {
  const t = dayjs(String(row.openTime ?? ''));
  return t.isValid() ? t.valueOf() : 0;
}

const localClosedRowsAll = computed<LocalOrderRow[]>(() => {
  const fromApi = closedOrders.value;
  const fromOverview = overview.localClosedOrders || [];
  const source = fromApi.length ? fromApi : fromOverview;

  return source
    .map((row) => {
      const status = String(row.status ?? 'CLOSED').toUpperCase() === 'OPEN' ? 'OPEN' : 'CLOSED';
      return {
        status: status as 'OPEN' | 'CLOSED',
        id: String((row as ClosedOrderItem).idStr ?? (row as ClosedOrderItem).id ?? '').trim() || undefined,
        tradeEnv: (row as ClosedOrderItem).tradeEnv,
        type: (row as ClosedOrderItem).type,
        instId: row.instId,
        side: row.side,
        openPrice: (row as ClosedOrderItem).openPrice,
        closePrice: (row as ClosedOrderItem).closePrice,
        size: (row as ClosedOrderItem).size,
        notional: row.notional,
        closeReason: (row as ClosedOrderItem).closeReason ?? (row as ClosedOrderItem).close_reason,
        openTime: row.openTime,
        closeTime: row.closeTime,
        exchangeOrdId: (row as ClosedOrderItem).exchangeOrdId,
        feeOpen: parseOptionalNum((row as ClosedOrderItem).feeOpen),
        feeClose: parseOptionalNum((row as ClosedOrderItem).feeClose),
        fundingFee: parseOptionalNum((row as ClosedOrderItem).slipClose),
        closePnl: parseOptionalNum((row as ClosedOrderItem).closePnl),
        displayPnl: parseOptionalNum(row.pnl),
      };
    })
    .filter((r) => r.status === 'CLOSED' && isCurrentEnvPaperOrder(r));
});

/** 代币下拉选项（未选代币前的全量 CLOSED） */
const closedInstOptions = computed(() => {
  const set = new Set<string>();
  for (const r of localClosedRowsAll.value) {
    const id = String(r.instId ?? '').trim();
    if (id) set.add(id);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
});

const localClosedRows = computed<LocalOrderRow[]>(() => {
  const want = String(filterInstId.value ?? '').trim();
  if (!want) return localClosedRowsAll.value;
  return localClosedRowsAll.value.filter((r) => String(r.instId ?? '').trim() === want);
});

/** 交易所持仓 ← 本地 OPEN 的止盈幅度 up */
const tpRatioByInst = computed(() => {
  const map = new Map<string, number>();
  for (const row of overview.localOpenOrders || []) {
    if (!isCurrentEnvPaperOrder(row)) continue;
    const status = String((row as { status?: unknown }).status ?? 'OPEN').toUpperCase();
    if (status !== 'OPEN') continue;
    const instId = String((row as { instId?: unknown }).instId ?? '').trim();
    const up = parseOptionalNum((row as { up?: unknown }).up);
    if (!instId || up == null || !(up > 0)) continue;
    map.set(instId, up);
  }
  return map;
});

/** 仅 CLOSED，按开仓时间倒序 */
const sortedLocalClosedOrders = computed(() => {
  const list = [...localClosedRows.value];
  list.sort((a, b) => openTimeMs(b) - openTimeMs(a));
  return list;
});

const pagedLocalOrders = computed(() => {
  const start = (localPage.current - 1) * localPage.size;
  return sortedLocalClosedOrders.value.slice(start, start + localPage.size);
});

const localClosedSummary = computed(() => {
  const s = summarizePnl(localClosedRows.value.map((r) => r.displayPnl));
  return { count: localClosedRows.value.length, ...s };
});

/** CLOSED：手续费(feeOpen+feeClose) + 资金费(slipClose)；按原精度加总，展示时再 formatFee */
const localClosedFeeSummary = computed(() => {
  let fee = 0;
  let funding = 0;
  for (const r of localClosedRows.value) {
    fee += (r.feeOpen ?? 0) + (r.feeClose ?? 0);
    funding += r.fundingFee ?? 0;
  }
  return { fee, funding, total: fee + funding };
});

/** CLOSED 胜率 / 多空数量（当前筛选范围内，与顶部环境一致） */
const localClosedTradeStats = computed(() => {
  const rows = localClosedRows.value;
  let longCount = 0;
  let shortCount = 0;
  let wins = 0;
  for (const r of rows) {
    const s = String(r.side ?? '').toUpperCase();
    if (s === 'SHORT' || s === 'SELL') shortCount++;
    else longCount++;
    if ((r.displayPnl ?? 0) > 0) wins++;
  }
  const total = rows.length;
  const winRateText = total === 0 ? '—' : `${((wins / total) * 100).toFixed(1)}%`;
  return { longCount, shortCount, wins, total, winRateText };
});

watch(
  () => sortedPositions.value.length,
  () => {
    const maxPage = Math.max(1, Math.ceil(sortedPositions.value.length / posPage.size) || 1);
    if (posPage.current > maxPage) posPage.current = maxPage;
  },
);

watch(
  () => sortedLocalClosedOrders.value.length,
  () => {
    const maxPage = Math.max(
      1,
      Math.ceil(sortedLocalClosedOrders.value.length / localPage.size) || 1,
    );
    if (localPage.current > maxPage) localPage.current = maxPage;
  },
);

watch(closedDateRange, () => {
  localPage.current = 1;
});

async function onClosedDateRangeChange() {
  localPage.current = 1;
  loading.value = true;
  try {
    await loadClosedOrders();
  } catch (e: any) {
    ElMessage.warning(e?.message || '订单加载失败');
  } finally {
    loading.value = false;
    await nextTick();
    renderStatsCharts();
  }
}

function sortByUpl(a: Record<string, string>, b: Record<string, string>) {
  return parseNum(a.upl) - parseNum(b.upl);
}

function sortByPxChange(a: Record<string, string>, b: Record<string, string>) {
  return (positionPxChangeRatio(a) ?? 0) - (positionPxChangeRatio(b) ?? 0);
}

function sortByDisplayPnl(a: LocalOrderRow, b: LocalOrderRow) {
  return (a.displayPnl ?? 0) - (b.displayPnl ?? 0);
}

function sortByClosingPnl(a: LocalOrderRow, b: LocalOrderRow) {
  return (rowClosingPnl(a) ?? 0) - (rowClosingPnl(b) ?? 0);
}

function rowFeeTotal(row: LocalOrderRow): number {
  return (row.feeOpen ?? 0) + (row.feeClose ?? 0);
}

/** 平仓收益：直接用库中 OKX closePnl；旧数据无该字段时再回退反推 */
function rowClosingPnl(row: LocalOrderRow): number | null {
  if (row.closePnl != null) return row.closePnl;
  if (row.displayPnl == null) return null;
  return money2(row.displayPnl - rowFeeTotal(row) - (row.fundingFee ?? 0));
}

function positionRowClass({ row }: { row: Record<string, string> }) {
  const upl = parseNum(row.upl);
  if (upl > 0) return 'row-profit';
  if (upl < 0) return 'row-loss';
  return '';
}

function localOrderRowClass({ row }: { row: LocalOrderRow }) {
  if (row.displayPnl == null || row.displayPnl === 0) return '';
  return row.displayPnl > 0 ? 'row-profit' : 'row-loss';
}

async function loadOverview() {
  const res = await post<{ data: AccountOverview }>({
    url: '/okx/okxAccountOverview',
    data: {},
  });
  const data = (res as any)?.data ?? {};
  Object.keys(overview).forEach((k) => delete (overview as any)[k]);
  Object.assign(overview, {
    balances: [],
    exchangePositions: [],
    localOpenOrders: [],
    localClosedOrders: [],
    ...data,
  });
  if (data.balanceOk === false && data.balanceMsg) {
    ElMessage.warning(`余额查询：${data.balanceMsg}`);
  }
}

async function loadClosedOrders() {
  const range = closedDateRange.value;
  const startTime =
    Array.isArray(range) && range[0] ? range[0] : dayjs().startOf('month').format('YYYY-MM-DD');
  const endTime = Array.isArray(range) && range[1] ? range[1] : dayjs().format('YYYY-MM-DD');
  try {
    const res = await post<{ data?: ClosedOrderItem[] }>({
      url: '/okx/okxPaperOrdersStats',
      data: {
        status: 'CLOSED',
        startTime,
        endTime,
      },
    });
    closedOrders.value = Array.isArray(res?.data) ? res.data : [];
  } catch (e: any) {
    closedOrders.value = [];
    ElMessage.warning(e?.message || '本地 CLOSED 订单加载失败');
  }
}

async function refreshAll() {
  loading.value = true;
  try {
    await Promise.all([loadOverview(), loadClosedOrders()]);
  } catch (e: any) {
    ElMessage.error(e?.message || '账户查询失败');
  } finally {
    loading.value = false;
    await nextTick();
    renderStatsCharts();
  }
}

function closeTimeMs(row: LocalOrderRow): number {
  const t = dayjs(String(row.closeTime ?? ''));
  return t.isValid() ? t.valueOf() : 0;
}

/** 余额曲线：仅最近 3 个自然日；起点权益按当前 USDT 倒推。 */
function buildEquityCurve() {
  const sinceMs = dayjs().subtract(2, 'day').startOf('day').valueOf();
  const rows = [...localClosedRows.value].filter((r) => closeTimeMs(r) > 0);
  rows.sort((a, b) => closeTimeMs(a) - closeTimeMs(b));
  const totalPnl = rows.reduce((s, r) => s + (r.displayPnl ?? 0), 0);
  const currentEq = parseOptionalNum(usdtTotalEq.value);
  const hasEq = currentEq != null;
  let eq = hasEq ? currentEq - totalPnl : 0;
  const labels: string[] = [];
  const values: number[] = [];

  let seeded = false;
  for (const r of rows) {
    const t = closeTimeMs(r);
    const nextEq = eq + (r.displayPnl ?? 0);
    if (t < sinceMs) {
      eq = nextEq;
      continue;
    }
    if (!seeded) {
      labels.push(dayjs(sinceMs).format('MM-DD HH:mm'));
      values.push(Number(eq.toFixed(2)));
      seeded = true;
    }
    eq = nextEq;
    labels.push(dayjs(t).format('MM-DD HH:mm'));
    values.push(Number(eq.toFixed(2)));
  }

  // 窗口内无成交时，仍画当前权益一点（或空）
  if (!seeded && hasEq && currentEq != null) {
    labels.push(dayjs().format('MM-DD HH:mm'));
    values.push(Number(currentEq.toFixed(2)));
  }

  return { labels, values, hasEq };
}

function buildDailyOpenCloseCounts() {
  const openByDay = new Map<string, number>();
  const closeByDay = new Map<string, number>();
  for (const r of localClosedRows.value) {
    const ot = dayjs(String(r.openTime ?? ''));
    if (ot.isValid()) {
      const d = ot.format('YYYY-MM-DD');
      openByDay.set(d, (openByDay.get(d) ?? 0) + 1);
    }
    const ct = dayjs(String(r.closeTime ?? ''));
    if (ct.isValid()) {
      const d = ct.format('YYYY-MM-DD');
      closeByDay.set(d, (closeByDay.get(d) ?? 0) + 1);
    }
  }
  const dates = Array.from(new Set([...openByDay.keys(), ...closeByDay.keys()])).sort();
  return {
    dates,
    opens: dates.map((d) => openByDay.get(d) ?? 0),
    closes: dates.map((d) => closeByDay.get(d) ?? 0),
  };
}

function onDailyCountBarClick(params: unknown) {
  const p = params as { componentType?: string; seriesType?: string; name?: string };
  if (p.componentType !== 'series' || p.seriesType !== 'bar') return;
  const date = p.name?.trim();
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const resolved = router.resolve({ name: 'trade-record', query: { date } });
  window.open(resolved.href, '_blank', 'noopener,noreferrer');
}

/** 本地 CLOSED 订单：点合约名 → 交易记录（按平仓日 + 订单 id / 合约） */
function openTradeRecord(row: LocalOrderRow) {
  const instId = String(row.instId ?? '').trim();
  if (!instId) return;
  const close = dayjs(String(row.closeTime ?? ''));
  const open = dayjs(String(row.openTime ?? ''));
  const date = close.isValid()
    ? close.format('YYYY-MM-DD')
    : open.isValid()
      ? open.format('YYYY-MM-DD')
      : dayjs().format('YYYY-MM-DD');
  const orderId = String(row.id ?? '').trim();
  const query: Record<string, string> = { date, instId };
  if (orderId) query.orderId = orderId;
  const resolved = router.resolve({ name: 'trade-record', query });
  window.open(resolved.href, '_blank', 'noopener,noreferrer');
}

/** 交易所持仓：点合约名 → 交易记录（优先匹配本地 OPEN，按开仓日 + 订单 id） */
function openPositionTradeRecord(row: Record<string, unknown>) {
  const instId = String(row.instId ?? '').trim();
  if (!instId) return;
  const local = (overview.localOpenOrders || []).find((o) => {
    const id = String((o as { instId?: unknown }).instId ?? '').trim();
    const status = String((o as { status?: unknown }).status ?? 'OPEN').toUpperCase();
    return id === instId && status === 'OPEN';
  }) as Record<string, unknown> | undefined;
  const open = dayjs(String(local?.openTime ?? ''));
  const date = open.isValid() ? open.format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD');
  const orderId = String(local?.id ?? '').trim();
  const query: Record<string, string> = { date, instId };
  if (orderId) query.orderId = orderId;
  const resolved = router.resolve({ name: 'trade-record', query });
  window.open(resolved.href, '_blank', 'noopener,noreferrer');
}

const monthlyPnlMonthLabel = computed(() => dayjs().format('YYYY-MM'));

/** 当月每日已实现盈亏（按平仓日汇总；无成交日为 0） */
function buildMonthlyDailyPnlCurve() {
  const monthStart = dayjs().startOf('month');
  const monthEnd = dayjs().endOf('month');
  const today = dayjs().startOf('day');
  const lastDay = today.isBefore(monthEnd) ? today : monthEnd.startOf('day');
  const pnlByDay = new Map<string, number>();
  for (const r of localClosedRows.value) {
    const ct = dayjs(String(r.closeTime ?? ''));
    if (!ct.isValid()) continue;
    if (ct.isBefore(monthStart) || ct.isAfter(monthEnd)) continue;
    const d = ct.format('YYYY-MM-DD');
    const pnl = r.displayPnl ?? 0;
    pnlByDay.set(d, (pnlByDay.get(d) ?? 0) + pnl);
  }
  const labels: string[] = [];
  const values: number[] = [];
  for (let d = monthStart; !d.isAfter(lastDay); d = d.add(1, 'day')) {
    const key = d.format('YYYY-MM-DD');
    labels.push(d.format('MM-DD'));
    values.push(Number((pnlByDay.get(key) ?? 0).toFixed(2)));
  }
  return { labels, values, monthLabel: monthStart.format('YYYY-MM') };
}

function buildSideWinPies() {
  let longWin = 0;
  let longLoss = 0;
  let shortWin = 0;
  let shortLoss = 0;
  for (const r of localClosedRows.value) {
    const win = (r.displayPnl ?? 0) > 0;
    if (isLongSide(r.side)) {
      if (win) longWin++;
      else longLoss++;
    } else if (win) shortWin++;
    else shortLoss++;
  }
  return {
    long: [
      { name: '盈利', value: longWin },
      { name: '亏损', value: longLoss },
    ].filter((x) => x.value > 0),
    short: [
      { name: '盈利', value: shortWin },
      { name: '亏损', value: shortLoss },
    ].filter((x) => x.value > 0),
    longTotal: longWin + longLoss,
    shortTotal: shortWin + shortLoss,
    longWin,
    shortWin,
  };
}

function emptyGraphic(text = '暂无数据') {
  return [
    {
      type: 'text' as const,
      left: 'center' as const,
      top: 'middle' as const,
      style: { text, fill: '#909399', fontSize: 14 },
    },
  ];
}

function pieWinRateOption(
  data: Array<{ name: string; value: number }>,
  total: number,
  wins: number,
  emptyText: string,
) {
  const rate = total === 0 ? '—' : `${((wins / total) * 100).toFixed(1)}%`;
  return {
    tooltip: { trigger: 'item' as const },
    color: ['#0ecb81', '#f5465c'],
    title: {
      text: rate,
      left: 'center',
      top: '40%',
      textStyle: { fontSize: 16, fontWeight: 600, color: '#303133' },
      subtext: total ? `${wins}/${total}` : '',
      subtextStyle: { fontSize: 11, color: '#909399' },
    },
    series: [
      {
        type: 'pie' as const,
        radius: ['46%', '72%'],
        center: ['50%', '48%'],
        data,
        label: { show: false },
        emphasis: { label: { show: true, formatter: '{b}: {c}' } },
      },
    ],
    graphic: data.length ? [] : emptyGraphic(emptyText),
  };
}

function ensureStatsCharts() {
  if (equityChartRef.value && !equityChart) equityChart = echarts.init(equityChartRef.value);
  if (dailyCountChartRef.value && !dailyCountChart) {
    dailyCountChart = echarts.init(dailyCountChartRef.value);
    dailyCountChart.on('click', onDailyCountBarClick);
  }
  if (pnlRatioChartRef.value && !pnlRatioChart) {
    pnlRatioChart = echarts.init(pnlRatioChartRef.value);
  }
  if (longWinChartRef.value && !longWinChart) {
    longWinChart = echarts.init(longWinChartRef.value);
  }
  if (shortWinChartRef.value && !shortWinChart) {
    shortWinChart = echarts.init(shortWinChartRef.value);
  }
}

function renderStatsCharts() {
  if (activeTab.value !== 'stats') return;
  ensureStatsCharts();

  const equity = buildEquityCurve();
  equityChart?.setOption(
    {
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v: number | string) => Number(v).toFixed(2),
      },
      grid: { left: 52, right: 28, top: 36, bottom: 36 },
      xAxis: {
        type: 'category',
        data: equity.labels,
        axisLabel: { hideOverlap: true, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { formatter: (v: number) => v.toFixed(0) },
      },
      series: [
        {
          name: equity.hasEq ? '估算权益' : '累计盈亏',
          type: 'line',
          smooth: true,
          showSymbol: equity.values.length <= 24,
          data: equity.values,
          areaStyle: { color: 'rgba(14, 203, 129, 0.12)' },
          lineStyle: { width: 2, color: '#0ecb81' },
          itemStyle: { color: '#0ecb81' },
          markPoint: {
            symbol: 'pin',
            symbolSize: 48,
            label: {
              formatter: (p: { value?: number | string }) =>
                Number(p.value ?? 0).toFixed(2),
              color: '#fff',
              fontSize: 10,
            },
            data: [
              {
                type: 'max',
                name: '最高',
                itemStyle: { color: '#0ecb81' },
              },
              {
                type: 'min',
                name: '最低',
                itemStyle: { color: '#f5465c' },
              },
            ],
          },
        },
      ],
      graphic: equity.values.length ? [] : emptyGraphic(),
    },
    { notMerge: true },
  );

  const daily = buildDailyOpenCloseCounts();
  dailyCountChart?.setOption(
    {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { data: ['开仓', '平仓'], top: 0, textStyle: { color: '#606266' } },
      grid: { left: 40, right: 16, top: 36, bottom: 28 },
      xAxis: { type: 'category', data: daily.dates, axisLabel: { hideOverlap: true } },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          name: '开仓',
          type: 'bar',
          stack: 'daily',
          data: daily.opens,
          itemStyle: { color: '#0ecb81', cursor: 'pointer' as const },
        },
        {
          name: '平仓',
          type: 'bar',
          stack: 'daily',
          data: daily.closes,
          itemStyle: { color: '#f5465c', cursor: 'pointer' as const },
        },
      ],
      graphic: daily.dates.length ? [] : emptyGraphic(),
    },
    { notMerge: true },
  );

  const monthPnl = buildMonthlyDailyPnlCurve();
  const monthHasTrade = monthPnl.values.some((v) => v !== 0);
  pnlRatioChart?.setOption(
    {
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v: number | string) => {
          const n = Number(v);
          return `${n >= 0 ? '+' : ''}${n.toFixed(2)}`;
        },
      },
      grid: { left: 48, right: 20, top: 28, bottom: 32 },
      xAxis: {
        type: 'category',
        data: monthPnl.labels,
        axisLabel: { hideOverlap: true, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: {
          formatter: (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(0)}`,
        },
        splitLine: { lineStyle: { type: 'dashed' } },
      },
      series: [
        {
          name: '当日盈亏',
          type: 'line',
          smooth: true,
          showSymbol: true,
          symbolSize: 6,
          data: monthPnl.values,
          areaStyle: { color: 'rgba(14, 203, 129, 0.10)' },
          lineStyle: { width: 2, color: '#0ecb81' },
          itemStyle: { color: '#0ecb81' },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#909399', type: 'dashed', width: 1 },
            data: [{ yAxis: 0 }],
            label: { show: false },
          },
        },
      ],
      graphic: monthPnl.labels.length && monthHasTrade ? [] : emptyGraphic('当月暂无盈亏'),
    },
    { notMerge: true },
  );

  const sideWins = buildSideWinPies();
  longWinChart?.setOption(
    pieWinRateOption(sideWins.long, sideWins.longTotal, sideWins.longWin, '暂无多单'),
    { notMerge: true },
  );
  shortWinChart?.setOption(
    pieWinRateOption(sideWins.short, sideWins.shortTotal, sideWins.shortWin, '暂无空单'),
    { notMerge: true },
  );

  nextTick(() => {
    equityChart?.resize();
    dailyCountChart?.resize();
    pnlRatioChart?.resize();
    longWinChart?.resize();
    shortWinChart?.resize();
  });
}

function disposeStatsCharts() {
  dailyCountChart?.off('click', onDailyCountBarClick);
  equityChart?.dispose();
  dailyCountChart?.dispose();
  pnlRatioChart?.dispose();
  longWinChart?.dispose();
  shortWinChart?.dispose();
  equityChart = null;
  dailyCountChart = null;
  pnlRatioChart = null;
  longWinChart = null;
  shortWinChart = null;
}

function onStatsResize() {
  if (activeTab.value !== 'stats') return;
  equityChart?.resize();
  dailyCountChart?.resize();
  pnlRatioChart?.resize();
  longWinChart?.resize();
  shortWinChart?.resize();
}

watch(activeTab, async (tab) => {
  if (tab !== 'stats') return;
  await nextTick();
  renderStatsCharts();
});

watch(
  () => [localClosedRows.value, usdtTotalEq.value] as const,
  () => {
    if (activeTab.value === 'stats') renderStatsCharts();
  },
);

watch(filterInstId, () => {
  localPage.current = 1;
});

watch(closedInstOptions, (opts) => {
  if (filterInstId.value && !opts.includes(filterInstId.value)) {
    filterInstId.value = '';
  }
});

onMounted(() => {
  refreshAll();
  window.addEventListener('resize', onStatsResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onStatsResize);
  disposeStatsCharts();
});
</script>

<style scoped>
.okx-account-page {
  --okx-rise: #0ecb81;
  --okx-fall: #f5465c;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  overflow: hidden;
}

.okx-account-toolbar__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.okx-account-toolbar__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.okx-account-toolbar__hint {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.okx-account-pnl-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 24px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.okx-account-pnl-bar__item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 120px;
}

.okx-account-pnl-bar__label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.okx-account-pnl-bar__tag {
  vertical-align: middle;
}

.okx-account-pnl-bar__value {
  font-size: 20px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  line-height: 1.2;
}

.okx-account-pnl-bar__sub {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.okx-account-pnl-bar__value--plain {
  font-size: 18px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.okx-account-card__sub {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: normal;
}

.okx-account-toolbar {
  flex-shrink: 0;
}

.okx-account-toolbar__actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.okx-account-date-range {
  width: 260px;
}

.okx-account-inst-select {
  width: 200px;
}

.okx-account-card--tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.okx-account-card--tabs :deep(.el-card__body) {
  padding-top: 4px;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.okx-account-tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.okx-account-tabs :deep(.el-tabs__header) {
  margin-bottom: 8px;
  flex-shrink: 0;
}

.okx-account-tabs :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.okx-account-tabs :deep(.el-tab-pane) {
  height: 100%;
}

.okx-account-tab-body {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.okx-account-tab-body--stats {
  overflow: hidden;
}

.okx-stats-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 10px;
  overflow: hidden;
}

.okx-stats-card {
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 10px 12px 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-bg-color);
  overflow: hidden;
}

.okx-stats-card__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  flex-shrink: 0;
}

.okx-stats-card__hint {
  margin-top: 2px;
  margin-bottom: 4px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
  line-height: 1.35;
}

.okx-stats-chart {
  flex: 1;
  min-height: 160px;
  width: 100%;
}

.okx-stats-dual-pie {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.okx-stats-dual-pie__item {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.okx-stats-dual-pie__label {
  text-align: center;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.okx-stats-chart--half {
  flex: 1;
  min-height: 140px;
  width: 100%;
}

.okx-stats-chart--clickable {
  cursor: pointer;
}

@media (max-width: 960px) {
  .okx-stats-grid {
    grid-template-columns: 1fr;
    grid-template-rows: none;
    overflow: auto;
  }

  .okx-stats-card {
    min-height: 280px;
  }
}

.okx-account-table-wrap {
  flex: 1;
  min-height: 160px;
  overflow: hidden;
}

.okx-account-tabs__label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.okx-account-tabs__badge {
  margin-top: -2px;
}

.okx-account-tabs__badge :deep(.el-badge__content) {
  position: static;
  transform: none;
}

.okx-account-tab-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.okx-account-tab-head__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.okx-account-tab-head__stats {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.okx-account-pager {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
  padding: 4px 0 2px;
}

.stat-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
}

.stat-chip.is-profit {
  color: var(--okx-rise);
  background: color-mix(in srgb, var(--okx-rise) 12%, transparent);
}

.stat-chip.is-loss {
  color: var(--okx-fall);
  background: color-mix(in srgb, var(--okx-fall) 12%, transparent);
}

.pnl-block {
  display: flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.2;
}

.pnl-cell {
  font-variant-numeric: tabular-nums;
  font-weight: 500;
}

.pnl-cell--lg {
  font-size: 14px;
  font-weight: 600;
}

.pnl-cell--muted {
  color: var(--el-text-color-placeholder);
  font-weight: 400;
}

.okx-inst-link {
  border: 0;
  padding: 0;
  margin: 0;
  background: none;
  color: var(--el-color-primary);
  cursor: pointer;
  font: inherit;
  text-align: left;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.okx-inst-link:hover:not(:disabled) {
  text-decoration: underline;
}

.okx-inst-link:disabled {
  color: inherit;
  cursor: default;
}

.pnl-ratio {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  opacity: 0.9;
}

.is-profit {
  color: var(--okx-rise);
}

.is-loss {
  color: var(--okx-fall);
}

:deep(.el-table .row-profit > td.el-table__cell) {
  background: color-mix(in srgb, var(--okx-rise) 6%, transparent) !important;
}

:deep(.el-table .row-loss > td.el-table__cell) {
  background: color-mix(in srgb, var(--okx-fall) 6%, transparent) !important;
}
</style>
