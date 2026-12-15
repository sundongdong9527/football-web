<template>
  <div class="okx-account-page lp-glass-page" :class="{ 'is-orders': activeTab === 'localOrders', 'is-stats': activeTab === 'stats' }" v-loading="loading || amountRefreshing" element-loading-text="正在刷新…">
    <div class="lp-glass-shell">
      <header class="lp-glass-head lp-glass-head--title-only okx-account-head">
        <div class="okx-account-head__left">
          <div class="lp-glass-head__titles">
            <h1 class="lp-glass-head__title">实盘</h1>
          </div>
          <div class="lp-pill-bar" role="tablist" aria-label="实盘分区">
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
            clearable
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
          <button type="button" class="lp-pill-btn" :disabled="loading" @click="onManualRefresh">
            {{ loading ? '查询中…' : '查询' }}
          </button>
          <button
            type="button"
            class="lp-pill-btn okx-clear-local-btn"
            :disabled="clearingLocal || loading"
            title="清除所有本地监控，并撤销交易所上的挂单中限价；不会平掉已成交持仓"
            @click="clearLocalMonitored"
          >
            {{ clearingLocal ? '清除中…' : '清除本地监控订单' }}
          </button>
        </div>
      </header>

      <div class="okx-account-dash" v-show="activeTab === 'stats'">
      <div class="lp-top-row lp-top-row--with-index">
        <div class="lp-top-row__main">
        <section class="lp-card lp-card--hero lp-card--equity">
          <div class="lp-card-kicker">账面权益</div>
          <button
            type="button"
            class="lp-hero-num"
            :class="equityDayChangeClass"
            :disabled="loading || amountRefreshing"
            title="点击刷新账面金额、持仓和挂单。颜色和涨跌百分比相对今日 0 点账面权益。"
            aria-label="点击刷新账面金额、持仓和挂单"
            @click="onAmountRefresh"
          >
            <span class="lp-hero-num__amt">{{ formatMoney(usdtTotalEq) }}</span>
            <span v-if="equityDayChangePct != null" class="lp-hero-num__pct">{{ formatPnlPct(equityDayChangePct) }}</span>
          </button>
          <div
            class="lp-seg"
            :style="{ '--lp-seg-cols': occupancyTickCols }"
            :title="`持仓占用 ${occupancyUsed}/${liveMaxOpen}（持仓 ${positionSummary.count} · 挂单 ${occupancyPendingCount}）`"
          >
            <div
              v-for="(tick, i) in occupancyTicks"
              :key="tick.row ? (tick.row.id || tick.row.instId || i) : 'off-' + i"
              class="lp-seg__cell"
            >
              <button
                type="button"
                class="lp-seg__tick"
                :class="[
                  {
                    'is-on': tick.kind === 'open',
                    'is-pending': tick.kind === 'pending',
                    'is-clickable': !!tick.row,
                  },
                  tick.kind === 'open' ? pnlClass(tick.row?.upl) : '',
                ]"
                :disabled="!tick.row"
                :title="tick.row ? shortInst(tick.row.instId) : undefined"
                @click="tick.row && openLocalOrderChart(tick.row)"
              >
                <span v-if="tick.row" class="lp-seg__sym">{{ shortInst(tick.row.instId) }}</span>
              </button>
            </div>
          </div>
          <div class="lp-equity-actions">
            <button type="button" class="lp-pill-btn" @click="openScanDialog">
              扫描信息
            </button>
          </div>
        </section>

        <section
          class="lp-card lp-card--index-combined"
          aria-label="大盘指数与24小时成交额前三"
          title="查看大盘趋势"
          @click="openTrendDialog"
        >
          <div class="lp-card-kicker" @click.stop>大盘指数</div>
          <div class="lp-index-num" :class="marketIndexPctClass">{{ marketIndexPctText }}</div>
          <div class="lp-index-topvol-wrap">
            <ul class="lp-index-topvol">
              <li
                v-for="(row, i) in topTurnoverCoins"
                :key="row.instId || row.symbol || i"
                class="lp-index-topvol__row"
              >
                <button
                  v-if="row.instId || row.symbol"
                  type="button"
                  class="lp-index-topvol__name"
                  :title="'查看 ' + row.symbol + ' 曲线'"
                  @click.stop="openTrendCoinChart(row)"
                >{{ row.symbol }}</button>
                <span v-else class="lp-index-topvol__name is-empty">—</span>
                <span class="lp-index-topvol__pct" :class="marketIndexPctClassOf(row.changePct)">{{ formatMarketIndexPct(row.changePct) }}</span>
              </li>
            </ul>
          </div>
        </section>

        <section class="lp-card lp-card--chart">
          <div class="lp-card-kicker">资产总额曲线</div>
          <div class="lp-hero-chart-wrap">
            <div ref="equityChartRef" class="lp-hero-chart"></div>
          </div>
        </section>
        </div>

        <section class="lp-card lp-card--controls">
          <div class="lp-card-kicker">状态与控制</div>
          <div class="lp-ctrl-list">
            <div class="lp-ctrl-row">
              <div class="lp-ctrl-row__text">
                <span class="lp-ctrl-row__label">运行状态</span>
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
              </div>
            </div>
            <div class="lp-ctrl-row">
              <div class="lp-ctrl-row__text">
                <span class="lp-ctrl-row__label">自动启动</span>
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
          <p
            v-if="controlStatusNote"
            class="lp-ctrl-note"
            :class="{ 'lp-ctrl-note--err': controlStatusNoteIsError }"
          >{{ controlStatusNote }}</p>
          <div class="lp-ctrl-actions">
            <button
              v-if="overview.running"
              type="button"
              class="lp-pill-btn lp-pill-btn--danger"
              :disabled="stopping"
              @click="stopLive"
            >
              {{ stopping ? '停止中…' : '一键停止' }}
            </button>
            <button
              v-else
              type="button"
              class="lp-pill-btn lp-pill-btn--danger"
              :disabled="starting"
              @click="startLive"
            >
              {{ starting ? '正在启动…' : '启动实盘' }}
            </button>
          </div>
        </section>
      </div>

      </div>

    </div>

    <div class="lp-glass-shell okx-account-metrics" v-show="activeTab === 'stats'">
      <div class="lp-metric-row">
        <article v-for="m in glassMetrics" :key="m.key" class="lp-card lp-metric">
          <div class="lp-donut" :style="{ background: m.ring }" :class="'is-' + m.tone">
            <div class="lp-donut__hole">{{ m.percentText }}</div>
          </div>
          <div class="lp-metric__body">
            <div class="lp-metric__title">{{ m.title }}</div>
            <div v-if="m.caption" class="lp-metric__caption">{{ m.caption }}</div>
            <div
              v-if="showMetricAmount(m)"
              class="lp-metric__amount"
              :class="m.amountClass"
            >{{ m.amount }}</div>
          </div>
        </article>
      </div>
    </div>

    <div class="lp-glass-shell lp-glass-shell--lower" v-show="activeTab === 'stats'">
          <div class="okx-account-tab-body okx-account-tab-body--stats">
            <div class="okx-account-tab-head">
              <div class="okx-account-tab-head__meta"></div>
              <div class="okx-account-tab-head__stats">
                <span class="stat-chip">样本 {{ localClosedSummary.count }}</span>
                <span class="stat-chip" :class="pnlClass(localClosedSummary.totalPnl)">
                  合计 {{ formatPnl(localClosedSummary.totalPnl) }}
                </span>
              </div>
            </div>
            <div class="okx-stats-grid">
              <section class="lp-card okx-stats-card">
                <div class="lp-card-kicker">每日交易次数</div>
                <div class="okx-stats-chart-wrap">
                  <div
                    ref="dailyCountChartRef"
                    class="okx-stats-chart okx-stats-chart--clickable"
                  ></div>
                </div>
              </section>
              <section class="lp-card okx-stats-card">
                <div class="lp-card-kicker">近30天盈亏</div>
                <div class="okx-stats-chart-wrap">
                  <div ref="pnlRatioChartRef" class="okx-stats-chart"></div>
                </div>
              </section>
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
              </div>
              <div class="okx-account-tab-head__stats">
                <span class="stat-chip">持仓 {{ positionSummary.count }}</span>
                <span class="stat-chip" v-if="exchangePendingCount">挂单中 {{ exchangePendingCount }}</span>
                <span class="stat-chip" v-if="localMonitorCount">本地监控 {{ localMonitorCount }}</span>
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
            <div class="okx-account-table-wrap" ref="localOrdersTableWrapRef">
              <el-table
                :key="'local-orders-' + localOrdersEpoch"
                :data="pagedLocalOrders"
                stripe
                empty-text="暂无实盘订单"
                :max-height="localOrdersTableMaxHeight"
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
                <el-table-column label="状态" width="108">
                  <template #default="{ row }">
                    <el-tag size="small" effect="plain" :type="statusTagType(row)">
                      {{ statusText(row) }}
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
                    <span v-if="row.status === 'OPEN' && isDeferredHardStop(row)">
                      - / {{ row.tp != null ? formatDecimal4(row.tp) : '无' }}
                    </span>
                    <span v-else-if="row.status === 'OPEN' && (row.stop != null || row.tp != null)">
                      {{ formatDecimal4(row.stop) }} / {{ row.tp != null ? formatDecimal4(row.tp) : '无' }}
                    </span>
                    <span v-else class="pnl-cell pnl-cell--muted">—</span>
                  </template>
                </el-table-column>
                <el-table-column label="平仓收益" min-width="118" sortable :sort-method="sortByClosingPnlPct">
                  <template #default="{ row }">
                    <span
                      v-if="rowClosingPnlPct(row) != null"
                      class="pnl-cell"
                      :class="pnlClass(rowClosingPnlPct(row))"
                    >
                      {{ formatPnlPct(rowClosingPnlPct(row)) }}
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
                      :content="row.status === 'PENDING' ? pendingReasonText(row) : (row.closeReason || '—')"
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
                <el-table-column label="操作" width="96" fixed="right">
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
                    <el-button
                      v-else-if="isLocalMonitoredRow(row)"
                      type="danger"
                      link
                      size="small"
                      :loading="isClearingOne(row)"
                      :disabled="isClearingOne(row) || clearingLocal"
                      title="只清除这一条本地监控，不会撤交易所单，也不会平掉已成交持仓"
                      @click.stop="clearOneLocalMonitored(row)"
                    >
                      清除
                    </el-button>
                    <el-button
                      v-else-if="isExchangePendingRow(row) && row.manualExchange !== true"
                      type="danger"
                      link
                      size="small"
                      :loading="isClearingOne(row)"
                      :disabled="isClearingOne(row) || clearingLocal"
                      title="撤销这一条交易所挂单，成功后再清本地；不会平掉已成交持仓"
                      @click.stop="cancelOneExchangePending(row)"
                    >
                      取消
                    </el-button>
                    <el-button
                      v-else-if="row.status === 'CLOSED'"
                      type="danger"
                      link
                      size="small"
                      :loading="isDeletingClosed(row)"
                      :disabled="!row.id || isDeletingClosed(row)"
                      title="只删除这一条已平仓本地记录，不会向交易所下单、撤单或平仓"
                      @click.stop="deleteOneClosedLocal(row)"
                    >
                      删除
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
                  <el-tag size="small" effect="plain" :type="statusTagType(row)">{{ statusText(row) }}</el-tag>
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
        <span>
          限价 {{ formatPx(chartDisplayEntryPrice ?? chartOrder.openPrice) }}
          <template v-if="chartEntryDirty">（未保存，原 {{ formatPx(chartSavedEntryPrice) }}）</template>
        </span>
        <span>信号 {{ formatTime(chartOrder.openTime) }}</span>
        <span v-if="chartOrder.windowEnd">{{ chartOrder.onExchange ? "挂单至" : "本地监控至" }} {{ formatTime(chartOrder.windowEnd) }}</span>
        <span v-if="chartEntryMoving" class="muted">
          正在移动开仓价，按住限价线上下拖动；松手不会改实盘，需点保存
        </span>
        <span v-else class="muted">挂单曲线，图中直线为开仓限价</span>
        <el-button
          v-if="chartEntryMoving"
          size="small"
          plain
          class="lp-btn"
          :disabled="chartEntrySaving"
          @click="cancelChartLineMove"
        >
          取消移动
        </el-button>
        <el-button
          v-if="chartEntryDirty"
          size="small"
          plain
          class="lp-btn"
          :disabled="chartEntrySaving"
          @click="resetChartStopDraft"
        >
          恢复原价
        </el-button>
        <el-button
          v-if="chartEntryDirty"
          size="small"
          type="success"
          class="lp-btn lp-btn--primary"
          :loading="chartEntrySaving"
          @click="saveChartPendingLimit"
        >
          保存开仓价
        </el-button>
      </div>
      <div class="atr-chart-meta" v-else-if="chartOrder">
        <el-tag :type="isLongSide(chartOrder.side) ? 'success' : 'danger'" size="small">
          {{ String(chartOrder.side || 'LONG').toUpperCase() }}
        </el-tag>
        <span>{{ chartOrder.instId }}</span>
        <span v-if="chartOrder.sleeve">袖套 {{ chartOrder.sleeve }}</span>
        <span>开 {{ formatTime(chartOrder.openTime) }}</span>
        <span>平 {{ chartOrder.closeTime ? formatTime(chartOrder.closeTime) : '持仓中' }}</span>
        <span v-if="chartDisplayStopPrice != null">
          止损 {{ formatDecimal4(chartDisplayStopPrice) }}
          <template v-if="chartStopDirty">（未保存，原 {{ formatDecimal4(chartOpenStopPrice) }}）</template>
        </span>
        <span v-if="chartDisplayTpPrice != null">
          止盈 {{ formatDecimal4(chartDisplayTpPrice) }}
          <template v-if="chartTpDirty">
            （未保存<template v-if="chartOpenTpPrice != null">，原 {{ formatDecimal4(chartOpenTpPrice) }}</template>）
          </template>
        </span>
        <span :class="toneClass(rowNetForDetail(chartOrder))">
          {{ chartOrder.status === 'OPEN' ? '未实现' : '盈亏' }} {{ fmtNum(rowNetForDetail(chartOrder), 2) }}
        </span>
        <el-button
          v-if="chartStopMoving || chartTpMoving"
          size="small"
          plain
          class="lp-btn"
          :disabled="chartStopSaving || chartTpSaving"
          @click="cancelChartLineMove"
        >
          取消移动
        </el-button>
        <el-button
          v-if="chartStopDirty"
          size="small"
          plain
          class="lp-btn"
          :disabled="chartStopSaving"
          @click="resetChartStopDraft"
        >
          恢复原价
        </el-button>
        <el-button
          v-if="chartStopDirty"
          size="small"
          type="success"
          class="lp-btn lp-btn--primary"
          :loading="chartStopSaving"
          @click="saveChartOpenStop"
        >
          保存止损
        </el-button>
        <el-button
          v-if="chartTpDirty"
          size="small"
          type="success"
          class="lp-btn lp-btn--primary"
          :loading="chartTpSaving"
          @click="saveChartOpenTp"
        >
          保存止盈
        </el-button>
      </div>
      <div
        class="atr-chart-body"
        v-loading="chartLoading"
        element-loading-text="加载 K 线…"
        element-loading-background="rgba(255, 250, 245, 0.62)"
      >
        <TradeKlinePanel
          v-if="chartVisible && chartDetail"
          class="kline-panel--inner"
          v-model:bar-type="chartBarType"
          show-realtime-tab
          :realtime-inst-id="String(chartInstId || chartOrder?.instId || '')"
          :orders="chartSource === 'order' ? chartTradeOrders : []"
          :selected-order-id="chartSource === 'order' ? chartOrderId : null"
          :hide-open-close-markers="chartSource !== 'order'"
          :guide-price="chartSource === 'pending' ? (chartDisplayEntryPrice ?? chartOrder?.openPrice ?? null) : null"
          guide-price-label="开仓价"
          :stop-price="chartDisplayStopPrice"
          stop-price-label="止损"
          :stop-price-draggable="chartStopDraggable"
          v-model:stop-move-armed="chartStopMoving"
          :take-profit-price="chartDisplayTpPrice"
          take-profit-price-label="止盈"
          :take-profit-editable="chartTpEditable"
          v-model:tp-move-armed="chartTpMoving"
          :stop-drag-side="chartOrder?.side ? String(chartOrder.side) : null"
          :stop-drag-limit-price="chartStopLimitPrice"
          :entry-price="chartSource === 'order' ? (chartOrder?.openPrice ?? null) : null"
          :show-position-zones="chartStopDraggable || chartTpEditable"
          :stop-dirty="chartStopDirty"
          :stop-saving="chartStopSaving"
          :tp-dirty="chartTpDirty"
          :tp-saving="chartTpSaving"
          :entry-price-editable="chartEntryEditable"
          v-model:entry-move-armed="chartEntryMoving"
          :entry-dirty="chartEntryDirty"
          :entry-saving="chartEntrySaving"
          @stop-price-preview="onChartStopPreview"
          @take-profit-preview="onChartTpPreview"
          @entry-price-preview="onChartEntryPreview"
          @save-stop="saveChartOpenStop"
          @save-take-profit="saveChartOpenTp"
          @save-entry="saveChartPendingLimit"
          :close-position-enabled="chartCloseEnabled"
          @close-position="onChartClosePosition"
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

    <MarketTrendDialog
      v-model="trendVisible"
      :data="trendData"
      :loading="trendLoading"
      :error="trendError"
      @refresh="loadMarketTrend"
      @open-curve="openTrendCoinChart"
    />

    <ScanInfoDialog
      @open-curve="openScanCoinChart"
      v-model="scanVisible"
      :data="scanData"
      :loading="scanLoading"
      :anim-ready="scanOpenLoaded"
      :error="scanError"
      :allow-universe-edit="true"
      @refresh="loadScanLog"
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
import MarketTrendDialog from '../components/MarketTrendDialog.vue';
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
  maxOpen?: number;
  openSleeves?: number;
  ncFills?: number;
  y15Fills?: number;
  y15Abandon?: number;
  lastEvent?: string | null;
  lastError?: string | null;
  walletName?: string;
  orderType?: string;
  runId?: string;
  startedAtMs?: number | null;
  officialBacktest?: string | null;
  forceLive?: boolean;
  autoStart?: boolean;
  breakerTripped?: boolean;
  breakerDay?: string | null;
  breakerDayPnl?: number | string | null;
  breakerReason?: string | null;
  dailyLossLimit?: number | string | null;
  sameCoinMarginCap?: number | string | null;
  sameCoinSharedCapEnabled?: boolean | null;
  sleeveMarginCap?: number | string | null;
  livePosMode?: string | null;
  liveUsdtEq?: number | string | null;
  liveResiduals?: Record<string, unknown>[];
  rules?: string | null;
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
  leverage?: number | string | null;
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
  hardStopDeferred?: boolean;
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
  onExchange?: boolean;
  manualExchange?: boolean;
  localHoldReason?: string | null;
  leverage?: unknown;
  clOrdId?: unknown;
  signalMs?: number | null;
};

const LOCAL_ORDER_TYPE = 'PAPER_NCY15_SHARE100_LOCAL';
const LIVE_ORDER_TYPE = 'LIVE_NCY15_SHARE100';

const loading = ref(false);
const amountRefreshing = ref(false);
const activeTab = ref<'localOrders' | 'stats'>('stats');
const closedOrders = ref<ClosedOrderItem[]>([]);
const filterInstId = ref('');
const router = useRouter();
const localPage = reactive({ current: 1, size: 20 });
const localOrdersEpoch = ref(0);

const equityChartRef = ref<HTMLElement | null>(null);
const dailyCountChartRef = ref<HTMLElement | null>(null);
const pnlRatioChartRef = ref<HTMLElement | null>(null);

let equityChart: ECharts | null = null;
let equityChartRo: ResizeObserver | null = null;

function bindEquityChartResize() {
  if (!equityChartRef.value || equityChartRo) return;
  equityChartRo = new ResizeObserver(() => resizeLiveChartsSafe());
  equityChartRo.observe(equityChartRef.value);
}
let dailyCountChart: ECharts | null = null;
let pnlRatioChart: ECharts | null = null;

/** 实盘日期默认空：不按月份筛选已平仓。清空时也不回退到本月。 */
const closedDateRange = ref<[string, string] | null>(null);

const starting = ref(false);
const stopping = ref(false);
const autoStartSaving = ref(false);
const clearingLocal = ref(false);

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

/** 平仓收益率，已是百分数。例如 +12.34% / -3.21%。 */
function formatPnlPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
}

function formatFee2(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const t = money2(v);
  return `${t >= 0 ? '+' : ''}${t.toFixed(2)}`;
}

function isDeferredHardStop(row: {
  stop?: unknown;
  openPrice?: unknown;
  side?: unknown;
  hardStopDeferred?: unknown;
} | null | undefined): boolean {
  if (!row) return false;
  if (row.hardStopDeferred === true) return true;
  const stop = parseOptionalNum(row.stop);
  const entry = parseOptionalNum(row.openPrice);
  if (stop == null || entry == null || !(entry > 0) || !Number.isFinite(stop)) return false;
  // 与后端 isNoAtrSentinelStop 一致：空单哨兵=入场×100，多单哨兵=入场×1e-12。
  return isLongSide(row.side) ? stop <= entry * 1e-8 : stop >= entry * 10;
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

function configuredLimit(v: unknown, fallback: number): number {
  const n = parseOptionalNum(v);
  return n != null && n > 0 ? n : fallback;
}
const liveDailyLossLimit = computed(() => configuredLimit(overview.dailyLossLimit, 40));
const liveSleeveMarginCap = computed(() => configuredLimit(overview.sleeveMarginCap, 20));
/** 持仓格按当前策略最大持仓来画，和日期筛选无关；临时缩仓不把空格藏掉。 */
const liveMaxOpen = computed(() => {
  const n = configuredLimit(overview.maxOpen, 12);
  return n >= 2 && n <= 24 ? n : 12;
});

const capitalBookLabel = computed(() => {
  const label = String(overview.strategyLabel ?? '').trim() || '滚动选币 Y15 多空 · Y规则';
  return `${formatMoney(initialCapital.value)}U 书 · ${label} · 硬顶${liveMaxOpen.value}仓`;
});

/** 本地 100U 书盯市权益（现金+保证金+未实现），给余额曲线 / 快照 / 现金占比用，不覆盖下单资金。 */
const bookEquityMtm = computed(() => {
  const mtm = parseOptionalNum(overview.equityMtm ?? overview.usdtEq ?? overview.totalEq);
  if (mtm != null) return mtm;
  const eq = parseOptionalNum(overview.equity);
  return eq != null ? eq : initialCapital.value;
});

/** 实盘英雄数字：优先展示交易所 USDT 权益（liveUsdtEq / totalEq），没有同步值时退回本地书。 */
const usdtTotalEq = computed(() => {
  const live = parseOptionalNum(overview.liveUsdtEq);
  if (live != null) return live;
  return bookEquityMtm.value;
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

const maxOpenPositions = computed(() => liveMaxOpen.value);

function isLiveBookOrder(row: { type?: unknown }): boolean {
  const type = String(row.type ?? '').trim().toUpperCase();
  return !type || type === LIVE_ORDER_TYPE;
}

function openTimeMs(row: { openTime?: unknown }): number {
  const t = dayjs(String(row.openTime ?? ''));
  return t.isValid() ? t.valueOf() : 0;
}

/** 开仓（挂单为信号/开仓时间）未满 12 小时的本地订单，弹窗默认看 5 分钟曲线；超过 12 小时或没有有效时间则用 4h。 */
function defaultLocalOrderChartBar(
  row: { openTime?: unknown },
): '1d' | '4h' | '1h' | '15m' | '5m' {
  const ms = openTimeMs(row);
  if (ms > 0 && Date.now() - ms <= 12 * 60 * 60 * 1000) return '5m';
  return '4h';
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
        leverage: (item as any).leverage,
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
    .filter((r) => r.status === 'CLOSED' && isLiveBookOrder(r) && !isAbsorbedMergeClose(r));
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
    type: LIVE_ORDER_TYPE,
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
    hardStopDeferred: row.hardStopDeferred === true,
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
    exchangeOrdId: row.exchOrdId,
    clOrdId: row.clOrdId,
    signalMs: parseOptionalNum(row.signalMs),
    onExchange: row.onExchange === true || String(row.exchOrdId ?? '').trim() !== '',
    manualExchange: row.manualExchange === true,
    localHoldReason: (() => {
      const hold = row.localHoldReason != null && String(row.localHoldReason).trim() !== ''
        ? String(row.localHoldReason).trim()
        : '';
      const note = row.note != null && String(row.note).trim() !== '' ? String(row.note).trim() : '';
      if (row.manualExchange === true) return note || hold || '交易所手动挂单';
      return hold || null;
    })(),
    size: row.size ?? row.liveContracts,
    notional: row.notional,
    margin: row.margin,
    leverage: row.leverage ?? 2,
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

function statusRankOf(row: LocalOrderRow): number {
  if (row.status === 'OPEN') return 0;
  if (row.status === 'PENDING' && isOnExchangePending(row)) return 1;
  if (row.status === 'PENDING') return 2;
  return 3;
}

function directionRank(row: LocalOrderRow): number {
  return isLongSide(row.side) ? 0 : 1;
}

function sortLocalOrderRows(a: LocalOrderRow, b: LocalOrderRow): number {
  const byStatus = statusRankOf(a) - statusRankOf(b);
  if (byStatus) return byStatus;
  if (a.status === 'CLOSED' && b.status === 'CLOSED') {
    return closeTimeMs(b) - closeTimeMs(a) || openTimeMs(b) - openTimeMs(a);
  }
  return directionRank(a) - directionRank(b) || openTimeMs(b) - openTimeMs(a);
}

/** 持仓中 → 挂单中 → 本地监控 → 已平仓；已平仓按平仓时间倒序，其余同组内先做多后做空、再按开仓时间倒序 */
const sortedLocalOrders = computed<LocalOrderRow[]>(() => {
  const want = String(filterInstId.value ?? '').trim();
  const live = [...openLocalRows.value, ...pendingLocalRows.value].filter(
    (r) => !want || String(r.instId ?? '').trim() === want,
  );
  const list = [...live, ...localClosedRows.value];
  list.sort(sortLocalOrderRows);
  return list;
});

const exchangePendingCount = computed(() => pendingLocalRows.value.filter((r) => r.onExchange).length);
const localMonitorCount = computed(() => pendingLocalRows.value.filter((r) => !r.onExchange).length);

/** 仅「挂单中」(已在交易所) 占用的保证金；本地监控不锁资金。优先用 pending.margin，否则按袖套保证金帽。 */
const exchangePendingReservedMargin = computed(() => {
  let sum = 0;
  for (const row of pendingLocalRows.value) {
    if (!row.onExchange) continue;
    const m = displayMargin(row);
    const reserved = m != null && m > 0 ? m : liveSleeveMarginCap.value;
    if (reserved > 0) sum += reserved;
  }
  return sum;
});

/** 现金占比用：账本现金减去挂单中占用保证金。不改 runner 账本 cash。 */
const availableCashAfterPending = computed(() => {
  const cash = parseOptionalNum(overview.cash);
  if (cash == null) return null;
  return Math.max(0, cash - exchangePendingReservedMargin.value);
});

/** 本地订单表高度跟着下方剩余区域走，超出部分在表内滚动，避免把整页撑出滚动条。 */
const localOrdersTableWrapRef = ref<HTMLElement | null>(null);
const localOrdersTableMaxHeight = ref(520);
let localOrdersTableRo: ResizeObserver | null = null;

function bindLocalOrdersTableHeight() {
  localOrdersTableRo?.disconnect();
  localOrdersTableRo = null;
  const el = localOrdersTableWrapRef.value;
  if (!el) return;
  const apply = () => {
    const h = Math.floor(el.clientHeight);
    if (h > 80) localOrdersTableMaxHeight.value = h;
  };
  localOrdersTableRo = new ResizeObserver(apply);
  localOrdersTableRo.observe(el);
  apply();
}

const pagedLocalOrders = computed(() => {
  const start = (localPage.current - 1) * localPage.size;
  return sortedLocalOrders.value.slice(start, start + localPage.size);
});

function isOnExchangePending(row: { status?: unknown; onExchange?: unknown; exchangeOrdId?: unknown } | unknown): boolean {
  const r = (row ?? {}) as { status?: unknown; onExchange?: unknown; exchangeOrdId?: unknown };
  if (r.onExchange === true) return true;
  if (r.onExchange === false) return false;
  return String(r.exchangeOrdId ?? '').trim() !== '';
}

function nearExpectedLimit(row: LocalOrderRow): boolean {
  const last = parseOptionalNum(row.markPx);
  const limit = parseOptionalNum(row.openPrice);
  if (last == null || last <= 0 || limit == null || limit <= 0) return false;
  return Math.abs(last - limit) / limit <= 0.05;
}

function pendingReasonText(row: LocalOrderRow): string {
  if (row.manualExchange === true) {
    return String(row.localHoldReason || '交易所手动挂单').trim() || '交易所手动挂单';
  }
  const until = formatTime(row.windowEnd);
  if (isOnExchangePending(row)) return `挂单至 ${until}`;
  const hold = String(row.localHoldReason ?? '').trim();
  const prefix = hold || (nearExpectedLimit(row) ? '已接近限价，未挂出，继续本地监控' : '');
  const mon = `本地监控至 ${until}`;
  return prefix ? `${prefix} · ${mon}` : mon;
}

function statusText(rowOrStatus: unknown): string {
  if (rowOrStatus != null && typeof rowOrStatus === 'object') {
    const row = rowOrStatus as { status?: unknown; onExchange?: unknown; exchangeOrdId?: unknown; manualExchange?: unknown };
    const v = String(row.status ?? '').toUpperCase();
    if (v === 'OPEN') return '持仓中';
    if (v === 'PENDING') {
      if ((row as { manualExchange?: unknown }).manualExchange === true) return '挂单中·手动';
      return isOnExchangePending(row) ? '挂单中' : '本地监控';
    }
    return '已平仓';
  }
  const v = String(rowOrStatus ?? '').toUpperCase();
  if (v === 'OPEN') return '持仓中';
  if (v === 'PENDING') return '挂单中';
  return '已平仓';
}

function statusTagType(rowOrStatus: unknown): 'success' | 'warning' | 'info' {
  if (rowOrStatus != null && typeof rowOrStatus === 'object') {
    const row = rowOrStatus as { status?: unknown; onExchange?: unknown; exchangeOrdId?: unknown };
    const v = String(row.status ?? '').toUpperCase();
    if (v === 'OPEN') return 'success';
    if (v === 'PENDING') return isOnExchangePending(row) ? 'warning' : 'info';
    return 'info';
  }
  const v = String(rowOrStatus ?? '').toUpperCase();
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

function countsTowardLiveMaxOpen(row: LocalOrderRow): boolean {
  const sleeve = String(row.sleeve ?? '').trim().toUpperCase();
  if (sleeve === 'NC') return true;
  return isOnExchangePending(row);
}

const occupancyPendingCount = computed(() =>
  pendingLocalRows.value.filter((r) => countsTowardLiveMaxOpen(r)).length,
);

const occupancyUsed = computed(() => positionSummary.value.count + occupancyPendingCount.value);

type OccupancyTick = {
  kind: 'open' | 'pending' | 'off';
  row?: LocalOrderRow;
};

const occupancyTicks = computed((): OccupancyTick[] => {
  const max = Math.max(1, liveMaxOpen.value);
  const opens = openLocalRows.value.slice(0, max);
  const pending = pendingLocalRows.value
    .filter((r) => countsTowardLiveMaxOpen(r))
    .slice(0, Math.max(0, max - opens.length));
  const ticks: OccupancyTick[] = [
    ...opens.map((row) => ({ kind: 'open' as const, row })),
    ...pending.map((row) => ({ kind: 'pending' as const, row })),
  ];
  while (ticks.length < max) ticks.push({ kind: 'off' });
  return ticks;
});

const occupancyTickCols = computed(() => 4);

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
  const cash = availableCashAfterPending.value;
  const eq = parseOptionalNum(bookEquityMtm.value);
  const cashPct = cash != null && eq != null && eq !== 0 ? (cash / eq) * 100 : null;
  const fmtPct = (v: number | null) => (v == null ? '—' : `${Math.round(v)}%`);
  return [
    {
      key: 'win',
      title: '胜率',
      caption: `样本 ${stats.total}`,
      amount: '',
      percentText: fmtPct(winPct),
      ring: donutRing(winPct, '#2EAE96', track),
      tone: 'teal',
    },
    {
      key: 'long',
      title: '多单胜率',
      caption: `多单 ${side.longTotal}`,
      amount: '',
      percentText: fmtPct(longPct),
      ring: donutRing(longPct, '#3FBFAB', track),
      tone: 'teal',
    },
    {
      key: 'short',
      title: '空单胜率',
      caption: `空单 ${side.shortTotal}`,
      amount: '',
      percentText: fmtPct(shortPct),
      ring: donutRing(shortPct, '#1F7A6C', track),
      tone: 'teal',
    },
    {
      key: 'cash',
      title: '现金占比',
      caption: '',
      amount: formatMoney(cash),
      percentText: fmtPct(cashPct),
      ring: donutRing(cashPct, '#5BB8A8', track),
      tone: 'warm',
    },
  ];
});

function hasChineseText(s: string): boolean {
  return /[\u4e00-\u9fff]/.test(s);
}

/** 只展示中文状态说明；扫描心跳等英文 lastEvent / lastError 不进「状态与控制」。 */
const controlStatusNote = computed(() => {
  const err = String(overview.lastError || '').trim();
  if (err && hasChineseText(err)) return err;
  if (overview.breakerTripped) {
    const reason = String(overview.breakerReason || '').trim();
    return '日亏损熔断已触发' + (reason ? '：' + reason : '');
  }
  const ev = String(overview.lastEvent || '').trim();
  if (ev && ev !== 'ok' && hasChineseText(ev)) return ev;
  return '';
});

const controlStatusNoteIsError = computed(() => {
  const err = String(overview.lastError || '').trim();
  if (err && hasChineseText(err)) return true;
  return !!overview.breakerTripped;
});

/** 圈里已有百分比时，不再在下方重复渲染 0.0% 这类百分比；现金等非百分比数值保留。 */
function showMetricAmount(m: { amount?: string; percentText?: string }): boolean {
  const a = String(m.amount || '').trim();
  if (!a || a === '—') return false;
  const looksPct = /%\s*$/.test(a) || /^-?\d+(\.\d+)?%$/.test(a);
  const holeHasPct = /%/.test(String(m.percentText || '')) || String(m.percentText || '').trim() === '—';
  if (looksPct && holeHasPct) return false;
  return true;
}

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
  suppressLiveChartWatch = true;
  try {
    await loadOverview({ refresh: false });
  } catch (e: any) {
    ElMessage.warning(e?.message || '订单加载失败');
  } finally {
    await nextTick();
    suppressLiveChartWatch = false;
    scheduleLiveCharts({ hero: true, stats: true });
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

function sortByClosingPnlPct(a: LocalOrderRow, b: LocalOrderRow) {
  return (rowClosingPnlPct(a) ?? 0) - (rowClosingPnlPct(b) ?? 0);
}

function rowFeeTotal(row: LocalOrderRow): number {
  return (row.feeOpen ?? 0) + (row.feeClose ?? 0);
}

function rowClosingPnl(row: LocalOrderRow): number | null {
  if (row.closePnl != null) return row.closePnl;
  if (row.displayPnl == null) return null;
  return money2(row.displayPnl + rowFeeTotal(row) + (row.fundingFee ?? 0));
}

/**
 * 平仓收益率（百分数）= 平仓收益(closePnl 毛利，缺省时回退原公式) / 该笔开仓保证金。
 * 保证金优先用行内 margin，否则名义 / 杠杆（默认 2x）。挂单/未平仓没有平仓收益时返回 null。
 */
function rowClosingPnlPct(row: LocalOrderRow): number | null {
  const pnl = rowClosingPnl(row);
  const margin = displayMargin(row);
  if (pnl == null || margin == null || !(margin > 0)) return null;
  return (pnl / margin) * 100;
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
      `确认按市价平掉实盘持仓 ${row.instId || ''} ${sideText}${sleeveText}？此操作会在交易所下市价平仓单。`,
      '手动平仓',
      { type: 'warning', confirmButtonText: '确认平仓', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  closingIds.value = { ...closingIds.value, [orderId]: true };
  try {
    const res = (await post({
      url: '/okx/okxShare100LiveManualClose',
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

function onChartClosePosition() {
  const row = chartOrder.value;
  if (!row) return;
  void manualCloseOpen(row);
}

async function loadOverview(opts?: { refresh?: boolean; includeClosed?: boolean; apply?: 'all' | 'amount' }) {
  const includeClosed = opts?.includeClosed !== false;
  const range = closedDateRange.value;
  const startTime = Array.isArray(range) && range[0] ? range[0] : '';
  const endTime = Array.isArray(range) && range[1] ? range[1] : '';
  const res = await post<{ data: AccountOverview }>({
    url: '/okx/okxShare100LiveOverview',
    data: { startTime, endTime, refresh: !!opts?.refresh, includeClosed },
    timeout: opts?.refresh ? 25_000 : 15_000,
  });
  const data = (res as any)?.data ?? {};
  const opens = Array.isArray(data.opens) ? data.opens : [];
  const pending = Array.isArray(data.pending) ? data.pending : [];
  if (opts?.apply === 'amount') {
    Object.assign(overview, {
      liveUsdtEq: data.liveUsdtEq,
      cash: data.cash,
      equity: data.equity,
      equityMtm: data.equityMtm,
      totalEq: data.totalEq,
      usdtEq: data.usdtEq,
      opens: [...opens],
      pending: [...pending],
      klines: data.klines ?? overview.klines ?? { symbols: [] },
    });
    if (data.ok === false && data.msg) {
      ElMessage.warning(String(data.msg));
    }
    return;
  }
  const { localClosedOrders: _ignoredClosed, ...rest } = data;
  const localClosed = includeClosed
    ? (Array.isArray(data.localClosedOrders) ? data.localClosedOrders : [])
    : (Array.isArray(overview.localClosedOrders) ? overview.localClosedOrders : closedOrders.value);
  Object.assign(overview, {
    ...rest,
    opens: [...opens],
    pending: [...pending],
    localClosedOrders: [...localClosed],
    klines: data.klines ?? { symbols: [] },
  });
  if (includeClosed) {
    closedOrders.value = [...localClosed];
    localOrdersEpoch.value += 1;
  }
  if (data.ok === false && data.msg) {
    ElMessage.warning(String(data.msg));
  }
}





async function toggleAutoStart() {
  if (autoStartSaving.value) return;
  const next = !overview.autoStart;
  if (next) {
    try {
      await ElMessageBox.confirm(
        '打开后，football-server 下次启动会自动拉起本实盘通道。现在不会立刻启动或下单。确认打开自动启动？',
        '打开实盘自动启动',
        { type: 'warning', confirmButtonText: '打开', cancelButtonText: '取消', confirmButtonClass: 'el-button--danger' },
      );
    } catch {
      return;
    }
  }
  autoStartSaving.value = true;
  try {
    const res = await post<{ data?: { autoStart?: boolean }; result?: boolean; msg?: string }>({
      url: '/okx/okxShare100LiveAutoStart',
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

async function startLive() {
  try {
    await ElMessageBox.confirm(
      '确认启动实盘交易？',
      '启动实盘',
      { type: 'warning', confirmButtonText: '启动', cancelButtonText: '取消', confirmButtonClass: 'el-button--danger' },
    );
  } catch {
    return;
  }
  starting.value = true;
  try {
    const res = await post<{ data?: any; result?: boolean; msg?: string }>({
      url: "/okx/okxShare100LiveStart",
      data: {},
      timeout: 15_000,
      skipErrorNotify: true,
    });
    const data = (res as any)?.data ?? res;
    const already = data?.reason === "already-running" || data?.reason === "starting";
    if (data?.running === true || data?.started === true || already) {
      overview.running = true;
      ElMessage.success("实盘已启动");
    } else if ((res as any)?.result === false || data?.started === false) {
      ElMessage.error(String(data?.error || data?.reason || (res as any)?.msg || "启动失败"));
    } else {
      ElMessage.error(String(data?.error || data?.reason || (res as any)?.msg || "启动失败"));
    }
  } catch (e: any) {
    ElMessage.error(e?.message || "启动实盘失败");
  } finally {
    starting.value = false;
  }
}

function isLocalMonitoredRow(row: LocalOrderRow): boolean {
  return statusText(row) === '本地监控';
}

function isExchangePendingRow(row: LocalOrderRow): boolean {
  const t = statusText(row);
  return t === '挂单中' || t === '挂单中·手动';
}

function localMonitoredKey(row: LocalOrderRow): string {
  const inst = String(row.instId ?? '').trim();
  const sleeve = String(row.sleeve ?? '').trim();
  const signal = row.signalMs != null ? String(row.signalMs) : String(row.openTime ?? '');
  const exch = String(row.exchangeOrdId ?? '').trim();
  const cl = String(row.clOrdId ?? '').trim();
  return [inst, sleeve, signal, exch, cl].join('|');
}

function pendingSignalMsOf(row: LocalOrderRow): number | null {
  if (row.signalMs != null && Number.isFinite(row.signalMs)) return row.signalMs;
  const raw = row.openTime;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const t = Date.parse(String(raw ?? ''));
  return Number.isFinite(t) ? t : null;
}

const clearingLocalOneKey = ref('');

function isClearingOne(row: LocalOrderRow): boolean {
  const key = localMonitoredKey(row);
  return !!key && clearingLocalOneKey.value === key;
}

async function clearLocalMonitored() {
  if (clearingLocal.value) return;
  clearingLocal.value = true;
  try {
    const res = await post<{ data?: any; result?: boolean; msg?: string }>({
      url: '/okx/okxShare100LiveClearLocalMonitored',
      data: { confirm: true },
      skipErrorNotify: true,
    });
    const data = (res as any)?.data ?? res;
    if ((res as any)?.result === false) {
      ElMessage.error(String((res as any)?.msg || data?.message || '清除失败'));
      return;
    }
    const pendings = Number(data?.clearedPendings ?? 0);
    const cancelled = Number(data?.cancelledExchangePendings ?? 0);
    const localOnly = Number(data?.clearedLocalPendings ?? 0);
    const note = `已清除本地监控 ${localOnly} 笔，已撤销挂单中 ${cancelled} 笔`;
    if (data?.partial) {
      ElMessage.warning(String(note));
    } else {
      ElMessage.success(String(note));
    }
    await refreshAll({ refresh: false, blockPage: false, includeClosed: false });
  } catch (e: any) {
    ElMessage.error(e?.message || '清除本地监控订单失败');
  } finally {
    clearingLocal.value = false;
  }
}

async function postClearOrCancelOne(row: LocalOrderRow, inst: string) {
  const res = await post<{ data?: any; result?: boolean; msg?: string }>({
    url: '/okx/okxShare100LiveClearOneLocalMonitored',
    data: {
      confirm: true,
      instId: inst,
      sleeve: String(row.sleeve ?? '').trim() || undefined,
      signalMs: pendingSignalMsOf(row),
      exchOrdId: String(row.exchangeOrdId ?? '').trim() || undefined,
      clOrdId: String(row.clOrdId ?? '').trim() || undefined,
    },
    skipErrorNotify: true,
  });
  const data = (res as any)?.data ?? res;
  if ((res as any)?.result === false) {
    throw new Error(String((res as any)?.msg || data?.message || '操作失败'));
  }
  return data;
}

async function clearOneLocalMonitored(row: LocalOrderRow) {
  if (!isLocalMonitoredRow(row) || clearingLocal.value) return;
  const key = localMonitoredKey(row);
  if (!key || clearingLocalOneKey.value) return;
  const inst = String(row.instId ?? '').trim();
  if (!inst) {
    ElMessage.error('缺少合约，无法清除这一条本地监控');
    return;
  }
  clearingLocalOneKey.value = key;
  try {
    await postClearOrCancelOne(row, inst);
    removePendingRowLocally(row);
    ElMessage.success(`已清除 ${inst} 这一条本地监控`);
    await refreshAll({ refresh: false, blockPage: false, includeClosed: false });
  } catch (e: any) {
    ElMessage.error(e?.message || '清除这一条本地监控失败');
  } finally {
    clearingLocalOneKey.value = '';
  }
}

async function cancelOneExchangePending(row: LocalOrderRow) {
  if (!isExchangePendingRow(row) || clearingLocal.value) return;
  const key = localMonitoredKey(row);
  if (!key || clearingLocalOneKey.value) return;
  const inst = String(row.instId ?? '').trim();
  if (!inst) {
    ElMessage.error('缺少合约，无法取消这一条挂单');
    return;
  }
  try {
    await ElMessageBox.confirm(
      '确认撤销这一条挂单？不会平掉已成交持仓。',
      '撤销挂单',
      {
        type: 'warning',
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger',
      },
    );
  } catch {
    return;
  }
  clearingLocalOneKey.value = key;
  try {
    await postClearOrCancelOne(row, inst);
    removePendingRowLocally(row);
    ElMessage.success(`已撤销 ${inst} 这一条挂单`);
    await refreshAll({ refresh: false, blockPage: false, includeClosed: false });
  } catch (e: any) {
    ElMessage.error(e?.message || '撤销这一条挂单失败');
  } finally {
    clearingLocalOneKey.value = '';
  }
}

const deletingClosedIds = ref<Record<string, boolean>>({});

function isDeletingClosed(row: LocalOrderRow): boolean {
  return !!(row.id && deletingClosedIds.value[row.id]);
}

function removeClosedRowLocally(orderId: string) {
  closedOrders.value = closedOrders.value.filter((r) => String((r as any).idStr ?? (r as any).id ?? '').trim() !== orderId);
  if (Array.isArray(overview.localClosedOrders)) {
    overview.localClosedOrders = overview.localClosedOrders.filter(
      (r: any) => String(r?.idStr ?? r?.id ?? '').trim() !== orderId,
    );
  }
  bookClosedAll.value = bookClosedAll.value.filter((r) => String(r.id ?? '').trim() !== orderId);
}

/** 删除一条「已平仓」本地记录：只改本地库记录，不向交易所下单、撤单、撤止盈止损或平仓。二次确认一次。 */
async function deleteOneClosedLocal(row: LocalOrderRow) {
  const orderId = String(row.id ?? '').trim();
  if (row.status !== 'CLOSED' || !orderId) {
    ElMessage.warning('只能删除已平仓的本地记录');
    return;
  }
  if (deletingClosedIds.value[orderId]) return;
  const sideText = isLongSide(row.side) ? '做多' : '做空';
  const sleeveText = row.sleeve ? ' ' + row.sleeve : '';
  try {
    await ElMessageBox.confirm(
      '确认删除 ' + (row.instId || '') + ' ' + sideText + sleeveText + ' 这一条已平仓本地记录？只从本地订单列表去掉，不会向交易所下单、撤单或平仓。',
      '删除本地记录',
      {
        type: 'warning',
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger',
      },
    );
  } catch {
    return;
  }
  deletingClosedIds.value = { ...deletingClosedIds.value, [orderId]: true };
  try {
    const res = (await post({
      url: '/okx/okxShare100LiveDeleteClosedOrder',
      data: { confirm: true, orderId },
      skipErrorNotify: true,
    } as any)) as { result?: boolean; message?: string; msg?: string; data?: any };
    const data = (res as any)?.data ?? res;
    if (res?.result === false || data?.ok === false) {
      ElMessage.error(String(res?.msg || res?.message || data?.message || '删除失败'));
      return;
    }
    removeClosedRowLocally(orderId);
    ElMessage.success('已删除 ' + (row.instId || '') + ' 这一条已平仓本地记录');
    await refreshAll({ refresh: false, blockPage: false, includeClosed: true });
  } catch (e: any) {
    ElMessage.error(e?.message || '删除这一条已平仓本地记录失败');
  } finally {
    const next = { ...deletingClosedIds.value };
    delete next[orderId];
    deletingClosedIds.value = next;
  }
}

async function stopLive() {
  try {
    await ElMessageBox.confirm(
      '确认停止实盘交易？已挂限价单和保护止损会撤销，持仓不会被平掉。',
      '停止实盘',
      { type: 'warning', confirmButtonText: '停止', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  stopping.value = true;
  try {
    await post({ url: '/okx/okxShare100LiveStop', data: {} });
    overview.running = false;
    ElMessage.success('实盘已停止');
    await refreshAll({ blockPage: false, includeClosed: true });
  } catch (e: any) {
    ElMessage.error(e?.message || '停止实盘失败');
  } finally {
    stopping.value = false;
  }
}

const pageReady = ref(false);

/** 查询按钮：请求进行中整页「正在刷新…」，数据一到立刻拿掉遮罩，再播主页三块图入场动画。只读当前账本，不去交易所同步订单。 */
function onManualRefresh() {
  void refreshAll({ refresh: false, blockPage: true, includeClosed: true, replayCharts: true });
}

/** 点击金额：只刷新账面金额、持仓和挂单，区域遮罩；不拉曲线、已平仓和大盘。 */
function onAmountRefresh() {
  void refreshAmount();
}

async function refreshAmount() {
  if (amountRefreshing.value) return;
  amountRefreshing.value = true;
  suppressLiveChartWatch = true;
  try {
    await loadOverview({ refresh: false, includeClosed: false, apply: 'amount' });
    pageReady.value = true;
  } catch (e: any) {
    ElMessage.error(e?.message || '实盘查询失败');
  } finally {
    await nextTick();
    suppressLiveChartWatch = false;
    amountRefreshing.value = false;
  }
}


function removePendingRowLocally(row: LocalOrderRow) {
  const key = localMonitoredKey(row);
  const list = Array.isArray(overview.pending) ? overview.pending : [];
  overview.pending = list.filter((p) => localMonitoredKey(p as LocalOrderRow) !== key);
}

async function refreshAll(opts?: {
  refresh?: boolean;
  blockPage?: boolean;
  includeClosed?: boolean;
  includeMarketTrend?: boolean;
  replayCharts?: boolean;
}) {
  const blockPage = opts?.blockPage === true;
  const includeMarketTrend = opts?.includeMarketTrend !== false;
  const includeClosed = opts?.includeClosed !== false;
  const replayCharts = opts?.replayCharts === true;
  if (blockPage) loading.value = true;
  suppressLiveChartWatch = true;
  try {
    try {
      await loadOverview({ refresh: !!opts?.refresh, includeClosed: opts?.includeClosed });
      pageReady.value = true;
    } catch (e: any) {
      ElMessage.error(e?.message || '实盘查询失败');
    }
    const extras: Promise<unknown>[] = [loadEquitySnaps()];
    if (includeMarketTrend) extras.push(loadMarketTrend());
    await Promise.all(extras);
  } finally {
    // 请求一返回就摘掉整页遮罩，不等入场动画、不对账、不垫时。
    if (blockPage) loading.value = false;
    await nextTick();
    suppressLiveChartWatch = false;
  }
  if (replayCharts) {
    heroChartHasOption = false;
    statsChartsHaveOption = false;
  }
  scheduleLiveCharts({ hero: true, stats: true });
}

function closeTimeMs(row: LocalOrderRow): number {
  const t = dayjs(String(row.closeTime ?? ''));
  return t.isValid() ? t.valueOf() : 0;
}

/** 资产总额曲线：交易所 USDT 权益，最多显示最近 7 天。横轴按 15 分钟均匀排布，只在有记录的桶上取值，空档用连线连接，避免面积图把稀疏点画成竖条。 */
const EQUITY_CURVE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const EQUITY_CURVE_BUCKET_MS = 15 * 60 * 1000;
function snapTotalEq(p: { liveUsdtEq?: number | null; usdtEq?: number | null; totalEq?: number | null }): number | null {
  return parseOptionalNum(p.liveUsdtEq ?? p.usdtEq ?? p.totalEq);
}

function buildTotalAssetCurve() {
  const now = Date.now();
  const sinceMs = now - EQUITY_CURVE_WINDOW_MS;
  const pts = [...equitySnaps.value]
    .filter((p) => Number(p.t) > 0 && snapTotalEq(p) != null && Number(p.t) >= sinceMs)
    .sort((a, b) => a.t - b.t);
  const nowEq = parseOptionalNum(usdtTotalEq.value);
  if (nowEq != null) pts.push({ t: now, liveUsdtEq: nowEq });
  if (!pts.length) {
    return {
      labels: [dayjs(now).format('MM-DD HH:mm')],
      values: [Number((parseOptionalNum(usdtTotalEq.value) ?? initialCapital.value).toFixed(2))],
      times: [now],
      hasEq: true,
    };
  }
  const byBucket = new Map<number, number>();
  for (const p of pts) {
    const bucket = Math.floor(Number(p.t) / EQUITY_CURVE_BUCKET_MS) * EQUITY_CURVE_BUCKET_MS;
    const v = snapTotalEq(p);
    if (v != null) byBucket.set(bucket, v);
  }
  const first = Math.floor(Number(pts[0].t) / EQUITY_CURVE_BUCKET_MS) * EQUITY_CURVE_BUCKET_MS;
  const lastBucket = Math.floor(now / EQUITY_CURVE_BUCKET_MS) * EQUITY_CURVE_BUCKET_MS;
  const labels: string[] = [];
  const values: Array<number | null> = [];
  const times: number[] = [];
  for (let t = first; t <= lastBucket; t += EQUITY_CURVE_BUCKET_MS) {
    labels.push(dayjs(t).format('MM-DD HH:mm'));
    times.push(t);
    if (byBucket.has(t)) {
      const v = byBucket.get(t);
      values.push(v == null ? null : Number(v.toFixed(2)));
    } else {
      values.push(null);
    }
  }
  return { labels, values, times, hasEq: true };
}

function buildEquityCurve() {
  return buildTotalAssetCurve();
}

function buildDailyOpenCloseCounts() {
  const winByDay = new Map<string, number>();
  const lossByDay = new Map<string, number>();
  const flatByDay = new Map<string, number>();
  for (const r of localClosedRows.value) {
    const ct = dayjs(String(r.closeTime ?? ''));
    if (!ct.isValid()) continue;
    const d = ct.format('YYYY-MM-DD');
    const pnl = r.displayPnl ?? 0;
    const m = pnl > 0 ? winByDay : pnl < 0 ? lossByDay : flatByDay;
    m.set(d, (m.get(d) ?? 0) + 1);
  }
  const dates = Array.from(new Set([...winByDay.keys(), ...lossByDay.keys(), ...flatByDay.keys()])).sort();
  return {
    dates,
    wins: dates.map((d) => winByDay.get(d) ?? 0),
    losses: dates.map((d) => lossByDay.get(d) ?? 0),
    flats: dates.map((d) => flatByDay.get(d) ?? 0),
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

const monthlyPnlMonthLabel = computed(() => '近30天');

function buildMonthlyDailyPnlCurve() {
  const today = dayjs().startOf('day');
  const monthStart = today.subtract(29, 'day');
  const monthEnd = today.endOf('day');
  const lastDay = today;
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

function ensureStatsCharts() {
  if (dailyCountChartRef.value && !dailyCountChart) {
    dailyCountChart = echarts.init(dailyCountChartRef.value);
    dailyCountChart.on('click', onDailyCountBarClick);
  }
  if (pnlRatioChartRef.value && !pnlRatioChart) {
    pnlRatioChart = echarts.init(pnlRatioChartRef.value);
  }
}

let liveChartRenderRaf = 0;
let pendingHeroChartRender = false;
let pendingStatsChartRender = false;
let suppressLiveChartWatch = false;
let heroChartHasOption = false;
let statsChartsHaveOption = false;
/** 资产采样至少拉完一轮后再做资产总额的首次入场，避免先用当前权益单点占位、采样到了再无动画灌满整线。 */
let equitySnapsLoaded = false;

/** 主页三块图入场时长。约 1 秒，足够看清线/柱长出；自动刷新不走这段。 */
const MAIN_CHART_ENTER_MS = 1000;
/** 先把空轴画到屏幕上，再开启动画，避免空数据和满数据挤在同一帧里看起来像整图蹦出。 */
const MAIN_CHART_ENTER_GAP_MS = 80;
let liveChartEnterTimers: number[] = [];
let heroChartAnimatingUntil = 0;
let statsChartAnimatingUntil = 0;
let heroEntrancePending = false;
let statsEntrancePending = false;
let pendingHeroAfterEntrance = false;
let pendingStatsAfterEntrance = false;
let pendingResizeAfterAnim = false;
let liveChartAnimFlushTimer = 0;

function isLiveChartAnimating() {
  const now = Date.now();
  return now < heroChartAnimatingUntil || now < statsChartAnimatingUntil;
}

function flushPendingLiveChartResize() {
  if (isLiveChartAnimating()) {
    const remain = Math.max(heroChartAnimatingUntil, statsChartAnimatingUntil) - Date.now();
    if (remain > 0) {
      if (liveChartAnimFlushTimer) window.clearTimeout(liveChartAnimFlushTimer);
      liveChartAnimFlushTimer = window.setTimeout(flushPendingLiveChartResize, remain + 16);
    }
    return;
  }
  if (!pendingResizeAfterAnim) return;
  pendingResizeAfterAnim = false;
  equityChart?.resize();
  dailyCountChart?.resize();
  pnlRatioChart?.resize();
}

function resizeLiveChartsSafe() {
  if (isLiveChartAnimating()) {
    pendingResizeAfterAnim = true;
    return;
  }
  equityChart?.resize();
  if (activeTab.value === 'stats') {
    dailyCountChart?.resize();
    pnlRatioChart?.resize();
  }
}

function markLiveChartAnimating(kind: 'hero' | 'stats') {
  const until = Date.now() + MAIN_CHART_ENTER_GAP_MS + MAIN_CHART_ENTER_MS + 64;
  if (kind === 'hero') heroChartAnimatingUntil = until;
  else statsChartAnimatingUntil = until;
  if (liveChartAnimFlushTimer) window.clearTimeout(liveChartAnimFlushTimer);
  liveChartAnimFlushTimer = window.setTimeout(flushPendingLiveChartResize, MAIN_CHART_ENTER_GAP_MS + MAIN_CHART_ENTER_MS + 80);
}

function afterMs(ms: number, fn: () => void) {
  const id = window.setTimeout(fn, ms);
  liveChartEnterTimers.push(id);
  return id;
}

function clearLiveChartEnterTimers() {
  for (const id of liveChartEnterTimers) window.clearTimeout(id);
  liveChartEnterTimers = [];
}

function chartIsDisposed(chart: ECharts): boolean {
  return !!(chart as unknown as { isDisposed?: () => boolean }).isDisposed?.();
}

function optionHasLineSeries(option: Record<string, unknown>): boolean {
  return Array.isArray(option.series)
    && (option.series as Array<Record<string, unknown>>).some((s) => s.type === 'line');
}

function revealDataZoom(end: number, template?: unknown): Record<string, unknown>[] {
  const base = Array.isArray(template) && template[0] && typeof template[0] === 'object'
    ? { ...(template[0] as Record<string, unknown>) }
    : { type: 'inside', zoomLock: true };
  return [{ ...base, start: 0, end, zoomLock: true }];
}

/** 只把真正的数字计入纵轴。空桶是 null，Number(null)===0，不能当成 0 权益。 */
function finiteAxisNumber(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** 按数据高低自适应纵轴，上下各留 8% 边距（单值时留 5% 或至少 1）。不要默认锁到 0。 */
function paddedValueAxisRange(
  values: Array<number | null | undefined>,
  opts?: { includeZero?: boolean },
): { min: number; max: number } | null {
  const vals: number[] = [];
  for (const raw of values) {
    const n = finiteAxisNumber(raw);
    if (n != null) vals.push(n);
  }
  if (!vals.length) return null;
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (lo === hi) {
    const pad = Math.max(Math.abs(lo) * 0.05, 1);
    lo -= pad;
    hi += pad;
  } else {
    const pad = (hi - lo) * 0.08;
    lo -= pad;
    hi += pad;
  }
  if (opts?.includeZero) {
    if (lo > 0) lo = 0;
    if (hi < 0) hi = 0;
  }
  return { min: lo, max: hi };
}

function lockValueAxisFromData(option: Record<string, unknown>): Record<string, unknown> {
  const axis = option.yAxis;
  if (!axis || Array.isArray(axis) || typeof axis !== 'object') return option;
  const vals: number[] = [];
  let hasBar = false;
  if (Array.isArray(option.series)) {
    for (const s of option.series as Array<Record<string, unknown>>) {
      if (s.type === 'bar') hasBar = true;
      if (!Array.isArray(s.data)) continue;
      for (const raw of s.data as unknown[]) {
        const n = finiteAxisNumber(raw);
        if (n != null) vals.push(n);
      }
    }
  }
  const range = paddedValueAxisRange(vals, { includeZero: hasBar });
  if (!range) return option;
  return { ...option, yAxis: { ...(axis as Record<string, unknown>), scale: true, min: range.min, max: range.max } };
}

function emptiedSeriesOption(option: Record<string, unknown>): Record<string, unknown> {
  const series = Array.isArray(option.series)
    ? (option.series as Array<Record<string, unknown>>).map((s) => {
        const data = Array.isArray(s.data)
          ? (s.data as unknown[]).map(() => (s.type === 'bar' ? 0 : null))
          : s.data;
        return { ...s, data };
      })
    : option.series;
  return { ...option, series, graphic: [] };
}

function withEntranceAnimation(option: Record<string, unknown>): Record<string, unknown> {
  const series = Array.isArray(option.series)
    ? (option.series as Array<Record<string, unknown>>).map((s) => ({
        ...s,
        animation: true,
        animationDuration: MAIN_CHART_ENTER_MS,
        animationDurationUpdate: MAIN_CHART_ENTER_MS,
        animationEasing: 'cubicOut',
        animationEasingUpdate: 'cubicOut',
      }))
    : option.series;
  return {
    ...option,
    series,
    animation: true,
    animationThreshold: 20000,
    animationDuration: MAIN_CHART_ENTER_MS,
    animationDurationUpdate: MAIN_CHART_ENTER_MS,
    animationEasing: 'cubicOut',
    animationEasingUpdate: 'cubicOut',
  };
}

/**
 * 主页图入场（资产总额、每日次数、近30天盈亏）：
 * - 线：先画出坐标轴并把 dataZoom 收到 0（这一帧要真正画到屏幕上），再在约 1 秒内把窗口推到 100%，从左到右长出曲线。
 * - 柱：先画出高度为 0 的柱，等一帧上屏后，再用 1 秒更新动画把柱子长起来。
 * 必须等动画结束后再 onDone。t120 在灌数的同一帧就 onDone，后续无动画 setOption / resize 会把入场掐成终帧；
 * 而且空数据和满数据只隔 1 个 rAF，空轴往往还没画到屏幕，看起来仍是整图蹦出来。
 */
function paintMainChartEntrance(
  chart: ECharts,
  option: Record<string, unknown>,
  kind: 'hero' | 'stats',
  onDone: () => void,
) {
  let sizeTries = 0;
  const finishAfterAnim = () => {
    afterMs(MAIN_CHART_ENTER_MS + 32, () => {
      if (!chartIsDisposed(chart)) {
        chart.setOption(
          { ...withEntranceAnimation(lockValueAxisFromData(option)), animation: false, animationDuration: 0, animationDurationUpdate: 0 },
          { notMerge: true, lazyUpdate: true, silent: true },
        );
      }
      onDone();
    });
  };
  const run = () => {
    if (chartIsDisposed(chart)) {
      onDone();
      return;
    }
    const width = chart.getWidth();
    const height = chart.getHeight();
    if ((width < 8 || height < 8) && sizeTries < 60) {
      sizeTries += 1;
      chart.resize();
      window.requestAnimationFrame(run);
      return;
    }
    const locked = lockValueAxisFromData(option);
    markLiveChartAnimating(kind);
    try {
      chart.clear();
    } catch {
      /* ignore */
    }
    if (optionHasLineSeries(locked)) {
      const startOpt = {
        ...locked,
        dataZoom: revealDataZoom(0, locked.dataZoom),
        animation: false,
        animationDuration: 0,
        animationDurationUpdate: 0,
        graphic: [],
      };
      chart.setOption(startOpt, { notMerge: true, lazyUpdate: false });
      afterMs(MAIN_CHART_ENTER_GAP_MS, () => {
        if (chartIsDisposed(chart)) {
          onDone();
          return;
        }
        chart.setOption(
          {
            yAxis: locked.yAxis,
            dataZoom: revealDataZoom(100, locked.dataZoom),
            animation: true,
            animationThreshold: 20000,
            animationDuration: MAIN_CHART_ENTER_MS,
            animationDurationUpdate: MAIN_CHART_ENTER_MS,
            animationEasing: 'cubicOut',
            animationEasingUpdate: 'cubicOut',
          },
          { notMerge: false, lazyUpdate: false },
        );
        finishAfterAnim();
      });
      return;
    }
    const emptyOpt = emptiedSeriesOption(locked);
    emptyOpt.animation = false;
    emptyOpt.animationDuration = 0;
    emptyOpt.animationDurationUpdate = 0;
    chart.setOption(emptyOpt, { notMerge: true, lazyUpdate: false });
    afterMs(MAIN_CHART_ENTER_GAP_MS, () => {
      if (chartIsDisposed(chart)) {
        onDone();
        return;
      }
      chart.setOption(withEntranceAnimation(locked), { notMerge: false, lazyUpdate: false });
      finishAfterAnim();
    });
  };
  chart.resize();
  window.requestAnimationFrame(() => window.requestAnimationFrame(run));
}

function applyStaticChartOption(chart: ECharts, option: Record<string, unknown>, first: boolean) {
  if (first) {
    option.animation = true;
    option.animationThreshold = 2000;
    option.animationDuration = 520;
    option.animationDurationUpdate = 520;
    option.animationEasing = 'cubicOut';
    option.animationEasingUpdate = 'cubicOut';
  } else {
    option.animation = false;
    option.animationDuration = 0;
    option.animationDurationUpdate = 0;
  }
  chart.setOption(option, { notMerge: first, lazyUpdate: !first, silent: !first });
}

function scheduleLiveCharts(opts?: { hero?: boolean; stats?: boolean }) {
  if (opts?.hero !== false) pendingHeroChartRender = true;
  if (opts?.stats !== false) pendingStatsChartRender = true;
  if (suppressLiveChartWatch) return;
  if (liveChartRenderRaf) return;
  liveChartRenderRaf = requestAnimationFrame(() => {
    liveChartRenderRaf = 0;
    const hero = pendingHeroChartRender;
    const stats = pendingStatsChartRender;
    pendingHeroChartRender = false;
    pendingStatsChartRender = false;
    if (hero) renderHeroEquityChart();
    if (stats) renderStatsCharts();
  });
}

function renderHeroEquityChart() {
  if (!equitySnapsLoaded && !heroChartHasOption) return;
  if (equityChartRef.value && !equityChart) {
    equityChart = echarts.init(equityChartRef.value);
    bindEquityChartResize();
  }
  if (!equityChart) return;
  if (heroEntrancePending) {
    pendingHeroAfterEntrance = true;
    return;
  }
  const equity = buildEquityCurve();
  const labels = equity.labels;
  const values = equity.values;
  const option: Record<string, unknown> = {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'line' },
        formatter: (params: unknown) => {
          const p = (Array.isArray(params) ? params[0] : params) as {
            axisValueLabel?: string;
            axisValue?: string;
            marker?: string;
            value?: unknown;
          };
          const title = p?.axisValueLabel ?? p?.axisValue ?? '';
          const n = typeof p?.value === 'number' ? p.value : Number(p?.value);
          if (!Number.isFinite(n)) return `${title}<br/>无采样记录`;
          return `${title}<br/>${p?.marker ?? ''}资产总额&nbsp;&nbsp;${n.toFixed(2)}`;
        },
        backgroundColor: 'rgba(255, 253, 250, 0.96)',
        borderColor: 'rgba(46, 174, 150, 0.25)',
        textStyle: { color: '#3A2C24' },
      },
      grid: { left: 44, right: 12, top: 16, bottom: 28 },
      dataZoom: [
        {
          type: 'inside',
          zoomOnMouseWheel: true,
          moveOnMouseMove: true,
          moveOnMouseWheel: false,
          preventDefaultMouseMove: true,
        },
      ],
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
        min: paddedValueAxisRange(values)?.min,
        max: paddedValueAxisRange(values)?.max,
        splitLine: { lineStyle: { color: 'rgba(200, 150, 110, 0.12)', type: 'dashed' } },
        axisLabel: { formatter: (v: number) => v.toFixed(0), color: '#8B6A55', fontSize: 10 },
      },
      series: [
        {
          name: '资产总额',
          type: 'line',
          smooth: false,
          showSymbol: values.filter((v) => v != null).length <= 24,
          symbolSize: 6,
          connectNulls: true,
          data: values,
          areaStyle: { color: 'rgba(58, 175, 154, 0.22)' },
          lineStyle: { width: 2, color: '#3AAF9A' },
          itemStyle: { color: '#3AAF9A' },
        },
      ],
      graphic: values.length ? [] : emptyGraphic(),
  };
  const first = !heroChartHasOption;
  if (first) {
    heroEntrancePending = true;
    paintMainChartEntrance(equityChart, option, 'hero', () => {
      heroEntrancePending = false;
      heroChartHasOption = true;
      if (pendingHeroAfterEntrance) {
        pendingHeroAfterEntrance = false;
        renderHeroEquityChart();
      }
    });
    return;
  }
  applyStaticChartOption(equityChart, option, false);
}

function renderStatsCharts() {
  if (activeTab.value !== 'stats') return;
  ensureStatsCharts();

  const daily = buildDailyOpenCloseCounts();
  const hasFlat = daily.flats.some((n) => n > 0);
  const dailyOption: Record<string, unknown> = {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { data: hasFlat ? ['盈利', '亏损', '持平'] : ['盈利', '亏损'], top: 0, textStyle: { color: '#606266' } },
      grid: { left: 40, right: 16, top: 36, bottom: 28 },
      xAxis: { type: 'category', data: daily.dates, axisLabel: { hideOverlap: true } },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          name: '盈利',
          type: 'bar',
          stack: 'daily',
          data: daily.wins,
          itemStyle: { color: '#3FBFAB', cursor: 'pointer' as const },
        },
        {
          name: '亏损',
          type: 'bar',
          stack: 'daily',
          data: daily.losses,
          itemStyle: { color: '#EE7C68', cursor: 'pointer' as const },
        },
        ...(hasFlat
          ? [{
              name: '持平',
              type: 'bar' as const,
              stack: 'daily',
              data: daily.flats,
              itemStyle: { color: '#94a3b8', cursor: 'pointer' as const },
            }]
          : []),
      ],
      graphic: daily.dates.length ? [] : emptyGraphic(),
  };

  const monthPnl = buildMonthlyDailyPnlCurve();
  const monthHasTrade = monthPnl.values.some((v) => v !== 0);
  const pnlOption: Record<string, unknown> = {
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
      graphic: monthPnl.labels.length && monthHasTrade ? [] : emptyGraphic('近30天暂无盈亏'),
  };

  const firstStats = !statsChartsHaveOption;
  if (firstStats) {
    if (statsEntrancePending) {
      pendingStatsAfterEntrance = true;
      return;
    }
    statsEntrancePending = true;
    let pending = 0;
    const doneOne = () => {
      pending -= 1;
      if (pending > 0) return;
      statsEntrancePending = false;
      statsChartsHaveOption = true;
      if (pendingStatsAfterEntrance) {
        pendingStatsAfterEntrance = false;
        renderStatsCharts();
      }
    };
    if (dailyCountChart) {
      pending += 1;
      paintMainChartEntrance(dailyCountChart, dailyOption, 'stats', doneOne);
    }
    if (pnlRatioChart) {
      pending += 1;
      paintMainChartEntrance(pnlRatioChart, pnlOption, 'stats', doneOne);
    }
    if (!pending) {
      statsEntrancePending = false;
      statsChartsHaveOption = true;
    }
    return;
  }
  if (dailyCountChart) applyStaticChartOption(dailyCountChart, dailyOption, false);
  if (pnlRatioChart) applyStaticChartOption(pnlRatioChart, pnlOption, false);
}

function disposeStatsCharts() {
  equityChartRo?.disconnect();
  equityChartRo = null;
  localOrdersTableRo?.disconnect();
  localOrdersTableRo = null;
  if (liveChartAnimFlushTimer) {
    window.clearTimeout(liveChartAnimFlushTimer);
    liveChartAnimFlushTimer = 0;
  }
  clearLiveChartEnterTimers();
  dailyCountChart?.off('click', onDailyCountBarClick);
  equityChart?.dispose();
  dailyCountChart?.dispose();
  pnlRatioChart?.dispose();
  equityChart = null;
  dailyCountChart = null;
  pnlRatioChart = null;
  heroChartHasOption = false;
  statsChartsHaveOption = false;
  heroEntrancePending = false;
  statsEntrancePending = false;
  pendingHeroAfterEntrance = false;
  pendingStatsAfterEntrance = false;
  pendingResizeAfterAnim = false;
  heroChartAnimatingUntil = 0;
  statsChartAnimatingUntil = 0;
}

function onStatsResize() {
  resizeLiveChartsSafe();
}

watch(activeTab, async (tab) => {
  await nextTick();
  if (tab === 'localOrders') {
    bindLocalOrdersTableHeight();
    return;
  }
  scheduleLiveCharts({ hero: false, stats: true });
  requestAnimationFrame(() => {
    onStatsResize();
    requestAnimationFrame(onStatsResize);
  });
});

watch(
  () => [localClosedRows.value, bookEquityMtm.value] as const,
  () => {
    scheduleLiveCharts({ hero: true, stats: true });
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
type EquitySnap = { t: number; liveUsdtEq?: number | null; usdtEq?: number | null; totalEq?: number | null; equityMtm?: number | null; equity?: number | null; cash?: number | null; upl?: number | null };

const dialogVisible = ref(false);
const dialogTab = ref<'overview' | 'detail'>('overview');
const overviewLoading = ref(false);
const overviewSymbol = ref('');
const overviewGrain = ref<'day' | 'month'>('day');
const bookClosedAll = ref<LocalOrderRow[]>([]);
const equitySnaps = ref<EquitySnap[]>([]);

/** Asia/Shanghai 当天 00:00（UTC+8，无夏令时）。 */
function shanghaiDayStartMs(nowMs = Date.now()): number {
  const offset = 8 * 60 * 60 * 1000;
  return Math.floor((nowMs + offset) / 86_400_000) * 86_400_000 - offset;
}

/**
 * 今日 0 点账面权益基准：与英雄数字同一口径（liveUsdtEq / usdtEq / totalEq）。
 * 优先用当天 00:00 及之后的第一个有效采样；若当天还没有采样，再用 00:00 之前最后一个有效点。
 * 空桶/缺失不当成 0。
 */
const dayEquityBaseline = computed<number | null>(() => {
  const start = shanghaiDayStartMs();
  let firstAfter: { t: number; v: number } | null = null;
  let lastBefore: { t: number; v: number } | null = null;
  for (const p of equitySnaps.value) {
    const t = Number(p.t);
    const v = snapTotalEq(p);
    if (!Number.isFinite(t) || t <= 0 || v == null || !Number.isFinite(v)) continue;
    if (t >= start) {
      if (!firstAfter || t < firstAfter.t) firstAfter = { t, v };
    } else if (!lastBefore || t > lastBefore.t) {
      lastBefore = { t, v };
    }
  }
  if (firstAfter) return firstAfter.v;
  if (lastBefore) return lastBefore.v;
  return null;
});

/** (当前账面权益 - 今日 0 点基准) / 基准 * 100。基准缺失或为 0 时不展示。 */
const equityDayChangePct = computed<number | null>(() => {
  const cur = parseOptionalNum(usdtTotalEq.value);
  const base = dayEquityBaseline.value;
  if (cur == null || base == null || !Number.isFinite(cur) || !Number.isFinite(base) || base === 0) return null;
  return ((cur - base) / base) * 100;
});

const equityDayChangeClass = computed(() => {
  const cur = parseOptionalNum(usdtTotalEq.value);
  const base = dayEquityBaseline.value;
  if (cur == null || base == null || !Number.isFinite(cur) || !Number.isFinite(base) || base === 0) return '';
  if (cur > base) return 'is-profit';
  if (cur < base) return 'is-loss';
  return '';
});

watch(equitySnaps, () => {
  scheduleLiveCharts({ hero: true, stats: false });
});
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
  /** t171: animation tab only; local order snapshot → open local-order curve. */
  localOrder?: Record<string, unknown> | null;
};

const chartSource = ref<'order' | 'scan' | 'pending'>('order');
const chartOpenStopPrice = computed(() => {
  if (chartSource.value !== 'order') return null;
  const o = chartOrder.value;
  if (!o || o.status !== 'OPEN' || o.stop == null || o.stop === '') return null;
  if (isDeferredHardStop(o)) return null;
  const n = Number(o.stop);
  return Number.isFinite(n) ? n : null;
});
const chartDraftStopPrice = ref<number | null>(null);
const chartStopSaving = ref(false);
const chartStopMoving = ref(false);
const chartDraftTpPrice = ref<number | null>(null);
const chartTpSaving = ref(false);
const chartTpMoving = ref(false);
const chartDraftEntryPrice = ref<number | null>(null);
const chartEntrySaving = ref(false);
const chartEntryMoving = ref(false);
const chartEntryEditable = computed(
  () => chartSource.value === 'pending' && !!chartOrder.value && isOnExchangePending(chartOrder.value),
);
const chartSavedEntryPrice = computed(() => {
  if (chartSource.value !== 'pending' || !chartOrder.value) return null;
  const n = parseOptionalNum(chartOrder.value.openPrice);
  return n != null && n > 0 ? n : null;
});
const chartDisplayEntryPrice = computed(() => {
  if (chartDraftEntryPrice.value != null && Number.isFinite(chartDraftEntryPrice.value)) {
    return chartDraftEntryPrice.value;
  }
  return chartSavedEntryPrice.value;
});
const chartEntryDirty = computed(() => {
  const draft = chartDraftEntryPrice.value;
  const saved = chartSavedEntryPrice.value;
  if (draft == null || !Number.isFinite(draft) || saved == null) return false;
  const scale = Math.max(Math.abs(saved), 1) * 1e-8;
  return Math.abs(draft - saved) > scale;
});
const chartStopDraggable = computed(
  () => chartSource.value === 'order' && chartOrder.value?.status === 'OPEN' && chartOpenStopPrice.value != null,
);
const chartOpenTpPrice = computed(() => {
  if (chartSource.value !== 'order') return null;
  const o = chartOrder.value;
  if (!o || o.status !== 'OPEN' || o.tp == null || o.tp === '') return null;
  const n = Number(o.tp);
  return Number.isFinite(n) && n > 0 ? n : null;
});
const chartTpEditable = computed(
  () => chartSource.value === 'order' && chartOrder.value?.status === 'OPEN',
);
const chartCloseEnabled = computed(
  () => chartSource.value === 'order' && chartOrder.value?.status === 'OPEN',
);
const chartDisplayTpPrice = computed(() => {
  if (chartDraftTpPrice.value != null && Number.isFinite(chartDraftTpPrice.value)) {
    return chartDraftTpPrice.value;
  }
  return chartOpenTpPrice.value;
});
const chartTpDirty = computed(() => {
  const draft = chartDraftTpPrice.value;
  const saved = chartOpenTpPrice.value;
  if (draft == null || !Number.isFinite(draft)) return false;
  if (saved == null) return true;
  const scale = Math.max(Math.abs(saved), 1) * 1e-8;
  return Math.abs(draft - saved) > scale;
});
const chartDisplayStopPrice = computed(() => {
  if (chartDraftStopPrice.value != null && Number.isFinite(chartDraftStopPrice.value)) {
    return chartDraftStopPrice.value;
  }
  return chartOpenStopPrice.value;
});
const chartStopDirty = computed(() => {
  const draft = chartDraftStopPrice.value;
  const saved = chartOpenStopPrice.value;
  if (draft == null || saved == null) return false;
  const scale = Math.max(Math.abs(saved), 1) * 1e-8;
  return Math.abs(draft - saved) > scale;
});
const chartStopLimitPrice = computed(() => {
  const o = chartOrder.value;
  if (!o) return null;
  const mark = parseOptionalNum(o.markPx);
  if (mark != null && mark > 0) return mark;
  const inst = String(o.instId ?? '').trim();
  if (inst) {
    const last = lastPxOf(inst);
    if (last != null && last > 0) return last;
  }
  const rows = Array.isArray(chartDetail.value?.klineData)
    ? (chartDetail.value!.klineData as Record<string, unknown>[])
    : [];
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const close = parseOptionalNum(rows[i]?.close);
    if (close != null && close > 0) return close;
  }
  return null;
});

function onChartStopPreview(payload: { price?: number; clamped?: boolean }) {
  const n = Number(payload?.price);
  if (!Number.isFinite(n) || n <= 0) return;
  chartDraftStopPrice.value = n;
}

function resetChartStopDraft() {
  chartDraftStopPrice.value = chartOpenStopPrice.value;
  chartDraftTpPrice.value = chartOpenTpPrice.value;
  chartDraftEntryPrice.value = chartSavedEntryPrice.value;
  chartStopMoving.value = false;
  chartTpMoving.value = false;
  chartEntryMoving.value = false;
}

function cancelChartLineMove() {
  chartDraftStopPrice.value = chartOpenStopPrice.value;
  chartDraftTpPrice.value = chartOpenTpPrice.value;
  chartDraftEntryPrice.value = chartSavedEntryPrice.value;
  chartStopMoving.value = false;
  chartTpMoving.value = false;
  chartEntryMoving.value = false;
}

function onChartEntryPreview(payload: { price?: number; clamped?: boolean }) {
  const n = Number(payload?.price);
  if (!Number.isFinite(n) || n <= 0) return;
  chartDraftEntryPrice.value = n;
}

function isPendingLimitSafe(price: number): string | null {
  const limit = chartStopLimitPrice.value;
  if (limit == null || !(limit > 0)) return '没有可用现价，不能保存挂单开仓价';
  if (isLongSide(chartOrder.value?.side)) {
    if (price >= limit) return `多单挂单限价必须低于当前价（${formatDecimal4(limit)}），以免立即成交`;
  } else if (price <= limit) {
    return `空单挂单限价必须高于当前价（${formatDecimal4(limit)}），以免立即成交`;
  }
  return null;
}

function matchPendingRow(row: LocalOrderRow, list: LocalOrderRow[]): LocalOrderRow | undefined {
  const inst = String(row.instId ?? '').trim();
  const sleeve = String(row.sleeve ?? '').trim();
  const exch = String(row.exchangeOrdId ?? '').trim();
  const sig = row.signalMs;
  return list.find((r) => {
    if (String(r.instId ?? '').trim() !== inst) return false;
    if (sleeve && String(r.sleeve ?? '').trim() !== sleeve) return false;
    if (exch && String(r.exchangeOrdId ?? '').trim() !== exch) return false;
    if (sig != null && r.signalMs != null && Math.abs(Number(r.signalMs) - Number(sig)) > 1000) return false;
    return true;
  });
}

async function saveChartPendingLimit() {
  const row = chartOrder.value;
  const saved = chartSavedEntryPrice.value;
  const next = chartDisplayEntryPrice.value;
  if (!row || row.status !== 'PENDING' || !isOnExchangePending(row) || saved == null || next == null) {
    ElMessage.warning('只能移动已在交易所的「挂单中」开仓限价；持仓中和本地监控不能改开仓价');
    return;
  }
  if (!chartEntryDirty.value) {
    ElMessage.info('开仓价未改变');
    return;
  }
  const unsafe = isPendingLimitSafe(next);
  if (unsafe) {
    ElMessage.warning(unsafe);
    return;
  }
  const sideText = isLongSide(row.side) ? '做多' : '做空';
  const sleeveText = row.sleeve ? ` ${row.sleeve}` : '';
  try {
    await ElMessageBox.confirm(
      `确认把 ${row.instId || ''} ${sideText}${sleeveText} 这一条「挂单中」限价从 ${formatDecimal4(saved)} 改为 ${formatDecimal4(next)}？只会同步修改该笔已在交易所的开仓限价，不会改成交均价，也不会平仓或改其它订单。松手尚未写入。`,
      '保存开仓价',
      { type: 'warning', confirmButtonText: '确认保存', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  chartEntrySaving.value = true;
  try {
    const res = (await post({
      url: '/okx/okxShare100LiveAmendPendingLimit',
      data: {
        confirm: true,
        instId: row.instId,
        sleeve: row.sleeve,
        side: row.side,
        signalMs: row.signalMs,
        exchOrdId: row.exchangeOrdId,
        clOrdId: row.clOrdId,
        newPx: next,
      },
    })) as { result?: boolean; message?: string; msg?: string; data?: Record<string, unknown> };
    if (res?.result === false) {
      chartDraftEntryPrice.value = saved;
      ElMessage.error(res.message || res.msg || '保存开仓价失败，已恢复原限价');
      return;
    }
    const data = (res as any)?.data ?? {};
    const applied = parseOptionalNum(data.newPx) ?? next;
    if (chartOrder.value && chartSource.value === 'pending') {
      chartOrder.value = { ...chartOrder.value, openPrice: applied };
    }
    chartDraftEntryPrice.value = applied;
    chartEntryMoving.value = false;
    ElMessage.success(String(data.note || data.message || res?.msg || '已保存挂单开仓价'));
    await loadOverview({ includeClosed: false });
    const fresh = matchPendingRow(row, pendingLocalRows.value);
    if (fresh && chartSource.value === 'pending') {
      chartOrder.value = fresh;
      const freshPx = parseOptionalNum(fresh.openPrice);
      if (freshPx != null) chartDraftEntryPrice.value = freshPx;
    }
  } catch (e: any) {
    chartDraftEntryPrice.value = saved;
    ElMessage.error(e?.message || '保存开仓价失败，已恢复原限价');
  } finally {
    chartEntrySaving.value = false;
  }
}

function onChartTpPreview(payload: { price?: number; clamped?: boolean }) {
  const n = Number(payload?.price);
  if (!Number.isFinite(n) || n <= 0) return;
  chartDraftTpPrice.value = n;
}

function isTpPriceSafe(price: number): string | null {
  const limit = chartStopLimitPrice.value;
  if (limit == null || !(limit > 0)) return '没有可用现价，不能保存止盈';
  if (isLongSide(chartOrder.value?.side)) {
    if (price <= limit) return `多单止盈不得设在当前价（${formatDecimal4(limit)}）及以下，以免立即触发平仓`;
  } else if (price >= limit) {
    return `空单止盈不得设在当前价（${formatDecimal4(limit)}）及以上，以免立即触发平仓`;
  }
  return null;
}

async function saveChartOpenTp() {
  const row = chartOrder.value;
  const orderId = String(row?.id ?? '').trim();
  const saved = chartOpenTpPrice.value;
  const next = chartDisplayTpPrice.value;
  if (!row || row.status !== 'OPEN' || !orderId || next == null) {
    ElMessage.warning('只能为持仓中的订单设置止盈');
    return;
  }
  if (!chartTpDirty.value) {
    ElMessage.info('止盈价未改变');
    return;
  }
  const unsafe = isTpPriceSafe(next);
  if (unsafe) {
    ElMessage.warning(unsafe);
    return;
  }
  const sideText = isLongSide(row.side) ? '做多' : '做空';
  const sleeveText = row.sleeve ? ` ${row.sleeve}` : '';
  const fromText = saved != null ? `从 ${formatDecimal4(saved)} 改为` : '设为';
  try {
    await ElMessageBox.confirm(
      `确认把 ${row.instId || ''} ${sideText}${sleeveText} 的止盈${fromText} ${formatDecimal4(next)}？会同步该仓在交易所上对应的本袖套止盈（若已有则改价；若没有则按本袖套张数新挂，不会改止损单）。残余接入仓位只改本地、不会补挂交易所止盈。不会平掉仓位。`,
      '保存止盈',
      { type: 'warning', confirmButtonText: '确认保存', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  chartTpSaving.value = true;
  try {
    const res = (await post({
      url: '/okx/okxShare100LiveAmendOpenTp',
      data: {
        confirm: true,
        orderId,
        instId: row.instId,
        sleeve: row.sleeve,
        side: row.side,
        newTp: next,
      },
    })) as { result?: boolean; message?: string; msg?: string; data?: Record<string, unknown> };
    if (res?.result === false) {
      chartDraftTpPrice.value = saved;
      ElMessage.error(res.message || res.msg || '保存止盈失败，已恢复原止盈');
      return;
    }
    const data = (res as any)?.data ?? {};
    const applied = parseOptionalNum(data.newTp) ?? next;
    if (chartOrder.value && String(chartOrder.value.id ?? '') === orderId) {
      chartOrder.value = { ...chartOrder.value, tp: applied };
    }
    chartDraftTpPrice.value = applied;
    chartTpMoving.value = false;
    ElMessage.success(String(data.note || data.message || res?.msg || '已保存止盈'));
    await loadOverview({ includeClosed: false });
    const fresh = openLocalRows.value.find((r) => String(r.id ?? '') === orderId);
    if (fresh && chartOrder.value && String(chartOrder.value.id ?? '') === orderId) {
      chartOrder.value = fresh;
      const freshTp = parseOptionalNum(fresh.tp);
      chartDraftTpPrice.value = freshTp;
    }
  } catch (e: any) {
    chartDraftTpPrice.value = saved;
    ElMessage.error(e?.message || '保存止盈失败，已恢复原止盈');
  } finally {
    chartTpSaving.value = false;
  }
}

function isStopPriceSafe(price: number): string | null {
  const limit = chartStopLimitPrice.value;
  if (limit == null || !(limit > 0)) return '没有可用现价，不能保存止损';
  if (isLongSide(chartOrder.value?.side)) {
    if (price >= limit) return `多单止损不得设在当前价（${formatDecimal4(limit)}）及以上，以免立即触发平仓`;
  } else if (price <= limit) {
    return `空单止损不得设在当前价（${formatDecimal4(limit)}）及以下，以免立即触发平仓`;
  }
  return null;
}

async function saveChartOpenStop() {
  const row = chartOrder.value;
  const orderId = String(row?.id ?? '').trim();
  const saved = chartOpenStopPrice.value;
  const next = chartDisplayStopPrice.value;
  if (!row || row.status !== 'OPEN' || !orderId || saved == null || next == null) {
    ElMessage.warning('只能保存持仓中且已有止损线的订单');
    return;
  }
  if (!chartStopDirty.value) {
    ElMessage.info('止损价未改变');
    return;
  }
  const unsafe = isStopPriceSafe(next);
  if (unsafe) {
    ElMessage.warning(unsafe);
    return;
  }
  const sideText = isLongSide(row.side) ? '做多' : '做空';
  const sleeveText = row.sleeve ? ` ${row.sleeve}` : '';
  try {
    await ElMessageBox.confirm(
      `确认把 ${row.instId || ''} ${sideText}${sleeveText} 的止损从 ${formatDecimal4(saved)} 改为 ${formatDecimal4(next)}？会同步修改该仓在交易所上对应的止损/保护单（若有），不会平掉仓位，也不会改正盈。`,
      '保存止损',
      { type: 'warning', confirmButtonText: '确认保存', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  chartStopSaving.value = true;
  try {
    const res = (await post({
      url: '/okx/okxShare100LiveAmendOpenStop',
      data: {
        confirm: true,
        orderId,
        instId: row.instId,
        sleeve: row.sleeve,
        side: row.side,
        newStop: next,
      },
    })) as { result?: boolean; message?: string; msg?: string; data?: Record<string, unknown> };
    if (res?.result === false) {
      chartDraftStopPrice.value = saved;
      ElMessage.error(res.message || res.msg || '保存止损失败，已恢复原止损');
      return;
    }
    const data = (res as any)?.data ?? {};
    const applied = parseOptionalNum(data.newStop) ?? next;
    if (chartOrder.value && String(chartOrder.value.id ?? '') === orderId) {
      chartOrder.value = { ...chartOrder.value, stop: applied };
    }
    chartDraftStopPrice.value = applied;
    chartStopMoving.value = false;
    chartTpMoving.value = false;
    ElMessage.success(String(data.note || data.message || res?.msg || '已保存止损'));
    await loadOverview({ includeClosed: false });
    const fresh = openLocalRows.value.find((r) => String(r.id ?? '') === orderId);
    if (fresh && chartOrder.value && String(chartOrder.value.id ?? '') === orderId) {
      chartOrder.value = fresh;
      const freshStop = parseOptionalNum(fresh.stop);
      if (freshStop != null) chartDraftStopPrice.value = freshStop;
    }
  } catch (e: any) {
    chartDraftStopPrice.value = saved;
    ElMessage.error(e?.message || '保存止损失败，已恢复原止损');
  } finally {
    chartStopSaving.value = false;
  }
}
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
  // t171: animation tab click on a token that has a local order (pending / position)
  // opens the same curve as clicking that order in 本地订单. Classic tab never sends localOrder.
  const local = row?.localOrder as LocalOrderRow | null | undefined;
  if (local && (local.status === 'PENDING' || local.status === 'OPEN')) {
    await openLocalOrderChart(local);
    return;
  }
  const instId = resolveScanInstId(row);
  if (!instId) {
    ElMessage.info('该代币缺少合约编码，无法加载曲线');
    return;
  }
  chartSource.value = 'scan';
  chartOrder.value = null;
  chartOrderId.value = null;
  chartInstId.value = instId;
  chartDraftStopPrice.value = null;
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
  const label = String(overview.strategyLabel ?? '').trim() || '滚动选币 Y15 多空 · Y规则';
  return `${label} · 硬顶${liveMaxOpen.value}仓 · 实盘${official ? `（${official}）` : ''}`;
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
    leverage: item.leverage ?? (item as any).leverage,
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
  const rows = bookClosedAll.value.filter((r) => isLiveBookOrder(r) && !isAbsorbedMergeClose(r));
  return sym ? rows.filter((r) => String(r.instId ?? '') === sym) : rows;
});

const filteredOpenRows = computed(() => {
  const sym = overviewSymbol.value;
  return sym ? openLocalRows.value.filter((r) => String(r.instId ?? '') === sym) : openLocalRows.value;
});

const detailRows = computed<LocalOrderRow[]>(() => {
  let list = [...filteredOpenRows.value, ...filteredClosedAll.value];
  if (detailStatusFilter.value) list = list.filter((r) => r.status === detailStatusFilter.value);
  list.sort(sortLocalOrderRows);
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

/** 资产总额曲线。全部代币：交易所 USDT 权益、最近 7 天，按实际记录连线；按月则取每月最后一个点。
 *  单币：该币已平仓净盈亏累加 + 该币当前未实现。 */
function buildOvEquityCurve() {
  const init = initialCapital.value;
  if (!overviewSymbol.value) {
    const curve = buildTotalAssetCurve();
    if (overviewGrain.value === 'day') {
      return { dates: curve.labels, values: curve.values, init };
    }
    const byMonth = new Map<string, number>();
    for (let i = 0; i < curve.values.length; i++) {
      const v = curve.values[i];
      if (v == null) continue;
      const t = curve.times?.[i];
      const key = t != null ? dayjs(t).format('YYYY-MM') : curve.labels[i];
      byMonth.set(key, Number(v));
    }
    const dates = [...byMonth.keys()].sort();
    return { dates, values: dates.map((d) => Number((byMonth.get(d) ?? init).toFixed(4))), init };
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
  if (!overviewSymbol.value) {
    return overviewGrain.value === 'month'
      ? '交易所资产总额（每月收盘）'
      : '交易所资产总额 · 按实际记录连线 · 最近 7 天';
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
    ? (parseOptionalNum(usdtTotalEq.value) ?? parseOptionalNum(bookEquityMtm.value) ?? init + realized + upl)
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

let ovChartsHaveOption = false;

function disposeOverviewCharts() {
  ovEquityChart?.dispose();
  ovTrendChart?.dispose();
  ovDailyCountChart?.dispose();
  ovEquityChart = null;
  ovTrendChart = null;
  ovDailyCountChart = null;
  ovChartsHaveOption = false;
}

function renderOverviewCharts() {
  if (!dialogVisible.value || dialogTab.value !== 'overview') return;
  ensureOverviewCharts();
  if (!ovEquityChart || !ovTrendChart || !ovDailyCountChart) return;
  const insideZoom = [
    { type: 'inside', zoomOnMouseWheel: true, moveOnMouseMove: true, moveOnMouseWheel: false, preventDefaultMouseMove: true },
  ];
  const firstOv = !ovChartsHaveOption;
  if (firstOv) {
    ovEquityChart.resize();
    ovTrendChart.resize();
    ovDailyCountChart.resize();
  }
  const equity = buildOvEquityCurve();
  applyStaticChartOption(
    ovEquityChart,
    {
      tooltip: {
        trigger: 'axis',
        formatter: (params: unknown) => {
          const p = (Array.isArray(params) ? params[0] : params) as {
            axisValueLabel?: string;
            axisValue?: string;
            marker?: string;
            seriesName?: string;
            value?: unknown;
          };
          const title = p?.axisValueLabel ?? p?.axisValue ?? '';
          const n = typeof p?.value === 'number' ? p.value : Number(p?.value);
          const name = p?.seriesName ?? '资产总额';
          if (!Number.isFinite(n)) return `${title}<br/>无采样记录`;
          return `${title}<br/>${p?.marker ?? ''}${name}&nbsp;&nbsp;${n.toFixed(2)}`;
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
          smooth: false,
          showSymbol: equity.values.filter((x) => x != null).length <= 24,
          connectNulls: true,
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
    firstOv,
  );
  const trend = buildOvTrend();
  applyStaticChartOption(
    ovTrendChart,
    {
      tooltip: { trigger: 'axis', valueFormatter: (v: unknown) => Number(v).toFixed(2) },
      grid: { left: 52, right: 16, top: 24, bottom: 28 },
      dataZoom: insideZoom,
      xAxis: { type: 'category', data: trend.dates },
      yAxis: { type: 'value', scale: true, axisLabel: { formatter: (v: number) => Number(v).toFixed(2) } },
      series: [{ type: 'line', smooth: true, showSymbol: trend.dates.length <= 2, data: trend.values, areaStyle: { opacity: 0.18 } }],
      graphic: ovEmptyGraphic(trend.dates.length > 0),
    },
    firstOv,
  );
  const daily = buildOvDailyCount();
  applyStaticChartOption(
    ovDailyCountChart,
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
    firstOv,
  );
  ovChartsHaveOption = true;
  const resizeAll = () => {
    ovEquityChart?.resize();
    ovTrendChart?.resize();
    ovDailyCountChart?.resize();
  };
  if (!firstOv) {
    resizeAll();
    requestAnimationFrame(() => {
      resizeAll();
      requestAnimationFrame(resizeAll);
    });
    window.setTimeout(resizeAll, 50);
    window.setTimeout(resizeAll, 200);
  } else {
    window.setTimeout(resizeAll, 520);
  }
}

async function fetchEquitySnapsPayload(): Promise<EquitySnap[] | null> {
  const ac = new AbortController();
  const timer = window.setTimeout(() => ac.abort(), 15_000);
  try {
    const res = await fetch(`/api/okx/okxShare100LiveEquity?t=${Date.now()}`, {
      cache: 'no-store',
      headers: authHeaders(),
      signal: ac.signal,
    });
    if (!res.ok) return null;
    const body = await res.json();
    const data = body?.data ?? body;
    return Array.isArray(data?.points) ? (data.points as EquitySnap[]) : [];
  } finally {
    window.clearTimeout(timer);
  }
}

async function loadEquitySnaps() {
  try {
    const points = await fetchEquitySnapsPayload();
    if (points != null) equitySnaps.value = points;
  } catch {
    equitySnaps.value = [];
  } finally {
    equitySnapsLoaded = true;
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
        url: '/okx/okxShare100LiveOverview',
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
    chartDraftStopPrice.value = null;
    chartStopMoving.value = false;
    chartTpMoving.value = false;
    {
      const n = Number(row.openPrice);
      chartDraftEntryPrice.value = Number.isFinite(n) && n > 0 ? n : null;
    }
    chartEntryMoving.value = false;
    chartScanRange.value = {
      asOf: row.windowEnd ? formatTime(row.windowEnd) : null,
      barOpen: row.openTime ? formatTime(row.openTime) : null,
      symbol: shortInst(instId),
    };
    chartBarType.value = defaultLocalOrderChartBar(row);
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
  {
    const n = Number(row.stop);
    chartDraftStopPrice.value =
      Number.isFinite(n) && n > 0 && row.status === 'OPEN' && !isDeferredHardStop(row) ? n : null;
    const tp = Number(row.tp);
    chartDraftTpPrice.value = Number.isFinite(tp) && tp > 0 && row.status === 'OPEN' ? tp : null;
  }
  chartStopMoving.value = false;
  chartTpMoving.value = false;
  chartDraftEntryPrice.value = null;
  chartEntryMoving.value = false;
  chartBarType.value = defaultLocalOrderChartBar(row);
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
  chartDraftStopPrice.value = null;
  chartStopSaving.value = false;
  chartStopMoving.value = false;
  chartTpMoving.value = false;
  chartDraftTpPrice.value = null;
  chartTpSaving.value = false;
  chartDraftEntryPrice.value = null;
  chartEntrySaving.value = false;
  chartEntryMoving.value = false;
}

watch(chartBarType, () => {
  if (!chartVisible.value) return;
  if ((chartSource.value === 'scan' || chartSource.value === 'pending') && chartInstId.value) {
    void fetchInstCurveDetail();
  } else if (chartOrderId.value) void fetchChartDetail();
});

watch(bookEquityMtm, () => {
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

const trendVisible = ref(false);
const trendLoading = ref(false);
const trendError = ref('');
const trendData = ref<{ asOf?: string; items?: unknown[]; summary?: Record<string, unknown> } | null>(null);

/** Same formatting as MarketTrendDialog formatPct / pctClass, sourced from summary.avgChangePct. */
function formatMarketIndexPct(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

function marketIndexPctClassOf(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n) || n === 0) return '';
  return n > 0 ? 'is-up' : 'is-down';
}

const marketIndexPctText = computed(() => formatMarketIndexPct(trendData.value?.summary?.avgChangePct));
const marketIndexPctClass = computed(() => marketIndexPctClassOf(trendData.value?.summary?.avgChangePct));

type TrendCoinRow = {
  instId?: string;
  symbol?: string;
  changePct?: number | null;
  turnover?: number | null;
};

const topTurnoverCoins = computed(() => {
  const items = (trendData.value?.items || []) as TrendCoinRow[];
  const top = [...items]
    .filter((r) => r && (r.symbol || r.instId))
    .sort((a, b) => Number(b.turnover || 0) - Number(a.turnover || 0))
    .slice(0, 3)
    .map((r) => ({
      instId: r.instId,
      symbol: String(r.symbol || String(r.instId || '').replace(/-USDT-SWAP$/i, '') || '—'),
      changePct: r.changePct,
      turnover: r.turnover,
    }));
  while (top.length < 3) {
    top.push({ instId: '', symbol: '', changePct: null, turnover: null });
  }
  return top;
});

async function loadMarketTrend() {
  trendLoading.value = true;
  trendError.value = '';
  try {
    const res = await post<{ result?: boolean; msg?: string; data?: any }>({
      url: '/okx/okxMarketTrend',
      data: {},
    });
    if ((res as any)?.result === false) {
      trendData.value = null;
      trendError.value = String((res as any)?.msg || '拉取大盘趋势失败');
      return;
    }
    trendData.value = ((res as any)?.data || null) as any;
  } catch (e: any) {
    trendData.value = null;
    trendError.value = `拉取大盘趋势失败：${e?.message || e}`;
  } finally {
    trendLoading.value = false;
  }
}

function openTrendDialog() {
  trendVisible.value = true;
  void loadMarketTrend();
}

function openTrendCoinChart(row: { instId?: string; symbol?: string; asOf?: string }) {
  void openScanCoinChart({
    instId: row?.instId ?? null,
    symbol: row?.symbol ?? null,
    asOf: row?.asOf ?? trendData.value?.asOf ?? null,
    barOpen: null,
  });
}

const scanVisible = ref(false);
const scanLoading = ref(false);
const scanError = ref('');
const scanData = ref<ScanPayload | null>(null);
/** t168: true once the fetch started by this dialog opening has finished; animation waits for it so stale data is not animated. */
const scanOpenLoaded = ref(false);
let scanOpenSeq = 0;


function authHeaders(): HeadersInit {
  const token = getToken();
  return token ? { authorization: token } : {};
}

async function loadScanLog(opts?: { silent?: boolean }) {
  const silent = opts?.silent === true;
  if (!silent) {
    scanLoading.value = true;
    scanError.value = '';
  }
  const t = Date.now();
  const urls = [
    `/api/okx/okxShare100LiveScanLog?t=${t}`,
    `/api/okx/okxShare100LiveScanLog?t=${t}`,
  ];
  let lastErr = '';
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: 'no-store', headers: authHeaders() });
      if (!res.ok) {
        lastErr = `${url} HTTP ${res.status}`;
        continue;
      }
      const body = await res.json();
      const data = ((body as any)?.data ?? body) as ScanPayload;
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
  if (lastErr && !scanData.value && !silent) scanError.value = `读取扫描信息失败：${lastErr}`;
  if (!silent) scanLoading.value = false;
}

/** While scan dialog is open, poll ~every 8s so animation can key off real ~40s lastLoopAt. */
let scanPollTimer: ReturnType<typeof setInterval> | null = null;

function stopScanPoll() {
  if (scanPollTimer != null) {
    clearInterval(scanPollTimer);
    scanPollTimer = null;
  }
}

function startScanPoll() {
  stopScanPoll();
  scanPollTimer = setInterval(() => {
    if (!scanVisible.value) {
      stopScanPoll();
      return;
    }
    void loadScanLog({ silent: true });
  }, 8000);
}

function openScanDialog() {
  scanVisible.value = true;
  const seq = ++scanOpenSeq;
  scanOpenLoaded.value = false;
  void loadScanLog().finally(() => {
    if (seq === scanOpenSeq) scanOpenLoaded.value = true;
  });
  startScanPoll();
}

watch(scanVisible, (v) => {
  if (v) {
    startScanPoll();
  } else {
    stopScanPoll();
  }
});

onMounted(() => {
  void refreshAll({ refresh: false, blockPage: true, includeClosed: true, replayCharts: true });
  window.addEventListener('resize', onStatsResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onStatsResize);
  stopScanPoll();
  if (liveChartRenderRaf) cancelAnimationFrame(liveChartRenderRaf);
  liveChartRenderRaf = 0;
  disposeStatsCharts();
  disposeOverviewCharts();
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
  gap: 8px;
  padding: 0;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  overflow: hidden;
  position: relative;
  color: var(--lp-ink);
  font-family: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

.okx-account-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: nowrap;
  margin-bottom: 8px;
  flex-shrink: 0;
}

.okx-account-head__left {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}

.okx-account-head .lp-glass-head__titles {
  flex: 0 0 auto;
}

.okx-account-head .lp-pill-bar {
  align-self: center;
  flex-shrink: 0;
}

/* 交易统计：上方曲线可伸缩，中间四个圈按原来高度固定，不被当成伸缩层挤扁 */
.okx-account-page > .lp-glass-shell:not(.lp-glass-shell--lower):not(.okx-account-metrics) {
  flex: 0.9 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 12px 18px 10px;
}

.okx-account-metrics {
  flex: 0 0 auto;
  min-height: auto;
  overflow: visible;
  padding: 16px 20px 14px;
  border-radius: 32px;
}

.okx-account-page > .lp-glass-shell--lower {
  flex: 1.35 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 12px 16px 10px;
}

.okx-account-dash {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.okx-account-page .lp-top-row {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

/* 本地订单：只保留顶栏和订单，不显示上方图表 */
.okx-account-page.is-orders > .lp-glass-shell:not(.lp-glass-shell--lower):not(.okx-account-metrics) {
  flex: 0 0 auto;
  overflow: visible;
  padding: 14px 20px;
}

.okx-account-page.is-orders .okx-account-head {
  margin-bottom: 0;
}

.okx-account-page.is-orders > .lp-glass-shell--lower {
  flex: 1 1 auto;
}

.okx-account-page .lp-card--chart,
.okx-account-page .lp-hero-chart {
  min-height: 0;
}

.okx-account-page .lp-hero-num,
.okx-account-page button.lp-hero-num {
  display: inline-flex;
  align-items: baseline;
  gap: 0.35em;
  font-size: 36px;
}

.okx-account-page button.lp-hero-num.is-profit,
.okx-account-page .lp-hero-num.is-profit {
  color: var(--okx-rise);
}

.okx-account-page button.lp-hero-num.is-loss,
.okx-account-page .lp-hero-num.is-loss {
  color: var(--okx-fall);
}

.okx-account-page .lp-hero-num__pct {
  font-size: 0.45em;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.okx-account-page .lp-seg {
  display: grid;
  margin-top: 8px;
  width: 100%;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: none;
  grid-auto-rows: 26px;
  grid-auto-flow: row;
  gap: 6px;
  align-items: stretch;
}

.okx-account-page .lp-seg__cell {
  display: flex;
  min-width: 0;
}

.okx-account-page .lp-seg__tick {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 26px;
  padding: 0 3px;
  border: 0;
  border-radius: 8px;
  appearance: none;
  -webkit-appearance: none;
  cursor: default;
  box-sizing: border-box;
}

/* 当前持仓方块：盈亏按行内未实现 upl（与「盈亏 / 未实现」同一字段）。
   覆盖入口 CSS 里未按盈亏区分的 .lp-seg__tick.is-on 绿色渐变。平盈或无数据用中性色，不涂绿/红。挂单仍用金黄。 */
.okx-account-page .lp-seg__tick.is-on {
  background: #A89080;
  box-shadow: none;
}
.okx-account-page .lp-seg__tick.is-on.is-profit {
  background: var(--okx-rise); /* #2EAE96 */
  box-shadow: none;
}
.okx-account-page .lp-seg__tick.is-on.is-loss {
  background: var(--okx-fall); /* #EE7C68 */
  box-shadow: none;
}
.okx-account-page .lp-seg__tick.is-pending {
  background: linear-gradient(180deg, #F0C987 0%, #D4A017 100%);
  box-shadow: none;
}

.okx-account-page .lp-seg__sym {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1;
  color: #fff;
}

.okx-account-page .lp-seg__tick.is-clickable {
  cursor: pointer;
}

.okx-account-page .lp-seg__tick:disabled {
  opacity: 1;
  cursor: default;
}

.okx-account-page .lp-seg__tick.is-clickable:hover {
  filter: brightness(1.06);
}

.okx-account-page .lp-seg__tick.is-clickable:focus-visible {
  outline: 2px solid rgba(46, 143, 124, 0.55);
  outline-offset: 1px;
}

.okx-account-page .lp-equity-actions {
  padding-top: 6px;
}

.okx-account-page .lp-metric-row {
  margin-top: 0;
  flex-shrink: 0;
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
  min-height: 0;
  flex: 1 1 auto;
}

.okx-stats-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 10px;
  flex: 1 1 auto;
  min-height: 0;
}

.okx-stats-card {
  min-height: 0;
  display: flex;
  flex-direction: column;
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
  min-height: 0;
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
  min-height: 0;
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
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  border-radius: 18px;
  position: relative;
}

.lp-card--equity {
  position: relative;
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

/* 本地订单固定「操作」列：全部使用不透明实色（从实盘页同行最终混合色取样），
   避免半透明玻璃底在横向滚动时把后面的字透出来，同时目视与表头/斑马纹/盈亏行一致。
   操作列不跟随行 hover / hover-row 变色，始终保持该行原底色（普通/隔行/盈亏实色）。 */
.okx-account-table-wrap :deep(.el-table__fixed-right),
.okx-account-table-wrap :deep(.el-table__fixed-right-patch) {
  background-color: #f2d0aa !important;
  background-image: none !important;
}

.okx-account-table-wrap :deep(th.el-table-fixed-column--right),
.okx-account-table-wrap :deep(th.el-table-fixed-column--right.el-table__cell) {
  background-color: #fef6ea !important;
  background-image: none !important;
}

.okx-account-table-wrap :deep(td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(td.el-table-fixed-column--right.el-table__cell) {
  background-color: #f2d0aa !important;
  background-image: none !important;
}

.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.el-table__row--striped td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.el-table__row--striped td.el-table-fixed-column--right.el-table__cell) {
  background-color: #f8e6d2 !important;
}

.okx-account-table-wrap :deep(.el-table .el-table__body tr:hover > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table .el-table__body tr:hover > td.el-table-fixed-column--right.el-table__cell),
.okx-account-table-wrap :deep(.el-table .el-table__body tr.hover-row > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table .el-table__body tr.hover-row > td.el-table-fixed-column--right.el-table__cell) {
  background-color: #f2d0aa !important;
  background-image: none !important;
}

.okx-account-table-wrap :deep(.el-table .row-profit > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table .row-profit > td.el-table-fixed-column--right.el-table__cell) {
  background-color: #fad5ab !important;
}

.okx-account-table-wrap :deep(.el-table .row-loss > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table .row-loss > td.el-table-fixed-column--right.el-table__cell) {
  background-color: #f2cba6 !important;
}

.okx-account-table-wrap :deep(.el-table .row-profit.el-table__row--striped > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table .row-profit.el-table__row--striped > td.el-table-fixed-column--right.el-table__cell),
.okx-account-table-wrap :deep(.el-table .row-loss.el-table__row--striped > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table .row-loss.el-table__row--striped > td.el-table-fixed-column--right.el-table__cell),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.el-table__row--striped:hover > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.el-table__row--striped:hover > td.el-table-fixed-column--right.el-table__cell),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.el-table__row--striped.hover-row > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.el-table__row--striped.hover-row > td.el-table-fixed-column--right.el-table__cell) {
  background-color: #f8e6d2 !important;
}

.okx-account-table-wrap :deep(.el-table .el-table__body tr.row-profit:hover > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table .el-table__body tr.row-profit:hover > td.el-table-fixed-column--right.el-table__cell),
.okx-account-table-wrap :deep(.el-table .el-table__body tr.row-profit.hover-row > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table .el-table__body tr.row-profit.hover-row > td.el-table-fixed-column--right.el-table__cell) {
  background-color: #fad5ab !important;
}

.okx-account-table-wrap :deep(.el-table .el-table__body tr.row-loss:hover > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table .el-table__body tr.row-loss:hover > td.el-table-fixed-column--right.el-table__cell),
.okx-account-table-wrap :deep(.el-table .el-table__body tr.row-loss.hover-row > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table .el-table__body tr.row-loss.hover-row > td.el-table-fixed-column--right.el-table__cell) {
  background-color: #f2cba6 !important;
}

.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.row-profit.el-table__row--striped:hover > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.row-profit.el-table__row--striped:hover > td.el-table-fixed-column--right.el-table__cell),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.row-profit.el-table__row--striped.hover-row > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.row-profit.el-table__row--striped.hover-row > td.el-table-fixed-column--right.el-table__cell),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.row-loss.el-table__row--striped:hover > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.row-loss.el-table__row--striped:hover > td.el-table-fixed-column--right.el-table__cell),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.row-loss.el-table__row--striped.hover-row > td.el-table-fixed-column--right),
.okx-account-table-wrap :deep(.el-table--striped .el-table__body tr.row-loss.el-table__row--striped.hover-row > td.el-table-fixed-column--right.el-table__cell) {
  background-color: #f8e6d2 !important;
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
  position: relative;

  :deep(.kline-panel) {
    flex: 1;
    min-height: 0;
    height: 100%;
  }

  :deep(.el-loading-mask) {
    z-index: 5;
    border-radius: 12px;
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



/* 持仓占用胶囊与控制按钮不要被上排 flex 压缩裁切 */
.okx-account-page .lp-seg,
.okx-account-page .lp-seg-caption,
.okx-account-page .lp-equity-actions {
  flex-shrink: 0;
}

.okx-account-page .lp-card--controls {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: visible;
}

.okx-account-page .lp-ctrl-actions {
  flex-shrink: 0;
  margin-top: auto;
  padding-top: 14px;
}

/*
 * 交易统计排版（t72）
 * 1) 整页先按视口百分比切成三带：上排 / 中间指标 / 下排图表，
 *    高度 = calc(100vh - 顶栏 64px - 主区上下各 12px)，再 max-height:100%。
 * 2) 每个面板内部再用百分比 + calc 算内边距、标题区和内容区，
 *    不再堆死像素把内容挤扁或裁掉。
 * 圆环保持 flex: 0 0 auto，不压瘫。
 */
.okx-account-page.is-stats {
  --okx-app-header: 64px;
  --okx-frame-gap: 12px;
  --okx-band-gap: 0.8%;
  --okx-band-top: 37%;
  --okx-band-metrics: 21%;
  --okx-band-lower: 42%;
  height: calc(100vh - var(--okx-app-header) - (3 * var(--okx-frame-gap)));
  max-height: 100%;
  overflow: hidden;
  gap: var(--okx-band-gap);
}

/* 短屏略增上排比例，保证 3×4 持仓格 / 扫描信息 / 一键停止完整 */
@media (max-height: 960px) {
  .okx-account-page.is-stats {
    --okx-band-top: 41.5%;
    --okx-band-metrics: 22%;
    --okx-band-lower: 36.5%;
  }
}

@media (max-height: 800px) {
  .okx-account-page.is-stats {
    --okx-band-top: 44%;
    --okx-band-metrics: 22%;
    --okx-band-lower: 34%;
  }
}

/* ===== 整体：三带按百分比分配 ===== */
.okx-account-page.is-stats > .lp-glass-shell:not(.lp-glass-shell--lower):not(.okx-account-metrics) {
  flex: 0 0 calc(var(--okx-band-top) - var(--okx-band-gap) * 0.35);
  height: calc(var(--okx-band-top) - var(--okx-band-gap) * 0.35);
  max-height: calc(var(--okx-band-top) - var(--okx-band-gap) * 0.35);
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: calc(0.8% + 4px) calc(1.1% + 6px) calc(0.6% + 4px);
  box-sizing: border-box;
}

.okx-account-page.is-stats > .okx-account-metrics {
  flex: 0 0 calc(var(--okx-band-metrics) - var(--okx-band-gap) * 0.3);
  height: calc(var(--okx-band-metrics) - var(--okx-band-gap) * 0.3);
  max-height: calc(var(--okx-band-metrics) - var(--okx-band-gap) * 0.3);
  min-height: 0;
  overflow: visible;
  padding: calc(0.7% + 4px) calc(1.1% + 6px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}

.okx-account-page.is-stats > .lp-glass-shell--lower {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  padding: calc(0.6% + 4px) calc(1.1% + 6px) calc(0.5% + 3px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}

/* ===== 上排面板内部：标题区 auto，内容区吃满剩余 ===== */
.okx-account-page.is-stats .okx-account-head {
  flex: 0 0 auto;
  margin-bottom: calc(0.6% + 2px);
}

.okx-account-page.is-stats .okx-account-head .lp-glass-head__title {
  font-size: clamp(22px, 2.6vh, 28px);
}

.okx-account-page.is-stats .okx-account-dash,
.okx-account-page.is-stats .lp-top-row {
  flex: 1 1 auto;
  min-height: 0;
  height: calc(100% - 3.2em);
  overflow: hidden;
}

.okx-account-page.is-stats .okx-account-dash {
  display: flex;
  flex-direction: column;
}

.okx-account-page.is-stats .lp-top-row.lp-top-row--with-index,
.okx-account-page.is-stats .lp-top-row--with-index .lp-top-row__main {
  height: 100%;
  min-height: 0;
  gap: calc(0.7% + 4px);
}

.okx-account-page.is-stats .lp-top-row .lp-card {
  display: flex;
  flex-direction: column;
  /* 上内边距用 vh，避免按卡片宽度算百分比导致标题贴顶 */
  padding: max(12px, calc(1.4vh + 6px)) calc(3% + 6px) calc(1.2% + 4px);
  min-height: 0;
  height: 100%;
  box-sizing: border-box;
  overflow: hidden;
}

.okx-account-page.is-stats .lp-top-row .lp-card-kicker {
  flex: 0 0 auto;
  font-size: 13px;
  font-weight: 600;
  color: var(--lp-ink);
  line-height: 1.2;
}

.okx-account-page.is-stats .lp-card--equity,
.okx-account-page.is-stats .lp-card--controls {
  overflow: hidden;
  min-height: 0;
}

.okx-account-page.is-stats .lp-card--chart,
.okx-account-page.is-stats .lp-card--index-combined,
.okx-account-page.is-stats .lp-hero-chart {
  min-height: 0 !important;
}

.okx-account-page.is-stats .lp-hero-num,
.okx-account-page.is-stats button.lp-hero-num {
  flex: 0 0 auto;
  font-size: clamp(26px, 3.2vh, 36px);
  margin-top: max(6px, calc(0.7vh + 4px));
}

.okx-account-page.is-stats .lp-seg {
  /* 方块保持适中高度；用 space-evenly 把三行均匀铺在数字和「扫描信息」之间，不拉高格子本身 */
  display: grid;
  flex: 1 1 auto;
  min-height: 0;
  margin-top: max(6px, calc(0.7vh + 4px));
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: none;
  grid-auto-rows: auto;
  grid-auto-flow: row;
  align-content: space-evenly;
  gap: max(6px, calc(0.5vh + 2px));
}

.okx-account-page.is-stats .lp-seg__cell {
  min-height: 0;
  height: auto;
}

.okx-account-page.is-stats .lp-seg__tick {
  height: clamp(22px, calc(2.1vh + 6px), 30px);
  max-height: 30px;
  border-radius: 8px;
  padding: 0 6px;
  box-sizing: border-box;
}

.okx-account-page.is-stats .lp-seg__sym {
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0;
}

.okx-account-page.is-stats .lp-seg-caption {
  flex: 0 0 auto;
  margin-top: calc(0.4% + 2px);
}

.okx-account-page.is-stats .lp-equity-actions {
  flex: 0 0 auto;
  margin-top: auto;
  padding: max(8px, calc(0.9vh + 2px)) 0 0;
}

.okx-account-page.is-stats .lp-card--index-combined {
  display: flex;
  flex-direction: column;
  justify-content: stretch;
  align-items: stretch;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  cursor: pointer;
}

.okx-account-page.is-stats .lp-card--index-combined .lp-card-kicker {
  cursor: default;
}

.okx-account-page.is-stats .lp-card--index-combined:focus-visible {
  outline: 2px solid rgba(46, 143, 124, 0.55);
  outline-offset: 2px;
}

.okx-account-page.is-stats .lp-index-num {
  font-size: clamp(22px, 2.8vh, 32px);
  margin-top: max(6px, calc(0.7vh + 4px));
  margin-bottom: 0;
  line-height: 1.1;
}

.okx-account-page.is-stats .lp-index-topvol-wrap {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: stretch;
  margin-top: max(6px, calc(0.7vh + 4px));
}

.okx-account-page.is-stats .lp-index-topvol {
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: space-evenly;
  gap: 0;
}

.okx-account-page.is-stats .lp-index-topvol__row {
  flex: 1 1 auto;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  line-height: 1.2;
  min-height: max-content;
  padding: max(8px, calc(0.9vh + 2px)) 0;
  box-sizing: border-box;
  border-bottom: 1px solid rgba(255, 255, 255, 0.45);
}

.okx-account-page.is-stats .lp-index-topvol__row:last-child {
  border-bottom: 0;
}

.okx-account-page.is-stats .lp-index-topvol__name,
.okx-account-page.is-stats .lp-index-topvol__pct {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
}

.okx-account-page.is-stats .lp-card--chart {
  min-height: 0;
}

.okx-account-page.is-stats .lp-hero-chart-wrap {
  flex: 1 1 auto;
  min-height: 0 !important;
  height: calc(100% - 1.6em);
  margin-top: max(6px, calc(0.7vh + 4px));
  position: relative;
  display: flex;
  flex-direction: column;
}
.okx-account-page.is-stats .lp-hero-chart-wrap .lp-hero-chart {
  flex: 1 1 auto;
  min-height: 0 !important;
  height: 100%;
  margin-top: 0;
}
.lp-hero-chart-wrap,
.okx-stats-chart-wrap {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
}
.okx-account-page.is-stats .lp-ctrl-list {
  flex: 1 1 auto;
  min-height: 0;
  margin-top: max(6px, calc(0.7vh + 4px));
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-evenly;
  gap: 0;
}

.okx-account-page.is-stats .lp-ctrl-row {
  flex: 1 1 auto;
  min-height: max-content;
  padding: max(8px, calc(0.9vh + 2px)) 0;
  box-sizing: border-box;
  align-items: center;
}

.okx-account-page.is-stats .lp-ctrl-row__text,
.okx-account-page.is-stats .lp-ctrl-row__label {
  display: flex;
  align-items: center;
  line-height: 1.2;
  margin: 0;
}

.okx-account-page.is-stats .lp-ctrl-note {
  flex: 0 0 auto;
  margin-top: 0;
  padding: max(6px, calc(0.6vh + 2px)) 0;
}

.okx-account-page.is-stats .lp-ctrl-actions {
  flex: 0 0 auto;
  flex-shrink: 0;
  min-height: max-content;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: stretch;
  padding: max(8px, calc(0.9vh + 2px)) 0 0;
  margin-top: 0;
  box-sizing: border-box;
}

.okx-account-page.is-stats .lp-ctrl-actions .lp-pill-btn {
  width: 100%;
}

/* ===== 中间指标：外壳按百分比，圆环不压瘫 ===== */
.okx-account-page.is-stats .lp-metric-row {
  flex: 1 1 auto;
  margin-top: 0;
  gap: calc(0.7% + 4px);
  height: 100%;
  min-height: 0;
  align-items: stretch;
}

.okx-account-page.is-stats .lp-metric {
  height: 100%;
  min-height: 0;
  padding: calc(2.2% + 4px) calc(1.4% + 6px) calc(1.6% + 4px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: visible;
}

.okx-account-page.is-stats .lp-donut {
  flex: 0 0 auto;
  --okx-donut: clamp(64px, 9vh, 86px);
  width: var(--okx-donut);
  height: var(--okx-donut);
}

.okx-account-page.is-stats .lp-donut__hole {
  width: 67.44%;
  height: 67.44%;
  font-size: clamp(13px, 1.7vh, 16px);
}

.okx-account-page.is-stats .lp-metric__body {
  flex: 0 0 auto;
  margin-top: calc(1.2% + 3px);
}

/* 现金金额与其他指标说明（如「样本 12」）同一档，不再用突出大号金额。 */
.okx-account-page.is-stats .lp-metric__amount {
  margin-top: 2px;
  font-size: 11px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  color: var(--lp-muted);
}

/* ===== 下排图表：标题区 auto，绘图区 calc 吃满剩余 ===== */
.okx-account-page.is-stats .okx-account-tab-body--stats {
  height: 100%;
  min-height: 0;
  flex: 1 1 auto;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: calc(0.5% + 2px);
}

.okx-account-page.is-stats .okx-account-tab-head {
  flex: 0 0 auto;
  gap: calc(0.5% + 4px);
}

.okx-account-page.is-stats .okx-stats-grid {
  flex: 1 1 auto;
  min-height: 0;
  height: calc(100% - 2em);
  gap: calc(0.7% + 4px);
  grid-template-columns: 1fr 1fr;
  grid-template-rows: minmax(0, 1fr);
}

.okx-account-page.is-stats .okx-stats-card {
  padding: calc(1.6% + 4px) calc(2.2% + 6px) calc(1.2% + 4px);
  box-sizing: border-box;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.okx-account-page.is-stats .okx-stats-card .lp-card-kicker,
.okx-account-page.is-stats .okx-stats-card .lp-card-hint {
  flex: 0 0 auto;
}

.okx-account-page.is-stats .okx-stats-card .lp-card-hint,
.okx-account-page.is-stats .okx-stats-card__hint {
  margin-top: 0.3%;
  margin-bottom: 0.4%;
  line-height: 1.25;
}

.okx-account-page.is-stats .okx-stats-chart-wrap,
.okx-account-page.is-stats .okx-stats-dual-pie {
  flex: 1 1 auto;
  min-height: 0;
  height: calc(100% - 1.6em);
  margin-top: 0.4%;
}
.okx-account-page.is-stats .okx-stats-chart-wrap .okx-stats-chart {
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
}

.okx-account-page.is-stats .okx-stats-chart--half {
  height: auto;
}

.okx-clear-local-btn {
  flex-shrink: 0;
}

/* 短屏：下排两图一行均分宽度，避免 2×2 把每张图裁得过扁。 */
@media (max-height: 960px) {
  .okx-account-page.is-stats .okx-stats-grid {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: minmax(0, 1fr);
  }

  .okx-account-page.is-stats .okx-stats-card .lp-card-hint,
  .okx-account-page.is-stats .okx-stats-card__hint {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

@media (max-height: 960px) {
  .okx-account-page.is-stats .lp-metric {
    padding: calc(1.1% + 3px) calc(1.2% + 5px) calc(0.9% + 3px);
  }

  .okx-account-page.is-stats .lp-metric__body {
    margin-top: calc(0.7% + 2px);
  }
}

@media (max-height: 800px) {
  .okx-account-page.is-stats .okx-account-tab-head {
    gap: 6px;
  }

  .okx-account-page.is-stats .lp-metric {
    padding: calc(0.8% + 2px) calc(1% + 4px) calc(0.7% + 2px);
  }
}
</style>
