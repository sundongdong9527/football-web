<template>
  <div class="okx-account-page lp-glass-page" v-loading="loading">
    <div class="lp-glass-shell">
      <header class="lp-glass-head">
        <div class="lp-glass-head__titles">
          <h1 class="lp-glass-head__title">本地虚拟盘</h1>
          <p class="lp-glass-head__sub">
            <OverflowTip :content="bookDisplayName" :disable-if-fit="false">
              <button
                type="button"
                class="okx-inst-link okx-book-name-link"
                @click="openBookDialog"
              >
                {{ bookDisplayName }}
              </button>
            </OverflowTip>
            <OverflowTip :content="`100U 书 · ${overview.placesExchangeOrders ? '会下交易所单' : '不下交易所单'}`">
              100U 书 · {{ overview.placesExchangeOrders ? '会下交易所单' : '不下交易所单' }}
            </OverflowTip>
          </p>
        </div>
        <div class="lp-glass-head__actions">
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
          <el-tooltip
            :content="filterInstId || '全部代币'"
            placement="top"
            effect="light"
            teleported
            popper-class="lp-overflow-tooltip"
          >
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
          </el-tooltip>
          <button type="button" class="lp-pill-btn" :disabled="loading" @click="refreshAll">
            {{ loading ? '查询中…' : '查询' }}
          </button>
        </div>
      </header>

      <div class="lp-top-row">
        <section class="lp-card lp-card--hero lp-card--equity">
          <div class="lp-hero-label">账面权益</div>
          <div class="lp-hero-num">{{ formatMoney(usdtTotalEq) }}</div>
          <div class="lp-hero-meta">
            <span>现金 {{ formatMoney(overview.cash) }}</span>
            <span :class="pnlClass(localClosedSummary.totalPnl)">
              已实现 {{ formatPnl(localClosedSummary.totalPnl) }}
            </span>
          </div>
          <div
            class="lp-seg"
            :style="{ '--lp-seg-cols': occupancyTickCols }"
            :title="`持仓占用 ${positionSummary.count}/${maxOpenPositions}`"
          >
            <span
              v-for="(on, i) in occupancyTicks"
              :key="i"
              class="lp-seg__tick"
              :class="{ 'is-on': on }"
            />
          </div>
          <div class="lp-seg-caption">持仓占用 {{ positionSummary.count }}/{{ maxOpenPositions }}</div>
          <div class="lp-equity-actions">
            <button type="button" class="lp-pill-btn" @click="openScanDialog">
              扫描信息
            </button>
          </div>
        </section>

        <section class="lp-card lp-card--chart">
          <div class="lp-card-kicker">余额曲线</div>
          <div class="lp-card-hint">自 100U 起 · 已实现净权益 · 仅最近 3 天</div>
          <div ref="equityChartRef" class="lp-hero-chart"></div>
        </section>

        <section class="lp-card lp-card--controls">
          <div class="lp-card-kicker">状态与控制</div>
          <div class="lp-ctrl-list">
            <div class="lp-ctrl-row">
              <div class="lp-ctrl-row__text">
                <span class="lp-ctrl-row__label">运行状态</span>
                <span class="lp-ctrl-row__value">{{ overview.running ? '运行中' : '已停止' }}</span>
              </div>
              <span
                class="lp-switch"
                :class="{ 'is-on': overview.running }"
                role="img"
                :aria-label="overview.running ? '运行中' : '已停止'"
              >
                <i />
              </span>
            </div>
            <div class="lp-ctrl-row">
              <div class="lp-ctrl-row__text">
                <span class="lp-ctrl-row__label">交易所下单</span>
                <span class="lp-ctrl-row__value">
                  {{ overview.placesExchangeOrders ? '会下交易所单' : '不下交易所单' }}
                </span>
              </div>
            </div>
            <div class="lp-ctrl-row">
              <div class="lp-ctrl-row__text">
                <span class="lp-ctrl-row__label">自动启动</span>
                <span class="lp-ctrl-row__value">{{ overview.autoStart ? '开' : '关' }}</span>
              </div>
              <button
                type="button"
                class="lp-switch lp-switch--clickable"
                :class="{ 'is-on': !!overview.autoStart, 'is-busy': autoStartSaving }"
                role="switch"
                :aria-checked="!!overview.autoStart"
                :aria-label="overview.autoStart ? '自动启动已开' : '自动启动已关'"
                title="服务重启后是否自动拉起本通道，点击可开关并写入配置"
                :disabled="autoStartSaving"
                @click="toggleAutoStart"
              >
                <i />
              </button>
            </div>
          </div>
          <p v-if="overview.lastError" class="lp-ctrl-note lp-ctrl-note--err">{{ overview.lastError }}</p>
          <p v-else-if="overview.lastEvent && overview.lastEvent !== 'ok'" class="lp-ctrl-note">
            {{ overview.lastEvent }}
          </p>
        </section>
      </div>

      <div class="lp-metric-row">
        <article v-for="m in glassMetrics" :key="m.key" class="lp-card lp-metric">
          <div
            class="lp-donut"
            :style="{ background: m.ring }"
            :class="'is-' + m.tone"
          >
            <div class="lp-donut__hole">{{ m.percentText }}</div>
          </div>
          <div class="lp-metric__body">
            <div class="lp-metric__title">{{ m.title }}</div>
            <div class="lp-metric__caption">{{ m.caption }}</div>
            <div class="lp-metric__amount" :class="m.amountClass">{{ m.amount }}</div>
          </div>
        </article>
      </div>

      <div class="okx-kline-strip" v-if="klineRows.length">
        <div class="okx-kline-strip__item" v-for="row in klineRows" :key="row.instId">
          <span class="okx-kline-strip__sym">{{ shortInst(row.instId) }}</span>
          <span class="okx-kline-strip__px">{{ formatPx(row.lastPx) }}</span>
          <span class="okx-kline-strip__bar">5m {{ formatBarTime(row.lastClosed5m) }}</span>
          <span class="okx-kline-strip__bar">4h {{ formatBarTime(row.lastClosed4h) }}</span>
        </div>
      </div>
    </div>

    <div class="lp-pill-bar" role="tablist" aria-label="本地盘分区">
      <button
        type="button"
        role="tab"
        class="lp-pill-bar__btn"
        :class="{ 'is-on': activeTab === 'stats' }"
        :aria-selected="activeTab === 'stats'"
        @click="activeTab = 'stats'"
      >
        交易统计
      </button>
      <button
        type="button"
        role="tab"
        class="lp-pill-bar__btn"
        :class="{ 'is-on': activeTab === 'localOrders' }"
        :aria-selected="activeTab === 'localOrders'"
        @click="activeTab = 'localOrders'"
      >
        本地订单
        <span v-if="localOrderBadge" class="lp-pill-bar__badge">{{ localOrderBadge }}</span>
      </button>
    </div>

    <div class="lp-glass-shell lp-glass-shell--lower" v-show="activeTab === 'stats'">
      <div class="okx-account-tab-body okx-account-tab-body--stats">
        <div class="okx-account-tab-head">
          <div class="okx-account-tab-head__meta">
            <span class="okx-account-card__sub">
              基于本地 CLOSED · 本地虚拟盘 · 100U 书 · 与订单列表同筛选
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
              {{ monthlyPnlMonthLabel }} · 按平仓日合计已实现净盈亏
            </div>
            <div ref="pnlRatioChartRef" class="okx-stats-chart"></div>
          </div>
          <div class="okx-stats-card okx-stats-card--wide">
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
    </div>

    <div class="lp-glass-shell lp-glass-shell--lower" v-show="activeTab === 'localOrders'">
      <div class="okx-account-tab-body">
        <div class="okx-account-tab-head">
          <div class="okx-account-tab-head__meta">
            <el-tag size="small" :type="overview.running ? 'success' : 'info'" effect="plain">
              {{ overview.running ? '运行中' : '已停止' }}
            </el-tag>
            <span class="okx-account-card__sub">
              本地虚拟盘 PAPER_NCY15_SHARE100_LOCAL · 持仓中 / 挂单中置顶，已平仓按开仓时间倒序 · 点合约看 K 线
            </span>
          </div>
          <div class="okx-account-tab-head__stats">
            <span class="stat-chip">持仓 {{ positionSummary.count }}</span>
            <span class="stat-chip" v-if="pendingRows.length">挂单 {{ pendingRows.length }}</span>
            <span class="stat-chip" :class="pnlClass(positionSummary.totalUpl)">
              浮动 {{ formatPnl(positionSummary.totalUpl) }}
            </span>
            <span class="stat-chip is-profit">盈 {{ localClosedSummary.profitCount }}</span>
            <span class="stat-chip is-loss">亏 {{ localClosedSummary.lossCount }}</span>
            <span class="stat-chip" :class="pnlClass(localClosedSummary.totalPnl)">
              已实现 {{ formatPnl(localClosedSummary.totalPnl) }}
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
            empty-text="暂无本地订单"
            height="100%"
            :row-class-name="localOrderRowClass"
            tooltip-effect="light"
            :tooltip-options="overflowTooltipOptions"
          >
            <el-table-column label="袖套" width="76">
              <template #default="{ row }">
                <el-tag
                  v-if="row.sleeve"
                  size="small"
                  effect="plain"
                  :type="row.sleeve === 'Y15' ? 'warning' : 'success'"
                >
                  {{ row.sleeve }}
                </el-tag>
                <span v-else class="pnl-cell pnl-cell--muted">—</span>
              </template>
            </el-table-column>
            <el-table-column label="合约" min-width="140">
              <template #default="{ row }">
                <OverflowTip :content="String(row.instId || '—')">
                  <button
                    type="button"
                    class="okx-inst-link"
                    :disabled="!String(row.instId ?? '').trim()"
                    @click="openLocalOrderChart(row)"
                  >
                    {{ row.instId || '—' }}
                  </button>
                </OverflowTip>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="92">
              <template #default="{ row }">
                <el-tag size="small" effect="plain" :type="statusTagType(row.status)">
                  {{ statusText(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="方向" width="80">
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
            <el-table-column label="开仓价 / 限价" min-width="128">
              <template #default="{ row }">
                {{ formatDecimal4(row.openPrice) }}
              </template>
            </el-table-column>
            <el-table-column label="平仓价 / 现价" min-width="128">
              <template #default="{ row }">
                <template v-if="row.status === 'CLOSED'">{{ formatDecimal4(row.closePrice) }}</template>
                <span v-else class="pnl-cell pnl-cell--muted">现 {{ formatPx(row.markPx) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="止损 / 止盈" min-width="130">
              <template #default="{ row }">
                <span v-if="row.status === 'OPEN' && (row.stop != null || row.tp != null)">
                  {{ formatDecimal4(row.stop) }} / {{ row.tp != null ? formatDecimal4(row.tp) : '无' }}
                </span>
                <span v-else class="pnl-cell pnl-cell--muted">—</span>
              </template>
            </el-table-column>
            <el-table-column label="平仓收益" min-width="118" sortable :sort-method="sortByClosingPnl">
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
            <el-table-column label="盈亏 / 未实现" min-width="148" sortable :sort-method="sortByDisplayPnl">
              <template #default="{ row }">
                <div v-if="row.status === 'OPEN'" class="pnl-block">
                  <span
                    v-if="row.upl != null"
                    class="pnl-cell pnl-cell--lg"
                    :class="pnlClass(row.upl)"
                  >
                    {{ formatPnl(row.upl) }}
                  </span>
                  <span v-else class="pnl-cell pnl-cell--muted">无现价</span>
                  <span
                    v-if="row.uplRatio != null"
                    class="pnl-cell pnl-cell--muted"
                  >
                    浮动 {{ formatRatio(row.uplRatio) }}
                  </span>
                </div>
                <div v-else-if="row.status === 'PENDING'" class="pnl-block">
                  <span class="pnl-cell pnl-cell--muted">未成交·无持仓</span>
                  <span v-if="pendingGapRatio(row) != null" class="pnl-cell pnl-cell--muted">
                    距限价 {{ formatRatio(pendingGapRatio(row)!) }}
                  </span>
                </div>
                <span
                  v-else-if="row.displayPnl != null"
                  class="pnl-cell pnl-cell--lg"
                  :class="pnlClass(row.displayPnl)"
                >
                  {{ formatPnl(row.displayPnl) }}
                </span>
                <span v-else class="pnl-cell pnl-cell--muted">—</span>
              </template>
            </el-table-column>
            <el-table-column label="名义 / 保证金" min-width="128">
              <template #default="{ row }">
                <template v-if="row.notional != null">
                  {{ formatNotional1(displayNotional(row)) }}
                  <span class="pnl-cell--muted" v-if="displayMargin(row) != null"> / {{ formatNotional1(displayMargin(row)) }}</span>
                </template>
                <span v-else class="pnl-cell pnl-cell--muted">—</span>
              </template>
            </el-table-column>
            <el-table-column label="手续费" min-width="96">
              <template #default="{ row }">
                <span class="pnl-cell" :class="pnlClass(rowFeeTotal(row))">
                  {{ formatFee(rowFeeTotal(row)) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="资金费" min-width="90">
              <template #default="{ row }">
                <span class="pnl-cell" :class="pnlClass(row.fundingFee)">
                  {{ formatFee(row.fundingFee) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="平仓原因" min-width="120">
              <template #default="{ row }">
                <OverflowTip
                  :content="row.status === 'PENDING' ? `挂单至 ${formatTime(row.windowEnd)}` : (row.closeReason || '—')"
                />
              </template>
            </el-table-column>
            <el-table-column label="开仓时间" min-width="160">
              <template #default="{ row }">
                <OverflowTip
                  :content="row.status === 'PENDING' ? `信号 ${formatTime(row.openTime)}` : formatTime(row.openTime)"
                />
              </template>
            </el-table-column>
            <el-table-column label="平仓时间" min-width="160">
              <template #default="{ row }">
                <OverflowTip :content="row.closeTime ? formatTime(row.closeTime) : '—'" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="88" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="row.status === 'OPEN'"
                  type="danger"
                  link
                  size="small"
                  :loading="isClosing(row)"
                  :disabled="!row.id || isClosing(row)"
                  @click.stop="manualCloseOpen(row)"
                >
                  平仓
                </el-button>
                <span v-else class="pnl-cell pnl-cell--muted">—</span>
              </template>
            </el-table-column>
          </el-table>
        </div>
        <div class="okx-account-pager">
          <el-pagination
            v-model:current-page="localPage.current"
            v-model:page-size="localPage.size"
            :total="sortedLocalOrders.length"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next"
            background
          />
        </div>
      </div>
    </div>

    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="92%"
      top="3vh"
      destroy-on-close
      class="atr-orders-dialog lp-glass-dialog"
      @closed="onDialogClosed"
      @opened="onDialogOpened"
    >
      <el-tabs v-model="dialogTab" class="atr-tabs" @tab-change="onDialogTabChange">
        <el-tab-pane label="总览" name="overview" lazy>
          <div v-loading="overviewLoading" class="atr-pane atr-overview">
            <div class="atr-overview-meta">
              <el-tag size="small" effect="plain">{{ bookDisplayName }}</el-tag>
              <el-select
                v-model="overviewSymbol"
                size="small"
                class="atr-ov-symbol"
                placeholder="代币"
                @change="onOverviewSymbolChange"
              >
                <el-option label="全部代币" value="" />
                <el-option
                  v-for="s in overviewSymbolOptions"
                  :key="s.value"
                  :label="s.label"
                  :value="s.value"
                />
              </el-select>
              <el-radio-group v-model="overviewGrain" size="small" @change="onOverviewGrainChange">
                <el-radio-button label="day" value="day">按日</el-radio-button>
                <el-radio-button label="month" value="month">按月</el-radio-button>
              </el-radio-group>
              <span>终资 {{ fmtNum(overviewStats.finalCapital, 2) }}</span>
              <span :class="toneClass(overviewStats.netPnl)">净盈亏 {{ fmtNum(overviewStats.netPnl, 2) }}</span>
              <span>胜率 {{ fmtNum(overviewStats.winRatePct, 2) }}%</span>
              <span>笔数 {{ overviewStats.trades }}</span>
              <span>回撤 {{ fmtNum(overviewStats.maxDrawdownPct, 2) }}%</span>
              <el-tag type="info" effect="plain" size="small">
                {{ overviewSymbol ? shortInst(overviewSymbol) : '全部' }} · {{ overviewStats.trades }} 笔已平 · 持仓 {{ overviewStats.openCount }}
              </el-tag>
            </div>
            <el-card shadow="never" class="atr-ov-card atr-ov-equity-card">
              <template #header>
                <div class="atr-ov-card-head">
                  <span>资产总额曲线</span>
                  <span class="atr-ov-card-sub">{{ equityCurveSub }} · 滚轮缩放</span>
                </div>
              </template>
              <div ref="ovEquityRef" class="atr-ov-chart atr-ov-equity-chart"></div>
            </el-card>
            <div class="atr-overview-grid">
              <el-card shadow="never" class="atr-ov-card">
                <template #header>{{ overviewGrain === 'month' ? '盈亏趋势（按月）' : '盈亏趋势（按日）' }}</template>
                <div ref="ovTrendRef" class="atr-ov-chart"></div>
              </el-card>
              <el-card shadow="never" class="atr-ov-card">
                <template #header>{{ overviewGrain === 'month' ? '每月交易次数' : '每日交易次数' }}</template>
                <div ref="ovDailyCountRef" class="atr-ov-chart"></div>
              </el-card>
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane label="详情" name="detail">
          <div class="atr-pane atr-detail-pane">
            <div class="atr-dialog-toolbar">
              <el-select
                v-model="overviewSymbol"
                clearable
                filterable
                placeholder="合约"
                class="atr-inst"
                @change="onOverviewSymbolChange"
              >
                <el-option label="全部合约" value="" />
                <el-option
                  v-for="s in overviewSymbolOptions"
                  :key="s.value"
                  :label="s.label"
                  :value="s.value"
                />
              </el-select>
              <el-select v-model="detailStatusFilter" clearable placeholder="状态" class="atr-side">
                <el-option label="全部状态" value="" />
                <el-option label="持仓中" value="OPEN" />
                <el-option label="已平仓" value="CLOSED" />
              </el-select>
              <el-tag type="info" effect="plain">{{ detailRows.length }} 笔</el-tag>
              <el-button :loading="overviewLoading" @click="loadBookAll(true)">重载</el-button>
              <span class="atr-hint">点击订单行或「曲线」查看 K 线开平仓</span>
            </div>
            <el-table
              :data="pagedDetailRows"
              stripe
              border
              height="100%"
              size="small"
              class="atr-orders-table"
              highlight-current-row
              tooltip-effect="light"
              :tooltip-options="overflowTooltipOptions"
              @row-click="openLocalOrderChart"
            >
              <el-table-column type="index" label="#" width="60" :index="detailIndex" />
              <el-table-column label="合约" min-width="140">
                <template #default="{ row }">
                  <OverflowTip :content="String(row.instId || '—')" />
                </template>
              </el-table-column>
              <el-table-column label="袖套" width="70">
                <template #default="{ row }">{{ row.sleeve || '—' }}</template>
              </el-table-column>
              <el-table-column label="状态" width="86">
                <template #default="{ row }">
                  <el-tag size="small" effect="plain" :type="statusTagType(row.status)">{{ statusText(row.status) }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column label="开仓时间" min-width="150">
                <template #default="{ row }">
                  <OverflowTip :content="formatTime(row.openTime)" />
                </template>
              </el-table-column>
              <el-table-column label="平仓时间" min-width="150">
                <template #default="{ row }">
                  <OverflowTip :content="row.closeTime ? formatTime(row.closeTime) : '—'" />
                </template>
              </el-table-column>
              <el-table-column label="开仓价" min-width="100" align="right">
                <template #default="{ row }">{{ formatPx(row.openPrice) }}</template>
              </el-table-column>
              <el-table-column label="平仓价 / 现价" min-width="128" align="right">
                <template #default="{ row }">
                  {{ row.status === 'CLOSED' ? formatPx(row.closePrice) : `现 ${formatPx(row.markPx)}` }}
                </template>
              </el-table-column>
              <el-table-column label="名义" min-width="90" align="right">
                <template #default="{ row }">{{ fmtNum(parseOptionalNum(row.notional), 2) }}</template>
              </el-table-column>
              <el-table-column label="净盈亏" min-width="100" align="right">
                <template #default="{ row }">
                  <span :class="toneClass(rowNetForDetail(row))">{{ fmtNum(rowNetForDetail(row), 2) }}</span>
                  <span v-if="row.status === 'OPEN'" class="muted">（浮）</span>
                </template>
              </el-table-column>
              <el-table-column label="平仓原因" min-width="130">
                <template #default="{ row }">
                  <OverflowTip :content="row.closeReason || (row.status === 'OPEN' ? '持仓中' : '—')" />
                </template>
              </el-table-column>
              <el-table-column label="" width="72" fixed="right" align="center">
                <template #default="{ row }">
                  <el-button link type="primary" @click.stop="openLocalOrderChart(row)">曲线</el-button>
                </template>
              </el-table-column>
            </el-table>
            <div class="atr-pager">
              <el-pagination
                v-model:current-page="detailPage"
                v-model:page-size="detailPageSize"
                :total="detailRows.length"
                :page-sizes="[50, 100, 200, 500]"
                layout="total, sizes, prev, pager, next"
                background
              />
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-dialog>

    <el-dialog
      v-model="chartVisible"
      :title="chartTitle"
      width="94%"
      top="2vh"
      append-to-body
      destroy-on-close
      class="atr-chart-dialog lp-glass-dialog"
      @closed="onChartClosed"
    >
      <div class="atr-chart-meta" v-if="chartSource === 'scan' && chartInstId">
        <span>{{ chartInstId }}</span>
        <span v-if="chartScanRange?.barOpen || chartScanRange?.asOf">
          K线 {{ chartScanRange?.barOpen || '—' }}–{{ chartScanRange?.asOf || '—' }}
        </span>
        <span class="muted">扫描代币曲线，无开平仓标记</span>
      </div>
      <div class="atr-chart-meta" v-else-if="chartSource === 'pending' && chartOrder">
        <el-tag :type="isLongSide(chartOrder.side) ? 'success' : 'danger'" size="small">
          {{ String(chartOrder.side || 'LONG').toUpperCase() }}
        </el-tag>
        <span>{{ chartOrder.instId }}</span>
        <span v-if="chartOrder.sleeve">袖套 {{ chartOrder.sleeve }}</span>
        <span>限价 {{ formatPx(chartOrder.openPrice) }}</span>
        <span>信号 {{ formatTime(chartOrder.openTime) }}</span>
        <span v-if="chartOrder.windowEnd">挂单至 {{ formatTime(chartOrder.windowEnd) }}</span>
        <span class="muted">挂单曲线，图中直线为开仓限价</span>
      </div>
      <div class="atr-chart-meta" v-else-if="chartOrder">
        <el-tag :type="isLongSide(chartOrder.side) ? 'success' : 'danger'" size="small">
          {{ String(chartOrder.side || 'LONG').toUpperCase() }}
        </el-tag>
        <span>{{ chartOrder.instId }}</span>
        <span v-if="chartOrder.sleeve">袖套 {{ chartOrder.sleeve }}</span>
        <span>开 {{ formatTime(chartOrder.openTime) }}</span>
        <span>平 {{ chartOrder.closeTime ? formatTime(chartOrder.closeTime) : '持仓中' }}</span>
        <span :class="toneClass(rowNetForDetail(chartOrder))">
          {{ chartOrder.status === 'OPEN' ? '未实现' : '盈亏' }} {{ fmtNum(rowNetForDetail(chartOrder), 2) }}
        </span>
        <span class="muted">{{ chartOrder.closeReason || '' }}</span>
      </div>
      <div
        class="atr-chart-body"
        v-loading="chartLoading"
        element-loading-text="加载 K 线…"
      >
        <TradeKlinePanel
          v-if="chartVisible && chartDetail"
          class="kline-panel--inner"
          v-model:bar-type="chartBarType"
          :orders="chartSource === 'order' ? chartTradeOrders : []"
          :selected-order-id="chartSource === 'order' ? chartOrderId : null"
          :hide-open-close-markers="chartSource !== 'order'"
          :guide-price="chartSource === 'pending' ? (chartOrder?.openPrice ?? null) : null"
          guide-price-label="开仓价"
          :detail="chartDetail"
          :chart-title="String(chartInstId || chartOrder?.instId || '')"
          show-bar-type-switcher
          :show-volume-price-ratio-chart="false"
          :show-large-peak-line="false"
          marker-label-mode="trade"
          :fit-trade-window-zoom="chartSource === 'order'"
        />
        <div v-else-if="!chartLoading" class="atr-chart-empty">暂无 K 线数据</div>
      </div>
    </el-dialog>

    <ScanInfoDialog
      @open-curve="openScanCoinChart"
      variant="glass"
      v-model="scanVisible"
      :data="scanData"
      :loading="scanLoading"
      :error="scanError"
      @refresh="loadScanLog"
      @opened="onScanOpened"
      @closed="onScanClosed"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import dayjs from 'dayjs';
import { ElMessage, ElMessageBox } from 'element-plus';
import type { ECharts } from 'echarts/core';
import echarts from '@/common/echarts';
import { post } from '@/utils/http/axios';
import { getToken } from '@/utils/auth';
import TradeKlinePanel from '../trade-record/components/TradeKlinePanel.vue';
import ScanInfoDialog from '../components/ScanInfoDialog.vue';
import OverflowTip from '@/components/OverflowTip/index.vue';
import type { TradeOrder } from '../trade-record/mockData';

const overflowTooltipOptions = {
  effect: 'light' as const,
  placement: 'top' as const,
  showArrow: true,
  teleported: true,
  popperClass: 'lp-overflow-tooltip',
  showAfter: 150,
  popperOptions: {
    strategy: 'fixed' as const,
    modifiers: [
      { name: 'preventOverflow', options: { padding: 8, boundary: 'viewport' } },
      { name: 'flip', options: { padding: 8 } },
    ],
  },
};


type KlineRow = {
  instId?: string;
  lastPx?: number | string | null;
  lastClosed4h?: string | null;
  lastClosed5m?: string | null;
};

type AccountOverview = {
  ok?: boolean;
  msg?: string;
  running?: boolean;
  mode?: string;
  placesExchangeOrders?: boolean;
  cash?: number | string | null;
  equity?: number | string | null;
  equityMtm?: number | string | null;
  totalEq?: number | string | null;
  usdtEq?: number | string | null;
  sizingCapital?: number | string | null;
  initialCapital?: number | string | null;
  maxOpenPositions?: number;
  openSleeves?: number;
  ncFills?: number;
  y15Fills?: number;
  y15Abandon?: number;
  autoStart?: boolean;
  lastEvent?: string | null;
  lastError?: string | null;
  walletName?: string;
  orderType?: string;
  runId?: string;
  startedAtMs?: number | null;
  officialBacktest?: string | null;
  klines?: { lastRefreshMs?: number; symbols?: KlineRow[] };
  opens?: Record<string, unknown>[];
  pending?: Record<string, unknown>[];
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
  sleeve?: string | null;
  closeReason?: string | null;
  close_reason?: string | null;
  pnl?: number | string | null;
  closePnl?: number | string | null;
  feeOpen?: number | string | null;
  feeClose?: number | string | null;
  slipClose?: number | string | null;
  fundingFee?: number | string | null;
  notional?: number | string | null;
  margin?: number | string | null;
  openPrice?: number | string | null;
  closePrice?: number | string | null;
  size?: number | string | null;
  openTime?: string | null;
  closeTime?: string | null;
  exchangeOrdId?: string | null;
};

type LocalOrderRow = {
  status: 'OPEN' | 'CLOSED' | 'PENDING';
  markPx?: number | null;
  upl?: number | null;
  uplRatio?: number | null;
  stop?: unknown;
  tp?: unknown;
  margin?: unknown;
  windowEnd?: unknown;
  id?: string;
  tradeEnv?: unknown;
  type?: unknown;
  sleeve?: string;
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
  fundingFee?: number | null;
  closePnl?: number | null;
  displayPnl?: number | null;
};

const LOCAL_ORDER_TYPE = 'PAPER_NCY15_SHARE100_LOCAL';

const loading = ref(false);
const autoStartSaving = ref(false);
const activeTab = ref<'localOrders' | 'stats'>('stats');
const closedOrders = ref<ClosedOrderItem[]>([]);
const filterInstId = ref('');
const router = useRouter();
const localPage = reactive({ current: 1, size: 20 });

const equityChartRef = ref<HTMLElement | null>(null);
const dailyCountChartRef = ref<HTMLElement | null>(null);
const pnlRatioChartRef = ref<HTMLElement | null>(null);
const longWinChartRef = ref<HTMLElement | null>(null);
const shortWinChartRef = ref<HTMLElement | null>(null);

let equityChart: ECharts | null = null;
let equityChartRo: ResizeObserver | null = null;

function bindEquityChartResize() {
  if (!equityChartRef.value || equityChartRo) return;
  equityChartRo = new ResizeObserver(() => equityChart?.resize());
  equityChartRo.observe(equityChartRef.value);
}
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
  opens: [],
  pending: [],
  localClosedOrders: [],
  klines: { symbols: [] },
  cash: 100,
  equity: 100,
  equityMtm: 100,
  sizingCapital: 100,
  running: false,
  placesExchangeOrders: false,
  ncFills: 0,
  y15Fills: 0,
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

function roundTowardZero2(v: number): number {
  return v >= 0 ? Math.floor(v * 100 + 1e-10) / 100 : Math.ceil(v * 100 - 1e-10) / 100;
}

function formatPnl(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const t = roundTowardZero2(v);
  return `${t >= 0 ? '+' : ''}${t.toFixed(2)}`;
}

function formatFee2(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const t = money2(v);
  return `${t >= 0 ? '+' : ''}${t.toFixed(2)}`;
}

function formatDecimal4(v: unknown): string {
  const n = parseOptionalNum(v);
  if (n == null || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const digits = abs >= 1 ? 4 : abs >= 0.01 ? 5 : 8;
  return n.toFixed(digits).replace(/\.?0+$/, '') || '0';
}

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

function formatTime(raw: unknown): string {
  if (raw == null || raw === '') return '—';
  const ms = Number(raw);
  if (Number.isFinite(ms) && ms > 1e11) return dayjs(ms).format('YYYY-MM-DD HH:mm:ss');
  const t = dayjs(String(raw));
  return t.isValid() ? t.format('YYYY-MM-DD HH:mm:ss') : String(raw);
}

function formatRatio(v: number): string {
  const pct = Math.abs(v) <= 2 ? v * 100 : v;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}

function displayNotional(row: { size?: unknown; openPrice?: unknown; notional?: unknown }): number | null {
  const size = parseOptionalNum(row.size);
  const px = parseOptionalNum(row.openPrice);
  if (size != null && px != null && size > 0 && px > 0) return size * px;
  return parseOptionalNum(row.notional);
}

function displayMargin(row: { margin?: unknown; size?: unknown; openPrice?: unknown; notional?: unknown; leverage?: unknown }): number | null {
  const m = parseOptionalNum(row.margin);
  if (m != null) return m;
  const n = displayNotional(row);
  const lev = parseOptionalNum(row.leverage) ?? 2;
  if (n != null && lev > 0) return n / lev;
  return null;
}

function formatNotional1(v: unknown): string {
  const n = parseOptionalNum(v);
  if (n == null) return '—';
  return n.toFixed(2);
}

function formatPx(v: unknown): string {
  const n = parseOptionalNum(v);
  if (n == null) return '—';
  if (Math.abs(n) >= 1) return n.toFixed(4).replace(/\.?0+$/, '') || '0';
  return n.toFixed(6).replace(/\.?0+$/, '') || '0';
}

function shortInst(instId: unknown): string {
  return String(instId ?? '').replace(/-USDT-SWAP$/i, '') || '—';
}

function formatBarTime(raw: unknown): string {
  if (raw == null || raw === '') return '—';
  const t = dayjs(String(raw));
  if (!t.isValid()) return String(raw);
  return t.isSame(dayjs(), 'day') ? t.format('HH:mm') : t.format('MM-DD HH:mm');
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
    const rounded = money2(v);
    totalPnl = money2(totalPnl + rounded);
    if (rounded > 0) profitCount += 1;
    else if (rounded < 0) lossCount += 1;
  }
  return { totalPnl, profitCount, lossCount, counted };
}

const initialCapital = computed(() => {
  const n = parseOptionalNum(overview.sizingCapital ?? overview.initialCapital);
  return n != null && n > 0 ? n : 100;
});

const usdtTotalEq = computed(() => {
  const mtm = parseOptionalNum(overview.equityMtm ?? overview.usdtEq ?? overview.totalEq);
  if (mtm != null) return mtm;
  const eq = parseOptionalNum(overview.equity);
  return eq != null ? eq : initialCapital.value;
});

const klineRows = computed<KlineRow[]>(() => overview.klines?.symbols ?? []);

const openPositionRows = computed(() => {
  return (overview.opens || []).map(
    (row): Record<string, unknown> => ({ ...row, status: String(row.status ?? 'OPEN').toUpperCase() }),
  );
});

const pendingRows = computed(() => {
  return (overview.pending || []).map((row) => ({
    ...row,
    status: 'PENDING',
    side: row.side ?? 'LONG',
    posSide: row.posSide ?? row.side ?? 'LONG',
    avgPx: row.limitPx ?? row.avgPx,
    markPx: lastPxOf(String(row.instId ?? '')),
    openTime: row.signalTime ?? row.openTime,
    cTime: row.signalTime ?? row.cTime,
  }));
});

function lastPxOf(instId: string): number | null {
  const hit = klineRows.value.find((r) => String(r.instId ?? '') === instId);
  return parseOptionalNum(hit?.lastPx);
}


const positionSummary = computed(() => {
  const list = openPositionRows.value;
  const s = summarizePnl(list.map((p) => parseOptionalNum(p.upl)));
  return { count: list.length, totalUpl: s.totalPnl, profitCount: s.profitCount, lossCount: s.lossCount };
});

const maxOpenPositions = computed(() => {
  const n = Number(overview.maxOpenPositions);
  return Number.isFinite(n) && n > 0 ? n : 16;
});

function isLocalBookOrder(row: { type?: unknown }): boolean {
  const type = String(row.type ?? '').trim().toUpperCase();
  return !type || type === LOCAL_ORDER_TYPE;
}

function openTimeMs(row: { openTime?: unknown }): number {
  const t = dayjs(String(row.openTime ?? ''));
  return t.isValid() ? t.valueOf() : 0;
}


function isAbsorbedMergeClose(row: { closeReason?: unknown; exchangeCloseOrdId?: unknown; exchange_close_ord_id?: unknown }): boolean {
  const reason = String(row.closeReason ?? '').trim();
  if (reason === '并入Y15') return true;
  const closeId = String(row.exchangeCloseOrdId ?? row.exchange_close_ord_id ?? '').trim();
  return closeId.startsWith('merged-into-y15:');
}

const localClosedRowsAll = computed<LocalOrderRow[]>(() => {
  const source = closedOrders.value.length
    ? closedOrders.value
    : (overview.localClosedOrders || []);
  return source
    .map((row) => {
      const item = row as ClosedOrderItem;
      const status = String(item.status ?? 'CLOSED').toUpperCase() === 'OPEN' ? 'OPEN' : 'CLOSED';
      return {
        status: status as 'OPEN' | 'CLOSED',
        id: String(item.idStr ?? item.id ?? '').trim() || undefined,
        tradeEnv: item.tradeEnv,
        type: item.type,
        sleeve: String(item.sleeve ?? '').trim() || undefined,
        instId: item.instId,
        side: item.side,
        openPrice: item.openPrice,
        closePrice: item.closePrice,
        size: item.size,
        notional: item.notional,
        margin: (item as any).margin,
        closeReason: item.closeReason ?? item.close_reason,
        openTime: item.openTime,
        closeTime: item.closeTime,
        exchangeOrdId: item.exchangeOrdId,
        feeOpen: parseOptionalNum(item.feeOpen),
        feeClose: parseOptionalNum(item.feeClose),
        fundingFee: parseOptionalNum(item.fundingFee ?? item.slipClose),
        closePnl: parseOptionalNum(item.closePnl),
        displayPnl: parseOptionalNum(item.pnl),
      };
    })
    .filter((r) => r.status === 'CLOSED' && isLocalBookOrder(r) && !isAbsorbedMergeClose(r));
});

const closedInstOptions = computed(() => {
  const set = new Set<string>();
  for (const r of localClosedRowsAll.value) {
    const id = String(r.instId ?? '').trim();
    if (id) set.add(id);
  }
  for (const r of klineRows.value) {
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

function openRowToLocal(row: Record<string, unknown>): LocalOrderRow {
  return {
    status: 'OPEN',
    id: String(row.id ?? '').trim() || undefined,
    type: LOCAL_ORDER_TYPE,
    sleeve: String(row.sleeve ?? '').trim() || undefined,
    instId: row.instId,
    side: row.side ?? 'LONG',
    openPrice: row.openPrice ?? row.avgPx,
    closePrice: null,
    size: row.size ?? row.pos,
    notional: row.notional ?? row.notionalUsd,
    margin: row.margin,
    openTime: row.openTime ?? row.cTime,
    closeTime: null,
    markPx: parseOptionalNum(row.markPx) ?? lastPxOf(String(row.instId ?? '')),
    upl: parseOptionalNum(row.upl),
    uplRatio: parseOptionalNum(row.uplRatio),
    stop: row.stop,
    tp: row.tp,
    feeOpen: parseOptionalNum(row.feeOpen),
    feeClose: null,
    fundingFee: null,
    closePnl: null,
    displayPnl: null,
  };
}

const openLocalRows = computed<LocalOrderRow[]>(() => openPositionRows.value.map(openRowToLocal));

const pendingLocalRows = computed<LocalOrderRow[]>(() =>
  (overview.pending || []).map((row) => ({
    status: 'PENDING' as const,
    sleeve: String(row.sleeve ?? '').trim() || undefined,
    instId: row.instId,
    side: row.side ?? 'LONG',
    openPrice: row.limitPx,
    markPx: lastPxOf(String(row.instId ?? '')),
    openTime: row.signalTime,
    closeTime: null,
    windowEnd: row.windowEnd,
    upl: null,
    uplRatio: null,
    feeOpen: null,
    feeClose: null,
    fundingFee: null,
    closePnl: null,
    displayPnl: null,
  })),
);

const localOrderBadge = computed(
  () => openLocalRows.value.length + pendingLocalRows.value.length + localClosedRows.value.length,
);

function statusRank(st: string): number {
  if (st === 'OPEN') return 0;
  if (st === 'PENDING') return 1;
  return 2;
}

/** 持仓中 → 挂单中 → 已平仓；同组内按开仓时间倒序 */
const sortedLocalOrders = computed<LocalOrderRow[]>(() => {
  const want = String(filterInstId.value ?? '').trim();
  const live = [...openLocalRows.value, ...pendingLocalRows.value].filter(
    (r) => !want || String(r.instId ?? '').trim() === want,
  );
  const list = [...live, ...localClosedRows.value];
  list.sort((a, b) => statusRank(a.status) - statusRank(b.status) || openTimeMs(b) - openTimeMs(a));
  return list;
});

const pagedLocalOrders = computed(() => {
  const start = (localPage.current - 1) * localPage.size;
  return sortedLocalOrders.value.slice(start, start + localPage.size);
});

function statusText(st: unknown): string {
  const v = String(st ?? '').toUpperCase();
  if (v === 'OPEN') return '持仓中';
  if (v === 'PENDING') return '挂单中';
  return '已平仓';
}

function statusTagType(st: unknown): 'success' | 'warning' | 'info' {
  const v = String(st ?? '').toUpperCase();
  if (v === 'OPEN') return 'success';
  if (v === 'PENDING') return 'warning';
  return 'info';
}

/** 挂单：现价距限价还要跌多少（负数=还需下跌） */
function pendingGapRatio(row: LocalOrderRow): number | null {
  const lim = parseOptionalNum(row.openPrice);
  const px = parseOptionalNum(row.markPx);
  if (lim == null || px == null || px === 0) return null;
  return (lim - px) / px;
}

const localClosedSummary = computed(() => {
  const s = summarizePnl(localClosedRows.value.map((r) => r.displayPnl));
  return { count: localClosedRows.value.length, ...s };
});

const localClosedFeeSummary = computed(() => {
  let fee = 0;
  let funding = 0;
  for (const r of localClosedRows.value) {
    fee += (r.feeOpen ?? 0) + (r.feeClose ?? 0);
    funding += r.fundingFee ?? 0;
  }
  return { fee, funding, total: fee + funding };
});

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

const occupancyTicks = computed(() => {
  const max = Math.max(1, Math.min(16, maxOpenPositions.value));
  const ratio = maxOpenPositions.value > 0 ? positionSummary.value.count / maxOpenPositions.value : 0;
  const filled = Math.max(0, Math.min(max, Math.round(ratio * max)));
  return Array.from({ length: max }, (_, i) => i < filled);
});

const occupancyTickCols = computed(() => Math.max(1, Math.ceil(occupancyTicks.value.length / 2)));

type GlassMetric = {
  key: string;
  title: string;
  caption: string;
  amount: string;
  amountClass?: string;
  percentText: string;
  ring: string;
  tone: string;
};

function donutRing(percent: number | null, color: string, track: string): string {
  if (percent == null || !Number.isFinite(percent)) {
    return `conic-gradient(${track} 0deg, ${track} 360deg)`;
  }
  const p = Math.max(0, Math.min(100, percent));
  return `conic-gradient(${color} ${p * 3.6}deg, ${track} 0deg)`;
}

const glassMetrics = computed<GlassMetric[]>(() => {
  const stats = localClosedTradeStats.value;
  const side = buildSideWinPies();
  const track = 'rgba(255, 252, 248, 0.85)';
  const winPct = stats.total ? (stats.wins / stats.total) * 100 : null;
  const longPct = side.longTotal ? (side.longWin / side.longTotal) * 100 : null;
  const shortPct = side.shortTotal ? (side.shortWin / side.shortTotal) * 100 : null;
  const cash = parseOptionalNum(overview.cash);
  const eq = parseOptionalNum(usdtTotalEq.value);
  const cashPct = cash != null && eq != null && eq !== 0 ? (cash / eq) * 100 : null;
  const fmtPct = (v: number | null) => (v == null ? '—' : `${Math.round(v)}%`);
  return [
    {
      key: 'win',
      title: '胜率',
      caption: `样本 ${stats.total}`,
      amount: stats.winRateText,
      percentText: fmtPct(winPct),
      ring: donutRing(winPct, '#2EAE96', track),
      tone: 'teal',
    },
    {
      key: 'long',
      title: '多单胜率',
      caption: `多单 ${side.longTotal}`,
      amount: longPct == null ? '—' : `${longPct.toFixed(1)}%`,
      percentText: fmtPct(longPct),
      ring: donutRing(longPct, '#3FBFAB', track),
      tone: 'teal',
    },
    {
      key: 'short',
      title: '空单胜率',
      caption: `空单 ${side.shortTotal}`,
      amount: shortPct == null ? '—' : `${shortPct.toFixed(1)}%`,
      percentText: fmtPct(shortPct),
      ring: donutRing(shortPct, '#1F7A6C', track),
      tone: 'teal',
    },
    {
      key: 'cash',
      title: '现金占比',
      caption: '现金 / 账面权益',
      amount: formatMoney(overview.cash),
      amountClass: '',
      percentText: fmtPct(cashPct),
      ring: donutRing(cashPct, '#5BB8A8', track),
      tone: 'warm',
    },
  ];
});


watch(
  () => sortedLocalOrders.value.length,
  () => {
    const maxPage = Math.max(
      1,
      Math.ceil(sortedLocalOrders.value.length / localPage.size) || 1,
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
    await loadOverview();
  } catch (e: any) {
    ElMessage.warning(e?.message || '订单加载失败');
  } finally {
    loading.value = false;
    await nextTick();
    renderHeroEquityChart();
    renderStatsCharts();
  }
}

function rowPnlForSort(r: LocalOrderRow): number {
  if (r.status === 'OPEN') return r.upl ?? 0;
  return r.displayPnl ?? 0;
}

function sortByDisplayPnl(a: LocalOrderRow, b: LocalOrderRow) {
  return rowPnlForSort(a) - rowPnlForSort(b);
}

function sortByClosingPnl(a: LocalOrderRow, b: LocalOrderRow) {
  return (rowClosingPnl(a) ?? 0) - (rowClosingPnl(b) ?? 0);
}

function rowFeeTotal(row: LocalOrderRow): number {
  return (row.feeOpen ?? 0) + (row.feeClose ?? 0);
}

function rowClosingPnl(row: LocalOrderRow): number | null {
  if (row.closePnl != null) return row.closePnl;
  if (row.displayPnl == null) return null;
  return money2(row.displayPnl + rowFeeTotal(row) + (row.fundingFee ?? 0));
}

function localOrderRowClass({ row }: { row: LocalOrderRow }) {
  const v = row.status === 'OPEN' ? row.upl : row.status === 'PENDING' ? null : row.displayPnl;
  if (v == null || v === 0) return '';
  return v > 0 ? 'row-profit' : 'row-loss';
}


const closingIds = ref<Record<string, boolean>>({});

function isClosing(row: LocalOrderRow): boolean {
  return !!(row.id && closingIds.value[row.id]);
}

async function manualCloseOpen(row: LocalOrderRow) {
  const orderId = String(row.id ?? '').trim();
  if (row.status !== 'OPEN' || !orderId) {
    ElMessage.warning('只能平掉持仓中的订单');
    return;
  }
  const sideText = isLongSide(row.side) ? '做多' : '做空';
  const sleeveText = row.sleeve ? ` ${row.sleeve}` : '';
  try {
    await ElMessageBox.confirm(
      `确认按市价平掉 ${row.instId || ''} ${sideText}${sleeveText} 持仓？`,
      '手动平仓',
      { type: 'warning', confirmButtonText: '确认平仓', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  closingIds.value = { ...closingIds.value, [orderId]: true };
  try {
    const res = (await post({
      url: '/okx/okxShare100LocalPaperManualClose',
      data: { orderId },
    })) as { result?: boolean; message?: string; msg?: string };
    if (res?.result === false) {
      ElMessage.error(res.message || res.msg || '平仓失败');
      return;
    }
    ElMessage.success('已手动平仓');
    await loadOverview();
  } catch (e: any) {
    ElMessage.error(e?.message || '平仓失败');
  } finally {
    const next = { ...closingIds.value };
    delete next[orderId];
    closingIds.value = next;
  }
}

async function loadOverview() {
  const range = closedDateRange.value;
  const startTime =
    Array.isArray(range) && range[0] ? range[0] : dayjs().startOf('month').format('YYYY-MM-DD');
  const endTime = Array.isArray(range) && range[1] ? range[1] : dayjs().format('YYYY-MM-DD');
  const res = await post<{ data: AccountOverview }>({
    url: '/okx/okxShare100LocalPaperOverview',
    data: { startTime, endTime },
  });
  const data = (res as any)?.data ?? {};
  Object.keys(overview).forEach((k) => delete (overview as any)[k]);
  Object.assign(overview, {
    opens: [],
    pending: [],
    localClosedOrders: [],
    klines: { symbols: [] },
    ...data,
  });
  closedOrders.value = Array.isArray(data.localClosedOrders) ? data.localClosedOrders : [];
  if (data.ok === false && data.msg) {
    ElMessage.warning(String(data.msg));
  }
}

async function refreshAll() {
  loading.value = true;
  try {
    await loadOverview();
  } catch (e: any) {
    ElMessage.error(e?.message || '本地盘查询失败');
  } finally {
    loading.value = false;
    await nextTick();
    renderStatsCharts();
  }
}

async function toggleAutoStart() {
  if (autoStartSaving.value) return;
  const next = !overview.autoStart;
  autoStartSaving.value = true;
  try {
    const res = await post<{ data?: { autoStart?: boolean }; result?: boolean; msg?: string }>({
      url: '/okx/okxShare100LocalPaperAutoStart',
      data: { autoStart: next },
      skipErrorNotify: true,
    });
    const data = (res as any)?.data ?? res;
    if ((res as any)?.result === false) {
      ElMessage.error(String((res as any)?.msg || '保存自动启动失败'));
      return;
    }
    overview.autoStart = data?.autoStart ?? next;
    ElMessage.success(overview.autoStart ? '已打开自动启动，将在服务下次启动时生效' : '已关闭自动启动');
  } catch (e: any) {
    const status = e?.response?.status ?? e?.status;
    if (status === 404) {
      ElMessage.error('自动启动接口尚未生效，需重启 football-server 后再试');
    } else {
      ElMessage.error(e?.message || '保存自动启动失败');
    }
  } finally {
    autoStartSaving.value = false;
  }
}

function closeTimeMs(row: LocalOrderRow): number {
  const t = dayjs(String(row.closeTime ?? ''));
  return t.isValid() ? t.valueOf() : 0;
}

/** 自 100U 起，按已实现净盈亏累加；窗口外成交先入账再画出窗口内点。 */
function buildEquityCurve() {
  const sinceMs = dayjs().subtract(2, 'day').startOf('day').valueOf();
  const rows = [...localClosedRows.value].filter((r) => closeTimeMs(r) > 0);
  rows.sort((a, b) => closeTimeMs(a) - closeTimeMs(b));
  let eq = initialCapital.value;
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
  if (!seeded) {
    labels.push(dayjs().format('MM-DD HH:mm'));
    values.push(Number((parseOptionalNum(usdtTotalEq.value) ?? initialCapital.value).toFixed(2)));
  }
  return { labels, values, hasEq: true };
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

const monthlyPnlMonthLabel = computed(() => dayjs().format('YYYY-MM'));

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
    color: ['#3FBFAB', '#EE7C68'],
    title: {
      text: rate,
      left: 'center',
      top: '40%',
      textStyle: { fontSize: 16, fontWeight: 600, color: '#3A2C24' },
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

function renderHeroEquityChart() {
  if (equityChartRef.value && !equityChart) {
    equityChart = echarts.init(equityChartRef.value);
    bindEquityChartResize();
  }
  if (!equityChart) return;
  const equity = buildEquityCurve();
  const labels = equity.labels.slice(-21);
  const values = equity.values.slice(-21);
  const last = values.length - 1;
  const barData = values.map((v, i) => ({
    value: v,
    itemStyle: {
      color: i === last ? '#2EAE96' : 'rgba(63, 191, 171, 0.38)',
      borderRadius: [8, 8, 4, 4],
    },
  }));
  equityChart.setOption(
    {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        valueFormatter: (v: number | string) => Number(v).toFixed(2),
        backgroundColor: 'rgba(255, 253, 250, 0.96)',
        borderColor: 'rgba(46, 174, 150, 0.25)',
        textStyle: { color: '#3A2C24' },
      },
      grid: { left: 44, right: 12, top: 16, bottom: 28 },
      xAxis: {
        type: 'category',
        data: labels,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: 'rgba(200, 150, 110, 0.25)' } },
        axisLabel: { hideOverlap: true, fontSize: 10, color: '#8B6A55' },
      },
      yAxis: {
        type: 'value',
        scale: true,
        splitLine: { lineStyle: { color: 'rgba(200, 150, 110, 0.12)', type: 'dashed' } },
        axisLabel: { formatter: (v: number) => v.toFixed(0), color: '#8B6A55', fontSize: 10 },
      },
      series: [
        {
          name: '净权益',
          type: 'bar',
          barWidth: '58%',
          data: barData,
        },
      ],
      graphic: values.length ? [] : emptyGraphic(),
    },
    { notMerge: true },
  );
  nextTick(() => equityChart?.resize());
}

function renderStatsCharts() {
  if (activeTab.value !== 'stats') return;
  ensureStatsCharts();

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
          itemStyle: { color: '#3FBFAB', cursor: 'pointer' as const, borderRadius: [4, 4, 0, 0] },
        },
        {
          name: '平仓',
          type: 'bar',
          stack: 'daily',
          data: daily.closes,
          itemStyle: { color: '#2E8F7C', cursor: 'pointer' as const, borderRadius: [4, 4, 0, 0] },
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
          areaStyle: { color: 'rgba(63, 191, 171, 0.26)' },
          lineStyle: { width: 2, color: '#3FBFAB' },
          itemStyle: { color: '#3FBFAB' },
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
  equityChartRo?.disconnect();
  equityChartRo = null;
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
  equityChart?.resize();
  if (activeTab.value !== 'stats') return;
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
    renderHeroEquityChart();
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

/* ===================== 名称弹窗（与对照页 atr-compare 订单弹窗同款：总览 + 详情 + K 线） ===================== */
type EquitySnap = { t: number; equityMtm?: number | null; equity?: number | null; cash?: number | null; upl?: number | null };

const dialogVisible = ref(false);
const dialogTab = ref<'overview' | 'detail'>('overview');
const overviewLoading = ref(false);
const overviewSymbol = ref('');
const overviewGrain = ref<'day' | 'month'>('day');
const bookClosedAll = ref<LocalOrderRow[]>([]);
const equitySnaps = ref<EquitySnap[]>([]);
const detailStatusFilter = ref('');
const detailPage = ref(1);
const detailPageSize = ref(100);
const ovEquityRef = ref<HTMLElement | null>(null);
const ovTrendRef = ref<HTMLElement | null>(null);
const ovDailyCountRef = ref<HTMLElement | null>(null);
let ovEquityChart: ECharts | null = null;
let ovTrendChart: ECharts | null = null;
let ovDailyCountChart: ECharts | null = null;

const chartVisible = ref(false);
const chartLoading = ref(false);
const chartOrder = ref<LocalOrderRow | null>(null);
const chartDetail = ref<Record<string, unknown> | null>(null);
const chartBarType = ref<'1d' | '4h' | '1h' | '15m' | '5m'>('4h');
const chartOrderId = ref<string | null>(null);
let chartReqSeq = 0;

type ScanCurvePayload = {
  instId?: string | null;
  symbol?: string | null;
  asOf?: string | null;
  barOpen?: string | null;
};

const chartSource = ref<'order' | 'scan' | 'pending'>('order');
const chartInstId = ref<string | null>(null);
const chartScanRange = ref<{ asOf?: string | null; barOpen?: string | null; symbol?: string | null } | null>(null);

function resolveScanInstId(row: ScanCurvePayload): string {
  const inst = String(row.instId ?? '').trim();
  if (inst) return inst;
  const sym = String(row.symbol ?? '').trim();
  if (!sym) return '';
  if (/USDT/i.test(sym) || /-SWAP$/i.test(sym)) return sym;
  return `${sym}-USDT-SWAP`;
}

async function fetchInstCurveDetail() {
  const instId = chartInstId.value;
  const bar = chartBarType.value;
  if (!instId) return;
  const seq = ++chartReqSeq;
  chartLoading.value = true;
  chartDetail.value = null;
  const asOf = chartScanRange.value?.asOf;
  const barOpen = chartScanRange.value?.barOpen;
  const now = dayjs();
  // asOf/windowEnd 只作图表标注。等待窗结束仍在未来时，不能用 asOf+1 天当查询结束时间，
  // 否则后端按 limit 根从未来往前收，窗口会落到还没有 K 线的区间。
  const rawStart = barOpen && dayjs(barOpen).isValid()
    ? dayjs(barOpen)
    : (asOf && dayjs(asOf).isValid() ? dayjs(asOf) : now);
  const startAnchor = rawStart.isAfter(now) ? now : rawStart;
  const startTime = startAnchor.subtract(10, 'day').format('YYYY-MM-DD HH:mm:ss');
  const endTime = now.format('YYYY-MM-DD HH:mm:ss');
  try {
    const res = await post<{ result?: boolean; msg?: string; data?: Record<string, unknown> }>({
      url: '/okx/okxHistoryCurveDetailByStart',
      data: { instId, startTime, endTime, barType: bar, limit: 384 },
    });
    if (seq !== chartReqSeq || chartInstId.value !== instId || chartBarType.value !== bar) return;
    if ((res as any)?.result === false) {
      ElMessage.error(String((res as any)?.msg || '加载 K 线失败'));
      return;
    }
    const data = ((res as any)?.data || null) as Record<string, unknown> | null;
    if (!data || !Array.isArray(data.klineData) || (data.klineData as unknown[]).length === 0) {
      ElMessage.warning('该代币窗口暂无 K 线');
      if (data) data.instId = instId;
      chartDetail.value = data;
      return;
    }
    data.instId = instId;
    if (chartSource.value === 'pending' && chartOrder.value) {
      const o = chartOrder.value;
      if (o.openPrice != null) data.openPrice = o.openPrice;
      if (o.openTime) data.openTime = formatTime(o.openTime);
    }
    chartDetail.value = data;
  } catch (e: any) {
    if (seq !== chartReqSeq) return;
    chartDetail.value = null;
    ElMessage.error(`加载 K 线失败：${e?.message || e}`);
  } finally {
    if (seq === chartReqSeq) chartLoading.value = false;
  }
}

async function openScanCoinChart(row: ScanCurvePayload) {
  const instId = resolveScanInstId(row);
  if (!instId) {
    ElMessage.info('该代币缺少合约编码，无法加载曲线');
    return;
  }
  chartSource.value = 'scan';
  chartOrder.value = null;
  chartOrderId.value = null;
  chartInstId.value = instId;
  chartScanRange.value = {
    asOf: row.asOf ?? null,
    barOpen: row.barOpen ?? null,
    symbol: row.symbol || shortInst(instId),
  };
  chartBarType.value = '4h';
  chartVisible.value = true;
  await fetchInstCurveDetail();
}


const bookDisplayName = computed(() => {
  const official = String(overview.officialBacktest ?? '').trim();
  return `1477 · NC+Y15W7NLH8RP50 合仓 · 本地虚拟盘${official ? `（${official}）` : ''}`;
});

const dialogTitle = computed(
  () => `${bookDisplayName.value} · 订单详情（起资 ${initialCapital.value} / 保证金 20×2）`,
);

function fmtNum(n?: number | null, digits = 2) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return Number(n).toFixed(digits);
}

function toneClass(n?: number | null) {
  if (n == null || !Number.isFinite(n) || n === 0) return '';
  return n > 0 ? 'rise' : 'fall';
}

function rowNetForDetail(r: LocalOrderRow | null): number | null {
  if (!r) return null;
  if (r.status === 'OPEN') return r.upl ?? null;
  return r.displayPnl ?? null;
}

function mapClosedItem(item: ClosedOrderItem): LocalOrderRow {
  return {
    status: 'CLOSED',
    id: String(item.idStr ?? item.id ?? '').trim() || undefined,
    type: item.type,
    sleeve: String(item.sleeve ?? '').trim() || undefined,
    instId: item.instId,
    side: item.side,
    openPrice: item.openPrice,
    closePrice: item.closePrice,
    size: item.size,
    notional: item.notional,
    margin: (item as any).margin,
    closeReason: item.closeReason ?? item.close_reason,
    exchangeCloseOrdId: (item as any).exchangeCloseOrdId ?? (item as any).exchange_close_ord_id,
    openTime: item.openTime,
    closeTime: item.closeTime,
    feeOpen: parseOptionalNum(item.feeOpen),
    feeClose: parseOptionalNum(item.feeClose),
    fundingFee: parseOptionalNum(item.fundingFee ?? item.slipClose),
    closePnl: parseOptionalNum(item.closePnl),
    displayPnl: parseOptionalNum(item.pnl),
  };
}

const overviewSymbolOptions = computed(() => {
  const set = new Set<string>();
  for (const r of [...bookClosedAll.value, ...openLocalRows.value]) {
    const id = String(r.instId ?? '').trim();
    if (id) set.add(id);
  }
  for (const r of klineRows.value) {
    const id = String(r.instId ?? '').trim();
    if (id) set.add(id);
  }
  return [...set].sort().map((value) => ({ value, label: `${shortInst(value)}（${value}）` }));
});

const filteredClosedAll = computed(() => {
  const sym = overviewSymbol.value;
  const rows = bookClosedAll.value.filter((r) => isLocalBookOrder(r) && !isAbsorbedMergeClose(r));
  return sym ? rows.filter((r) => String(r.instId ?? '') === sym) : rows;
});

const filteredOpenRows = computed(() => {
  const sym = overviewSymbol.value;
  return sym ? openLocalRows.value.filter((r) => String(r.instId ?? '') === sym) : openLocalRows.value;
});

const detailRows = computed<LocalOrderRow[]>(() => {
  let list = [...filteredOpenRows.value, ...filteredClosedAll.value];
  if (detailStatusFilter.value) list = list.filter((r) => r.status === detailStatusFilter.value);
  list.sort((a, b) => statusRank(a.status) - statusRank(b.status) || openTimeMs(b) - openTimeMs(a));
  return list;
});

const pagedDetailRows = computed(() => {
  const start = (detailPage.value - 1) * detailPageSize.value;
  return detailRows.value.slice(start, start + detailPageSize.value);
});

function detailIndex(i: number) {
  return (detailPage.value - 1) * detailPageSize.value + i + 1;
}

watch([overviewSymbol, detailStatusFilter], () => {
  detailPage.value = 1;
});

function snapEquity(p: EquitySnap): number | null {
  return parseOptionalNum(p.equityMtm ?? p.equity);
}

/** 资产总额曲线。全部代币：本地书每 5 分钟权益快照（现金+保证金+未实现，已扣手续费/资金费），按日=逐快照、按月=每日收盘；
 *  无快照时退回已平仓净权益累加 + 当前未实现。单币：该币已平仓净盈亏累加 + 该币当前未实现。 */
function buildOvEquityCurve() {
  const init = initialCapital.value;
  if (!overviewSymbol.value && equitySnaps.value.length) {
    const pts = [...equitySnaps.value]
      .filter((p) => Number(p.t) > 0 && snapEquity(p) != null)
      .sort((a, b) => a.t - b.t);
    const nowEq = parseOptionalNum(usdtTotalEq.value);
    if (nowEq != null) pts.push({ t: Date.now(), equityMtm: nowEq });
    if (overviewGrain.value === 'day') {
      return {
        dates: pts.map((p) => dayjs(p.t).format('MM-DD HH:mm')),
        values: pts.map((p) => Number((snapEquity(p) ?? init).toFixed(4))),
        init,
      };
    }
    const byDay = new Map<string, number>();
    for (const p of pts) byDay.set(dayjs(p.t).format('YYYY-MM-DD'), snapEquity(p) ?? init);
    const dates = [...byDay.keys()].sort();
    return { dates, values: dates.map((d) => Number((byDay.get(d) ?? init).toFixed(4))), init };
  }
  const sorted = [...filteredClosedAll.value]
    .filter((r) => closeTimeMs(r) > 0)
    .sort((a, b) => closeTimeMs(a) - closeTimeMs(b));
  const bucket = new Map<string, number>();
  let eq = init;
  const startMs = parseOptionalNum(overview.startedAtMs);
  if (startMs) bucket.set(ovBucketKey(dayjs(startMs)), eq);
  for (const r of sorted) {
    eq += r.displayPnl ?? 0;
    bucket.set(ovBucketKey(dayjs(closeTimeMs(r))), eq);
  }
  const upl = filteredOpenRows.value.reduce((acc, r) => acc + (r.upl ?? 0), 0);
  bucket.set(ovBucketKey(dayjs()), eq + upl);
  const dates = [...bucket.keys()].sort();
  return { dates, values: dates.map((d) => Number((bucket.get(d) ?? init).toFixed(4))), init };
}

function ovBucketKey(d: dayjs.Dayjs): string {
  return overviewGrain.value === 'month' ? d.format('YYYY-MM') : d.format('YYYY-MM-DD');
}

const equityCurveSub = computed(() => {
  if (!overviewSymbol.value && equitySnaps.value.length) {
    return overviewGrain.value === 'month'
      ? '本地书每日收盘权益（含未实现）'
      : '本地书 5 分钟权益快照（现金+保证金+未实现，已扣费）';
  }
  return overviewGrain.value === 'month' ? '按月已实现净权益 + 当前未实现' : '按日已实现净权益 + 当前未实现';
});

const overviewStats = computed(() => {
  const init = initialCapital.value;
  const closed = filteredClosedAll.value;
  let wins = 0;
  let realized = 0;
  for (const r of closed) {
    const v = r.displayPnl ?? 0;
    realized += v;
    if (v > 0) wins += 1;
  }
  const upl = filteredOpenRows.value.reduce((acc, r) => acc + (r.upl ?? 0), 0);
  const allBook = !overviewSymbol.value;
  const finalCapital = allBook
    ? (parseOptionalNum(usdtTotalEq.value) ?? init + realized + upl)
    : init + realized + upl;
  const curve = buildOvEquityCurve();
  let peak = init;
  let maxDd = 0;
  for (const v of curve.values) {
    if (v > peak) peak = v;
    if (peak > 0) maxDd = Math.max(maxDd, ((peak - v) / peak) * 100);
  }
  return {
    finalCapital,
    netPnl: finalCapital - init,
    winRatePct: closed.length ? (wins / closed.length) * 100 : 0,
    trades: closed.length,
    maxDrawdownPct: maxDd,
    openCount: filteredOpenRows.value.length,
  };
});

function buildOvTrend() {
  const map = new Map<string, number>();
  for (const r of filteredClosedAll.value) {
    const t = closeTimeMs(r);
    if (!t) continue;
    const k = ovBucketKey(dayjs(t));
    map.set(k, (map.get(k) ?? 0) + (r.displayPnl ?? 0));
  }
  const dates = [...map.keys()].sort();
  return { dates, values: dates.map((d) => Number((map.get(d) ?? 0).toFixed(4))) };
}

function buildOvDailyCount() {
  const win = new Map<string, number>();
  const loss = new Map<string, number>();
  const flat = new Map<string, number>();
  for (const r of filteredClosedAll.value) {
    const t = closeTimeMs(r);
    if (!t) continue;
    const k = ovBucketKey(dayjs(t));
    const v = r.displayPnl ?? 0;
    const m = v > 0 ? win : v < 0 ? loss : flat;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  const dates = [...new Set([...win.keys(), ...loss.keys(), ...flat.keys()])].sort();
  return {
    dates,
    wins: dates.map((d) => win.get(d) ?? 0),
    losses: dates.map((d) => loss.get(d) ?? 0),
    flats: dates.map((d) => flat.get(d) ?? 0),
  };
}

function ovEmptyGraphic(hasData: boolean) {
  return hasData
    ? undefined
    : { type: 'text', left: 'center', top: 'middle', style: { text: '暂无数据', fill: '#94a3b8', fontSize: 13 } };
}

function ensureOverviewCharts() {
  if (ovEquityRef.value && !ovEquityChart) ovEquityChart = echarts.init(ovEquityRef.value);
  if (ovTrendRef.value && !ovTrendChart) ovTrendChart = echarts.init(ovTrendRef.value);
  if (ovDailyCountRef.value && !ovDailyCountChart) ovDailyCountChart = echarts.init(ovDailyCountRef.value);
}

function disposeOverviewCharts() {
  ovEquityChart?.dispose();
  ovTrendChart?.dispose();
  ovDailyCountChart?.dispose();
  ovEquityChart = null;
  ovTrendChart = null;
  ovDailyCountChart = null;
}

function renderOverviewCharts() {
  if (!dialogVisible.value || dialogTab.value !== 'overview') return;
  ensureOverviewCharts();
  if (!ovEquityChart || !ovTrendChart || !ovDailyCountChart) return;
  const insideZoom = [
    { type: 'inside', zoomOnMouseWheel: true, moveOnMouseMove: true, moveOnMouseWheel: false, preventDefaultMouseMove: true },
  ];
  const equity = buildOvEquityCurve();
  ovEquityChart.setOption(
    {
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v: unknown) => {
          const n = Number(v);
          return Number.isFinite(n) ? n.toFixed(2) : String(v ?? '');
        },
      },
      grid: { left: 56, right: 20, top: 28, bottom: 28 },
      dataZoom: insideZoom,
      xAxis: { type: 'category', data: equity.dates, boundaryGap: false },
      yAxis: {
        type: 'value',
        scale: true,
        splitNumber: 3,
        axisLabel: { formatter: (v: number) => Number(v).toFixed(1) },
        splitLine: { show: true, lineStyle: { color: '#e8eaef', width: 1 } },
      },
      series: [
        {
          name: '资产总额',
          type: 'line',
          smooth: true,
          showSymbol: equity.values.length <= 2,
          data: equity.values,
          lineStyle: { width: 2.5, color: '#3FBFAB' },
          itemStyle: { color: '#3FBFAB' },
          areaStyle: {
            color: {
              type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(63,191,171,0.36)' },
                { offset: 1, color: 'rgba(63,191,171,0.02)' },
              ],
            },
          },
          markLine: equity.dates.length
            ? {
                symbol: 'none',
                label: { formatter: `起资 ${equity.init}` },
                data: [{ yAxis: equity.init, lineStyle: { type: 'dashed', color: '#8B6A55' } }],
              }
            : undefined,
        },
      ],
      graphic: ovEmptyGraphic(equity.dates.length > 0),
    },
    true,
  );
  const trend = buildOvTrend();
  ovTrendChart.setOption(
    {
      tooltip: { trigger: 'axis', valueFormatter: (v: unknown) => Number(v).toFixed(2) },
      grid: { left: 52, right: 16, top: 24, bottom: 28 },
      dataZoom: insideZoom,
      xAxis: { type: 'category', data: trend.dates },
      yAxis: { type: 'value', scale: true, axisLabel: { formatter: (v: number) => Number(v).toFixed(2) } },
      series: [{ type: 'line', smooth: true, showSymbol: trend.dates.length <= 2, data: trend.values, areaStyle: { opacity: 0.18 } }],
      graphic: ovEmptyGraphic(trend.dates.length > 0),
    },
    true,
  );
  const daily = buildOvDailyCount();
  ovDailyCountChart.setOption(
    {
      tooltip: { trigger: 'axis' },
      legend: { top: 0 },
      grid: { left: 48, right: 16, top: 36, bottom: 28 },
      dataZoom: insideZoom,
      xAxis: { type: 'category', data: daily.dates },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        { name: '盈利', type: 'bar', stack: 't', data: daily.wins, itemStyle: { color: '#3FBFAB' } },
        { name: '亏损', type: 'bar', stack: 't', data: daily.losses, itemStyle: { color: '#EE7C68' } },
        { name: '持平', type: 'bar', stack: 't', data: daily.flats, itemStyle: { color: '#94a3b8' } },
      ],
      graphic: ovEmptyGraphic(daily.dates.length > 0),
    },
    true,
  );
  const resizeAll = () => {
    ovEquityChart?.resize();
    ovTrendChart?.resize();
    ovDailyCountChart?.resize();
  };
  resizeAll();
  requestAnimationFrame(() => {
    resizeAll();
    requestAnimationFrame(resizeAll);
  });
  window.setTimeout(resizeAll, 50);
  window.setTimeout(resizeAll, 200);
}

async function loadEquitySnaps() {
  try {
    const res = await fetch("/api/okx/okxShare100LocalPaperEquity?t=" + Date.now(), { cache: "no-store", headers: authHeaders() });
    if (!res.ok) return;
    const body = await res.json();
    const data = body && body.data ? body.data : body;
    equitySnaps.value = Array.isArray(data && data.points) ? data.points : [];
  } catch {
    equitySnaps.value = [];
  }
}

async function loadBookAll(force = false) {
  if (!force && bookClosedAll.value.length) {
    await nextTick();
    renderOverviewCharts();
  }
  overviewLoading.value = true;
  try {
    const [res] = await Promise.all([
      post<{ data: AccountOverview }>({
        url: '/okx/okxShare100LocalPaperOverview',
        data: { startTime: '2020-01-01', endTime: dayjs().format('YYYY-MM-DD') },
      }),
      loadEquitySnaps(),
    ]);
    const data = ((res as any)?.data ?? {}) as AccountOverview;
    const list = Array.isArray(data.localClosedOrders) ? data.localClosedOrders : [];
    bookClosedAll.value = list.map((x) => mapClosedItem(x as ClosedOrderItem)).filter((r) => !isAbsorbedMergeClose(r));
    if (Array.isArray(data.opens)) overview.opens = data.opens;
    if (Array.isArray(data.pending)) overview.pending = data.pending;
    if (data.equityMtm != null) overview.equityMtm = data.equityMtm;
    if (data.klines) overview.klines = data.klines;
  } catch (e: any) {
    ElMessage.error(`加载总览失败：${e?.message || e}`);
  } finally {
    overviewLoading.value = false;
    await nextTick();
    renderOverviewCharts();
  }
}

function openBookDialog() {
  dialogTab.value = 'overview';
  overviewSymbol.value = '';
  overviewGrain.value = 'day';
  detailStatusFilter.value = '';
  detailPage.value = 1;
  dialogVisible.value = true;
  void loadBookAll(true);
}

function onDialogOpened() {
  if (dialogTab.value === 'overview') void nextTick(() => renderOverviewCharts());
}

function onDialogClosed() {
  disposeOverviewCharts();
  dialogTab.value = 'overview';
  chartVisible.value = false;
}

function onDialogTabChange(name: string | number) {
  if (name === 'overview') void nextTick(() => renderOverviewCharts());
}

function onOverviewSymbolChange() {
  void nextTick(() => renderOverviewCharts());
}

function onOverviewGrainChange() {
  void nextTick(() => renderOverviewCharts());
}

const chartTitle = computed(() => {
  if (chartSource.value === 'scan' && chartInstId.value) {
    const sym = chartScanRange.value?.symbol || shortInst(chartInstId.value);
    return `${sym} · ${chartInstId.value} · K 线`;
  }
  const o = chartOrder.value;
  if (chartSource.value === 'pending') {
    const inst = String(o?.instId ?? chartInstId.value ?? '');
    return `${inst} · 挂单 · K 线`;
  }
  if (!o) return '订单 K 线';
  return `${String(o.instId ?? '')} · ${String(o.side ?? 'LONG').toUpperCase()} · K 线（开/平仓标记）`;
});

const chartTradeOrders = computed<TradeOrder[]>(() => {
  const o = chartOrder.value;
  const id = chartOrderId.value;
  if (!o || !id) return [];
  const side = String(o.side ?? 'LONG').toUpperCase();
  const openTime = formatTime(o.openTime);
  return [
    {
      id,
      name: `${String(o.instId ?? '')} · ${side}`,
      timeLabel: openTime,
      timestamp: Date.parse(openTime.replace(/-/g, '/')) || Date.now(),
      side: side === 'SHORT' || side === 'SELL' ? 'sell' : 'buy',
      status: o.status === 'OPEN' ? 'OPEN' : 'CLOSED',
      barIndex: 0,
      price: Number(o.openPrice) || 0,
      instId: String(o.instId ?? ''),
      openTime,
      pnl: rowNetForDetail(o) ?? undefined,
      closeReasonText: String(o.closeReason ?? ''),
    } as unknown as TradeOrder,
  ];
});

function barDurationMsForChart(bar: string): number {
  if (bar === '5m') return 5 * 60 * 1000;
  if (bar === '1h') return 60 * 60 * 1000;
  if (bar === '4h') return 4 * 60 * 60 * 1000;
  if (bar === '1d') return 24 * 60 * 60 * 1000;
  return 15 * 60 * 1000;
}

function klineDtimeMs(row: unknown): number {
  const dtime = (row as { dtime?: unknown } | null)?.dtime;
  const t = dayjs(String(dtime ?? ''));
  return t.isValid() ? t.valueOf() : Number.NaN;
}

/** 详情若仍是开仓时缓存的短窗口，补齐到平仓后若干小时（或现在），避免平仓标记落在空白处。 */
async function extendKlinesThroughClose(data: Record<string, unknown>, bar: string): Promise<void> {
  const instId = String(data.instId ?? '');
  const rows = Array.isArray(data.klineData) ? [...(data.klineData as Record<string, unknown>[])] : [];
  if (!instId || !rows.length) return;
  const lastMs = klineDtimeMs(rows[rows.length - 1]);
  if (!Number.isFinite(lastMs)) return;
  const step = barDurationMsForChart(bar);
  const closeMs = data.closeTime ? dayjs(String(data.closeTime)).valueOf() : Number.NaN;
  const afterCloseMs = bar === '4h' ? 16 * 60 * 60 * 1000 : bar === '1d' ? 3 * 24 * 60 * 60 * 1000 : 6 * 60 * 60 * 1000;
  let wantEnd = Date.now();
  if (Number.isFinite(closeMs)) {
    wantEnd = Math.max(wantEnd, closeMs + afterCloseMs);
  }
  if (lastMs + step >= wantEnd) return;
  const res = await post<{ result?: boolean; data?: { klineData?: Record<string, unknown>[] } }>({
    url: '/okx/okxHistoryCurveDetailByStart',
    data: {
      instId,
      startTime: dayjs(lastMs + 1000).format('YYYY-MM-DD HH:mm:ss'),
      endTime: dayjs(wantEnd).format('YYYY-MM-DD HH:mm:ss'),
      barType: bar,
      limit: 384,
    },
  });
  const extra = (res as any)?.data?.klineData;
  if (!Array.isArray(extra) || extra.length === 0) return;
  const seen = new Set(rows.map((r) => String(r?.dtime ?? '')));
  for (const row of extra) {
    const key = String(row?.dtime ?? '');
    if (!key || seen.has(key)) continue;
    const ms = klineDtimeMs(row);
    if (!Number.isFinite(ms) || ms <= lastMs) continue;
    seen.add(key);
    rows.push(row);
  }
  rows.sort((a, b) => klineDtimeMs(a) - klineDtimeMs(b));
  data.klineData = rows;
}

async function fetchChartDetail() {
  const id = chartOrderId.value;
  const bar = chartBarType.value;
  if (!id) return;
  const seq = ++chartReqSeq;
  chartLoading.value = true;
  chartDetail.value = null;
  try {
    const res = await post<{ result?: boolean; msg?: string; data?: Record<string, unknown> }>({
      url: '/okx/okxPaperOrderDetail',
      data: { id, barType: bar },
    });
    if (seq !== chartReqSeq || chartOrderId.value !== id || chartBarType.value !== bar) return;
    if ((res as any)?.result === false) {
      ElMessage.error(String((res as any)?.msg || '加载 K 线失败'));
      return;
    }
    const data = ((res as any)?.data || null) as Record<string, unknown> | null;
    if (!data || !Array.isArray(data.klineData) || (data.klineData as unknown[]).length === 0) {
      ElMessage.warning('该订单窗口暂无 K 线');
      chartDetail.value = data;
      return;
    }
    const o = chartOrder.value;
    if (o) {
      data.openTime = o.openTime ? formatTime(o.openTime) : data.openTime;
      data.closeTime = o.closeTime ? formatTime(o.closeTime) : data.closeTime;
      data.openPrice = o.openPrice ?? data.openPrice;
      data.closePrice = o.closePrice ?? data.closePrice;
      data.instId = o.instId || data.instId;
      data.side = o.side || data.side;
    }
    await extendKlinesThroughClose(data, bar);
    if (seq !== chartReqSeq || chartOrderId.value !== id || chartBarType.value !== bar) return;
    chartDetail.value = data;
  } catch (e: any) {
    if (seq !== chartReqSeq) return;
    chartDetail.value = null;
    ElMessage.error(`加载 K 线失败：${e?.message || e}`);
  } finally {
    if (seq === chartReqSeq) chartLoading.value = false;
  }
}

async function openLocalOrderChart(row: LocalOrderRow) {
  if (!row) return;
  if (row.status === 'PENDING') {
    const instId = String(row.instId ?? '').trim();
    if (!instId) {
      ElMessage.info('挂单缺少合约编码，无法加载曲线');
      return;
    }
    chartSource.value = 'pending';
    chartOrder.value = row;
    chartOrderId.value = null;
    chartInstId.value = instId;
    chartScanRange.value = {
      asOf: row.windowEnd ? formatTime(row.windowEnd) : null,
      barOpen: row.openTime ? formatTime(row.openTime) : null,
      symbol: shortInst(instId),
    };
    chartBarType.value = '4h';
    chartVisible.value = true;
    await fetchInstCurveDetail();
    return;
  }
  if (!row.id) {
    ElMessage.info('订单缺少 id，无法加载 K 线');
    return;
  }
  chartSource.value = 'order';
  chartInstId.value = null;
  chartScanRange.value = null;
  chartOrder.value = row;
  chartOrderId.value = String(row.id);
  chartBarType.value = '4h';
  chartVisible.value = true;
  await fetchChartDetail();
}

function onChartClosed() {
  chartDetail.value = null;
  chartOrder.value = null;
  chartOrderId.value = null;
  chartInstId.value = null;
  chartScanRange.value = null;
  chartSource.value = 'order';
}

watch(chartBarType, () => {
  if (!chartVisible.value) return;
  if ((chartSource.value === 'scan' || chartSource.value === 'pending') && chartInstId.value) {
    void fetchInstCurveDetail();
  } else if (chartOrderId.value) void fetchChartDetail();
});

watch(usdtTotalEq, () => {
  if (dialogVisible.value && dialogTab.value === 'overview') renderOverviewCharts();
});


type ScanCoinRow = {
  instId?: string;
  symbol?: string;
  result?: string;
  resultText?: string;
  reason?: string;
  scannedAt?: string | null;
};

type ScanClose = {
  asOf?: string;
  barOpen?: string;
  scannedAtFrom?: string;
  scannedAtTo?: string;
  summary?: string;
  matchCount?: number;
  coins?: ScanCoinRow[];
};

type ScanAction = {
  ts?: string;
  kind?: string;
  instId?: string;
  sleeve?: string;
  reason?: string;
};

type ScanPayload = {
  ok?: boolean;
  generatedAt?: string;
  note?: string;
  header?: Record<string, any>;
  klines?: Record<string, any>;
  closes?: ScanClose[];
  pending?: any[];
  opens?: any[];
  actions?: ScanAction[];
  loops?: { ts?: string; summary?: string }[];
};

const scanVisible = ref(false);
const scanLoading = ref(false);
const scanError = ref('');
const scanData = ref<ScanPayload | null>(null);
let scanTimer: ReturnType<typeof setInterval> | null = null;


function authHeaders(): HeadersInit {
  const token = getToken();
  return token ? { authorization: token } : {};
}

async function loadScanLog() {
  scanLoading.value = true;
  scanError.value = '';
  const t = Date.now();
  const urls = [
    `/api/okx/okxShare100LocalPaperScanLog?t=${t}`,
    `/reports/local-paper/scan.json?t=${t}`,
  ];
  let lastErr = '';
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: 'no-store', headers: authHeaders() });
      if (!res.ok) {
        lastErr = `${url} HTTP ${res.status}`;
        continue;
      }
      const data = (await res.json()) as ScanPayload;
      if (!data || (data.ok === false && !data.closes && !data.header)) {
        lastErr = '扫描数据为空';
        continue;
      }
      scanData.value = data;
      lastErr = '';
      break;
    } catch (e: any) {
      lastErr = e?.message || String(e);
    }
  }
  if (lastErr && !scanData.value) scanError.value = `读取扫描信息失败：${lastErr}`;
  scanLoading.value = false;
}

function openScanDialog() {
  scanVisible.value = true;
  void loadScanLog();
}

function onScanOpened() {
  if (scanTimer) clearInterval(scanTimer);
  scanTimer = setInterval(() => {
    if (scanVisible.value) void loadScanLog();
  }, 30000);
}

function onScanClosed() {
  if (scanTimer) {
    clearInterval(scanTimer);
    scanTimer = null;
  }
}


onMounted(() => {
  refreshAll();
  window.addEventListener('resize', onStatsResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onStatsResize);
  disposeStatsCharts();
  disposeOverviewCharts();
  if (scanTimer) {
    clearInterval(scanTimer);
    scanTimer = null;
  }
});
</script>

<style scoped>
.okx-account-page {
  --okx-rise: #2EAE96;
  --okx-fall: #EE7C68;
  --lp-coral: #3AAF9A;
  --lp-peach: #7DCEC0;
  --lp-teal: #3FBFAB;
  --lp-ink: #3A2C24;
  --lp-muted: #8B6A55;
  --lp-line: rgba(255, 255, 255, 0.85);
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 0;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  overflow: auto;
  position: relative;
  color: var(--lp-ink);
  font-family: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

.lp-glass-shell,
.lp-pill-bar,
.okx-account-page > .el-loading-mask {
  position: relative;
  z-index: 1;
}

.lp-glass-shell {
  border-radius: 36px;
  padding: 26px 26px 22px;
  /* background / frost come from the shared glass theme (::before) */
  border: 1px solid var(--lp-line);
  box-shadow:
    0 24px 60px rgba(92, 58, 32, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.72);
}

.lp-glass-shell--lower {
  border-radius: 32px;
  padding: 18px 20px 16px;
  min-height: 0;
  flex: 0 0 auto;
}

.lp-glass-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 22px;
}

.lp-glass-head__title {
  margin: 0;
  font-size: 28px;
  font-weight: 620;
  letter-spacing: -0.03em;
  color: var(--lp-ink);
  line-height: 1.15;
}

.lp-glass-head__sub {
  margin: 8px 0 0;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  color: var(--lp-muted);
  font-size: 13px;
}

.lp-glass-head__actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.lp-pill-btn {
  appearance: none;
  border: 1px solid rgba(255, 255, 255, 0.7);
  background: linear-gradient(180deg, #6ec9b8 0%, #2EAE96 100%);
  color: #fff;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
  padding: 8px 18px;
  border-radius: 999px;
  cursor: pointer;
  box-shadow: 0 6px 16px rgba(46, 174, 150, 0.28);
}

.lp-pill-btn:disabled {
  opacity: 0.65;
  cursor: default;
}

.lp-pill-btn--ghost {
  margin-top: 14px;
  width: 100%;
  background: rgba(255, 255, 255, 0.72);
  color: var(--lp-ink);
  box-shadow: none;
  border-color: rgba(255, 255, 255, 0.7);
}

.lp-pill-btn--ghost:hover {
  background: rgba(255, 255, 255, 0.7);
}

.lp-top-row {
  display: grid;
  grid-template-columns: minmax(240px, 0.9fr) minmax(280px, 1.3fr) minmax(240px, 0.95fr);
  gap: 16px;
  align-items: stretch;
}

.lp-card {
  border-radius: 28px;
  padding: 22px 22px 18px;
  /* background / frost come from the shared glass theme (::before) */
  border: 1px solid rgba(255, 255, 255, 0.72);
  box-shadow: 0 10px 28px rgba(90, 58, 36, 0.08);
  min-width: 0;
}

.lp-card-kicker {
  font-size: 13px;
  font-weight: 600;
  color: var(--lp-ink);
}

.lp-card-hint {
  margin-top: 2px;
  font-size: 11px;
  color: var(--lp-muted);
  line-height: 1.4;
}

.lp-hero-label {
  font-size: 13px;
  color: var(--lp-muted);
  font-weight: 500;
}

.lp-hero-num {
  margin-top: 6px;
  font-size: 52px;
  font-weight: 650;
  letter-spacing: -0.045em;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--lp-ink);
}

.lp-hero-meta {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 12px;
  color: var(--lp-muted);
  font-variant-numeric: tabular-nums;
}

.lp-seg {
  margin-top: 22px;
  display: grid;
  grid-template-rows: repeat(2, 18px);
  grid-template-columns: repeat(var(--lp-seg-cols, 8), 1fr);
  grid-auto-flow: row;
  gap: 5px;
  height: auto;
}

.lp-seg__tick {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: rgba(255, 244, 234, 0.85);
  box-shadow: inset 0 0 0 1px rgba(224, 180, 150, 0.25);
}

.lp-seg__tick.is-on {
  background: linear-gradient(180deg, #7DCEC0 0%, var(--lp-coral) 100%);
  box-shadow: none;
}

.lp-seg-caption {
  margin-top: 8px;
  font-size: 11px;
  color: var(--lp-muted);
}

.lp-card--hero,
.lp-card--equity {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.lp-equity-actions {
  display: flex;
  flex-direction: column;
  margin-top: auto;
  padding-top: 16px;
}

.lp-equity-actions .lp-pill-btn {
  width: 100%;
}

.lp-card--chart {
  display: flex;
  flex-direction: column;
  min-height: 280px;
}

.lp-hero-chart {
  flex: 1 1 auto;
  width: 100%;
  min-height: 200px;
  height: auto;
  margin-top: 10px;
}

.lp-ctrl-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 12px;
}

.lp-ctrl-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.45);
}

.lp-ctrl-row:last-child {
  border-bottom: 0;
}

.lp-ctrl-row__label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--lp-ink);
}

.lp-ctrl-row__value {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: var(--lp-muted);
}

.lp-switch {
  width: 42px;
  height: 24px;
  border-radius: 999px;
  background: rgba(200, 184, 170, 0.55);
  position: relative;
  flex-shrink: 0;
  pointer-events: none;
  box-shadow: inset 0 1px 2px rgba(80, 50, 30, 0.12);
}

.lp-switch > i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(80, 50, 30, 0.2);
}

.lp-switch.is-on {
  background: linear-gradient(180deg, #7DCEC0 0%, var(--lp-coral) 100%);
}

.lp-switch.is-on > i {
  left: auto;
  right: 2px;
}

.lp-switch.lp-switch--clickable {
  pointer-events: auto;
  cursor: pointer;
  border: 0;
  padding: 0;
  appearance: none;
  font: inherit;
  color: inherit;
}

.lp-switch.lp-switch--clickable:disabled,
.lp-switch.lp-switch--clickable.is-busy {
  cursor: wait;
  opacity: 0.7;
}

.lp-ctrl-note {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--lp-muted);
  line-height: 1.45;
}

.lp-ctrl-note--err {
  color: var(--okx-fall);
}

.lp-metric-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-top: 16px;
}

.lp-metric {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 18px 14px 16px;
  border-radius: 26px;
}

.lp-donut {
  width: 86px;
  height: 86px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  box-shadow: 0 4px 14px rgba(90, 58, 36, 0.08);
}

.lp-donut__hole {
  width: 58px;
  height: 58px;
  border-radius: 50%;
  background: rgba(255, 252, 248, 0.92);
  display: grid;
  place-items: center;
  font-size: 16px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: var(--lp-ink);
  letter-spacing: -0.03em;
}

.lp-metric__body {
  margin-top: 12px;
}

.lp-metric__title {
  font-size: 13px;
  font-weight: 650;
  color: var(--lp-ink);
}

.lp-metric__caption {
  margin-top: 2px;
  font-size: 11px;
  color: var(--lp-muted);
}

.lp-metric__amount {
  margin-top: 6px;
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--lp-ink);
}

.lp-pill-bar {
  align-self: center;
  display: inline-flex;
  gap: 4px;
  padding: 5px;
  border-radius: 999px;
  background: rgba(255, 252, 248, 0.78);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: 1px solid rgba(255, 255, 255, 0.7);
  box-shadow: 0 10px 28px rgba(90, 58, 36, 0.1);
}

.lp-pill-bar__btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--lp-muted);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  padding: 8px 18px;
  border-radius: 999px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.lp-pill-bar__btn.is-on {
  background: rgba(255, 255, 255, 0.86);
  color: var(--lp-ink);
  box-shadow: 0 2px 8px rgba(90, 58, 36, 0.08);
}

.lp-pill-bar__badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--lp-coral);
  color: #fff;
  font-size: 11px;
  line-height: 18px;
  text-align: center;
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
  color: var(--lp-muted);
  font-size: 13px;
}

.okx-kline-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.4);
}

.okx-kline-strip__item {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  color: var(--lp-ink);
  min-width: 0;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.55);
}

.okx-kline-strip__sym {
  font-weight: 600;
  color: var(--lp-ink);
}

.okx-kline-strip__px {
  font-weight: 500;
}

.okx-kline-strip__bar {
  color: var(--lp-muted);
  font-size: 11px;
}

.okx-account-card__sub {
  color: var(--lp-muted);
  font-size: 12px;
  font-weight: normal;
}

.okx-account-date-range {
  width: 260px;
}

.okx-account-inst-select {
  width: 200px;
}

.okx-account-tab-body {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.okx-account-tab-body--stats {
  min-height: 420px;
}

.okx-stats-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 280px 280px;
  gap: 12px;
}

.okx-stats-card--wide {
  grid-column: 1 / -1;
}

.okx-stats-card {
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 12px 14px 10px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.36);
  overflow: hidden;
}

.okx-stats-card__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--lp-ink);
  flex-shrink: 0;
}

.okx-stats-card__hint {
  margin-top: 2px;
  margin-bottom: 4px;
  font-size: 11px;
  color: var(--lp-muted);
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
  color: var(--lp-muted);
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

@media (max-width: 1200px) {
  .lp-top-row,
  .lp-metric-row {
    grid-template-columns: 1fr;
  }
  .okx-stats-grid {
    grid-template-columns: 1fr;
    grid-template-rows: none;
  }
  .okx-stats-card,
  .okx-stats-card--wide {
    min-height: 260px;
    grid-column: auto;
  }
  .lp-hero-num {
    font-size: 40px;
  }
}

.okx-account-table-wrap {
  height: min(56vh, 640px);
  min-height: 280px;
  overflow: hidden;
  border-radius: 18px;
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
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  background: rgba(255, 255, 255, 0.5);
  color: var(--lp-ink);
  border: 1px solid rgba(255, 255, 255, 0.7);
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
  color: #b45b40;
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

.is-profit {
  color: var(--okx-rise);
}

.is-loss {
  color: var(--okx-fall);
}

.lp-glass-page :deep(.el-table) {
  --el-table-bg-color: transparent;
  --el-table-tr-bg-color: transparent;
  --el-table-header-bg-color: rgba(255, 252, 248, 0.82);
  --el-table-row-hover-bg-color: rgba(255, 244, 234, 0.7);
  --el-table-border-color: rgba(224, 200, 176, 0.35);
  --el-table-text-color: var(--lp-ink);
  background: transparent;
}

.lp-glass-page :deep(.el-table th.el-table__cell) {
  color: var(--lp-muted);
  font-weight: 600;
  white-space: nowrap;
}

.lp-glass-page :deep(.el-table th.el-table__cell .cell) {
  white-space: nowrap;
  word-break: keep-all;
}

.lp-glass-page :deep(.el-pagination.is-background .el-pager li.is-active) {
  background-color: var(--lp-coral);
}

:deep(.el-table .row-profit > td.el-table__cell) {
  background: color-mix(in srgb, var(--okx-rise) 8%, transparent) !important;
}

:deep(.el-table .row-loss > td.el-table__cell) {
  background: color-mix(in srgb, var(--okx-fall) 8%, transparent) !important;
}
</style>

<style lang="less" scoped>
/* 弹窗样式与 atr-compare 订单弹窗一致（复制，不改对照页） */
.okx-book-name-link {
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.rise {
  color: #2EAE96;
  font-weight: 600;
}
.fall {
  color: #dc2626;
  font-weight: 600;
}
.muted {
  color: var(--el-text-color-secondary);
}
.atr-tabs {
  min-height: 0;
}

.atr-tabs :deep(.el-tabs__header) {
  margin-bottom: 10px;
}

.atr-tabs :deep(.el-tabs__content) {
  height: 72vh;
  overflow: hidden;
}

.atr-tabs :deep(.el-tab-pane) {
  height: 100%;
}

.atr-pane {
  height: 72vh;
  box-sizing: border-box;
  overflow: hidden;
}

.atr-overview {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden; /* 不裁切子图：靠固定比例分配高度 */
  gap: 10px;
}

.atr-detail-pane {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.atr-overview-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 0;
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.atr-ov-symbol {
  width: 220px;
}

.atr-overview-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  /* 与上方资产曲线等分剩余高度，上下图可见区域等高 */
  grid-template-rows: minmax(0, 1fr);
  gap: 10px;
  flex: 1 1 0;
  min-height: 0;
  align-content: stretch;
  overflow: hidden;
}

/* 通用卡片：不要 height:100%（否则顶部大图也会撑满父级，把网格裁掉） */
.atr-ov-card {
  border-radius: 10px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 仅网格内小图等高铺满格子 */
.atr-overview-grid > .atr-ov-card {
  height: 100%;
  min-height: 0;
}

.atr-ov-card :deep(.el-card__header) {
  flex-shrink: 0;
  padding: 8px 12px;
  min-height: 36px;
  box-sizing: border-box;
}

.atr-ov-card :deep(.el-card__body) {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0 8px 8px;
  overflow: hidden;
}

.atr-ov-chart {
  flex: 1;
  min-height: 0;
  height: 100%;
  width: 100%;
  overflow: hidden;
}

.atr-detail-pane .atr-dialog-toolbar {
  flex-shrink: 0;
}

.atr-detail-pane .atr-orders-table {
  flex: 1;
  min-height: 0;
}

.atr-detail-pane .atr-pager {
  flex-shrink: 0;
  margin-top: 10px;
}

@media (max-width: 1100px) {
  .atr-overview {
    overflow: auto;
  }
  .atr-ov-equity-card {
    flex: none;
    height: 220px;
  }
  .atr-overview-grid {
    grid-template-columns: 1fr;
    grid-template-rows: none;
    min-height: 0;
    flex: none;
  }
  .atr-overview-grid > .atr-ov-card {
    height: 220px;
  }
}

.atr-dialog-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.atr-filter {
  width: 280px;
}
.atr-inst {
  width: 220px;
}
.atr-side {
  width: 120px;
}
.atr-reason {
  width: 180px;
}
.atr-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.atr-pager {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}

.atr-chart-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 10px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.atr-chart-body {
  height: 72vh;
  min-height: 420px;
  display: flex;
  flex-direction: column;
  overflow: hidden;

  :deep(.kline-panel) {
    flex: 1;
    min-height: 0;
    height: 100%;
  }
}

.atr-chart-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}


.atr-ov-equity-card {
  margin-bottom: 0;
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden;
}
.atr-ov-equity-card :deep(.el-card__body) {
  flex: 1 1 0 !important;
  min-height: 0;
  height: auto;
  max-height: none;
  overflow: hidden;
  padding: 0 8px 8px;
}
.atr-ov-equity-chart {
  min-height: 0 !important;
  height: 100% !important;
  overflow: hidden;
}
.atr-ov-card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}
.atr-ov-card-sub {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}


</style>

<style>
/* lp-glass-dialog inner surfaces only. Panel chrome (frost, blur, edge)
   is owned by glass-theme.less so overflow:hidden + backdrop-filter are
   not applied on the same element (that combination kills the frost). */
.lp-glass-dialog .el-dialog__header,
.lp-glass-dialog .el-dialog__body,
.lp-glass-dialog .el-dialog__footer {
  background: transparent;
}
.lp-glass-dialog .el-dialog__title,
.lp-glass-dialog .lp-scan-dialog__title-main > span:first-child {
  color: #3A2C24;
  font-weight: 650;
}
.lp-glass-dialog .atr-ov-card,
.lp-glass-dialog .lp-scan-kline__card,
.lp-glass-dialog .lp-scan-status,
.lp-glass-dialog .lp-scan-card,
.lp-glass-dialog .lp-scan-close {
  /* Sections are not boxed: they already wrap padded cards.
     A border on .lp-scan-sec with no padding made the dialog feel packed. */
  background: rgba(255, 255, 255, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 16px;
}
</style>
