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
          <el-button :loading="reconciling" @click="reconcileClosed">核对 CLOSED</el-button>
          <el-button type="primary" :loading="loading" @click="refreshAll">刷新</el-button>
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
          <span class="okx-account-pnl-bar__label">持仓未实现盈亏</span>
          <span class="okx-account-pnl-bar__value" :class="pnlClass(positionSummary.totalUpl)">
            {{ formatPnl(positionSummary.totalUpl) }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item">
          <span class="okx-account-pnl-bar__label">本地 OPEN 估算</span>
          <span class="okx-account-pnl-bar__value" :class="pnlClass(localOpenSummary.totalPnl)">
            {{ formatPnl(localOpenSummary.totalPnl) }}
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
            {{ formatPnl(localClosedFeeSummary.fee) }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item">
          <span class="okx-account-pnl-bar__label">CLOSED 资金费</span>
          <span
            class="okx-account-pnl-bar__value"
            :class="pnlClass(localClosedFeeSummary.funding)"
          >
            {{ formatPnl(localClosedFeeSummary.funding) }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item">
          <span class="okx-account-pnl-bar__label">本地合计盈亏</span>
          <span class="okx-account-pnl-bar__value" :class="pnlClass(localCombinedPnl)">
            {{ formatPnl(localCombinedPnl) }}
          </span>
        </div>
        <div class="okx-account-pnl-bar__item okx-account-pnl-bar__item--muted">
          <span class="okx-account-pnl-bar__label">持仓 / CLOSED</span>
          <span class="okx-account-pnl-bar__value okx-account-pnl-bar__value--plain">
            {{ positionSummary.count }} / {{ localClosedSummary.count }}
          </span>
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="okx-account-card okx-account-card--tabs">
      <el-tabs v-model="activeTab" class="okx-account-tabs">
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
              <el-table-column prop="instId" label="合约" min-width="150" show-overflow-tooltip />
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
              <el-table-column label="未实现盈亏" min-width="140" sortable :sort-method="sortByUpl">
                <template #default="{ row }">
                  <div class="pnl-block">
                    <span class="pnl-cell pnl-cell--lg" :class="pnlClass(parseNum(row.upl))">
                      {{ formatPnl(parseNum(row.upl)) }}
                    </span>
                    <span
                      v-if="row.uplRatio != null && row.uplRatio !== ''"
                      class="pnl-ratio"
                      :class="pnlClass(parseNum(row.uplRatio))"
                    >
                      {{ formatRatio(parseNum(row.uplRatio)) }}
                    </span>
                  </div>
                </template>
              </el-table-column>
              <el-table-column prop="lever" label="杠杆" width="72" />
              <el-table-column prop="mgnMode" label="保证金" width="88" />
              <el-table-column prop="notionalUsd" label="名义USD" min-width="110" />
              <el-table-column prop="liqPx" label="强平价" min-width="110" />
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
                <el-date-picker
                  v-model="closedDateRange"
                  type="daterange"
                  range-separator="至"
                  start-placeholder="开始日期"
                  end-placeholder="结束日期"
                  value-format="YYYY-MM-DD"
                  size="small"
                  class="okx-account-date-range"
                  @change="loadClosedOrders"
                />
                <span class="okx-account-card__sub">
                  仅 CLOSED · 模拟盘 DEMO · 不含回测 · 开仓时间倒序
                </span>
              </div>
              <div class="okx-account-tab-head__stats">
                <span class="stat-chip is-profit">盈 {{ localClosedSummary.profitCount }}</span>
                <span class="stat-chip is-loss">亏 {{ localClosedSummary.lossCount }}</span>
                <span class="stat-chip" :class="pnlClass(localClosedSummary.totalPnl)">
                  合计 {{ formatPnl(localClosedSummary.totalPnl) }}
                </span>
                <span class="stat-chip" :class="pnlClass(localClosedFeeSummary.fee)">
                  手续费 {{ formatPnl(localClosedFeeSummary.fee) }}
                </span>
                <span class="stat-chip" :class="pnlClass(localClosedFeeSummary.funding)">
                  资金费 {{ formatPnl(localClosedFeeSummary.funding) }}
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
            <el-table-column prop="instId" label="合约" min-width="140" show-overflow-tooltip />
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
            <el-table-column prop="openPrice" label="开仓价" min-width="100" />
            <el-table-column label="平仓价" min-width="110">
              <template #default="{ row }">
                {{ row.closePrice != null && row.closePrice !== '' ? row.closePrice : '—' }}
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
            <el-table-column label="手续费" min-width="100">
              <template #default="{ row }">
                <span class="pnl-cell" :class="pnlClass(rowFeeTotal(row))">
                  {{ formatPnl(rowFeeTotal(row)) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="资金费" min-width="100">
              <template #default="{ row }">
                <span class="pnl-cell" :class="pnlClass(row.fundingFee)">
                  {{ formatPnl(row.fundingFee) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="名义" width="96">
              <template #default="{ row }">
                {{ formatMoney(row.notional) }}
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
      </el-tabs>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import dayjs from 'dayjs';
import { ElMessage } from 'element-plus';
import { post } from '@/utils/http/axios';

type AccountOverview = {
  ok?: boolean;
  msg?: string;
  simulated?: boolean;
  hasCredentials?: boolean;
  demoLiveEnabled?: boolean;
  totalEq?: string;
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
  instId?: string;
  side?: string;
  status?: string;
  type?: string;
  tradeEnv?: string;
  closeReason?: string | null;
  close_reason?: string | null;
  pnl?: number | string | null;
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
  /** DEMO CLOSED：资金费存在 slipClose */
  fundingFee?: number | null;
  markPx?: number | null;
  estUplRatio?: number | null;
  displayPnl?: number | null;
};

const loading = ref(false);
const reconciling = ref(false);
const activeTab = ref<'positions' | 'localOrders'>('positions');
const closedOrders = ref<ClosedOrderItem[]>([]);

const posPage = reactive({ current: 1, size: 20 });
const localPage = reactive({ current: 1, size: 20 });

function defaultClosedRange(): [string, string] {
  const end = dayjs().format('YYYY-MM-DD');
  const start = dayjs().subtract(30, 'day').format('YYYY-MM-DD');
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

function formatPnl(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}`;
}

function formatMoney(v: unknown): string {
  const n = parseOptionalNum(v);
  if (n == null) return '—';
  return n.toFixed(2);
}

function formatRatio(v: number): string {
  const pct = Math.abs(v) <= 2 ? v * 100 : v;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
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

function summarizePnl(values: Array<number | null | undefined>) {
  let totalPnl = 0;
  let profitCount = 0;
  let lossCount = 0;
  let counted = 0;
  for (const v of values) {
    if (v == null || !Number.isFinite(v)) continue;
    counted += 1;
    totalPnl += v;
    if (v > 0) profitCount += 1;
    else if (v < 0) lossCount += 1;
  }
  return { totalPnl, profitCount, lossCount, counted };
}

const usdtTotalEq = computed(() => {
  const total = String(overview.totalEq ?? '').trim();
  if (total) return total;
  const usdt = (overview.balances || []).find(
    (b) => String(b.ccy ?? '').toUpperCase() === 'USDT',
  );
  const eq = usdt?.eq;
  return eq != null && String(eq).trim() !== '' ? String(eq) : null;
});

const markPxByInst = computed(() => {
  const map = new Map<string, number>();
  for (const p of overview.exchangePositions || []) {
    const instId = String(p.instId ?? '').trim();
    const mark = parseOptionalNum(p.markPx);
    if (instId && mark != null) map.set(instId, mark);
  }
  return map;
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

const pagedPositions = computed(() => {
  const start = (posPage.current - 1) * posPage.size;
  return sortedPositions.value.slice(start, start + posPage.size);
});

function estimateOpenUpl(row: Record<string, unknown>): {
  markPx: number | null;
  displayPnl: number | null;
  estUplRatio: number | null;
} {
  const instId = String(row.instId ?? '').trim();
  const markPx = instId ? markPxByInst.value.get(instId) ?? null : null;
  const openPrice = parseOptionalNum(row.openPrice);
  if (markPx == null || openPrice == null || openPrice === 0) {
    return { markPx, displayPnl: null, estUplRatio: null };
  }

  const long = isLongSide(row.side);
  const ratio = long ? (markPx - openPrice) / openPrice : (openPrice - markPx) / openPrice;
  const notional = parseOptionalNum(row.notional);
  const size = parseOptionalNum(row.size);

  let displayPnl: number | null = null;
  if (notional != null && notional !== 0) displayPnl = notional * ratio;
  else if (size != null) displayPnl = long ? size * (markPx - openPrice) : size * (openPrice - markPx);

  return { markPx, displayPnl, estUplRatio: ratio };
}

/** 仅模拟盘：tradeEnv=DEMO；排除 LOCAL 回测与 LOCAL_HISTORY_BACKTEST */
function isDemoPaperOrder(row: { tradeEnv?: unknown; type?: unknown }): boolean {
  const env = String(row.tradeEnv ?? '').trim().toUpperCase();
  const type = String(row.type ?? '').trim().toUpperCase();
  if (type === 'LOCAL_HISTORY_BACKTEST') return false;
  if (env === 'LOCAL') return false;
  return env === 'DEMO';
}

function openTimeMs(row: { openTime?: unknown }): number {
  const t = dayjs(String(row.openTime ?? ''));
  return t.isValid() ? t.valueOf() : 0;
}

const localOpenRows = computed<LocalOrderRow[]>(() => {
  return (overview.localOpenOrders || [])
    .filter((row) => isDemoPaperOrder(row))
    .map((row) => {
      const est = estimateOpenUpl(row);
      return {
        status: 'OPEN' as const,
        tradeEnv: row.tradeEnv,
        type: row.type,
        instId: row.instId,
        side: row.side,
        openPrice: row.openPrice,
        size: row.size,
        notional: row.notional,
        openTime: row.openTime,
        exchangeOrdId: row.exchangeOrdId,
        markPx: est.markPx,
        estUplRatio: est.estUplRatio,
        displayPnl: est.displayPnl,
      };
    });
});

const localClosedRows = computed<LocalOrderRow[]>(() => {
  const fromApi = closedOrders.value;
  const fromOverview = overview.localClosedOrders || [];
  const source = fromApi.length ? fromApi : fromOverview;

  return source
    .map((row) => {
      const status = String(row.status ?? 'CLOSED').toUpperCase() === 'OPEN' ? 'OPEN' : 'CLOSED';
      return {
        status: status as 'OPEN' | 'CLOSED',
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
        displayPnl: parseOptionalNum(row.pnl),
      };
    })
    .filter((r) => r.status === 'CLOSED' && isDemoPaperOrder(r));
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

const localOpenSummary = computed(() => {
  const s = summarizePnl(localOpenRows.value.map((r) => r.displayPnl));
  return { count: localOpenRows.value.length, ...s };
});

const localClosedSummary = computed(() => {
  const s = summarizePnl(localClosedRows.value.map((r) => r.displayPnl));
  return { count: localClosedRows.value.length, ...s };
});

/** CLOSED：手续费(feeOpen+feeClose) + 资金费(slipClose) */
const localClosedFeeSummary = computed(() => {
  let fee = 0;
  let funding = 0;
  for (const r of localClosedRows.value) {
    fee += (r.feeOpen ?? 0) + (r.feeClose ?? 0);
    funding += r.fundingFee ?? 0;
  }
  return { fee, funding, total: fee + funding };
});

const localCombinedPnl = computed(
  () => localOpenSummary.value.totalPnl + localClosedSummary.value.totalPnl,
);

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

function sortByUpl(a: Record<string, string>, b: Record<string, string>) {
  return parseNum(a.upl) - parseNum(b.upl);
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

/** 平仓收益 ≈ 已实现盈亏 − 手续费 − 资金费（对齐 App「平仓收益」） */
function rowClosingPnl(row: LocalOrderRow): number | null {
  if (row.displayPnl == null) return null;
  return row.displayPnl - rowFeeTotal(row) - (row.fundingFee ?? 0);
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
    Array.isArray(range) && range[0] ? range[0] : dayjs().subtract(30, 'day').format('YYYY-MM-DD');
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
  }
}

/** 全量按 OKX 历史持仓回写 CLOSED 盈亏（App 口径） */
async function reconcileClosed() {
  reconciling.value = true;
  try {
    const res = await post<{
      data?: {
        scanned?: number;
        fixed?: number;
        unchanged?: number;
        miss?: number;
      };
    }>({
      url: '/okx/okxReconcileClosedDemo',
      data: {},
    });
    const d = (res as any)?.data ?? {};
    ElMessage.success(
      `CLOSED 核对完成：扫描 ${d.scanned ?? 0}，修正 ${d.fixed ?? 0}，不变 ${d.unchanged ?? 0}，失败 ${d.miss ?? 0}`,
    );
    await loadClosedOrders();
  } catch (e: any) {
    ElMessage.error(e?.message || 'CLOSED 核对失败');
  } finally {
    reconciling.value = false;
  }
}

onMounted(() => {
  refreshAll();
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

.okx-account-date-range {
  width: 240px;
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
