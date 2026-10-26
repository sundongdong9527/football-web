<template>
  <div
    class="mts-page"
    v-loading="loading"
    element-loading-text="加载模拟交易数据..."
    element-loading-background="rgba(248,250,252,0.78)"
  >
    <el-card shadow="never" class="mts-hero">
      <div class="mts-hero__top">
        <div class="mts-hero__brand">
          <div class="mts-hero__title">模拟交易统计</div>
          <div class="mts-hero__desc">HISTORY_MANUAL · 本地括号单回放 · 与筛选条件联动</div>
        </div>
        <div class="mts-hero__actions">
          <el-select
            v-model="filters.instId"
            clearable
            filterable
            placeholder="全部合约"
            class="mts-filter mts-filter--inst"
          >
            <el-option label="全部合约" value="" />
            <el-option v-for="id in instOptions" :key="id" :label="id" :value="id" />
          </el-select>
          <el-select v-model="filters.side" clearable placeholder="方向" class="mts-filter">
            <el-option label="全部方向" value="" />
            <el-option label="做多" value="LONG" />
            <el-option label="做空" value="SHORT" />
          </el-select>
          <el-select v-model="filters.status" clearable placeholder="状态" class="mts-filter">
            <el-option label="全部状态" value="" />
            <el-option label="挂单" value="PENDING" />
            <el-option label="持仓" value="OPEN" />
            <el-option label="已平" value="CLOSED" />
            <el-option label="取消" value="CANCELLED" />
          </el-select>
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开仓起"
            end-placeholder="开仓止"
            value-format="YYYY-MM-DD"
            class="mts-filter mts-filter--range"
          />
          <el-button type="primary" @click="applyFilters">查询</el-button>
          <el-button @click="resetFilters">清空筛选</el-button>
          <el-button :loading="loading" @click="fetchOrders">刷新</el-button>
          <el-button type="danger" plain :loading="walletResetting" @click="resetManualAccount">
            重置模拟账户
          </el-button>
        </div>
      </div>

      <div class="mts-metrics">
        <div class="mts-metric">
          <span class="mts-metric__label">钱包余额</span>
          <span class="mts-metric__value" :class="walletPnlClass">
            {{ formatMoney(wallet?.balance) }}
          </span>
          <span class="mts-metric__sub">初始 {{ formatMoney(wallet?.initialBalance) }}</span>
        </div>
        <div class="mts-metric">
          <span class="mts-metric__label">价差盈亏</span>
          <span class="mts-metric__value" :class="pnlClass(summary.totalPnl)">
            {{ formatPnl(summary.totalPnl) }}
          </span>
          <span class="mts-metric__sub">均笔 {{ formatPnl(summary.avgPnl) }}</span>
        </div>
        <div class="mts-metric">
          <span class="mts-metric__label">手续费</span>
          <span class="mts-metric__value fall">{{ formatCost(summary.totalFee) }}</span>
          <span class="mts-metric__sub">开仓+平仓</span>
        </div>
        <div class="mts-metric">
          <span class="mts-metric__label">滑点（扣款）</span>
          <span class="mts-metric__value fall">{{ formatCost(summary.totalSlipClose) }}</span>
          <span class="mts-metric__sub">
            开仓记账 {{ formatCost(summary.totalSlipOpen) }}（不扣余额）
          </span>
        </div>
        <div class="mts-metric">
          <span class="mts-metric__label">扣费后净利</span>
          <span class="mts-metric__value" :class="pnlClass(summary.netProfit)">
            {{ formatPnl(summary.netProfit) }}
          </span>
          <span class="mts-metric__sub">盈亏 − 手续费 − 平仓滑点</span>
        </div>
        <div class="mts-metric">
          <span class="mts-metric__label">胜率</span>
          <span class="mts-metric__value mts-metric__value--plain">
            {{ summary.winRate.toFixed(1) }}%
          </span>
          <span class="mts-metric__sub">
            胜 {{ summary.wins }} / 负 {{ summary.losses }} / 平 {{ summary.flats }}
          </span>
        </div>
        <div class="mts-metric">
          <span class="mts-metric__label">已平仓</span>
          <span class="mts-metric__value mts-metric__value--plain">{{ summary.closed }}</span>
          <span class="mts-metric__sub">挂单 {{ summary.pending }} · 持仓 {{ summary.open }}</span>
        </div>
        <div class="mts-metric">
          <span class="mts-metric__label">多 / 空</span>
          <span class="mts-metric__value mts-metric__value--plain">
            {{ summary.closedLong }} / {{ summary.closedShort }}
          </span>
          <span class="mts-metric__sub">取消 {{ summary.cancelled }} · 总计 {{ summary.total }}</span>
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="mts-tabs-card">
      <el-tabs v-model="activeTab" class="mts-tabs">
        <el-tab-pane name="stats" label="图表统计">
          <div class="mts-tab-body mts-tab-body--stats">
            <div class="mts-tab-head">
              <span class="mts-tab-head__sub">按当前筛选结果绘制 · 资金曲线按开仓时间累计</span>
              <div class="mts-tab-head__chips">
                <span class="mts-chip">样本 {{ summary.closed }}</span>
                <span class="mts-chip" :class="pnlClass(summary.totalPnl)">
                  价差 {{ formatPnl(summary.totalPnl) }}
                </span>
                <span class="mts-chip is-loss">手续费 {{ formatCost(summary.totalFee) }}</span>
                <span class="mts-chip is-loss">平仓滑点 {{ formatCost(summary.totalSlipClose) }}</span>
                <span class="mts-chip" :class="pnlClass(summary.netProfit)">
                  净利 {{ formatPnl(summary.netProfit) }}
                </span>
              </div>
            </div>
            <div class="mts-stats-grid">
              <div class="mts-stats-card">
                <div class="mts-stats-card__title">资金曲线</div>
                <div class="mts-stats-card__hint">按开仓时间顺序 · 累计扣费后净利 · 标注最高 / 最低</div>
                <div ref="equityChartRef" class="mts-stats-chart"></div>
              </div>
              <div class="mts-stats-card">
                <div class="mts-stats-card__title">每日交易次数</div>
                <div class="mts-stats-card__hint">按日堆叠：开仓 / 平仓</div>
                <div ref="dailyCountChartRef" class="mts-stats-chart"></div>
              </div>
              <div class="mts-stats-card">
                <div class="mts-stats-card__title">每日盈亏</div>
                <div class="mts-stats-card__hint">按平仓日合计已实现盈亏</div>
                <div ref="dailyPnlChartRef" class="mts-stats-chart"></div>
              </div>
              <div class="mts-stats-card">
                <div class="mts-stats-card__title">多空胜率</div>
                <div class="mts-stats-card__hint">多单 / 空单各自胜负笔数占比</div>
                <div class="mts-dual-pie">
                  <div class="mts-dual-pie__item">
                    <div class="mts-dual-pie__label">多单胜率</div>
                    <div ref="longWinChartRef" class="mts-stats-chart mts-stats-chart--half"></div>
                  </div>
                  <div class="mts-dual-pie__item">
                    <div class="mts-dual-pie__label">空单胜率</div>
                    <div ref="shortWinChartRef" class="mts-stats-chart mts-stats-chart--half"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane name="orders">
          <template #label>
            <span class="mts-tabs__label">
              订单明细
              <el-badge
                :value="filteredOrders.length"
                :hidden="!filteredOrders.length"
                type="warning"
                class="mts-tabs__badge"
              />
            </span>
          </template>
          <div class="mts-tab-body">
            <div class="mts-tab-head">
              <span class="mts-tab-head__sub">模拟括号单全量 · 开仓时间倒序</span>
              <div class="mts-tab-head__chips">
                <span class="mts-chip is-profit">盈 {{ summary.wins }}</span>
                <span class="mts-chip is-loss">亏 {{ summary.losses }}</span>
                <span class="mts-chip is-loss">手续费 {{ formatCost(summary.totalFee) }}</span>
                <span class="mts-chip is-loss">平仓滑点 {{ formatCost(summary.totalSlipClose) }}</span>
                <span class="mts-chip" :class="pnlClass(summary.netProfit)">
                  净利 {{ formatPnl(summary.netProfit) }}
                </span>
              </div>
            </div>
            <el-table
              :data="pagedOrders"
              stripe
              border
              height="100%"
              class="mts-table"
              empty-text="暂无模拟交易订单"
            >
              <el-table-column prop="instId" label="合约" min-width="140" show-overflow-tooltip />
              <el-table-column label="方向" width="88" align="center">
                <template #default="{ row }">
                  <span :class="row.side === 'SHORT' ? 'fall' : 'rise'">{{ sideLabel(row.side) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="状态" width="100" align="center">
                <template #default="{ row }">
                  <el-tag :type="statusTagType(row.status)" size="small" effect="plain">
                    {{ statusLabel(row.status) }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="开仓价" width="110" align="right">
                <template #default="{ row }">{{ formatPrice(row.openPrice) }}</template>
              </el-table-column>
              <el-table-column label="平仓价" width="110" align="right">
                <template #default="{ row }">{{ formatPrice(row.closePrice) }}</template>
              </el-table-column>
              <el-table-column label="止盈" width="110" align="right">
                <template #default="{ row }">{{ formatPrice(row.tpPrice) }}</template>
              </el-table-column>
              <el-table-column label="止损" width="110" align="right">
                <template #default="{ row }">{{ formatPrice(row.slPrice) }}</template>
              </el-table-column>
              <el-table-column label="盈亏" width="110" align="right">
                <template #default="{ row }">
                  <span :class="pnlClass(row.pnl)">{{ formatPnl(row.pnl) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="手续费" width="100" align="right">
                <template #default="{ row }">
                  <span class="fall">{{ formatCost(rowFee(row)) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="开仓滑点" width="100" align="right">
                <template #default="{ row }">
                  <span class="fall">{{ formatCost(row.slipOpen) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="平仓滑点" width="100" align="right">
                <template #default="{ row }">
                  <span class="fall">{{ formatCost(row.slipClose) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="盈亏%" width="90" align="right">
                <template #default="{ row }">
                  <span :class="pnlClass(row.pnlPercent)">{{ formatPct(row.pnlPercent) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="杠杆" width="70" align="center">
                <template #default="{ row }">{{ row.leverage ?? '—' }}</template>
              </el-table-column>
              <el-table-column label="开仓时间" width="160" align="center">
                <template #default="{ row }">{{ formatTime(row.openTime) }}</template>
              </el-table-column>
              <el-table-column label="平仓时间" width="160" align="center">
                <template #default="{ row }">{{ formatTime(row.closeTime) }}</template>
              </el-table-column>
              <el-table-column prop="closeReason" label="平仓原因" min-width="120" show-overflow-tooltip />
            </el-table>
            <div class="mts-pager">
              <el-pagination
                v-model:current-page="page"
                v-model:page-size="pageSize"
                :total="filteredOrders.length"
                :page-sizes="[20, 50, 100]"
                layout="total, sizes, prev, pager, next"
                background
                small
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
import dayjs from 'dayjs';
import { ElMessage, ElMessageBox } from 'element-plus';
import type { ECharts } from 'echarts/core';
import echarts from '@/common/echarts';
import { post } from '@/utils/http/axios';

const MONEY_DECIMALS = 2;

interface ManualOrderRow {
  id?: string;
  instId?: string;
  side?: string;
  status?: string;
  openPrice?: number | string | null;
  closePrice?: number | string | null;
  tpPrice?: number | string | null;
  slPrice?: number | string | null;
  pnl?: number | string | null;
  pnlPercent?: number | string | null;
  notional?: number | string | null;
  leverage?: number | string | null;
  feeOpen?: number | string | null;
  feeClose?: number | string | null;
  slipOpen?: number | string | null;
  slipClose?: number | string | null;
  openTime?: string | null;
  closeTime?: string | null;
  closeReason?: string | null;
  capitalBefore?: number | string | null;
  capitalAfter?: number | string | null;
}

interface ApiEnvelope<T> {
  result?: boolean;
  data?: T;
  message?: string;
}

interface WalletInfo {
  balance?: number | string | null;
  initialBalance?: number | string | null;
}

const loading = ref(false);
const walletResetting = ref(false);
const orders = ref<ManualOrderRow[]>([]);
const wallet = ref<WalletInfo | null>(null);
const page = ref(1);
const pageSize = ref(20);
const dateRange = ref<[string, string] | null>(null);
const activeTab = ref<'stats' | 'orders'>('stats');

const filters = reactive({
  instId: '',
  side: '',
  status: '',
});

const applied = reactive({
  instId: '',
  side: '',
  status: '',
  start: '',
  end: '',
});

const equityChartRef = ref<HTMLDivElement | null>(null);
const dailyCountChartRef = ref<HTMLDivElement | null>(null);
const dailyPnlChartRef = ref<HTMLDivElement | null>(null);
const longWinChartRef = ref<HTMLDivElement | null>(null);
const shortWinChartRef = ref<HTMLDivElement | null>(null);

let equityChart: ECharts | null = null;
let dailyCountChart: ECharts | null = null;
let dailyPnlChart: ECharts | null = null;
let longWinChart: ECharts | null = null;
let shortWinChart: ECharts | null = null;

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatMoney(v: unknown): string {
  if (v == null || v === '') return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(MONEY_DECIMALS);
}

function formatPrice(v: unknown): string {
  if (v == null || v === '') return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 100) return n.toFixed(4);
  if (Math.abs(n) >= 1) return n.toFixed(6);
  return n.toFixed(8);
}

function formatPnl(v: unknown): string {
  if (v == null || v === '') return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(MONEY_DECIMALS)}`;
}

function formatPct(v: unknown): string {
  if (v == null || v === '') return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

/** 成本类（手续费/滑点）展示为绝对值 */
function formatCost(v: unknown): string {
  if (v == null || v === '') return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return '0.00';
  return n.toFixed(MONEY_DECIMALS);
}

function rowFee(row: ManualOrderRow): number {
  return toNum(row.feeOpen) + toNum(row.feeClose);
}

function formatTime(v: unknown): string {
  if (!v) return '—';
  const d = dayjs(String(v));
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm') : '—';
}

function sideLabel(side?: string): string {
  const s = String(side ?? '').toUpperCase();
  if (s === 'SHORT') return '做空';
  if (s === 'LONG') return '做多';
  return side || '—';
}

function statusLabel(status?: string): string {
  const s = String(status ?? '').toUpperCase();
  if (s === 'PENDING') return '挂单';
  if (s === 'OPEN') return '持仓';
  if (s === 'CLOSED') return '已平';
  if (s === 'CANCELLED') return '取消';
  return status || '—';
}

function statusTagType(status?: string): 'info' | 'warning' | 'success' | 'danger' {
  const s = String(status ?? '').toUpperCase();
  if (s === 'PENDING') return 'warning';
  if (s === 'OPEN') return 'info';
  if (s === 'CLOSED') return 'success';
  if (s === 'CANCELLED') return 'danger';
  return 'info';
}

function pnlClass(v: unknown): string {
  if (v == null || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n) || n === 0) return '';
  return n > 0 ? 'rise' : 'fall';
}

const walletPnlClass = computed(() => {
  if (!wallet.value) return '';
  const bal = toNum(wallet.value.balance);
  const init = toNum(wallet.value.initialBalance);
  if (!(init > 0)) return '';
  if (bal > init) return 'rise';
  if (bal < init) return 'fall';
  return '';
});

const instOptions = computed(() => {
  const set = new Set<string>();
  for (const o of orders.value) {
    const id = String(o.instId ?? '').trim();
    if (id) set.add(id);
  }
  return [...set].sort();
});

const filteredOrders = computed(() => {
  return orders.value.filter((o) => {
    if (applied.instId && String(o.instId ?? '') !== applied.instId) return false;
    if (applied.side && String(o.side ?? '').toUpperCase() !== applied.side) return false;
    if (applied.status && String(o.status ?? '').toUpperCase() !== applied.status) return false;
    if (applied.start || applied.end) {
      const t = o.openTime ? dayjs(String(o.openTime)) : null;
      if (!t || !t.isValid()) return false;
      if (applied.start && t.isBefore(dayjs(applied.start).startOf('day'))) return false;
      if (applied.end && t.isAfter(dayjs(applied.end).endOf('day'))) return false;
    }
    return true;
  });
});

const closedOrders = computed(() =>
  filteredOrders.value.filter((o) => String(o.status ?? '').toUpperCase() === 'CLOSED'),
);

const pagedOrders = computed(() => {
  const start = (page.value - 1) * pageSize.value;
  return filteredOrders.value.slice(start, start + pageSize.value);
});

const summary = computed(() => {
  const rows = filteredOrders.value;
  let pending = 0;
  let open = 0;
  let closed = 0;
  let cancelled = 0;
  let wins = 0;
  let losses = 0;
  let flats = 0;
  let totalPnl = 0;
  let totalFee = 0;
  let totalSlipOpen = 0;
  let totalSlipClose = 0;
  let closedLong = 0;
  let closedShort = 0;
  for (const o of rows) {
    const st = String(o.status ?? '').toUpperCase();
    if (st === 'PENDING') pending += 1;
    else if (st === 'OPEN') open += 1;
    else if (st === 'CLOSED') {
      closed += 1;
      const pnl = toNum(o.pnl);
      totalPnl += pnl;
      totalFee += rowFee(o);
      totalSlipOpen += toNum(o.slipOpen);
      totalSlipClose += toNum(o.slipClose);
      if (pnl > 0) wins += 1;
      else if (pnl < 0) losses += 1;
      else flats += 1;
      const side = String(o.side ?? '').toUpperCase();
      if (side === 'SHORT') closedShort += 1;
      else closedLong += 1;
    } else if (st === 'CANCELLED') cancelled += 1;
  }
  const decided = wins + losses;
  // 与后端钱包一致：开仓扣 feeOpen；平仓回笼 margin+pnl-feeClose-slipClose
  // slipOpen 仅记账，不进净利
  const netProfit = totalPnl - totalFee - totalSlipClose;
  return {
    total: rows.length,
    pending,
    open,
    closed,
    cancelled,
    wins,
    losses,
    flats,
    winRate: decided > 0 ? (wins / decided) * 100 : 0,
    totalPnl,
    totalFee,
    totalSlipOpen,
    totalSlipClose,
    totalSlip: totalSlipOpen + totalSlipClose,
    netProfit,
    closedLong,
    closedShort,
    avgPnl: closed > 0 ? totalPnl / closed : 0,
  };
});

function applyFilters() {
  applied.instId = filters.instId;
  applied.side = filters.side;
  applied.status = filters.status;
  applied.start = dateRange.value?.[0] ?? '';
  applied.end = dateRange.value?.[1] ?? '';
  page.value = 1;
}

function resetFilters() {
  filters.instId = '';
  filters.side = '';
  filters.status = '';
  dateRange.value = null;
  applied.instId = '';
  applied.side = '';
  applied.status = '';
  applied.start = '';
  applied.end = '';
  page.value = 1;
}

function emptyGraphic(text = '暂无数据') {
  return [
    {
      type: 'text' as const,
      left: 'center' as const,
      top: 'middle' as const,
      style: { text, fill: '#94a3b8', fontSize: 14 },
    },
  ];
}

function buildEquityCurve() {
  const rows = [...closedOrders.value].sort((a, b) => {
    const ta = dayjs(String(a.openTime ?? 0)).valueOf();
    const tb = dayjs(String(b.openTime ?? 0)).valueOf();
    if (ta !== tb) return ta - tb;
    // 开仓时间相同：用 id 保序，避免抖动
    return String(a.id ?? '').localeCompare(String(b.id ?? ''));
  });
  const labels: string[] = [];
  const values: number[] = [];
  const init = toNum(wallet.value?.initialBalance) || 1000;
  let running = init;
  if (rows.length) {
    labels.push('起始');
    values.push(Number(init.toFixed(2)));
  }
  for (const o of rows) {
    const t = dayjs(String(o.openTime ?? ''));
    if (!t.isValid()) continue;
    // 与后端结算一致：开仓扣 feeOpen，平仓回本金+pnl-feeClose-slipClose → 净变 pnl-fee-slipClose
    // slipOpen 仅记账，不从钱包扣减
    const net =
      toNum(o.pnl) - toNum(o.feeOpen) - toNum(o.feeClose) - toNum(o.slipClose);
    running += net;
    labels.push(t.format('MM-DD HH:mm'));
    values.push(Number(running.toFixed(2)));
  }
  return { labels, values };
}

function buildDailyOpenCloseCounts() {
  const openMap = new Map<string, number>();
  const closeMap = new Map<string, number>();
  for (const o of filteredOrders.value) {
    const ot = dayjs(String(o.openTime ?? ''));
    if (ot.isValid()) {
      const k = ot.format('YYYY-MM-DD');
      openMap.set(k, (openMap.get(k) ?? 0) + 1);
    }
    const st = String(o.status ?? '').toUpperCase();
    if (st === 'CLOSED' || st === 'CANCELLED') {
      const ct = dayjs(String(o.closeTime ?? ''));
      if (ct.isValid()) {
        const k = ct.format('YYYY-MM-DD');
        closeMap.set(k, (closeMap.get(k) ?? 0) + 1);
      }
    }
  }
  const dates = [...new Set([...openMap.keys(), ...closeMap.keys()])].sort();
  return {
    dates: dates.map((d) => dayjs(d).format('MM-DD')),
    opens: dates.map((d) => openMap.get(d) ?? 0),
    closes: dates.map((d) => closeMap.get(d) ?? 0),
  };
}

function buildDailyPnl() {
  const map = new Map<string, number>();
  for (const o of closedOrders.value) {
    const ct = dayjs(String(o.closeTime ?? ''));
    if (!ct.isValid()) continue;
    const k = ct.format('YYYY-MM-DD');
    map.set(k, (map.get(k) ?? 0) + toNum(o.pnl));
  }
  const dates = [...map.keys()].sort();
  return {
    labels: dates.map((d) => dayjs(d).format('MM-DD')),
    values: dates.map((d) => Number((map.get(d) ?? 0).toFixed(2))),
  };
}

function buildSideWinPies() {
  let longWin = 0;
  let longLoss = 0;
  let shortWin = 0;
  let shortLoss = 0;
  for (const o of closedOrders.value) {
    const win = toNum(o.pnl) > 0;
    if (String(o.side ?? '').toUpperCase() === 'SHORT') {
      if (win) shortWin += 1;
      else shortLoss += 1;
    } else if (win) longWin += 1;
    else longLoss += 1;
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
      textStyle: { fontSize: 18, fontWeight: 700, color: '#0f172a' },
      subtext: total ? `${wins}/${total}` : '',
      subtextStyle: { fontSize: 12, color: '#94a3b8' },
    },
    series: [
      {
        type: 'pie' as const,
        radius: ['48%', '74%'],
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
  }
  if (dailyPnlChartRef.value && !dailyPnlChart) {
    dailyPnlChart = echarts.init(dailyPnlChartRef.value);
  }
  if (longWinChartRef.value && !longWinChart) longWinChart = echarts.init(longWinChartRef.value);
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
          name: '累计资金',
          type: 'line',
          smooth: true,
          showSymbol: equity.values.length <= 24,
          data: equity.values,
          areaStyle: { color: 'rgba(14, 203, 129, 0.14)' },
          lineStyle: { width: 2.5, color: '#0ecb81' },
          itemStyle: { color: '#0ecb81' },
          markPoint: {
            symbol: 'circle',
            symbolSize: 8,
            label: {
              show: true,
              formatter: (p: { value?: number | string }) => Number(p.value ?? 0).toFixed(2),
              color: '#fff',
              fontSize: 12,
              fontWeight: 700,
              padding: [5, 9],
              borderRadius: 6,
              lineHeight: 16,
            },
            data: [
              {
                type: 'max',
                name: '最高',
                itemStyle: { color: '#0ecb81' },
                label: {
                  position: 'top',
                  distance: 8,
                  backgroundColor: '#0ecb81',
                },
              },
              {
                type: 'min',
                name: '最低',
                itemStyle: { color: '#f5465c' },
                label: {
                  position: 'bottom',
                  distance: 8,
                  backgroundColor: '#f5465c',
                },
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
      legend: { data: ['开仓', '平仓'], top: 0, textStyle: { color: '#64748b' } },
      grid: { left: 40, right: 16, top: 36, bottom: 28 },
      xAxis: { type: 'category', data: daily.dates, axisLabel: { hideOverlap: true } },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          name: '开仓',
          type: 'bar',
          stack: 'daily',
          data: daily.opens,
          itemStyle: { color: '#0ecb81' },
        },
        {
          name: '平仓',
          type: 'bar',
          stack: 'daily',
          data: daily.closes,
          itemStyle: { color: '#f5465c' },
        },
      ],
      graphic: daily.dates.length ? [] : emptyGraphic(),
    },
    { notMerge: true },
  );

  const dailyPnl = buildDailyPnl();
  const hasPnl = dailyPnl.values.some((v) => v !== 0);
  dailyPnlChart?.setOption(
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
        data: dailyPnl.labels,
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
          type: 'bar',
          data: dailyPnl.values.map((v) => ({
            value: v,
            itemStyle: { color: v >= 0 ? '#0ecb81' : '#f5465c' },
          })),
          barMaxWidth: 28,
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#94a3b8', type: 'dashed', width: 1 },
            data: [{ yAxis: 0 }],
            label: { show: false },
          },
        },
      ],
      graphic: dailyPnl.labels.length && hasPnl ? [] : emptyGraphic('暂无盈亏'),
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
    dailyPnlChart?.resize();
    longWinChart?.resize();
    shortWinChart?.resize();
  });
}

function disposeStatsCharts() {
  equityChart?.dispose();
  dailyCountChart?.dispose();
  dailyPnlChart?.dispose();
  longWinChart?.dispose();
  shortWinChart?.dispose();
  equityChart = null;
  dailyCountChart = null;
  dailyPnlChart = null;
  longWinChart = null;
  shortWinChart = null;
}

function onStatsResize() {
  if (activeTab.value !== 'stats') return;
  equityChart?.resize();
  dailyCountChart?.resize();
  dailyPnlChart?.resize();
  longWinChart?.resize();
  shortWinChart?.resize();
}

async function fetchWallet() {
  try {
    const res = await post<ApiEnvelope<WalletInfo>>({
      url: '/okx/okxManualCurveWallet',
      data: {},
    });
    if (res?.result === false) {
      wallet.value = null;
      return;
    }
    wallet.value = res?.data ?? null;
  } catch {
    wallet.value = null;
  }
}

async function fetchOrders() {
  loading.value = true;
  try {
    const [orderRes] = await Promise.all([
      post<ApiEnvelope<ManualOrderRow[]>>({
        url: '/okx/okxManualCurveOrders',
        data: {},
      }),
      fetchWallet(),
    ]);
    if (orderRes?.result === false) {
      orders.value = [];
      ElMessage.error(orderRes.message || '加载模拟订单失败');
      return;
    }
    const rows = Array.isArray(orderRes?.data) ? orderRes.data : [];
    orders.value = rows.map((r) => ({
      ...r,
      side: String(r.side ?? '').toUpperCase(),
      status: String(r.status ?? '').toUpperCase(),
    }));
    page.value = 1;
  } catch (e) {
    orders.value = [];
    ElMessage.error(e instanceof Error ? e.message : '加载模拟订单失败');
  } finally {
    loading.value = false;
  }
}

async function resetManualAccount() {
  try {
    await ElMessageBox.confirm(
      '将删除全部模拟交易订单（HISTORY_MANUAL），并把钱包余额重置为 1000。不影响回测账户。',
      '重置模拟账户',
      { type: 'warning', confirmButtonText: '确认重置', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  walletResetting.value = true;
  try {
    const res = await post<ApiEnvelope<{ wallet?: WalletInfo; clearedType?: string }>>({
      url: '/okx/okxManualCurveReset',
      data: {},
    });
    if (res?.result === false) {
      ElMessage.warning(String(res.message ?? '重置失败'));
      return;
    }
    wallet.value = res?.data?.wallet ?? {
      balance: 1000,
      initialBalance: 1000,
    };
    orders.value = [];
    resetFilters();
    ElMessage.success('已清空全部模拟订单，账户已重置为 1000');
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '重置失败');
  } finally {
    walletResetting.value = false;
  }
}

watch(activeTab, async (tab) => {
  if (tab !== 'stats') return;
  await nextTick();
  renderStatsCharts();
});

watch(
  () => [filteredOrders.value, wallet.value] as const,
  async () => {
    if (activeTab.value !== 'stats') return;
    await nextTick();
    renderStatsCharts();
  },
);

onMounted(async () => {
  await fetchOrders();
  await nextTick();
  renderStatsCharts();
  window.addEventListener('resize', onStatsResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onStatsResize);
  disposeStatsCharts();
});
</script>

<style scoped lang="less">
.mts-page {
  --mts-rise: #0ecb81;
  --mts-fall: #f5465c;
  --mts-ink: #0f172a;
  --mts-muted: #64748b;
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  min-height: 0;
  padding: 12px 14px;
  box-sizing: border-box;
  overflow: hidden;
  background:
    radial-gradient(1200px 420px at 8% -10%, rgba(14, 203, 129, 0.10), transparent 55%),
    radial-gradient(900px 380px at 92% 0%, rgba(59, 130, 246, 0.08), transparent 50%),
    linear-gradient(180deg, #f8fafc 0%, #eef2f7 100%);
}

.mts-hero {
  flex-shrink: 0;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(8px);
  :deep(.el-card__body) {
    padding: 16px 18px 14px;
  }
}

.mts-hero__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.mts-hero__title {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: var(--mts-ink);
  line-height: 1.2;
}

.mts-hero__desc {
  margin-top: 4px;
  font-size: 12px;
  color: var(--mts-muted);
}

.mts-hero__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mts-filter {
  width: 120px;
}

.mts-filter--inst {
  width: 180px;
}

.mts-filter--range {
  width: 260px;
}

.mts-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 18px 28px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid rgba(148, 163, 184, 0.22);
}

.mts-metric {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 112px;
}

.mts-metric__label {
  font-size: 12px;
  color: var(--mts-muted);
}

.mts-metric__value {
  font-size: 24px;
  font-weight: 760;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
  line-height: 1.15;
  color: var(--mts-ink);
}

.mts-metric__value--plain {
  font-size: 22px;
  font-weight: 650;
}

.mts-metric__sub {
  font-size: 11px;
  color: #94a3b8;
  font-variant-numeric: tabular-nums;
}

.mts-tabs-card {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.92);
  :deep(.el-card__body) {
    padding: 4px 14px 12px;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
}

.mts-tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  :deep(.el-tabs__header) {
    margin-bottom: 8px;
    flex-shrink: 0;
  }
  :deep(.el-tabs__content) {
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
  :deep(.el-tab-pane) {
    height: 100%;
  }
  :deep(.el-tabs__item) {
    font-size: 14px;
    font-weight: 650;
  }
}

.mts-tabs__label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.mts-tabs__badge {
  :deep(.el-badge__content) {
    transform: translateY(-1px);
  }
}

.mts-tab-body {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mts-tab-body--stats {
  overflow: hidden;
}

.mts-tab-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.mts-tab-head__sub {
  font-size: 12px;
  color: var(--mts-muted);
}

.mts-tab-head__chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.mts-chip {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 650;
  color: #334155;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  font-variant-numeric: tabular-nums;
}

.mts-chip.is-profit {
  color: var(--mts-rise);
  background: rgba(14, 203, 129, 0.08);
  border-color: rgba(14, 203, 129, 0.22);
}

.mts-chip.is-loss {
  color: var(--mts-fall);
  background: rgba(245, 70, 92, 0.08);
  border-color: rgba(245, 70, 92, 0.22);
}

.mts-stats-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 12px;
  overflow: hidden;
}

.mts-stats-card {
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 12px 14px 10px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  border-radius: 12px;
  background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
  overflow: hidden;
}

.mts-stats-card__title {
  font-size: 15px;
  font-weight: 750;
  color: var(--mts-ink);
  flex-shrink: 0;
}

.mts-stats-card__hint {
  margin-top: 2px;
  margin-bottom: 4px;
  font-size: 11px;
  color: #94a3b8;
  flex-shrink: 0;
  line-height: 1.35;
}

.mts-stats-chart {
  flex: 1;
  min-height: 160px;
  width: 100%;
}

.mts-dual-pie {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.mts-dual-pie__item {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.mts-dual-pie__label {
  text-align: center;
  font-size: 12px;
  color: var(--mts-muted);
  flex-shrink: 0;
}

.mts-stats-chart--half {
  flex: 1;
  min-height: 140px;
}

.mts-table {
  flex: 1;
  min-height: 0;
  :deep(.el-table__header th) {
    font-size: 14px;
    font-weight: 700;
    color: #0f172a;
  }
  :deep(.el-table__cell) {
    font-size: 14px;
    padding: 10px 0;
  }
  :deep(.cell) {
    line-height: 1.45;
  }
}

.mts-pager {
  display: flex;
  justify-content: flex-end;
  padding-top: 8px;
  flex-shrink: 0;
}

.rise {
  color: var(--mts-rise);
}

.fall {
  color: var(--mts-fall);
}

@media (max-width: 1100px) {
  .mts-stats-grid {
    grid-template-columns: 1fr;
    grid-template-rows: none;
    overflow: auto;
  }

  .mts-stats-card {
    min-height: 260px;
  }
}
</style>
