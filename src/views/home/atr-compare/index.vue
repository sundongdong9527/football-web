<template>
  <div class="atr-compare-root lp-glass-page" v-loading="loading" element-loading-text="加载对照数据...">
    <div class="lp-glass-shell">
      <div class="atr-head lp-glass-head">
        <div class="lp-glass-head__titles">
          <h1 class="lp-glass-head__title">{{ comparePageTitle }}</h1>
        </div>
        <div class="atr-head-actions lp-glass-head__actions">
          <el-input
            v-model="labelQuery"
            clearable
            size="default"
            placeholder="档名模糊查询（默认全部）"
            class="atr-label-query"
          />
          <div class="atr-equity-filter">
            <span class="atr-equity-label">终资</span>
            <el-input
              v-model="finalMin"
              clearable
              size="default"
              placeholder="最小"
              class="atr-equity-input"
            />
            <span class="atr-equity-sep">~</span>
            <el-input
              v-model="finalMax"
              clearable
              size="default"
              placeholder="最大"
              class="atr-equity-input"
            />
          </div>
          <el-tag v-if="labelQuery.trim() || finalMin.trim() || finalMax.trim()" type="info" effect="plain" size="large" class="atr-filter-count">
            {{ runTotal }}/{{ runTotalAll }}
          </el-tag>
          <button
            type="button"
            class="lp-pill-btn atr-fav-filter-btn"
            :class="{ 'is-on': onlyFavorites }"
            @click="toggleOnlyFavorites"
          >
            只看收藏
          </button>
          <button
            type="button"
            class="lp-pill-btn atr-progress-btn"
            @click="openProgressDialog"
          >
            <span v-if="progressLive.running" class="atr-prog-dot" aria-hidden="true"></span>
            进度
            <span v-if="progressLive.running" class="atr-prog-btn-pct">{{ progressPercentLabel }}</span>
          </button>
          <button type="button" class="lp-pill-btn" :disabled="loading" @click="loadCompare">
            {{ loading ? '刷新中…' : '刷新' }}
          </button>
        </div>
      </div>
    </div>


    <el-dialog
      v-model="helpVisible"
      width="720px"
      top="8vh"
      class="atr-help-dialog lp-glass-dialog"
      destroy-on-close
      @closed="helpItem = null"
    >
      <template #header>
        <div class="atr-help-head">
          <div class="atr-help-head-title">规则说明</div>
          <el-tag v-if="helpItem" type="warning" effect="plain" size="small" class="atr-help-head-tag">
            {{ helpItem.title }}
          </el-tag>
        </div>
      </template>
      <div v-if="helpItem" class="atr-help-body">
        <section v-for="sec in helpItem.sections" :key="sec.key" class="atr-help-sec">
          <div class="atr-help-sec-h">
            <span class="atr-help-sec-dot" :class="'dot-' + sec.key"></span>
            <span>{{ sec.title }}</span>
          </div>
          <ul class="atr-help-list">
            <li v-for="(line, i) in sec.lines" :key="i">
              <code v-if="line.code" class="atr-help-code">{{ line.code }}</code>
              <span v-if="line.text" :class="{ 'atr-help-muted': line.muted }">{{ line.text }}</span>
            </li>
          </ul>
        </section>
        <div v-if="helpItem.note" class="atr-help-foot">{{ helpItem.note }}</div>
      </div>
    </el-dialog>

    <el-dialog
      v-model="progressVisible"
      width="640px"
      top="12vh"
      class="atr-progress-dialog lp-glass-dialog"
      destroy-on-close
      @closed="onProgressDialogClosed"
    >
      <template #header>
        <div class="atr-prog-head">
          <div class="atr-prog-head-title">回测进度</div>
          <el-tag
            v-if="progressLive.running"
            type="success"
            effect="dark"
            size="small"
          >运行中</el-tag>
          <el-tag
            v-else-if="progressLive.finished"
            type="info"
            effect="plain"
            size="small"
          >已结束</el-tag>
          <el-tag v-else type="info" effect="plain" size="small">空闲</el-tag>
          <span class="atr-prog-head-hint">每 {{ progressPollSec }}s 自动刷新</span>
        </div>
      </template>

      <div v-loading="progressLoading" class="atr-prog-body">
        <div v-if="!progressLive.running && !progressHasSnapshot" class="atr-prog-idle">
          <div class="atr-prog-idle-title">当前没有在跑的回测</div>
          <div class="atr-prog-idle-sub">后台空闲时这里会显示这句；有任务时会显示档名、百分比与当前 tick。</div>
        </div>

        <template v-else>
          <div class="atr-prog-meta">
            <div class="atr-prog-row">
              <span class="atr-prog-k">档名 / 策略</span>
              <span class="atr-prog-v">{{ progressStrategyLabel }}</span>
            </div>
            <div class="atr-prog-row" v-if="progressLive.strategy">
              <span class="atr-prog-k">策略 ID</span>
              <code class="atr-prog-code">{{ progressLive.strategy }}</code>
            </div>
            <div class="atr-prog-row">
              <span class="atr-prog-k">回测窗口</span>
              <span class="atr-prog-v">{{ progressWindowLabel }}</span>
            </div>
            <div class="atr-prog-row">
              <span class="atr-prog-k">当前 tick</span>
              <span class="atr-prog-v">{{ progressLive.currentTick || "—" }}</span>
            </div>
            <div class="atr-prog-row">
              <span class="atr-prog-k">已用时</span>
              <span class="atr-prog-v">{{ progressElapsedLabel }}</span>
            </div>
            <div class="atr-prog-row">
              <span class="atr-prog-k">权益 / 持仓</span>
              <span class="atr-prog-v">
                <template v-if="progressLive.capital != null">终资约 {{ fmtNum(Number(progressLive.capital), 2) }}</template>
                <template v-else>—</template>
                <span class="muted"> · 持仓 {{ progressLive.openPositions ?? 0 }}</span>
              </span>
            </div>
          </div>

          <div class="atr-prog-bar-wrap">
            <el-progress
              v-if="progressIndeterminate"
              :percentage="100"
              :indeterminate="true"
              :duration="8"
              :stroke-width="14"
              striped
              striped-flow
            />
            <el-progress
              v-else
              :percentage="progressPercent"
              :status="progressBarStatus"
              :stroke-width="14"
              :striped="progressLive.running"
              :striped-flow="progressLive.running"
            />
            <p class="atr-prog-percent">{{ progressPercentLabel }}</p>
            <p class="atr-prog-detail">{{ progressDetailText }}</p>
          </div>

          <div v-if="progressQueue.length" class="atr-prog-queue">
            <div class="atr-prog-queue-title">多档队列（{{ progressLive.strategyIndex || 0 }}/{{ progressLive.strategyCount || progressQueue.length }}）</div>
            <ul class="atr-prog-queue-list">
              <li
                v-for="(q, qi) in progressQueue"
                :key="q.id + '-' + qi"
                :class="{
                  'is-current': qi + 1 === (progressLive.strategyIndex || 0),
                  'is-done': qi + 1 < (progressLive.strategyIndex || 0),
                }"
              >
                <span class="atr-prog-qi">{{ qi + 1 }}</span>
                <span class="atr-prog-qlabel">{{ q.label }}</span>
                <el-tag size="small" effect="plain" :type="queueTagType(qi)">{{ queueTagText(qi) }}</el-tag>
              </li>
            </ul>
          </div>

          <div v-if="!progressLive.running && progressHasSnapshot" class="atr-prog-idle atr-prog-idle--soft">
            当前没有在跑的回测（上方为最近一次快照）
          </div>
        </template>
      </div>

      <template #footer>
        <el-button @click="refreshProgressOnce" :loading="progressLoading">立即刷新</el-button>
        <el-button type="primary" @click="progressVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <div class="lp-glass-shell lp-glass-shell--lower atr-body-shell">
      <el-table
        ref="atrTableRef"
        :data="runs"
        stripe
        border
        height="100%"
        class="atr-table"
        highlight-current-row
        :row-class-name="liveAppliedRowClassName"
        :default-sort="{ prop: 'createdAt', order: 'descending' }"
        @sort-change="onRunSortChange"
      >
        <el-table-column class-name="atr-fav-col" label="" width="52" align="center">
          <template #default="{ row }">
            <button
              type="button"
              class="atr-fav-btn"
              :class="{ 'is-on': !!row.favorited }"
              :title="row.favorited ? '取消收藏' : '收藏'"
              :aria-label="row.favorited ? '取消收藏' : '收藏'"
              :aria-pressed="row.favorited ? 'true' : 'false'"
              @click.stop="toggleFavorite(row)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.1 6.6 20l1-6.1L3.2 9.6l6.1-.9L12 3.2z" />
              </svg>
            </button>
          </template>
        </el-table-column>
        <el-table-column prop="label" label="档名" min-width="260" show-overflow-tooltip>
          <template #default="{ row }">
            <el-tag type="warning" effect="plain" class="atr-label-link" @click.stop="openOrders(row)">{{ row.label }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" min-width="168" align="center" sortable="custom">
          <template #header>
            <el-tooltip content="本档当前结果对应回测的提交启动时间（北京时间）；无记录显示—" placement="top"><span>创建时间</span></el-tooltip>
          </template>
          <template #default="{ row }">
            <span v-if="row.createdAt">{{ row.createdAt }}</span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="backtestDays" label="回测天数" min-width="100" align="right" sortable="custom">
          <template #header>
            <el-tooltip content="该档回测窗口的历日天数（含起止当天）" placement="top"><span>回测天数</span></el-tooltip>
          </template>
          <template #default="{ row }">
            <span v-if="runBacktestDays(row) != null">{{ formatBacktestDays(runBacktestDays(row)) }}</span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="initialCapital" label="起资" min-width="90" align="right" sortable="custom">
          <template #default="{ row }">{{ fmtNum(row.initialCapital, 0) }}</template>
        </el-table-column>
        <el-table-column prop="margin" label="保证金" min-width="90" align="right" sortable="custom">
          <template #default="{ row }">{{ fmtNum(row.margin, 0) }}</template>
        </el-table-column>
        <el-table-column prop="finalCapital" label="终资" min-width="100" align="right" sortable="custom">
          <template #default="{ row }">
            <span :class="returnPctTone(row.returnPct)">{{ fmtNum(row.finalCapital, 1) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="returnPct" label="收益%" min-width="100" align="right" sortable="custom">
          <template #default="{ row }">
            <span :class="returnPctTone(row.returnPct)">{{ fmtPct(row.returnPct) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="winRatePct" label="胜率" min-width="90" align="right" sortable="custom">
          <template #default="{ row }">
            <span :class="winRateTone(row.winRatePct)">{{ fmtNum(row.winRatePct, 1) }}%</span>
          </template>
        </el-table-column>
        <el-table-column prop="trades" label="笔数" min-width="80" align="right" sortable="custom" />
        <el-table-column prop="avgHoldDays" label="持仓天数" min-width="100" align="right" sortable="custom">
          <template #header>
            <el-tooltip content="平均持仓天数：各订单 (平仓时间−开仓时间)/86400 的算术平均" placement="top">
              <span>持仓天数</span>
            </el-tooltip>
          </template>
          <template #default="{ row }">
            <span v-if="row.avgHoldDays != null">{{ fmtHoldDays(row.avgHoldDays) }}</span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="maxDrawdownPct" label="回撤" min-width="90" align="right" sortable="custom">
          <template #default="{ row }">
            <span :class="drawdownTone(row.maxDrawdownPct)">{{ fmtNum(row.maxDrawdownPct, 1) }}%</span>
          </template>
        </el-table-column>
        <el-table-column label="" min-width="230" fixed="right" align="center">
          <template #default="{ row }">
            <el-button
              class="atr-apply-btn"
              link
              type="success"
              :disabled="!liveApplyTarget(row) || applyingRunId === row.runId"
              :title="liveApplyTarget(row) ? undefined : applyDisabledReason(row)"
              @click.stop="confirmApplyLiveStrategy(row)"
            >应用</el-button>
            <el-button link type="primary" @click.stop="openHelp(row)">说明</el-button>
            <el-button link type="primary" @click.stop="openOrders(row)">订单</el-button>
            <el-button link type="danger" @click.stop="confirmDeleteRun(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="atr-compare-pager">
        <el-pagination
          v-model:current-page="runPage"
          v-model:page-size="runPageSize"
          :total="runTotal"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          background
          @current-change="onRunPageChange"
          @size-change="onRunPageSizeChange"
        />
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
            <div class="atr-overview-meta" v-if="currentRun">
              <el-tag effect="plain" size="large" class="atr-ov-label-tag">{{ currentRun.label }}</el-tag>
              <el-select
                v-model="overviewSymbol"
                size="default"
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
              <el-radio-group v-model="overviewGrain" size="default" class="atr-ov-grain" @change="onOverviewGrainChange">
                <el-radio-button label="day" value="day">按日</el-radio-button>
                <el-radio-button label="month" value="month">按月</el-radio-button>
              </el-radio-group>
              <span>终资 {{ fmtNum(overviewStats.finalCapital, 2) }}</span>
              <span>净盈亏 {{ fmtNum(overviewStats.netPnl, 2) }}</span>
              <span :class="winRateTone(overviewStats.winRatePct)">胜率 {{ fmtNum(overviewStats.winRatePct, 2) }}%</span>
              <span>笔数 {{ overviewStats.trades }}</span>
              <span :class="drawdownTone(overviewStats.maxDrawdownPct)">回撤 {{ fmtNum(overviewStats.maxDrawdownPct, 2) }}%</span>
              <el-tag type="info" effect="plain" size="large" class="atr-ov-count-tag">
                {{ overviewSymbol ? overviewSymbolShort : '全部' }} · {{ overviewStats.trades }} 笔
              </el-tag>
            </div>
            <el-card shadow="never" class="atr-ov-card atr-ov-equity-card">
              <template #header>
                <div class="atr-ov-card-head">
                  <span>资产总额曲线</span>
                  <span class="atr-ov-card-sub">{{ overviewGrain === 'month' ? '按月收盘权益' : '按日收盘权益' }} · 滚轮缩放</span>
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
              v-model="instFilter"
              clearable
              filterable
              placeholder="合约"
              class="atr-inst"
              @change="onInstFilterChange"
            >
              <el-option label="全部合约" value="" />
              <el-option
                v-for="s in overviewSymbolOptions"
                :key="s.value"
                :label="s.label"
                :value="s.value"
              />
            </el-select>
            <el-select
              v-model="sideFilter"
              clearable
              placeholder="方向"
              class="atr-side"
              @change="reloadOrders(true)"
            >
              <el-option label="全部方向" value="" />
              <el-option label="LONG" value="LONG" />
              <el-option label="SHORT" value="SHORT" />
            </el-select>
            <el-select
              v-model="reasonFilter"
              clearable
              filterable
              placeholder="平仓原因"
              class="atr-reason"
              @change="reloadOrders(true)"
            >
              <el-option label="全部原因" value="" />
              <el-option
                v-for="r in reasonFilterOptions"
                :key="r.value"
                :label="r.label"
                :value="r.value"
              />
            </el-select>
            <el-tag type="info" effect="plain">{{ orderTotal }} 笔</el-tag>
            <el-button :loading="ordersLoading" @click="reloadOrders(false, true)">重载</el-button>
            <span class="atr-hint">点击订单行或「曲线」查看 K 线开平仓</span>
          </div>

          <el-table
            v-loading="ordersLoading"
            :data="orders"
            stripe
            border
            height="100%"
            size="small"
            class="atr-orders-table"
            highlight-current-row
            @row-click="openOrderChart"
            @sort-change="onSortChange"
          >
            <el-table-column prop="i" label="#" width="60" />
            <el-table-column prop="inst" label="合约" min-width="140" show-overflow-tooltip />
            <el-table-column prop="side" label="方向" width="80">
              <template #default="{ row }">
                <el-tag :type="row.side === 'LONG' ? 'success' : 'danger'" size="small">
                  {{ row.side }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="sleeve" label="袖套" width="80" align="center">
              <template #default="{ row }">
                <el-tag v-if="row.sleeve === 'Y15'" type="warning" size="small">Y15</el-tag>
                <el-tag v-else-if="row.sleeve === 'NC'" type="success" size="small">NC</el-tag>
                <span v-else class="muted">—</span>
              </template>
            </el-table-column>
            <el-table-column prop="openTime" label="开仓时间" min-width="150" sortable="custom" />
            <el-table-column prop="closeTime" label="平仓时间" min-width="150" />
            <el-table-column label="持仓天数" min-width="100" align="right" sortable="custom" prop="holdDays">
              <template #default="{ row }">
                <span v-if="row.holdDays != null">{{ fmtHoldDays(row.holdDays) }}</span>
                <span v-else class="muted">—</span>
              </template>
            </el-table-column>
            <el-table-column label="开仓价" min-width="100" align="right">
              <template #default="{ row }">{{ fmtPx(row.openPx) }}</template>
            </el-table-column>
            <el-table-column label="平仓价" min-width="100" align="right">
              <template #default="{ row }">{{ fmtPx(row.closePx) }}</template>
            </el-table-column>
            <el-table-column label="保证金" min-width="80" align="right">
              <template #default="{ row }">{{ fmtNum(row.margin, 2) }}</template>
            </el-table-column>
            <el-table-column label="杠杆" width="70" align="right">
              <template #default="{ row }">{{ row.leverage }}×</template>
            </el-table-column>
            <el-table-column label="名义" min-width="90" align="right">
              <template #default="{ row }">{{ fmtNum(row.notional, 2) }}</template>
            </el-table-column>
            <el-table-column prop="pnl" label="盈亏" min-width="100" align="right" sortable="custom">
              <template #default="{ row }">
                <span :class="tone(row.pnl)">{{ fmtNum(row.pnl, 2) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="盈亏%" min-width="90" align="right">
              <template #default="{ row }">
                <span :class="tone(row.pnlPct)">{{ fmtPct((row.pnlPct || 0) * 100) }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="reason" label="平仓原因" min-width="130" show-overflow-tooltip />
            <el-table-column label="开仓前资金" min-width="110" align="right">
              <template #default="{ row }">{{ fmtNum(row.capBefore, 2) }}</template>
            </el-table-column>
            <el-table-column label="平仓后资金" min-width="110" align="right">
              <template #default="{ row }">{{ fmtNum(row.capAfter, 2) }}</template>
            </el-table-column>
            <el-table-column label="" width="72" fixed="right" align="center">
              <template #default="{ row }">
                <el-button link type="primary" @click.stop="openOrderChart(row)">曲线</el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="atr-pager">
            <el-pagination
              v-model:current-page="page"
              v-model:page-size="pageSize"
              :total="orderTotal"
              :page-sizes="[50, 100, 200, 500]"
              layout="total, sizes, prev, pager, next"
              background
              @current-change="reloadOrders(false)"
              @size-change="onPageSizeChange"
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
      destroy-on-close
      class="atr-chart-dialog lp-glass-dialog"
      @closed="onChartClosed"
    >
      <div class="atr-chart-meta" v-if="chartOrder">
        <el-tag :type="chartOrder.side === 'LONG' ? 'success' : 'danger'" size="small">
          {{ chartOrder.side }}
        </el-tag>
        <span>{{ chartOrder.inst }}</span>
        <span>开 {{ chartOrder.openTime || '—' }}</span>
        <span>平 {{ chartOrder.closeTime || '—' }}</span>
        <span>持仓 {{ chartOrder.holdDays != null ? fmtHoldDays(chartOrder.holdDays) : '—' }} 天</span>
        <span :class="tone(chartOrder.pnl)">盈亏 {{ fmtNum(chartOrder.pnl, 2) }}</span>
        <span v-if="chartOrder.sleeve">{{ chartOrder.sleeve }}</span>
        <span class="muted">{{ chartOrder.reason || '' }}</span>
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
          :orders="chartTradeOrders"
          :selected-order-id="chartOrderId"
          :detail="chartDetail"
          :chart-title="chartOrder?.inst || ''"
          show-bar-type-switcher
          :show-volume-price-ratio-chart="false"
          :show-large-peak-line="false"
          marker-label-mode="trade"
          fit-trade-window-zoom
        />
        <div v-else-if="!chartLoading" class="atr-chart-empty">暂无 K 线数据</div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import echarts from '@/common/echarts';
import type { ECharts } from 'echarts/core';
import { ElMessage, ElMessageBox } from 'element-plus';
import { get, post, del } from '@/utils/http/axios';
import { getToken } from '@/utils/auth';
import TradeKlinePanel from '../trade-record/components/TradeKlinePanel.vue';
import type { TradeOrder } from '../trade-record/mockData';

type RunRow = {
  runId: string;
  strategy?: string;
  label: string;
  group?: string;
  groupId?: string;
  createdAt?: string | null;
  initialCapital: number;
  margin: number;
  leverage: number;
  finalCapital: number;
  returnPct: number;
  winRatePct: number;
  trades: number;
  maxDrawdownPct: number;
  maxWin?: number;
  avgTrade?: number;
  approxFinalExTop5?: number;
  atrTakeProfitR?: number | null;
  window?: string;
  description?: string;
  backtestDays?: number | null;
  avgHoldDays?: number | null;
  ruleProfileId?: string | null;
  liveStrategyKey?: string | null;
  liveStrategyName?: string | null;
  favorited?: boolean;
  favoriteKey?: string | null;
  canApply?: boolean;
  applyReady?: boolean;
  cannotApplyReason?: string | null;
  help?: RuleHelp | null;
  ruleConfig?: Record<string, unknown> | null;
};

type OrderRow = {
  i: number;
  id?: string;
  openTime: string;
  closeTime: string;
  holdDays?: number | null;
  inst: string;
  side: string;
  openPx: number;
  closePx: number;
  qty: number;
  notional: number;
  margin: number;
  leverage: number;
  pnl: number;
  pnlPct: number;
  reason: string;
  sleeve?: string | null;
  capBefore: number;
  capAfter: number;
  status: string;
  openFee?: number | null;
  closeFee?: number | null;
  fundingFee?: number | null;
};

type ApiEnvelope<T> = {
  result?: boolean;
  msg?: string;
  data?: T;
};

type ComparePayload = {
  title?: string;
  window?: string;
  universe?: string;
  note?: string;
  runs?: RunRow[];
  total?: number;
  totalAll?: number;
  favoriteKeys?: string[];
  onlyFavorites?: boolean;
};

type OrdersPayload = {
  list?: OrderRow[];
  total?: number;
  page?: number;
  pageSize?: number;
  runId?: string;
};

type ChartBarType = '1d' | '4h' | '1h' | '15m' | '5m';

type OrderDetail = {
  id?: string | number;
  instId?: string;
  side?: string;
  openTime?: string | null;
  closeTime?: string | null;
  openPrice?: number | string | null;
  closePrice?: number | string | null;
  barType?: string | null;
  signalBarCount?: number | string | null;
  klineData?: Array<Record<string, unknown>>;
  allPeaks?: Array<Record<string, unknown>>;
  [key: string]: unknown;
};

/** 按档隔离的内存 LRU 缓存：总览订单 / 详情分页 / K 线。key 含 run 指纹，切档不会串数据。 */
const VIEW_CACHE_MAX = { overview: 24, detail: 48, chart: 36 };

function lruGet<T>(map: Map<string, T>, key: string): T | undefined {
  const v = map.get(key);
  if (v === undefined) return undefined;
  map.delete(key);
  map.set(key, v);
  return v;
}

function lruSet<T>(map: Map<string, T>, key: string, value: T, max: number) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > max) {
    const first = map.keys().next().value as string | undefined;
    if (first == null) break;
    map.delete(first);
  }
}

function evictCacheByRunId(map: Map<string, unknown>, runId: string) {
  const head = `${encodeURIComponent(String(runId).trim())}|`;
  for (const k of [...map.keys()]) {
    const body = k.startsWith('ov:') || k.startsWith('od:') || k.startsWith('ch:') ? k.slice(3) : k;
    if (body.startsWith(head)) map.delete(k);
  }
}

/** 同一 runId 若重跑（创建时间/笔数/终资变化）视为新数据，旧缓存自动失效。字段 encode 避免时间里的冒号拆坏 key。 */
function runCacheFp(row: Pick<RunRow, 'runId' | 'createdAt' | 'trades' | 'finalCapital'>): string {
  return [row.runId, row.createdAt ?? '', row.trades ?? '', row.finalCapital ?? '']
    .map((x) => encodeURIComponent(String(x ?? '').trim()))
    .join('|');
}

function cacheFpFromKey(key: string): string {
  const body = key.startsWith('ov:') || key.startsWith('od:') || key.startsWith('ch:') ? key.slice(3) : key;
  if (key.startsWith('od:')) {
    const i = body.indexOf(':p=');
    return i >= 0 ? body.slice(0, i) : body;
  }
  if (key.startsWith('ch:')) {
    const i = body.indexOf('::');
    return i >= 0 ? body.slice(0, i) : body;
  }
  return body;
}

function overviewCacheKey(row: Pick<RunRow, 'runId' | 'createdAt' | 'trades' | 'finalCapital'>): string {
  return `ov:${runCacheFp(row)}`;
}

function detailCacheKey(
  row: Pick<RunRow, 'runId' | 'createdAt' | 'trades' | 'finalCapital'>,
  pageNo: number,
  ps: number,
  sp: string,
  so: string,
  side: string,
  inst: string,
  reason: string,
): string {
  return `od:${runCacheFp(row)}:p=${pageNo}:ps=${ps}:sp=${sp}:so=${so}:side=${side}:inst=${inst}:q=${reason}`;
}

function chartCacheKey(
  row: Pick<RunRow, 'runId' | 'createdAt' | 'trades' | 'finalCapital'>,
  orderId: string,
  barType: string,
): string {
  return `ch:${runCacheFp(row)}::${encodeURIComponent(orderId)}::${encodeURIComponent(barType)}`;
}

const overviewCache = new Map<string, OrderRow[]>();
const detailCache = new Map<string, { list: OrderRow[]; total: number }>();
const chartCache = new Map<string, OrderDetail>();
let overviewReqSeq = 0;
let ordersReqSeq = 0;
let chartReqSeq = 0;

function evictCachesForRun(runId: string) {
  if (!runId) return;
  evictCacheByRunId(overviewCache, runId);
  evictCacheByRunId(detailCache, runId);
  evictCacheByRunId(chartCache, runId);
}

function evictStaleViewCaches(liveRuns: RunRow[]) {
  const live = new Set(liveRuns.map((r) => runCacheFp(r)));
  const keep = (key: string) => live.has(cacheFpFromKey(key));
  for (const map of [overviewCache, detailCache, chartCache]) {
    for (const k of [...map.keys()]) {
      if (!keep(k)) map.delete(k);
    }
  }
}

function currentDetailKey(row: Pick<RunRow, 'runId' | 'createdAt' | 'trades' | 'finalCapital'>): string {
  return detailCacheKey(
    row,
    page.value,
    pageSize.value,
    sortProp.value || 'seq',
    sortOrder.value === 'ascending' ? 'asc' : 'desc',
    sideFilter.value || '',
    instFilter.value || '',
    reasonFilter.value.trim(),
  );
}

const loading = ref(false);
const meta = ref<{ title?: string; window?: string; universe?: string; note?: string }>({});
const COMPARE_PAGE_TITLE = '仓位回测对照';
/** 顶栏只显示「仓位回测对照」，去掉接口或旧文案里的「ATR /」前缀。 */
const comparePageTitle = computed(() => {
  const raw = String(meta.value?.title || '').trim();
  if (!raw) return COMPARE_PAGE_TITLE;
  const stripped = raw.replace(/^ATR\s*\/\s*/i, '').trim();
  return stripped || COMPARE_PAGE_TITLE;
});
const runs = ref<RunRow[]>([]);
/** 档名模糊关键字（不区分大小写）；空 = 显示全部 */
const labelQuery = ref('');
/** 终资筛选：空 = 不限；填数字则按区间过滤（含端点） */
const finalMin = ref('');
const finalMax = ref('');


type HelpLine = { text?: string; code?: string; muted?: boolean };
type HelpSection = { key: string; title: string; lines: HelpLine[] };
type RuleHelp = {
  key: string;
  title: string;
  sections: HelpSection[];
  note?: string;
};

const helpVisible = ref(false);
const helpItem = ref<RuleHelp | null>(null);
const dialogVisible = ref(false);
const dialogTab = ref<"overview" | "detail">("overview");
const currentRun = ref<RunRow | null>(null);
const overviewLoading = ref(false);
const overviewOrders = ref<OrderRow[]>([]);
/** 总览币种：空串=全部代币；否则为完整 instId */
const overviewSymbol = ref('');
const overviewGrain = ref<'day' | 'month'>('day');
const ovEquityRef = ref<HTMLElement | null>(null);
const ovTrendRef = ref<HTMLElement | null>(null);
const ovDailyCountRef = ref<HTMLElement | null>(null);
let ovEquityChart: ECharts | null = null;
let ovTrendChart: ECharts | null = null;
let ovDailyCountChart: ECharts | null = null;
const orders = ref<OrderRow[]>([]);
const orderTotal = ref(0);
const ordersLoading = ref(false);
const instFilter = ref('');
const sideFilter = ref('');
const reasonFilter = ref('');
const page = ref(1);
const pageSize = ref(100);
const sortProp = ref<'pnl' | 'holdDays' | 'closeTime' | 'openTime' | ''>('pnl');
const sortOrder = ref<'ascending' | 'descending' | null>('descending');

const chartVisible = ref(false);
const chartLoading = ref(false);
const chartOrder = ref<OrderRow | null>(null);
const chartDetail = ref<OrderDetail | null>(null);
const chartBarType = ref<ChartBarType>('4h');
const chartOrderId = ref<string | null>(null);

function parseEquityBound(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function createdAtKey(v?: string | null): number {
  if (!v) return Number.NEGATIVE_INFINITY;
  const t = Date.parse(String(v).replace(/-/g, '/'));
  return Number.isFinite(t) ? t : Number.NEGATIVE_INFINITY;
}

const runPage = ref(1);
const runPageSize = ref(20);
const runTotal = ref(0);
const runTotalAll = ref(0);
const runSortProp = ref('createdAt');
const runSortOrder = ref<'ascending' | 'descending' | null>('descending');
const onlyFavorites = ref(false);
const favoriteKeys = ref<string[]>([]);
let onlyFavoritesHydrated = false;
let favBusy = false;
let compareReqSeq = 0;
let filterDebounce: ReturnType<typeof setTimeout> | null = null;

function onRunSortChange(payload: { prop?: string; order?: 'ascending' | 'descending' | null }) {
  runSortProp.value = String(payload?.prop || 'createdAt');
  runSortOrder.value = payload?.order ?? null;
  runPage.value = 1;
  void loadCompare();
}

function onRunPageChange() {
  void loadCompare();
}

function onRunPageSizeChange() {
  runPage.value = 1;
  void loadCompare();
}

watch([labelQuery, finalMin, finalMax], () => {
  if (filterDebounce) clearTimeout(filterDebounce);
  filterDebounce = setTimeout(() => {
    runPage.value = 1;
    void loadCompare();
  }, 300);
});

/** 根据档名 / runId 生成中文规则说明（与页面显示名对齐）。 */
function explainRun(row: RunRow): RuleHelp {
  const label = String(row.label || row.runId || '未命名');
  const rid = String(row.runId || '');
  const r = row.atrTakeProfitR != null ? Number(row.atrTakeProfitR) : null;
  const init = row.initialCapital ?? 100;
  const mgn = row.margin ?? 20;
  const lev = row.leverage ?? 2;

  const isD5m =
    /D5M/i.test(label) ||
    rid.startsWith('d5m') ||
    /5m延迟|限价回撤/.test(String(row.group || ''));
  const isNative =
    /native4h|原生4h/i.test(label) ||
    /_n4h/.test(rid) ||
    /native4h/i.test(String(row.group || ''));
  const isLag = /D5M-lag|晚一根/i.test(label) || rid.includes('d5mlag');
  const isConf = /D5M-conf|确认/i.test(label) || rid.includes('d5mconf');
  const isPb2 = /PB2|≥2%|>=2%/.test(label) || rid.includes('pb2');
  const isPb =
    (!isPb2 && (/D5M-PB|限价回撤/.test(label) || rid.includes('_pb_'))) ||
    /d5m_m20_l2_25r_pb_n4h/.test(rid);
  const isS105 = /S15×1\.05|S15x1\.05/.test(label) || rid.includes('s105');
  const isS103fam = /S15×1\.03|S15x1\.03/.test(label) || /s103/.test(rid);
  const isF5y = /首5m阳/i.test(label) || rid.includes('s103y');
  const isAtr2 = /止损2×ATR|止损2xATR/i.test(label) || /atr2_n4h|s103_atr2/.test(rid);
  const isAtr13 = /止损1\.3×ATR/i.test(label) || /atr13|s103atr13/.test(rid);
  // 新双均线档（勿与旧斜率 slp 混淆）
  const isS10 =
    /SMA10\s*>\s*SMA15/i.test(label) ||
    /_s10_n4h|s10_n4h|m10_s10/i.test(rid) ||
    /M10_S10/i.test(String(row.strategy || ''));
  const isM10 =
    /maxOpen10|max10/i.test(label) ||
    /s103m10|m10_n4h|m10_bl5|m10_slp|m10_s10|slp_uw/i.test(rid) ||
    isS10;
  const isBl5 = /阴线低.*±5%|±5%/i.test(label) || rid.includes('bl5');
  // 旧斜率：SMA15[t]>SMA15[t-1]；排除 SMA10>SMA15 新档
  const isSlp =
    !isS10 &&
    (/斜率向上|SMA斜率|SMA15\[t\]\s*>\s*SMA15\[t-1\]/i.test(label) ||
      rid.includes('slp') ||
      /M10_SLP/i.test(String(row.strategy || '')));
  // 止盈/波动变体（细分；避免 sa 误匹配 sa15/samx）
  const isM10SlpNcSl20 =
    /m10slpnc20|m10slp_nc_sl20|M10_SLP_NC_SL20|SL20|保证金20%|至少亏.*20%/i.test(
      label + rid + String(row.strategy || ''),
    );
  const isM10SlpNcSl25 =
    !isM10SlpNcSl20 &&
    /m10slpnc25|m10slp_nc_sl25|M10_SLP_NC_SL25|SL25|保证金25%|至少亏.*25%/i.test(
      label + rid + String(row.strategy || ''),
    );
  const isM10SlpNcSl30 =
    !isM10SlpNcSl20 &&
    !isM10SlpNcSl25 &&
    /m10slpnc30|m10slp_nc_sl30|M10_SLP_NC_SL30|SL30|保证金30%|至少亏.*30%/i.test(
      label + rid + String(row.strategy || ''),
    );
  const isM10SlpNcSl40 =
    !isM10SlpNcSl20 &&
    !isM10SlpNcSl25 &&
    !isM10SlpNcSl30 &&
    /m10slpnc40|m10slp_nc_sl40|M10_SLP_NC_SL40|SL40|保证金40%|至少亏.*40%/i.test(
      label + rid + String(row.strategy || ''),
    );
  const isM10SlpNcCd12 =
    /m10slpnccd|m10slp_nc_cd12|M10_SLP_NC_CD12|CD12PB10|冷却12h|回调到信号价/i.test(
      label + rid + String(row.strategy || ''),
    );
  const isM10SlpNcBe =
    !isM10SlpNcCd12 &&
    /m10slpncbe|m10slp_nc_be|M10_SLP_NC_BE|M10Slp_NC_BE|slp_nc_be/i.test(
      label + rid + String(row.strategy || ''),
    );
  const blob = label + rid + String(row.strategy || '');
  const isY15W7Vo10 =
    /ncy15w7vo10|Y15W7VO10|NC_Y15W7VO10|Y15W7_VO10/i.test(blob);
  const isY15W7Vo20 =
    /ncy15w7vo20|Y15W7VO20|NC_Y15W7VO20|Y15W7_VO20/i.test(blob);
  const isY15W7V4 =
    /ncy15w7v4|Y15W7V4|NC_Y15W7V4|Y15W7_V4/i.test(blob);
  const isY15W7NlhSo2 =
    /ncy15w7so2|Y15W7NLHSO2|Y15W7SO2|NC_Y15W7NLHSO2/i.test(blob);
  const isY15W7NlhSo =
    !isY15W7NlhSo2 &&
    /ncy15w7so|Y15W7NLHSO|Y15W7SO|NC_Y15W7NLHSO/i.test(blob);
  const isY15W7NlhCh35 =
    /ncy15w7ch35|Y15W7NLHCH35|Y15W7CH35|NC_Y15W7NLHCH35/i.test(blob);
  const isY15W7NlhCh40 =
    /ncy15w7ch40|Y15W7NLHCH40|Y15W7CH40|NC_Y15W7NLHCH40/i.test(blob);
  const isY15W7NlhFc =
    /ncy15w7fc|Y15W7NLHFC|Y15W7FC|NC_Y15W7NLHFC/i.test(blob);
  const isY15W7NlhD15 =
    /ncy15w7d15|ncy15w7nlhd15|Y15W7NLHD15|Y15W7D15|NC_Y15W7NLHD15/i.test(blob);
  const isNcY15W78rP50Share =
    /ncy15p50sh|Y15W7NLH8RP50_SHARE100|NC\+Y15W7NLH8RP50合仓|8RP50合仓/i.test(blob);
  const isY15W7Nlh8rP50 =
    !isNcY15W78rP50Share &&
    /ncy15w78rp50|Y15W7NLH8RP50|Y15W78RP50|NC_Y15W7NLH8RP50/i.test(blob);
  const isY15W7Nlh8rP55 =
    /ncy15w78rp55|Y15W7NLH8RP55|Y15W78RP55|NC_Y15W7NLH8RP55/i.test(blob);
  const isY15W7Nlh8rSw2 =
    /ncy15w78rsw2|Y15W7NLH8RSW2|Y15W78RSW2|NC_Y15W7NLH8RSW2/i.test(blob);
  const isY15W7Nlh8rC45 =
    /ncy15w78rc45|Y15W7NLH8RC45|Y15W78RC45|NC_Y15W7NLH8RC45/i.test(blob);
  const isY15W7Nlh8rC50 =
    /ncy15w78rc50|Y15W7NLH8RC50|Y15W78RC50|NC_Y15W7NLH8RC50/i.test(blob);
  const isY15W7S20 =
    /ncy15w7s20|Y15W7S20|NC_Y15W7S20|Y15W7_S20/i.test(blob);
  const isNcY15W7NlhShare =
    !isNcY15W78rP50Share &&
    /ncy15w7nlhsh|Y15W7NLH_SHARE100|Y15W7NLHSH|NC\+Y15W7NLH合仓/i.test(blob);
  const isY15W7Nlh =
    !isNcY15W78rP50Share &&
    !isNcY15W7NlhShare &&
    !isY15W7NlhSo &&
    !isY15W7NlhSo2 &&
    !isY15W7NlhCh35 &&
    !isY15W7NlhCh40 &&
    !isY15W7NlhFc &&
    !isY15W7NlhD15 &&
    !isY15W7Nlh8rP50 &&
    !isY15W7Nlh8rP55 &&
    !isY15W7Nlh8rSw2 &&
    !isY15W7Nlh8rC45 &&
    !isY15W7Nlh8rC50 &&
    /ncy15w7nlh|Y15W7NLH|NC_Y15W7NLH|Y15W7_NLH/i.test(blob);
  const isY15W7V2 =
    !isY15W7Vo10 &&
    !isY15W7Vo20 &&
    !isY15W7V4 &&
    !isY15W7S20 &&
    !isY15W7Nlh &&
    /ncy15w7v2|Y15W7V2|NC_Y15W7V2|Y15W7_V2/i.test(blob);
  const isY15W7V3 =
    !isY15W7Vo10 &&
    !isY15W7Vo20 &&
    !isY15W7V4 &&
    !isY15W7S20 &&
    !isY15W7Nlh &&
    !isY15W7V2 &&
    !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 &&
    /ncy15w7v3|Y15W7V3|NC_Y15W7V3|Y15W7_V3/i.test(blob);
  const isY15W7Lh =
    !isY15W7V2 &&
    !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 &&
    !isY15W7V3 &&
    /ncy15w7lh|Y15W7LH|NC_Y15W7LH|Y15W7_LH/i.test(blob);
  const isY15W7Pv =
    !isY15W7V3 &&
    !isY15W7V2 &&
    !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 &&
    !isY15W7Lh &&
    /ncy15w7pv|Y15W7PV|NC_Y15W7PV|Y15W7_PV/i.test(blob);
  const isY15W7Ts =
    !isY15W7V3 &&
    !isY15W7V2 &&
    !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 &&
    !isY15W7Lh &&
    !isY15W7Pv &&
    /ncy15w7ts|Y15W7TS|NC_Y15W7TS|Y15W7_TS/i.test(blob);
  const isNcY15W7Share =
    !isY15W7Ts &&
    !isY15W7Pv &&
    !isY15W7Lh &&
    !isY15W7V3 &&
    !isY15W7V2 &&
    !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 &&
    !isY15W7Pv &&
    /ncy15w7sh|Y15W7_SHARE100|NC\+Y15W7合仓/i.test(blob);
  const isNcY15Share =
    isNcY15W7Share ||
    (!isNcY15W78rP50Share &&
    !isNcY15W7NlhShare &&
      /ncy15sh100|Y15A25_SHARE100|SHARE100|共用资金100|NC\+Y15A25合仓|一份资金100/i.test(blob));
  const isY15A25F =
    !isNcY15Share &&
    !isY15W7Ts &&
    !isY15W7Pv &&
    !isY15W7Lh &&
    !isY15W7V3 &&
    !isY15W7V2 &&
    !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 &&
    /ncy15a25f|Y15A25F|NC_Y15A25F|Y15FB|期满未成交则D5M补进|期满D5M补进/i.test(blob);
  const isY15A25 =
    !isNcY15Share &&
    !isY15W7Ts &&
    !isY15W7Pv &&
    !isY15W7Lh &&
    !isY15W7V3 &&
    !isY15W7V2 &&
    !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 &&
    !isY15A25F &&
    /ncy15a25|Y15A25|NC_Y15A25|止盈2\.5\s*[×x]\s*ATR/i.test(blob);
  const isY15A5 =
    !isNcY15Share &&
    !isY15W7Ts &&
    !isY15W7Pv &&
    !isY15W7Lh &&
    !isY15W7V3 &&
    !isY15W7V2 &&
    !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 &&
    !isY15A25F &&
    !isY15A25 &&
    /ncy15a5|Y15A5|NC_Y15A5|止盈5\s*[×x]\s*ATR/i.test(blob);
  const isY15 = !isNcY15Share && !isY15W7Ts &&
    !isY15W7Pv && !isY15W7Lh && !isY15W7V3 && !isY15W7V2 && !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 && (isY15A5 || isY15A25 || isY15A25F);
  const isM10SlpNc =
    !isNcY15Share &&
    !isY15W7Ts &&
    !isY15W7Pv &&
    !isY15W7Lh &&
    !isY15W7V3 &&
    !isY15W7V2 &&
    !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 &&
    !isM10SlpNcCd12 &&
    !isM10SlpNcBe &&
    !isM10SlpNcSl30 &&
    !isM10SlpNcSl20 && !isM10SlpNcSl25 && !isM10SlpNcSl30 && !isM10SlpNcSl40 &&
    /m10slp_nc|m10slpnc|M10_SLP_NC|M10SlpNc|s103m10slpnc|slp_nc_n4h/i.test(blob)
    && !/m10slpncbe|nc_be/i.test(label + rid);
  const isAmpA8l3W3Nc =
    !isM10SlpNcSl20 && !isM10SlpNcSl25 && !isM10SlpNcSl30 && !isM10SlpNcSl40 &&
    !isM10SlpNcCd12 &&
    !isM10SlpNcBe &&
    !isM10SlpNc &&
    /a8l3w3nc|A8L3_W3_NC|A8L3W3Nc|近3最低|L3±3%|a8l3nc/i.test(
      label + rid + String(row.strategy || ''),
    );
  const isAmpA8l8W3Nc =
    !isM10SlpNcSl20 && !isM10SlpNcSl25 && !isM10SlpNcSl30 && !isM10SlpNcSl40 &&
    !isM10SlpNcCd12 &&
    !isM10SlpNcBe &&
    !isM10SlpNc &&
    !isAmpA8l3W3Nc &&
    (/a8l8w3nc|A8L8_W3_NC|A8L8W3Nc|a8l8nc(?!x)/i.test(
      label + rid + String(row.strategy || ''),
    ) || (/近8最低|L8±3%/i.test(label + rid) && /无组合平仓|仅止损止盈平仓/i.test(label + rid)));
  const isAmpA8l8W3Cx =
    !isAmpA8l3W3Nc &&
    !isAmpA8l8W3Nc &&
    /a8l8w3cx|A8L8_W3_CX|A8L8W3Cx|条件组合平仓|a8l8cx|l8w3cx/i.test(
      label + rid + String(row.strategy || ''),
    );
  const isAmpA8lW3Nc =
    !isM10SlpNcSl20 && !isM10SlpNcSl25 && !isM10SlpNcSl30 && !isM10SlpNcSl40 &&
    !isM10SlpNcCd12 &&
    !isM10SlpNcBe &&
    !isM10SlpNc &&
    !isAmpA8l3W3Nc &&
    !isAmpA8l8W3Nc &&
    !isAmpA8l8W3Cx &&
    /a8l5w3nc|A8L5_W3_NC|A8L5W3Nc|无组合平仓|仅止损止盈平仓|nocombo|w3nc/i.test(
      label + rid + String(row.strategy || ''),
    );
  const isAmpA8lW3 =
    !isAmpA8l3W3Nc &&
    !isAmpA8l8W3Nc &&
    !isAmpA8l8W3Cx &&
    !isAmpA8lW3Nc &&
    /a8l5w3|A8L5_W3|A8L5W3|最多等3根4h|最多等3根/i.test(label + rid + String(row.strategy || ''));
  const isAmpA8l =
    !isAmpA8lW3 &&
    /slp_amp_a8l|AMP_A8L5|_amp_a8l5|振幅≥8%|L5±3%/i.test(label + rid + String(row.strategy || ''));
  const isAmp =
    !isAmpA8l &&
    /slp_amp|_amp_n4h|SLP_AMP|振幅绝对倍数/i.test(label + rid + String(row.strategy || '')) ||
    (/止损1\.5\s*[×x*]\s*smaAmp/.test(label) &&
      /止盈2\.5\s*[×x*]\s*smaAmp/.test(label) &&
      !/止损距|3\.75/.test(label));
  const isSa15 =
    !isAmp &&
    /SMA振幅\s*[×x*]\s*1\.5|振幅×1\.5|slp_sa15|SLP_SA15/i.test(label + rid + String(row.strategy || ''));
  const isSamx =
    /max\s*\(\s*1\.5\s*ATR|ATR与SMA振幅取大|slp_samx|SLP_SAMX/i.test(label + rid + String(row.strategy || ''));
  const isSa =
    !isAmp &&
    !isSa15 &&
    !isSamx &&
    (/SMA振幅|止损SMA振幅|slp_sa_n4h|_slp_sa_n4h/i.test(label + ' ' + rid) ||
      /SLP_SA(?!15|MX)/i.test(String(row.strategy || '')));
  const isTrl2 =
    /跟踪\s*2\.0|ATR跟踪2|slp_tr2|TRL2/i.test(label + rid + String(row.strategy || ''));
  const isTrl =
    !isTrl2 &&
    !isY15W7Ts &&
    !isY15W7Pv &&
    !isY15W7Lh &&
    !isY15W7V3 &&
    !isY15W7V2 &&
    !isY15W7V4 && !isY15W7Vo10 && !isY15W7Vo20 && !isY15W7Nlh && !isY15W7S20 &&
    (/ATR跟踪|跟踪止盈|slp_trl|_slp_trl_n4h/i.test(label + ' ' + rid) ||
      /SLP_TRL(?!2)/i.test(String(row.strategy || '')));
  const isSc =
    /分批|slp_sc|SLP_SC/i.test(label + rid + String(row.strategy || ''));
  const isLs =
    /多空都做|LONGSHORT|slp_ls|SLP_LS/i.test(label + rid + String(row.strategy || ''));
  const uwM = label.match(/UW(\d+)/i) || rid.match(/uw(\d+)/i);
  const uw = uwM ? uwM[1] : '';
  const isEarlyR = /^SMA15$|^ATR\d/.test(label) || /^(sma15|atr\d)/.test(rid);
  const isCap = /^100\//.test(label) || rid.startsWith('cap');

  const signal: HelpLine[] = [];
  const entry: HelpLine[] = [];
  const stops: HelpLine[] = [];
  const sizing: HelpLine[] = [];
  let note = '';

  // ---- signal ----
  if (isEarlyR) {
    signal.push({ text: 'FIXED100 · R 扫描：4h close 相对 SMA15 开多。' });
  } else if (isCap) {
    signal.push({ text: '仓位杠杆扫描：4h SMA15 趋势开多。' });
  } else if (isLag) {
    signal.push({ text: '晚一根信号：用上一根已收盘 4h（不含刚收盘柱）判断开多。' });
  } else if (isLs) {
    signal.push({ text: '原生 OKX 4h 刚收盘柱；多空都做（对称）。' });
    signal.push({ code: '多：close[t] > SMA15[t] × 1.03 且 SMA15[t] > SMA15[t-1]' });
    signal.push({ code: '空：close[t] < SMA15[t] / 1.03 且 SMA15[t] < SMA15[t-1]' });
    signal.push({ text: '同币只持一个方向（有仓则不再开反手）。' });
  } else if (isS105) {
    signal.push({ text: '原生 OKX 4h 刚收盘柱开多。' });
    signal.push({ code: 'close[t] > SMA15[t] × 1.05' });
  } else if (isS103fam) {
    signal.push({ text: '原生 OKX 4h 刚收盘柱开多。' });
    signal.push({ code: 'close[t] > SMA15[t] × 1.03' });
  } else if (isNative || isD5m || isPb || isPb2) {
    signal.push({ text: isNative ? '原生 OKX 4h 刚收盘柱开多。' : '4h 信号开多（早期档可能为 1h 聚合 4h）。' });
    signal.push({ code: 'close[t] > SMA15[t] × 1.0', muted: true });
  } else {
    signal.push({ text: '组合多：4h 收盘价相对 SMA15（倍数见档名）。' });
  }
  if (isSlp && !isLs) {
    signal.push({ text: '另要求 SMA15 自身斜率向上（无最小涨幅门槛）。' });
    signal.push({ code: 'SMA15[t] > SMA15[t-1]' });
    signal.push({
      text: 'SMA15[t]=mean(close[t-14..t])，SMA15[t-1]=mean(close[t-15..t-1])；不足两期则不开。',
      muted: true,
    });
  }
  if (isAmpA8l || isAmpA8lW3 || isAmpA8lW3Nc || isAmpA8l8W3Cx || isAmpA8l8W3Nc || isAmpA8l3W3Nc) {
    signal.push({ text: '另要求相对振幅足够：smaAmp / 收盘 ≥ 8%。' });
    signal.push({ code: 'smaAmp = max(SMA15)−min(SMA15)，W=15；相对 = smaAmp/close[t]' });
  }
  if (isS10) {
    signal.push({ text: '双均线过滤（同一根已收盘 4h）。' });
    signal.push({ code: 'SMA10[t] > SMA15[t]' });
    signal.push({
      text: 'SMA10=mean(close[t-9..t])；不是旧档 SMA15[t]>SMA15[t-1]。',
      muted: true,
    });
  }
  if (uw) {
    signal.push({ text: '上影过滤 UW' + uw + '（近 3 根已收盘 4h）。' });
    signal.push({ code: '上影/振幅 ≤ ' + String(Number(uw) / 100) });
    signal.push({ code: 'upper=(high-max(open,close))/(high-low)；振幅≤0 通过' });
  }

  // ---- entry ----
  if (isNcY15W78rP50Share) {
    entry.push({ text: '同一套 4h 开多信号（close>SMA15×1.03 且 SMA15 斜率向上），一份资金 100U 共用，不是两本 100U。' });
    entry.push({ text: '信号出现后两个袖套都可行动，允许同一标的同时持有两笔独立仓（各算各的保证金和出场，不合并成一笔净仓）。' });
    entry.push({ text: 'NC 袖套：按原 NC 的 D5M 进场（信号 4h 收盘 +300 秒，取该 5m open，再加 0.05% 不利滑点）。该袖套已有仓或已在等待成交则不再重复开。' });
    entry.push({ text: 'Y15 袖套用 Y15W7NLH8RP50（官方终资 807.87，在 722 谷止损之上增加 8R 后最高价回撤 50% 全仓追踪；不是单独的 722，也不是 1392 合仓里的 NLH 袖）。' });
    entry.push({ text: 'Y15 入场与 722 / 8RP50 相同：进入候选，最多再等 7 根已收盘原生 4h；限价 L = 近 15 根已收盘原生 4h 中阴线（close<open）最低价。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（不加不利滑点、不放宽）。7 轮期满未碰到则放弃，不回退 D5M。' });
    entry.push({ text: '每笔成交按当时共用账户的可用现金（未占用保证金的现金）计算仓位；计划保证金仍是 min(20U, 20/(2×riskPct))，杠杆 2 倍。' });
    entry.push({ text: '若剩余可用保证金不够开满一笔，则缩到剩余可用；名义不足约 5U（交易所/最小步长）才跳过。没有额外的总敞口上限。maxOpen=16（8 币 × 2 袖套）。' });
    entry.push({ text: '后成交的那笔按成交时刻的共用钱包规模，因此不能把 781 与 807.87 两本账简单相加。' });
  } else if (isNcY15W7NlhShare) {
    entry.push({ text: '同一套 4h 开多信号（close>SMA15×1.03 且 SMA15 斜率向上），一份资金 100U 共用，不是两本 100U。' });
    entry.push({ text: '信号出现后两个袖套都可行动，允许同一标的同时持有两笔独立仓（各算各的保证金和出场，不合并成一笔净仓）。' });
    entry.push({ text: 'NC 袖套：按原 NC 的 D5M 进场（信号 4h 收盘 +300 秒，取该 5m open，再加 0.05% 不利滑点）。该袖套已有仓或已在等待成交则不再重复开。' });
    entry.push({ text: 'Y15 袖套用当前最好的持仓档 Y15W7NLH（终资 722.84，关闭转弱收谷，不是 V3 的 717.85，也不是原先带 2.5×ATR 止盈的 484 合仓）。' });
    entry.push({ text: 'Y15 入场与 484（Y15W7）相同：进入候选，最多再等 7 根已收盘原生 4h；限价 L = 近 15 根已收盘原生 4h 中阴线（close<open）最低价。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（不加不利滑点、不放宽）。7 轮期满未碰到则放弃，不回退 D5M。' });
    entry.push({ text: '每笔成交按当时共用账户的可用现金（未占用保证金的现金）计算仓位；计划保证金仍是 min(20U, 20/(2×riskPct))，杠杆 2 倍。' });
    entry.push({ text: '若剩余可用保证金不够开满一笔，则缩到剩余可用；名义不足约 5U（交易所/最小步长）才跳过。没有额外的总敞口上限。maxOpen=16（8 币 × 2 袖套）。' });
    entry.push({ text: '后成交的那笔按成交时刻的共用钱包规模，因此不能把 781 与 722.84 两本账简单相加。' });
  } else if (isNcY15Share) {
    const y15Wait = isNcY15W7Share ? 7 : 5;
    const y15Book = isNcY15W7Share ? 'Y15W7（484）' : 'Y15A25（424）';
    const y15Peer = isNcY15W7Share ? '484' : '424';
    entry.push({ text: '同一套 4h 开多信号（close>SMA15×1.03 且 SMA15 斜率向上），一份资金 100U 共用，不是两本 100U。' });
    entry.push({ text: '信号出现后两个袖套都可行动，允许同一标的同时持有两笔独立仓（各算各的保证金、止盈止损，不合并成一笔净仓）。' });
    entry.push({ text: 'NC 袖套：按原 NC 的 D5M 进场（信号 4h 收盘 +300 秒，取该 5m open，再加 0.05% 不利滑点）。该袖套已有仓或已在等待成交则不再重复开。' });
    entry.push({ text: y15Book + ' 袖套：进入候选，最多再等 ' + y15Wait + ' 根已收盘原生 4h；限价 L = 近 15 根已收盘原生 4h 中阴线（close<open）最低价。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（不加不利滑点、不放宽）。' + y15Wait + ' 轮期满未碰到则放弃，不回退 D5M（与 ' + y15Book + ' 单档相同，不用 Y15A25F）。' });
    entry.push({ text: '每笔成交按当时共用账户的可用现金（未占用保证金的现金）计算仓位；计划保证金仍与父策略相同：min(20U, 20/(2×riskPct))，杠杆 2 倍。' });
    entry.push({ text: '若剩余可用保证金不够开满一笔，则缩到剩余可用；名义不足约 5U（交易所/最小步长）才跳过。没有额外的总敞口上限。' });
    entry.push({ text: '后成交的那笔按成交时刻的共用钱包规模，因此不能把 781 与 ' + y15Peer + ' 两本账简单相加。' });
  } else if (isY15W7V4) {
    entry.push({ text: '入场与 484（Y15W7）以及 Y15W7V3 完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档只把峰谷确认等待从 3 根改为 4 根，不改入场。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Vo10) {
    entry.push({ text: '入场与 484（Y15W7）以及 Y15W7V3 完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档只把谷下缓冲从 0.05% 改为 0.1%，不改入场。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Vo20) {
    entry.push({ text: '入场与 484（Y15W7）以及 Y15W7V3 完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档只把谷下缓冲从 0.05% 改为 0.2%，不改入场。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7NlhSo2) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档只改平仓：浮盈达到 2.5R（3.75×ATR）时先平掉 50%，剩余继续走谷止损。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7NlhSo) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档只改平仓：浮盈达到 2.5×ATR 时先平掉 50%，剩余继续走谷止损。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7NlhCh35) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档只改平仓：浮盈达到 2.5×ATR 后，止损取谷止损与「最高价-3.5×ATR」中更高者。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7NlhCh40) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档只改平仓：浮盈达到 2.5×ATR 后，止损取谷止损与「最高价-4.0×ATR」中更高者。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7NlhFc) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档只改平仓：浮盈达到 2.5×ATR 后，新谷再收完 1 根 4h 即确认（此前仍等 3 根）。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7NlhD15) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档全仓持有，不做任何分批止盈、不先平 50%。平仓 = 722 原有平仓逻辑，或单根已持仓 4h 自该棒开盘下跌 15%，谁先到谁平。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Nlh8rP50) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档全仓持有，不做任何分批止盈、不先平 50%。8R 之前完全按 722 平仓；达到 8R 后增加「入场后最高价回撤 50%」跟踪，与原来的谷止损 / ATR 止损同时有效，谁先到谁全平。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Nlh8rP55) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档全仓持有，不做任何分批止盈、不先平 50%。8R 之前完全按 722 平仓；达到 8R 后增加「入场后最高价回撤 55%」跟踪，与原来的谷止损 / ATR 止损同时有效，谁先到谁全平。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Nlh8rSw2) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档全仓持有，不做任何分批止盈、不先平 50%。8R 之前完全按 722 平仓；达到 8R 后把谷的 zigzag 窗口从 3 根改成 2 根（识别和确认都改，避免只改等待而不改识别、像 FC 那样完全不生效）。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Nlh8rC45) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档全仓持有，不做任何分批止盈、不先平 50%。8R 之前完全按 722 平仓；达到 8R 后，若某根已收盘 4h 的收盘价距持仓最高价回撤达到 45%，在该 4h 收盘后按收盘价市价全平。与原来的谷止损 / ATR 止损同时有效，谁先到谁全平。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Nlh8rC50) {
    entry.push({ text: '入场与 722（Y15W7NLH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档全仓持有，不做任何分批止盈、不先平 50%。8R 之前完全按 722 平仓；达到 8R 后，若某根已收盘 4h 的收盘价距持仓最高价回撤达到 50%，在该 4h 收盘后按收盘价市价全平。与原来的谷止损 / ATR 止损同时有效，谁先到谁全平。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Nlh) {
    entry.push({ text: '入场与 484（Y15W7）以及 Y15W7V3 完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档只关闭转弱收谷，不改入场。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7S20) {
    entry.push({ text: '入场与 484（Y15W7）以及 Y15W7V3 完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。本档只把初始止损从 1.5×ATR 改为 2.0×ATR，不改入场。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7V2) {
    entry.push({ text: '入场与 484（Y15W7）以及谷止损（Y15W7PV）、转弱收谷（Y15W7LH）、Y15W7V3 完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。只改出场确认等待（内收2根），不改入场。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7V3) {
    entry.push({ text: '入场与 484（Y15W7）以及谷止损（Y15W7PV）、转弱收谷（Y15W7LH）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。只改出场，不改入场。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Lh) {
    entry.push({ text: '入场与 484（Y15W7）以及上一档谷止损（Y15W7PV）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。只补出场，不改入场。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Pv) {
    entry.push({ text: '入场与 484（Y15W7）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15W7Ts) {
    entry.push({ text: '入场与 484（Y15W7）完全相同：出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。' });
    entry.push({ text: '候选窗口最多再等 7 根已收盘原生 4h（W=7）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」的精确最低价 L（N=15，不放宽）。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（入场滑点口径与 Y15W7 相同，不加不利滑点、不放宽）。' });
    entry.push({ text: '7 轮期满未碰到则放弃该信号，不回退 D5M 补进。同币同时仅一仓。' });
  } else if (isY15) {
    entry.push({ text: '出现 4h 开多信号后进入候选，不立刻按 D5M（+300s 市价）成交。' });
    entry.push({ text: '候选窗口最多再等 5 根已收盘原生 4h（约 20 小时）；从信号后 +300 秒起用 5m 盯价。' });
    entry.push({ text: '买入条件：价格触及「最近 15 根已收盘原生 4h 中，阴线最低位」。' });
    entry.push({ code: '阴线 = close < open；限价 L = 这 15 根里所有阴线 low 的最小值' });
    entry.push({ text: '15 根随新 4h 收盘滚动；窗口内没有阴线则本段不成交。只用已收盘 K，无前视。' });
    entry.push({ text: '5m 高低穿过 L 则按 L 限价买入（不加不利滑点）。' });
    if (isY15A25F) {
      entry.push({ text: '若 5 轮期满仍未碰到限价：不放弃该信号，按 NC 的 D5M 规则补进场（不会回填到信号当时的 +300s）。' });
      entry.push({ code: '补进场时刻 = 第 5 根已收盘 4h 的收盘墙钟 + 300 秒' });
      entry.push({ text: '取该时刻 5m 的 open 为基准价；多单成交价 P ≈ open × (1 + 0.05%)（不利滑点，与 NC D5M 相同）。' });
    } else {
      entry.push({ text: '5 轮未碰到则放弃该信号。' });
    }
    entry.push({ text: '同币同时仅一仓。' });
  } else if (isM10SlpNcCd12) {
    entry.push({ text: '同 M10Slp_NC 信号；另加按币冷却 + 回调入场。' });
    entry.push({ text: '冷却时钟：该币上一笔平仓成交时刻起算 12 小时。' });
    entry.push({ text: '冷却≥12h（或无前仓）：仍走普通 D5M（信号 4h 收盘 +300s 的 5m open）。' });
    entry.push({ text: '冷却<12h：不追价 D5M；目标价 = 信号 4h 收盘价；待 5m low ≤ 目标价×0.90（至少 −10%）限价成交。' });
    entry.push({ text: '挂单保留至触及 −10%，或后续某根 4h 收盘不再 wantLong（信号失效撤单）。' });
    entry.push({ text: '同币同时仅一仓。' });
  } else if (isEarlyR || isCap) {
    entry.push({ text: '非 D5M：信号后按当时引擎规则成交。' });
  } else if (isPb2) {
    entry.push({ text: '限价回撤入场（最小回撤 2%）。' });
    entry.push({ code: 'limit = min(突破棒 mid, close × 0.98)' });
    entry.push({ text: '窗口至下一根 4h；5m 触及则以限价成交，无入场滑点。' });
  } else if (isPb) {
    entry.push({ text: '限价回撤入场（默认约 0.1%）。' });
    entry.push({ code: 'limit = min(突破棒 mid, close × 0.999)' });
    entry.push({ text: '窗口至下一根 4h；触价限价成交，无入场滑点。' });
  } else if (isD5m || isS103fam || isS105 || isSa || isSa15 || isSamx || isAmp || isTrl || isTrl2 || isSc || isLs) {
    entry.push({ text: 'D5M 延迟成交。' });
    entry.push({ code: '成交时刻 = 4h 收盘信号后 + 300 秒' });
    entry.push({ text: '取该时刻对应第二根 5m 的 open 为基准价。' });
    entry.push({ code: '多单成交价 P ≈ open × (1 + 0.05%)' });
    if (isLs) {
      entry.push({ code: '空单成交价 P ≈ open × (1 − 0.05%)（不利滑点）' });
    }
    entry.push({ text: 'P 即后续定仓 / 止损止盈用的入场价。', muted: true });
  } else {
    entry.push({ text: '信号确认后按该档成交规则开仓。' });
  }
  if (isConf) {
    entry.push({ text: '下一根 4h 确认：信号武装后须再一根 4h 仍满足才开仓。' });
  }
  if (isF5y) {
    entry.push({ text: '首根 5m 须为阳线：4h 收盘后第一根 5m close > open；否则不开。' });
  }
  if (isBl5) {
    entry.push({ text: '入场价须贴近最近阴线最低价（已收盘 4h close<open，从尾往前找）。' });
    entry.push({ code: 'L×0.95 ≤ P ≤ L×1.05（P=D5M 成交价，L=阴线 low）' });
  }
  if (isAmpA8l3W3Nc) {
    entry.push({ text: '振幅门槛：相对振幅 = smaAmp / 收盘价（信号棒已收盘 close）。' });
    entry.push({ code: 'smaAmp / close ≥ 0.08（否则不开）' });
    entry.push({ text: 'L3±3% 限价入场（近 3 根已收盘 4h 最低，替代普通 D5M 市价延迟）。' });
    entry.push({ code: 'L3 = min(近 3 根已收盘 4h 的 low)' });
    entry.push({ code: '限价带 = [L3×0.97, L3×1.03]；买限价 = L3×1.03' });
    entry.push({ text: '信号成立先进候选、当时不买；候选窗口最多等 3 根 4h。' });
    entry.push({ text: '窗口内第一次 5m 与回调带相交 → 按 L3×1.03 限价成交；期满未触则撤单放弃。' });
    entry.push({ text: 'L3/振幅均用信号时已收盘数据，无前视。', muted: true });
  } else if (isAmpA8l8W3Nc || isAmpA8l8W3Cx) {
    entry.push({ text: '振幅门槛：相对振幅 = smaAmp / 收盘价（信号棒已收盘 close）。' });
    entry.push({ code: 'smaAmp / close ≥ 0.08（否则不开）' });
    entry.push({ text: 'L8±3% 限价入场（近 8 根已收盘 4h 最低，替代普通 D5M 市价延迟）。' });
    entry.push({ code: 'L8 = min(近 8 根已收盘 4h 的 low)' });
    entry.push({ code: '限价带 = [L8×0.97, L8×1.03]；买限价 = L8×1.03' });
    entry.push({ text: '信号成立先进候选、当时不买；候选窗口最多等 3 根 4h。' });
    entry.push({ text: '窗口内第一次 5m 与回调带相交 → 按 L8×1.03 限价成交；期满未触则撤单放弃。' });
    entry.push({ text: 'L8/振幅均用信号时已收盘数据，无前视。', muted: true });
  } else if (isAmpA8lW3 || isAmpA8lW3Nc) {
    entry.push({ text: '振幅门槛：相对振幅 = smaAmp / 收盘价（信号棒已收盘 close）。' });
    entry.push({ code: 'smaAmp / close ≥ 0.08（否则不开）' });
    entry.push({ text: 'L5±3% 限价入场（替代普通 D5M 市价延迟）；同 A8L5 回调带。' });
    entry.push({ code: 'L5 = min(近 5 根已收盘 4h 的 low)' });
    entry.push({ code: '限价带 = [L5×0.97, L5×1.03]；买限价 = L5×1.03' });
    entry.push({ text: '信号成立先进候选、当时不买；候选窗口最多等 3 根 4h。' });
    entry.push({ text: '窗口内第一次 5m 与回调带相交 → 按 L5×1.03 限价成交；期满未触则撤单放弃。' });
    entry.push({ text: 'L5/振幅均用信号时已收盘数据，无前视。', muted: true });
  } else if (isAmpA8l) {
    entry.push({ text: '振幅门槛：相对振幅 = smaAmp / 收盘价（信号棒已收盘 close）。' });
    entry.push({ code: 'smaAmp / close ≥ 0.08（否则不开）' });
    entry.push({ text: 'L5±3% 限价入场（替代普通 D5M 市价延迟）。' });
    entry.push({ code: 'L5 = min(近 5 根已收盘 4h 的 low)' });
    entry.push({ code: '限价带 = [L5×0.97, L5×1.03]；买限价 = L5×1.03' });
    entry.push({ text: '信号后至下一根 4h 收盘前，5m 与带相交则以限价成交；未触则撤单。' });
    entry.push({ text: 'L5/振幅均用信号时已收盘数据，无前视。', muted: true });
  } else if (isSa || isSa15 || isSamx || isAmp) {
    entry.push({ text: '振幅 / ATR 均用开仓时已收盘 4h 计算，无前视。' });
  }

  // ---- stops ----
  let stopMult = 1.5;
  if (isAtr2) stopMult = 2.0;
  else if (isAtr13) stopMult = 1.3;
  const tpR = r != null && Number.isFinite(r) ? r : 2.5;
  if (isEarlyR) {
    stops.push({ text: '止损约 1.5×ATR；止盈见档名（' + label + '）。' });
  } else if (isAmpA8l3W3Nc) {
    stops.push({ text: '同 AMP：止损/止盈用 SMA15 振幅绝对倍数（非 2.5R）。' });
    stops.push({ code: 'smaAmp = max(SMA15) − min(SMA15)，近 15 根已收盘 4h' });
    stops.push({ code: '止损距离 = 1.5 × smaAmp' });
    stops.push({ code: '止盈距离 = 2.5 × smaAmp' });
    stops.push({ text: '平仓仅止损 / 止盈（先到先平）；不做组合信号平仓。' });
    stops.push({ text: '持仓期间即使开多条件不再成立也继续持有，直到触 SL/TP；回测结束未平则「回测结束强平」。不用 ATR14。' });
  } else if (isAmpA8l8W3Nc) {
    stops.push({ text: '同 AMP：止损/止盈用 SMA15 振幅绝对倍数（非 2.5R）。' });
    stops.push({ code: 'smaAmp = max(SMA15) − min(SMA15)，近 15 根已收盘 4h' });
    stops.push({ code: '止损距离 = 1.5 × smaAmp' });
    stops.push({ code: '止盈距离 = 2.5 × smaAmp' });
    stops.push({ text: '平仓仅止损 / 止盈（先到先平）；不做组合信号平仓（含条件组合平仓）。' });
    stops.push({ text: '持仓期间即使开多条件不再成立也继续持有，直到触 SL/TP；回测结束未平则「回测结束强平」。不用 ATR14。' });
  } else if (isAmpA8l8W3Cx) {
    stops.push({ text: '同 AMP：止损/止盈用 SMA15 振幅绝对倍数（非 2.5R）。' });
    stops.push({ code: 'smaAmp = max(SMA15) − min(SMA15)，近 15 根已收盘 4h' });
    stops.push({ code: '止损距离 = 1.5 × smaAmp' });
    stops.push({ code: '止盈距离 = 2.5 × smaAmp' });
    stops.push({ text: '另有条件组合平仓（非旧版 !wantLong）：仅当刚收盘 4h close 跌破买入价，且 SMA5 < SMA10。' });
    stops.push({ code: '组合平仓 ⇔ close[t] < 买入价 且 SMA5[t] < SMA10[t]（已收盘原生 4h）' });
    stops.push({ text: '止损 / 止盈 / 条件组合平仓，先到先平。回测结束未平则「回测结束强平」。不用 ATR14。' });
  } else if (isAmpA8lW3Nc) {
    stops.push({ text: '同 AMP：止损/止盈用 SMA15 振幅绝对倍数（非 2.5R）。' });
    stops.push({ code: 'smaAmp = max(SMA15) − min(SMA15)，近 15 根已收盘 4h' });
    stops.push({ code: '止损距离 = 1.5 × smaAmp' });
    stops.push({ code: '止盈距离 = 2.5 × smaAmp' });
    stops.push({ text: '平仓仅止损 / 止盈（先到先平）；不做组合信号平仓 / 均线反转调仓平仓。' });
    stops.push({ text: '持仓期间即使开多条件不再成立也继续持有，直到触 SL/TP；回测结束未平则「回测结束强平」。不用 ATR14。' });
  } else if (isAmpA8l || isAmpA8lW3) {
    stops.push({ text: '同 AMP：止损/止盈用 SMA15 振幅绝对倍数（非 2.5R）。' });
    stops.push({ code: 'smaAmp = max(SMA15) − min(SMA15)，近 15 根已收盘 4h' });
    stops.push({ code: '止损距离 = 1.5 × smaAmp' });
    stops.push({ code: '止盈距离 = 2.5 × smaAmp' });
    stops.push({ text: '另有均线反转；止损 / 止盈 / 反转，先到先平。不用 ATR14。' });
  } else if (isAmp) {
    stops.push({ text: '不用 Wilder ATR(14)；止损/止盈用同一套 SMA15 振幅公式，倍数不同。' });
    stops.push({ code: 'smaAmp = max(SMA15) − min(SMA15)' });
    stops.push({ text: '窗口 = 近 15 根已收盘 4h；SMA15[j]=mean(close[j-14..j])。' });
    stops.push({ code: '止损距离 = 1.5 × smaAmp' });
    stops.push({ code: '止盈距离 = 2.5 × smaAmp' });
    stops.push({ text: '注意：止盈不是 2.5×止损距（那样会变成 3.75×smaAmp）；盈亏比 ≈ 2.5/1.5 ≈ 1.67。' });
    stops.push({ code: '止盈价 = 入场价 + 止盈距离（只做多）' });
    stops.push({ text: '另有均线反转；止损 / 止盈 / 反转，先到先平。' });
    stops.push({ text: '开仓用当时已收盘数据，无前视。', muted: true });
  } else if (isSa) {
    stops.push({ text: '不用 Wilder ATR(14)；止损/止盈都按 SMA15 振幅动态算。' });
    stops.push({ code: 'smaAmp = max(SMA15) − min(SMA15)' });
    stops.push({ text: '窗口 = 近 15 根已收盘 4h；SMA15[j]=mean(close[j-14..j])。' });
    stops.push({ code: '止损距离 = 1.0 × smaAmp' });
    stops.push({ code: '止盈距离 = 2.5 × 止损距离 = 2.5 × smaAmp' });
    stops.push({ code: '止盈价 = 入场价 + 止盈距离（只做多）' });
    stops.push({ text: '另有均线反转；止损 / 止盈 / 反转，先到先平。' });
    stops.push({ text: '开仓用当时已收盘数据，无前视。', muted: true });
  } else if (isSa15) {
    stops.push({ text: '不用 Wilder ATR(14)；止损/止盈都按 SMA15 振幅动态算。' });
    stops.push({ code: 'smaAmp = max(SMA15) − min(SMA15)' });
    stops.push({ text: '窗口 = 近 15 根已收盘 4h；SMA15[j]=mean(close[j-14..j])。' });
    stops.push({ code: '止损距离 = 1.5 × smaAmp' });
    stops.push({ code: '止盈距离 = 2.5 × 止损距离 = 3.75 × smaAmp（旧档；新档见 AMP=绝对倍数）' });
    stops.push({ code: '止盈价 = 入场价 + 止盈距离（只做多）' });
    stops.push({ text: '另有均线反转；止损 / 止盈 / 反转，先到先平。' });
    stops.push({ text: '开仓用当时已收盘数据，无前视。', muted: true });
  } else if (isSamx) {
    stops.push({ text: '止损取 ATR 与 SMA 振幅二者较大；止盈 = 2.5 × 该止损距。' });
    stops.push({ code: 'atrStop = 1.5 × Wilder ATR(14)（已收盘 4h）' });
    stops.push({ code: 'smaAmp = max(SMA15) − min(SMA15)，W=近 15 根已收盘 4h' });
    stops.push({ code: '止损距离 = max(atrStop, 1.0 × smaAmp)' });
    stops.push({ code: '止盈距离 = 2.5 × 止损距离' });
    stops.push({ code: '止盈价 = 入场价 + 止盈距离（只做多）' });
    stops.push({ text: '另有均线反转；先到先平。ATR 与 smaAmp 均无前视。' });
  } else if (isTrl || isTrl2) {
    const trailK = isTrl2 ? '2.0' : '1.5';
    stops.push({ text: '初始止损仍用 Wilder ATR(14)。' });
    stops.push({ code: '初始止损距离 = 1.5 × ATR(14)' });
    stops.push({ text: '取消有效固定 2.5R 限价止盈（TP 拉远，不作为主出场）。' });
    stops.push({ code: '浮盈 ≥ 1R 后启动 ATR 跟踪' });
    stops.push({ code: '跟踪止损 = 入场后峰值 − ' + trailK + ' × ATR(14)（只上移）' });
    stops.push({ text: '另有均线反转；跟踪止损 / 反转，先到先平。只做多。' });
  } else if (isSc) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘 4h（同 M10Slp）。' });
    stops.push({ code: '初始止损距离 = 1.5 × ATR(14)' });
    stops.push({ code: '分批：浮盈达 1.5R 时先平 50%' });
    stops.push({ text: '剩余仓止损移到开仓价（保本）。' });
    stops.push({ code: '剩余目标止盈 = 入场价 + 2.5 × 初始止损距离' });
    stops.push({ text: '另有均线反转；先到先平。只做多。' });
  } else if (isLs) {
    stops.push({ text: 'Wilder ATR(14)；多空方向对称。' });
    stops.push({ code: '止损距离 = 1.5 × ATR(14)' });
    stops.push({ code: '多：止损在下方，止盈 = 入场 + 2.5×止损距离' });
    stops.push({ code: '空：止损在上方，止盈 = 入场 − 2.5×止损距离' });
    stops.push({ text: '另有均线反转；止损 / 止盈 / 反转，先到先平。' });
  } else if (isM10SlpNcSl20) {
    stops.push({ text: '同 M10Slp_NC：Wilder ATR(14) 于已收盘原生 4h；无组合平仓。' });
    stops.push({ code: 'ATR止损距离 = 1.5 × ATR(14)' });
    stops.push({ code: '止盈距离 = 2.5 × ATR止损距离（仍按 ATR 的 2.5R，不随抬止损变远）' });
    stops.push({ text: '止损门槛 20%：ATR 止损至少亏该仓保证金 20% 才生效。' });
    stops.push({ code: '有效止损价距 = max(1.5×ATR, 保证金20%/杠杆 对应跌幅)；lev=2 → 约 10% 价格跌幅下限' });
    stops.push({ text: '价格先碰到更近的 ATR 止损位但亏不足 20% 保证金时不平；定仓仍按 ATR 风险。' });
    stops.push({ text: '仓位列表含 BTC ETH：BTC-USDT-SWAP、ETH-USDT-SWAP（及原 8 币）。' });
    stops.push({ text: '止损 / 止盈先到先平；回测结束未平则「回测结束强平」。' });
  } else if (isM10SlpNcSl25) {
    stops.push({ text: '同 M10Slp_NC：Wilder ATR(14) 于已收盘原生 4h；无组合平仓。' });
    stops.push({ code: 'ATR止损距离 = 1.5 × ATR(14)' });
    stops.push({ code: '止盈距离 = 2.5 × ATR止损距离（仍按 ATR 的 2.5R，不随抬止损变远）' });
    stops.push({ text: '止损门槛 25%：ATR 止损至少亏该仓保证金 25% 才生效。' });
    stops.push({ code: '有效止损价距 = max(1.5×ATR, 保证金25%/杠杆 对应跌幅)；lev=2 → 约 12.5% 价格跌幅下限' });
    stops.push({ text: '价格先碰到更近的 ATR 止损位但亏不足 25% 保证金时不平；定仓仍按 ATR 风险。' });
    stops.push({ text: '仓位列表含 BTC ETH：BTC-USDT-SWAP、ETH-USDT-SWAP（及原 8 币）。' });
    stops.push({ text: '止损 / 止盈先到先平；回测结束未平则「回测结束强平」。' });
  } else if (isM10SlpNcSl30) {
    stops.push({ text: '同 M10Slp_NC：Wilder ATR(14) 于已收盘原生 4h；无组合平仓。' });
    stops.push({ code: 'ATR止损距离 = 1.5 × ATR(14)' });
    stops.push({ code: '止盈距离 = 2.5 × ATR止损距离（仍按 ATR 的 2.5R，不随抬止损变远）' });
    stops.push({ text: 'ATR 止损抬高门槛：至少亏该仓保证金 30% 才生效。' });
    stops.push({ code: '有效止损价距 = max(1.5×ATR, 保证金30%/杠杆 对应跌幅)；lev=2 → 约 15% 价格跌幅下限' });
    stops.push({ text: '价格先碰到更近的 ATR 止损位但亏不足 30% 保证金时不平；定仓仍按 ATR 风险。' });
    stops.push({ text: '止损 / 止盈先到先平；回测结束未平则「回测结束强平」。' });
  } else if (isM10SlpNcSl40) {
    stops.push({ text: '同 M10Slp_NC：Wilder ATR(14) 于已收盘原生 4h；无组合平仓。' });
    stops.push({ code: 'ATR止损距离 = 1.5 × ATR(14)' });
    stops.push({ code: '止盈距离 = 2.5 × ATR止损距离（仍按 ATR 的 2.5R，不随抬止损变远）' });
    stops.push({ text: 'ATR 止损抬高门槛：至少亏该仓保证金 40% 才生效。' });
    stops.push({ code: '有效止损价距 = max(1.5×ATR, 保证金40%/杠杆 对应跌幅)；lev=2 → 约 20% 价格跌幅下限' });
    stops.push({ text: '价格先碰到更近的 ATR 止损位但亏不足 40% 保证金时不平；定仓仍按 ATR 风险。' });
    stops.push({ text: '止损 / 止盈先到先平；回测结束未平则「回测结束强平」。' });
  } else if (isM10SlpNcCd12) {
    stops.push({ text: '同 M10Slp_NC：Wilder ATR(14) 于已收盘原生 4h；无组合平仓；plain 1.5×ATR / 2.5R。' });
    stops.push({ code: '止损距离 R_price = 1.5 × ATR(14)' });
    stops.push({ code: '止盈距离 = 2.5 × R_price' });
    stops.push({ text: '平仓仅止损 / 止盈；持仓至 SL/TP（holdUntilStopOrTp）。' });
  } else if (isM10SlpNcBe) {
    stops.push({ text: '同 M10Slp_NC：Wilder ATR(14) 于已收盘原生 4h；无组合平仓；无止损门槛（plain 1.5×ATR）。' });
    stops.push({ code: '止损距离 R_price = 1.5 × ATR(14)' });
    stops.push({ code: '止盈距离 = 2.5 × R_price（多：入场价 + 止盈距离）' });
    stops.push({ text: '仓位列表含 BTC ETH：BTC-USDT-SWAP、ETH-USDT-SWAP（及原 8 币）。' });
    stops.push({ text: '平仓仅止损 / 止盈（先到先平）；不做组合信号平仓 / 均线反转调仓平仓。' });
    stops.push({ text: '持仓期间即使开多条件不再成立也继续持有，直到触 SL/TP；回测结束未平则「回测结束强平」。' });
  } else if (isNcY15W78rP50Share) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。两袖套独立持有、互不合并。NC 袖套仍是原 781 的固定止盈止损；Y15 袖套用 Y15W7NLH8RP50 持仓规则（关闭转弱收谷，没有 484 那档的 2.5×ATR 固定止盈，全仓不分批）。' });
    stops.push({ code: '两袖套初始止损距离都是 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。' });
    stops.push({ code: 'NC 袖套止盈 = 2.5 × 止损距离（2.5R = 3.75×ATR），持有至止损或止盈。UI「止盈2R」标签已过时。' });
    stops.push({ text: 'Y15 袖套没有固定止盈。初始 1.5×ATR 止损只用来防一开就错。' });
    stops.push({ text: 'Y15 峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high，谷用 4h low；只用已收盘原生 4h，无前视。' });
    stops.push({ text: '谷的确认不必等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收到两峰之间的谷；止损只按已确认谷上移，只上移、不下移。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧。' });
    stops.push({ code: 'Y15 谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。' });
    stops.push({ text: 'Y15 止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: 'Y15 额外：全仓持有，不做分批。浮盈达到 8R 后启用最高价回撤 50% 全仓追踪；跟踪线 = 入场后最高价 × 0.50，只随新高上移、不下降。5 分钟最低价触及该线则全仓市价平，记 0.05% 不利滑点；若该 5 分钟开盘已低于触发价则按开盘成交。与谷止损 / ATR 止损同时有效，价格下行时更高的触发价先被碰到；触发价相同则仍记原有止损原因。此规则只作用于 Y15 袖套，NC 袖套不会启用。' });
    stops.push({ text: '平仓原因：NC 袖套多为「ATR止损」或「止盈2R」（实际是 2.5R）。Y15 袖套：由这条走的记「8R后最高价回撤50%」（跳空加「(跳空开盘)」）；初始止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；上移时价格已在新止损下记「已跌破立即平」；不应出现「转弱谷止损」「分批止盈」。窗口结束未平记「回测结束强平」。' });
    stops.push({ text: '回测结束未平则按与其它官方档相同的方式计入终资（含未平 MTM / 回测结束强平）。', muted: true });
  } else if (isNcY15W7NlhShare) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。两袖套独立持有、互不合并。NC 袖套仍是原 781 的固定止盈止损；Y15 袖套用 Y15W7NLH 持仓规则（不是 V3，关闭转弱收谷，也没有 484 那档的 2.5×ATR 固定止盈）。' });
    stops.push({ code: '两袖套初始止损距离都是 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。' });
    stops.push({ code: 'NC 袖套止盈 = 2.5 × 止损距离（2.5R = 3.75×ATR），持有至止损或止盈。' });
    stops.push({ text: 'Y15 袖套没有固定止盈。初始 1.5×ATR 止损只用来防一开就错。' });
    stops.push({ text: 'Y15 峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high，谷用 4h low；只用已收盘原生 4h，无前视。' });
    stops.push({ text: '谷的确认不必等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收到两峰之间的谷；止损只按已确认谷上移，只上移、不下移。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧。' });
    stops.push({ code: 'Y15 谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。' });
    stops.push({ text: 'Y15 止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '平仓原因：NC 袖套多为「ATR止损」或「止盈2R」（实际是 2.5R）。Y15 袖套：初始止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；上移时价格已在新止损下记「已跌破立即平」；不应出现「转弱谷止损」。窗口结束未平记「回测结束强平」。' });
    stops.push({ text: '回测结束未平则按与其它官方档相同的方式计入终资（含未平 MTM / 回测结束强平）。', muted: true });
  } else if (isNcY15Share) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。两袖套独立持有至各自 SL/TP，互不合并、不加组合平仓。' });
    stops.push({ code: '两袖套止损距离都是 1.5 × ATR(14)' });
    stops.push({ code: 'NC 袖套止盈 = 2.5 × 止损距离（2.5R = 3.75×ATR）' });
    stops.push({ code: 'Y15 袖套止盈 = 2.5 × ATR（是 2.5ATR，不是 2.5R）' });
    stops.push({ text: '平仓仅各自止损 / 止盈（先到先平）。回测结束未平则按与其它官方档相同的方式计入终资（含未平 MTM / 回测结束强平）。' });
    stops.push({ text: '列表里平仓原因可能仍显示「止盈2R」；NC 袖套实际是 2.5R，Y15 袖套实际是 2.5×ATR。', muted: true });
  } else if (isY15W7V4) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 484 / NC / Y15W7V3 相同算法）。无组合平仓。取消原 484 的固定 2.5×ATR 止盈，也取消 Y15W7TS 的 +1R 保本和「入场后最高价 − 2.5×4h ATR」跟踪。没有固定止盈。本档是 Y15W7V3 的单独变体，只把峰谷确认等待从 3 根改为 4 根（左右各 4 根，与确认等待一致，不混用）。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷算法同 PeakValleyZigZag，本档摆动窗口左右各 4 根（swing=4，与确认等待一致），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 4 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。' });
    stops.push({ text: '若后峰低于前峰：后峰被 swing=4 确认的当根 4h 收盘后，止损收到这两峰之间那个谷的下方（同样 0.05%）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷/峰；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损, 转弱谷止损)。只上移、不下移。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '平仓原因：仍是初始 1.5×ATR 止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；由转弱收谷抬升后再触发记「转弱谷止损」；止损上移时价格已在新止损下记「已跌破立即平」；窗口结束未平记「回测结束强平」。跳空或同一根 K 双触会加「(跳空开盘)」「(双触)」后缀（已跌破立即平不再套用这些后缀）。' });
    stops.push({ text: '因此本档不会出现「止盈2R」「保本止损」，也不会出现 Y15W7TS 的「跟踪止损」。', muted: true });
  } else if (isY15W7Vo10) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 484 / NC / Y15W7V3 相同算法）。无组合平仓。取消原 484 的固定 2.5×ATR 止盈，也取消 Y15W7TS 的 +1R 保本和「入场后最高价 − 2.5×4h ATR」跟踪。没有固定止盈。本档是 Y15W7V3 的单独变体，只把谷下缓冲从 0.05% 改为 0.1%（谷 × 0.999）。摆动窗口仍是左右各 3 根。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.1%。' });
    stops.push({ text: '若后峰低于前峰：后峰被 swing 确认的当根 4h 收盘后，止损收到这两峰之间那个谷的下方（同样 0.1%）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷/峰；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.1%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损, 转弱谷止损)。只上移、不下移。' });
    stops.push({ text: '0.1% 缓冲比 V3 的 0.05% 更宽，减少刚贴到谷底就被扫出，或止损刚上移时价格已在新止损下的立即平。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '平仓原因：仍是初始 1.5×ATR 止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；由转弱收谷抬升后再触发记「转弱谷止损」；止损上移时价格已在新止损下记「已跌破立即平」；窗口结束未平记「回测结束强平」。跳空或同一根 K 双触会加「(跳空开盘)」「(双触)」后缀（已跌破立即平不再套用这些后缀）。' });
    stops.push({ text: '因此本档不会出现「止盈2R」「保本止损」，也不会出现 Y15W7TS 的「跟踪止损」。', muted: true });
  } else if (isY15W7Vo20) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 484 / NC / Y15W7V3 相同算法）。无组合平仓。取消原 484 的固定 2.5×ATR 止盈，也取消 Y15W7TS 的 +1R 保本和「入场后最高价 − 2.5×4h ATR」跟踪。没有固定止盈。本档是 Y15W7V3 的单独变体，只把谷下缓冲从 0.05% 改为 0.2%（谷 × 0.998）。摆动窗口仍是左右各 3 根。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.2%。' });
    stops.push({ text: '若后峰低于前峰：后峰被 swing 确认的当根 4h 收盘后，止损收到这两峰之间那个谷的下方（同样 0.2%）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷/峰；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.2%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损, 转弱谷止损)。只上移、不下移。' });
    stops.push({ text: '0.2% 缓冲比 V3 的 0.05% 更宽，减少刚贴到谷底就被扫出，或止损刚上移时价格已在新止损下的立即平。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '平仓原因：仍是初始 1.5×ATR 止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；由转弱收谷抬升后再触发记「转弱谷止损」；止损上移时价格已在新止损下记「已跌破立即平」；窗口结束未平记「回测结束强平」。跳空或同一根 K 双触会加「(跳空开盘)」「(双触)」后缀（已跌破立即平不再套用这些后缀）。' });
    stops.push({ text: '因此本档不会出现「止盈2R」「保本止损」，也不会出现 Y15W7TS 的「跟踪止损」。', muted: true });
  } else if (isY15W7NlhSo2) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场与 722（Y15W7NLH）相同。本档在 NLH 谷止损之上增加分批：当 5m 最高价相对入场成交价的浮盈达到 2.5R（也就是 3.75×入场时 4h ATR）时，先按该触发价平掉 50%（记 0.05% 不利滑点，原因「分批止盈2.5R」）。剩余 50% 继续走原来的谷止损，不把剩余仓止损移到开仓价（不保本），避免回调到成本就把奔跑段扫掉。没有固定全仓止盈。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移（以及本档额外规则）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把剩余仓止损提到这个谷下方 0.05%。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；剩余仓当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。只上移、不下移。' });
    stops.push({ text: '平仓原因：分批记「分批止盈2.5R」；剩余仓仍是初始止损记「ATR止损」，已抬到确认谷后再触发记「谷止损」，上移时已在新止损下记「已跌破立即平」，窗口结束未平记「回测结束强平」。不应出现「保本止损」「转弱谷止损」。', muted: true });
  } else if (isY15W7NlhSo) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场与 722（Y15W7NLH）相同。本档在 NLH 谷止损之上增加分批：当 5m 最高价相对入场成交价的浮盈达到 2.5×入场时 4h ATR（因为 1R=1.5×ATR，所以触发倍数是 2.5/1.5≈1.667R）时，先按该触发价平掉 50%（记 0.05% 不利滑点，原因里会带「分批止盈」和这个 R 倍数）。剩余 50% 继续走原来的谷止损，不把剩余仓止损移到开仓价（不保本）。没有固定全仓止盈。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移（以及本档额外规则）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把剩余仓止损提到这个谷下方 0.05%。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；剩余仓当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。只上移、不下移。' });
    stops.push({ text: '平仓原因：分批记「分批止盈…R」；剩余仓仍是「ATR止损 / 谷止损 / 已跌破立即平 / 回测结束强平」。不应出现「保本止损」「转弱谷止损」。', muted: true });
  } else if (isY15W7NlhCh35) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场与 722（Y15W7NLH）相同。本档在 NLH 谷止损之上增加高点跟踪：当入场后 5m 最高价的浮盈达到 2.5×入场时 4h ATR 后启动；此后止损 = max(当前谷止损, 入场后最高价 − 3.5×入场时 4h ATR)。跟踪距离用入场时冻结合约的 ATR，后面波动变大也不会把止损放宽。只上移、不下移。没有 +1R 保本，也没有固定止盈。这与先前单独的「+1R 后最高价-2.5×ATR」那档不同：启动更晚、距离更宽，并且仍保留谷止损。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移（以及本档额外规则）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。若当时高点跟踪价更高，则用跟踪价。' });
    stops.push({ code: '当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损, 启动后的 最高价-3.5×ATR)。' });
    stops.push({ text: '平仓原因：仍由谷止损触发记「谷止损」；由高点跟踪把止损抬上去后再触发记「跟踪止损」；初始止损记「ATR止损」；上移时已在新止损下记「已跌破立即平」。不应出现「保本止损」「转弱谷止损」「止盈2R」。', muted: true });
  } else if (isY15W7NlhCh40) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场与 722（Y15W7NLH）相同。本档在 NLH 谷止损之上增加高点跟踪：当入场后 5m 最高价的浮盈达到 2.5×入场时 4h ATR 后启动；此后止损 = max(当前谷止损, 入场后最高价 − 4.0×入场时 4h ATR)。跟踪距离用入场时冻结合约的 ATR。只上移、不下移。没有 +1R 保本，也没有固定止盈。比 CH35 更宽，少锁一点高点、多留一点奔跑空间。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移（以及本档额外规则）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。若当时高点跟踪价更高，则用跟踪价。' });
    stops.push({ code: '当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损, 启动后的 最高价-4.0×ATR)。' });
    stops.push({ text: '平仓原因：仍由谷止损触发记「谷止损」；由高点跟踪把止损抬上去后再触发记「跟踪止损」；初始止损记「ATR止损」；上移时已在新止损下记「已跌破立即平」。不应出现「保本止损」「转弱谷止损」「止盈2R」。', muted: true });
  } else if (isY15W7NlhFc) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场与 722（Y15W7NLH）相同。本档只改谷确认等待：浮盈尚未达到 2.5×入场时 4h ATR 时，仍是低点后再收完 3 根 4h 才确认；一旦 5m 最高价浮盈达到 2.5×ATR，之后新出现的谷只需再收完 1 根 4h 就确认并上移止损。摆动窗口仍是左右各 3 根，只缩短确认等待，不改折线怎么画。没有固定止盈，也不做高点减 ATR 跟踪。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移（以及本档额外规则）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '未达到 2.5×ATR 之前：低点所在 4h 之后再收完 3 根 4h，该谷才确认。达到之后：低点所在 4h 之后再收完 1 根 4h 即确认，立即把止损提到这个谷下方 0.05%。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。只上移、不下移。' });
    stops.push({ text: '平仓原因：与 722 相同，仍是「ATR止损 / 谷止损 / 已跌破立即平 / 回测结束强平」。不应出现「保本止损」「转弱谷止损」「跟踪止损」。', muted: true });
  } else if (isY15W7NlhD15) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场、资金、滑点、初始止损和谷止损都与 722（Y15W7NLH）相同。本档全仓拿到 722 的平仓逻辑触发，或者单根 4h 下降 15%，谁先到谁全平。不做任何分批落袋，不先平 50%，也没有固定止盈。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。入场时锁死。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。只上移、不下移。' });
    stops.push({ text: '额外平仓「单根 4h 下降 15%」：只看持仓期间当前这根 4 小时 K（含未收盘）自己的开盘价，不看入场价，也不看持仓最高点，也不是相对上一根 4h 收盘。因 722 已用 5 分钟触价平仓，这条同样按 5 分钟触发：若该 4h 棒内 5m 最低价已经达到开盘价下方 15%（low ≤ open × 0.85），则全仓市价平，记 0.05% 不利滑点，跳空按该 5m 开盘价，不等 4h 收盘。若同一根 5m 上这条与谷/ATR 止损都触发，按价格下行谁先碰到（更高的触发价优先）；触发价相同则仍记 722 原有止损原因。' });
    stops.push({ code: '触发价 = 当前 4h 开盘价 × 0.85；5m low ≤ 触发价即全平。' });
    stops.push({ text: '平仓原因：由这条走的记「单根4h下降15%」（跳空加「(跳空开盘)」）；仍是初始止损记「ATR止损」，已抬到确认谷后再触发记「谷止损」，上移时已在新止损下记「已跌破立即平」，窗口结束未平记「回测结束强平」。不应出现「分批止盈」「保本止损」「转弱谷止损」。', muted: true });
  } else if (isY15W7Nlh8rP50) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场、资金、滑点、初始止损和谷止损都与 722（Y15W7NLH）相同。本档全仓持有，不做任何分批落袋，不先平 50%，也没有固定止盈。8R 之前完全按 722；达到 8R 后增加最高价回撤 50% 跟踪，与谷 / ATR 止损取更近者，谁先到谁全平。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。入场时锁死。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。8R 之前完全按 722。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。只上移、不下移。' });
    stops.push({ text: '「浮盈达到 8R」：用入场后持仓中的有利价格（5 分钟最高价）相对入场价，按开仓时锁死的 1R（1.5×入场时已收盘 4h Wilder ATR14）换算，(最高价 − 入场价) / 1R ≥ 8 后才启用本档额外规则。' });
    stops.push({ text: '额外平仓「8R 后最高价回撤 50%」：启用后，跟踪线 = 入场后最高价 × 0.50（允许从最高价回撤 50%），只随新高上移、不下降。5 分钟最低价触及该线则全仓市价平，记 0.05% 不利滑点；若该 5 分钟开盘已低于触发价则按开盘成交。与谷止损 / ATR 止损同时有效，价格下行时更高的触发价先被碰到；触发价相同则仍记 722 原有止损原因。' });
    stops.push({ code: '触发价 = 入场后最高价 × 0.50；5m low ≤ 触发价即全平。' });
    stops.push({ text: '平仓原因：由这条走的记「8R后最高价回撤50%」（跳空加「(跳空开盘)」）；仍是初始止损记「ATR止损」，已抬到确认谷后再触发记「谷止损」，上移时已在新止损下记「已跌破立即平」，窗口结束未平记「回测结束强平」。不应出现「分批止盈」「保本止损」「转弱谷止损」。', muted: true });
  } else if (isY15W7Nlh8rP55) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场、资金、滑点、初始止损和谷止损都与 722（Y15W7NLH）相同。本档全仓持有，不做任何分批落袋，不先平 50%，也没有固定止盈。8R 之前完全按 722；达到 8R 后增加最高价回撤 55% 跟踪，与谷 / ATR 止损取更近者，谁先到谁全平。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。入场时锁死。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。8R 之前完全按 722。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。只上移、不下移。' });
    stops.push({ text: '「浮盈达到 8R」：用入场后持仓中的有利价格（5 分钟最高价）相对入场价，按开仓时锁死的 1R（1.5×入场时已收盘 4h Wilder ATR14）换算，(最高价 − 入场价) / 1R ≥ 8 后才启用本档额外规则。' });
    stops.push({ text: '额外平仓「8R 后最高价回撤 55%」：启用后，跟踪线 = 入场后最高价 × 0.45（允许从最高价回撤 55%），只随新高上移、不下降。5 分钟最低价触及该线则全仓市价平，记 0.05% 不利滑点；若该 5 分钟开盘已低于触发价则按开盘成交。与谷止损 / ATR 止损同时有效，价格下行时更高的触发价先被碰到；触发价相同则仍记 722 原有止损原因。这条比 50% 档更宽，给大单中途回撤留更多空间。' });
    stops.push({ code: '触发价 = 入场后最高价 × 0.45；5m low ≤ 触发价即全平。' });
    stops.push({ text: '平仓原因：由这条走的记「8R后最高价回撤55%」（跳空加「(跳空开盘)」）；其余仍是「ATR止损 / 谷止损 / 已跌破立即平 / 回测结束强平」。不应出现「分批止盈」「保本止损」「转弱谷止损」。', muted: true });
  } else if (isY15W7Nlh8rSw2) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场、资金、滑点、初始止损都与 722（Y15W7NLH）相同。本档全仓持有，不做任何分批落袋，不先平 50%，也没有固定止盈。8R 之前谷确认仍是 swing=3；达到 8R 后，识别和确认都改用 swing=2。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。入场时锁死。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。8R 之前完全按 722。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。只上移、不下移。' });
    stops.push({ text: '「浮盈达到 8R」：用入场后持仓中的有利价格（5 分钟最高价）相对入场价，按开仓时锁死的 1R（1.5×入场时已收盘 4h Wilder ATR14）换算，(最高价 − 入场价) / 1R ≥ 8 后才启用本档额外规则。' });
    stops.push({ text: '额外规则只改谷的确认速度：浮盈达到 8R 之后，PeakValleyZigZag 的摆动窗口从左右各 3 根改为左右各 2 根，确认等待也改为「低点后再收完 2 根 4h」。识别和确认一起改，避免像 FC 那样只缩短等待、但谷仍要 3 根才能被认出来，结果完全不生效。8R 之前仍是 swing=3。止损仍提到确认谷下方 0.05%，只上移，5 分钟触价规则不变。' });
    stops.push({ code: '8R 前：swing=3，低点后再收完 3 根 4h 确认。8R 后：swing=2，低点后再收完 2 根 4h 确认。' });
    stops.push({ text: '平仓原因与 722 相同，仍是「ATR止损 / 谷止损 / 已跌破立即平 / 回测结束强平」。本档没有单独的新平仓原因名，差别只体现在谷止损何时上移、以及因此提早或改变的成交。不应出现「分批止盈」「保本止损」「转弱谷止损」。', muted: true });
  } else if (isY15W7Nlh8rC45) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场、资金、滑点、初始止损和谷止损都与 722（Y15W7NLH）相同。本档全仓持有，不做任何分批落袋，不先平 50%，也没有固定止盈。8R 之前完全按 722；达到 8R 后增加「已收盘 4h 收盘价距最高价回撤 45%」全平，只看收盘、不看影线。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。入场时锁死。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。8R 之前完全按 722。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。只上移、不下移。' });
    stops.push({ text: '「浮盈达到 8R」：用入场后持仓中的有利价格（5 分钟最高价）相对入场价，按开仓时锁死的 1R（1.5×入场时已收盘 4h Wilder ATR14）换算，(最高价 − 入场价) / 1R ≥ 8 后才启用本档额外规则。' });
    stops.push({ text: '额外平仓「8R 后 4h 收盘距最高价回撤 45%」：只看已经收盘的原生 4h 收盘价，不看影线，也不在未收盘的 4h 上提前触发。若收盘价 ≤ 入场后最高价 × 0.55（即从最高价回撤达到 45%），在该 4h 收盘后按收盘价市价全平，记 0.05% 不利滑点。与谷止损 / ATR 止损同时有效，谁先到谁全平；同一根 5 分钟内若止损先被碰到，仍记 722 原有止损原因。' });
    stops.push({ code: '触发条件：已收盘 4h close ≤ 入场后最高价 × 0.55；成交价 = 该 4h 收盘价（再计 0.05% 不利滑点）。' });
    stops.push({ text: '平仓原因：由这条走的记「8R后4h收盘跌破最高价45%」；其余仍是「ATR止损 / 谷止损 / 已跌破立即平 / 回测结束强平」。不应出现「分批止盈」「保本止损」「转弱谷止损」。', muted: true });
  } else if (isY15W7Nlh8rC50) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h。无组合平仓。入场、资金、滑点、初始止损和谷止损都与 722（Y15W7NLH）相同。本档全仓持有，不做任何分批落袋，不先平 50%，也没有固定止盈。8R 之前完全按 722；达到 8R 后增加「已收盘 4h 收盘价距最高价回撤 50%」全平，只看收盘、不看影线。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。入场时锁死。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。8R 之前完全按 722。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。只上移、不下移。' });
    stops.push({ text: '「浮盈达到 8R」：用入场后持仓中的有利价格（5 分钟最高价）相对入场价，按开仓时锁死的 1R（1.5×入场时已收盘 4h Wilder ATR14）换算，(最高价 − 入场价) / 1R ≥ 8 后才启用本档额外规则。' });
    stops.push({ text: '额外平仓「8R 后 4h 收盘距最高价回撤 50%」：只看已经收盘的原生 4h 收盘价，不看影线，也不在未收盘的 4h 上提前触发。若收盘价 ≤ 入场后最高价 × 0.50（即从最高价回撤达到 50%），在该 4h 收盘后按收盘价市价全平，记 0.05% 不利滑点。与谷止损 / ATR 止损同时有效，谁先到谁全平；同一根 5 分钟内若止损先被碰到，仍记 722 原有止损原因。' });
    stops.push({ code: '触发条件：已收盘 4h close ≤ 入场后最高价 × 0.50；成交价 = 该 4h 收盘价（再计 0.05% 不利滑点）。' });
    stops.push({ text: '平仓原因：由这条走的记「8R后4h收盘跌破最高价50%」；其余仍是「ATR止损 / 谷止损 / 已跌破立即平 / 回测结束强平」。不应出现「分批止盈」「保本止损」「转弱谷止损」。', muted: true });
  } else if (isY15W7Nlh) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 484 / NC / Y15W7V3 相同算法）。无组合平仓。取消原 484 的固定 2.5×ATR 止盈，也取消 Y15W7TS 的 +1R 保本和「入场后最高价 − 2.5×4h ATR」跟踪。没有固定止盈。本档是 Y15W7V3 的单独变体，只关闭转弱收谷：后峰低于前峰时，不再把止损收到两峰之间那个谷的下方。其余出场与 V3 相同。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。' });
    stops.push({ text: '关闭转弱收谷：即使后峰低于前峰，也不会因此再收紧到两峰之间的谷；止损只按已确认谷上移。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)。只上移、不下移。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '平仓原因：仍是初始 1.5×ATR 止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；止损上移时价格已在新止损下记「已跌破立即平」；窗口结束未平记「回测结束强平」。本档关闭了转弱收谷，不应出现「转弱谷止损」。跳空或同一根 K 双触会加「(跳空开盘)」「(双触)」后缀（已跌破立即平不再套用这些后缀）。' });
    stops.push({ text: '因此本档不会出现「止盈2R」「保本止损」「转弱谷止损」，也不会出现 Y15W7TS 的「跟踪止损」。', muted: true });
  } else if (isY15W7S20) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 484 / NC / Y15W7V3 相同算法）。无组合平仓。取消原 484 的固定 2.5×ATR 止盈，也取消 Y15W7TS 的 +1R 保本和「入场后最高价 − 2.5×4h ATR」跟踪。没有固定止盈。本档是 Y15W7V3 的单独变体，只把初始止损从 1.5×ATR 改为 2.0×ATR（1R 距离变成 2×ATR）。其余出场与 V3 相同。' });
    stops.push({ code: '初始止损距离 1R = 2.0 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。比 V3 更宽，减少还没确认谷就被扫掉的单。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。' });
    stops.push({ text: '若后峰低于前峰：后峰被 swing 确认的当根 4h 收盘后，止损收到这两峰之间那个谷的下方（同样 0.05%）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷/峰；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 2.0×ATR 止损, 历史已确认谷止损, 转弱谷止损)。只上移、不下移。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '平仓原因：仍是初始 2.0×ATR 止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；由转弱收谷抬升后再触发记「转弱谷止损」；止损上移时价格已在新止损下记「已跌破立即平」；窗口结束未平记「回测结束强平」。跳空或同一根 K 双触会加「(跳空开盘)」「(双触)」后缀（已跌破立即平不再套用这些后缀）。' });
    stops.push({ text: '因此本档不会出现「止盈2R」「保本止损」，也不会出现 Y15W7TS 的「跟踪止损」。', muted: true });
  } else if (isY15W7V2) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 484 / NC / Y15W7PV / Y15W7LH / Y15W7V3 相同算法）。无组合平仓。取消原 484 的固定 2.5×ATR 止盈，也取消 Y15W7TS 的 +1R 保本和「入场后最高价 − 2.5×4h ATR」跟踪。没有固定止盈。本档是 Y15W7V3 的单独变体，只把峰谷确认等待从 3 根改为 2 根（内收2根，不必等峰）。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷算法同 PeakValleyZigZag，但本档摆动窗口左右各 2 根（swing=2，与确认等待一致，不混用 3 和 2），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 2 根 4h（内收2根），该谷就确认了，立即把止损提到这个谷下方 0.05%。不必等峰。' });
    stops.push({ text: '若后峰低于前峰：后峰被 swing=2 确认的当根 4h 收盘后，止损收到这两峰之间那个谷的下方（同样 0.05%）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷/峰；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损, 转弱谷止损)。只上移、不下移。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '平仓原因：仍是初始 1.5×ATR 止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；由转弱收谷抬升后再触发记「转弱谷止损」；止损上移时价格已在新止损下记「已跌破立即平」；窗口结束未平记「回测结束强平」。跳空或同一根 K 双触会加「(跳空开盘)」「(双触)」后缀（已跌破立即平不再套用这些后缀）。' });
    stops.push({ text: '因此本档不会出现「止盈2R」「保本止损」，也不会出现 Y15W7TS 的「跟踪止损」。', muted: true });
  } else if (isY15W7V3) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 484 / NC / Y15W7PV / Y15W7LH 相同算法）。无组合平仓。取消原 484 的固定 2.5×ATR 止盈，也取消 Y15W7TS 的 +1R 保本和「入场后最高价 − 2.5×4h ATR」跟踪。没有固定止盈。本档改的是谷的确认方式，并补上「止损上移时若价格已在止损下则立即平」。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '谷的确认不再等后面的峰：低点所在 4h 之后再收完 3 根 4h，该谷就确认了，立即把止损提到这个谷下方 0.05%。' });
    stops.push({ text: '若后峰低于前峰：后峰被 swing 确认的当根 4h 收盘后，止损收到这两峰之间那个谷的下方（同样 0.05%）。' });
    stops.push({ text: '只使用确认完成时刻晚于入场的谷/峰；入场前已经确认完的旧结构不在开仓当下立刻收紧，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损, 转弱谷止损)。只上移、不下移。' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '止损上移的那一刻，如果当时 5 分钟价格已经低于新止损价，立刻用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点，不要等回抽再碰一次。' });
    stops.push({ text: '否则价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，同样计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘。' });
    stops.push({ text: '平仓原因：仍是初始 1.5×ATR 止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；由转弱收谷抬升后再触发记「转弱谷止损」；止损上移时价格已在新止损下记「已跌破立即平」；窗口结束未平记「回测结束强平」。跳空或同一根 K 双触会加「(跳空开盘)」「(双触)」后缀（已跌破立即平不再套用这些后缀）。' });
    stops.push({ text: '因此本档不会出现「止盈2R」「保本止损」，也不会出现 Y15W7TS 的「跟踪止损」。', muted: true });
  } else if (isY15W7Lh) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 484 / NC / Y15W7PV 相同算法）。无组合平仓。取消原 484 的固定 2.5×ATR 止盈，也取消 Y15W7TS 的 +1R 保本和「入场后最高价 − 2.5×4h ATR」跟踪。没有固定止盈。本档在 Y15W7PV 谷止损之上补了两条出场。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '一个谷必须被后面的峰确认才生效：该峰本身也要左右各 3 根已收盘 4h 才能确认。未完成确认的最新谷不会移动止损。' });
    stops.push({ text: '只使用入场后的新谷：该谷对应的 4h 在开仓时刻尚未收完（入场前已收盘的旧谷不用）。每当新谷被后续峰确认，把止损直接挂在这个谷下方；只上移、不下移。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损, 转弱谷止损)' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '最近一个已确认谷下方的止损挂上后，价格一触及（已形成的 5 分钟 K 最低价到达止损位）就用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点（跳空按开盘价处理）。不等 4 小时收盘，也不等这根大阴线走完。' });
    stops.push({ text: '一旦出现更低的峰（后一个已确认峰低于前一个已确认峰），视为趋势转弱，把止损收到这两峰之间那个谷的下方（同样 0.05%），同样一触及就走。转弱峰的确认只用已收盘 4h，无前视。' });
    stops.push({ text: '转弱峰必须在入场之后才完成确认才收止损；入场前已经确认的旧转弱结构不提前用，避免刚开仓就被旧峰谷扫出。' });
    stops.push({ text: '若转弱谷止损高于当前止损则上移；若会更低则不下移（棘轮）。若两峰之间的谷已经是最近确认谷止损，这次收紧是空操作，规则仍会显式执行。' });
    stops.push({ text: '平仓原因：仍是初始 1.5×ATR 止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；由转弱收谷抬升后再触发记「转弱谷止损」；窗口结束未平记「回测结束强平」。跳空或同一根 K 双触会加「(跳空开盘)」「(双触)」后缀。' });
    stops.push({ text: '因此本档不会出现「止盈2R」「保本止损」，也不会出现 Y15W7TS 的「跟踪止损」。', muted: true });
  } else if (isY15W7Pv) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 484 / NC 相同算法）。无组合平仓。取消原 484 的固定 2.5×ATR 止盈，也取消上一版（Y15W7TS）的 +1R 保本和「入场后最高价 − 2.5×4h ATR」跟踪。没有固定止盈。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R。只用来防一开就错。' });
    stops.push({ text: '峰/谷与交易详情 K 线「高低峰谷线」相同：摆动窗口左右各 3 根（swing=3），峰用 4h high 局部高点，谷用 4h low 局部低点；同向相邻保留更极端者。只用已收盘原生 4h，无前视。' });
    stops.push({ text: '一个谷必须被后面的峰确认才生效：该峰本身也要左右各 3 根已收盘 4h 才能确认。未完成确认的最新谷不会移动止损。' });
    stops.push({ text: '只使用入场后的新谷：该谷对应的 4h 在开仓时刻尚未收完（入场前已收盘的旧谷不用）。每当新谷被后续峰确认，若「谷下方」价高于当前止损，则把止损上移到这里；只上移、不下移。' });
    stops.push({ code: '谷止损 = 已确认谷的 low × (1 − 0.05%)；当前止损 = max(初始 1.5×ATR 止损, 历史已确认谷止损)' });
    stops.push({ text: '0.05% 缓冲与引擎既有单向不利滑点相同（没有单独的每币 tick 表），避免价格刚触及谷底就被扫出。' });
    stops.push({ text: '趋势出场只有跌破当前止损（通常是最近一次上移后的谷止损）。若还没有更高的谷止损，或价格先碰到初始 1.5×ATR，则仍由初始止损平仓。计算止损时，4h 序列取「本根 5 分钟 K 开盘时已收盘的 4h」，不看未收盘 4h。' });
    stops.push({ text: '触发初始止损或谷止损后，用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点（与现有止损成交相同，跳空按开盘价处理）。' });
    stops.push({ text: '平仓原因：仍是初始 1.5×ATR 止损记「ATR止损」；已抬到确认谷下方后再触发记「谷止损」；窗口结束未平记「回测结束强平」。跳空或同一根 K 双触会加「(跳空开盘)」「(双触)」后缀。' });
    stops.push({ text: '因此本档不会出现「止盈2R」「保本止损」，也不会出现上一版的「跟踪止损」。', muted: true });
  } else if (isY15W7Ts) {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 484 / NC 相同算法）。无组合平仓。取消原 484 的固定 2.5×ATR 止盈，没有固定止盈。' });
    stops.push({ code: '初始止损距离 1R = 1.5 × 入场时 4h ATR(14)；多单止损 = 入场成交价 − 1R' });
    stops.push({ text: '在价格尚未走出 +1R 前，止损保持在这个初始位置，不下移。+1R 用已形成的 5 分钟 K 最高价相对入场成交价判断，无前视。' });
    stops.push({ text: '一旦先走出 +1R，止损至少提到成本价（入场成交价，已含当时发生的入场滑点）；之后只上移、不下移。' });
    stops.push({ code: '此后止损 = max(前一止损, 入场成交价, 入场后最高价 − 2.5×4h ATR)' });
    stops.push({ text: '入场后最高价取已形成的 5 分钟 K 最高价；2.5×ATR 用入场时已收盘 4h Wilder ATR(14)（冻结，加宽的 ATR 不会把止损打低）。刚走出 +1R 时（只有 1.5×ATR），最高价−2.5×ATR 仍低于成本价，所以止损先停在保本，直到最高价至少到「入场价 + 2.5×ATR」。' });
    stops.push({ text: '触发初始止损、保本止损或跟踪止损后，用 5 分钟 K 按市价逻辑平仓，并计入 0.05% 不利滑点（与现有止损成交相同，跳空按开盘价处理）。' });
    stops.push({ text: '平仓原因：未到 +1R 就碰到初始止损记「ATR止损」；已到 +1R 且止损仍在成本价记「保本止损」；止损已上移后再触发记「跟踪止损」；窗口结束未平记「回测结束强平」。跳空或同一根 K 双触会加「(跳空开盘)」「(双触)」后缀。' });
    stops.push({ text: '因此本档不会出现「止盈2R」。保本出场仍会再扣 0.05% 平仓不利滑点，所以略差于精确成本价。' , muted: true });
  } else if (isY15) {
    const tpAtr = (isY15A25 || isY15A25F) ? '2.5' : '5';
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生 4h（与 NC 相同算法）。无组合平仓。' });
    stops.push({ code: '止损距离 = 1.5 × ATR(14)（与 NC 相同，仍按 ATR 止损）' });
    stops.push({ code: '止盈距离 = ' + tpAtr + ' × ATR(14)（是 ' + tpAtr + 'ATR，不是 ' + tpAtr + 'R；不是 2.5×止损距）' });
    stops.push({ text: (isY15A25 || isY15A25F)
      ? '2.5×ATR 约为 2.5/1.5≈1.67 倍止损距，小于原 NC 的 2.5R（2.5×1.5ATR=3.75ATR）。'
      : '5×ATR 约为 5/1.5≈3.33 倍止损距，大于原 NC 的 2.5R。' });
    stops.push({ text: '平仓仅止损 / 止盈（先到先平）；持仓至 SL/TP。回测结束未平则「回测结束强平」。' });
    stops.push({ text: '列表里平仓原因可能仍显示「止盈2R」，实际止盈距离以本档 ' + tpAtr + '×ATR 为准。', muted: true });
  } else if (isM10SlpNc) {
    stops.push({ text: '同 M10Slp：Wilder ATR(14) 于已收盘原生 4h。' });
    stops.push({ code: '止损距离 R_price = 1.5 × ATR(14)' });
    stops.push({ code: '止盈距离 = 2.5 × R_price（多：入场价 + 止盈距离）' });
    stops.push({ text: '平仓仅止损 / 止盈（先到先平）；不做组合信号平仓 / 均线反转调仓平仓。' });
    stops.push({ text: '持仓期间即使开多条件不再成立也继续持有，直到触 SL/TP；回测结束未平则「回测结束强平」。' });
  } else {
    stops.push({ text: 'Wilder ATR(14) 于已收盘原生/4h 序列上计算。' });
    stops.push({ code: '止损距离 R_price = ' + stopMult + ' × ATR(14)' });
    stops.push({ code: '止盈距离 = ' + tpR + ' × R_price（多：入场价 + 止盈距离）' });
    stops.push({ text: '出场还有均线反转；止损 / 止盈 / 反转，先到先平。' });
  }

  // ---- sizing ----
  const maxOpen = isM10 || isBl5 || isSlp || isS10 || isSa || isSa15 || isSamx || isAmp || isAmpA8l || isAmpA8lW3 || isAmpA8lW3Nc || isAmpA8l8W3Cx || isAmpA8l8W3Nc || isAmpA8l3W3Nc || isTrl || isTrl2 || isSc || isLs ? 10 : isEarlyR ? null : 6;
  if (isEarlyR) {
    sizing.push({ text: '起资约 1000U、保证金 100U × 杠杆 5（以表内历史列为准）。' });
  } else if (isCap) {
    sizing.push({ text: '起资 / 保证金 / 杠杆以表内该档为准（当前约 ' + init + ' / ' + mgn + ' × ' + lev + '）。' });
  } else {
    sizing.push({ text: '起资 ' + init + 'U。' });
    sizing.push({ text: '单笔按「触及止损约亏 20U」反推保证金，再受保证金帽裁切。' });
    sizing.push({ code: '保证金帽 = ' + mgn + 'U，杠杆 = ' + lev + '×' });
    if (maxOpen != null) {
      sizing.push({ code: 'maxOpen = ' + maxOpen });
      if (isLs) {
        sizing.push({ text: 'maxOpen=10 为多+空合计持仓上限。' });
      } else {
        sizing.push({
          text: maxOpen === 10 ? '同时最多持有 10 个合约仓位。' : '同时最多持有 6 个合约仓位。',
        });
      }
      if (isM10SlpNcSl20 || isM10SlpNcSl25 || isM10SlpNcBe) {
        sizing.push({ text: '仓位列表含 BTC ETH：BTC-USDT-SWAP、ETH-USDT-SWAP + 原 8 币（共 10）。' });
      }
    }
  }

  if (!signal.length) signal.push({ text: '见档名 / 策略 ID。' });
  if (!entry.length) entry.push({ text: '见档名成交规则。' });
  if (!stops.length) stops.push({ text: '见档名止损止盈。' });
  if (!sizing.length) sizing.push({ text: '起资 ' + init + 'U / 保证金约 ' + mgn + 'U / 杠杆 ' + lev + '×。' });

  if (isNative || isS103fam || isS105 || isPb || isPb2 || isSa || isSa15 || isSamx || isAmp || isAmpA8l || isAmpA8lW3 || isAmpA8lW3Nc || isAmpA8l8W3Cx || isAmpA8l8W3Nc || isAmpA8l3W3Nc || isTrl || isTrl2 || isSc || isLs || isY15W7Ts || isY15W7Pv || isY15W7Lh || isY15W7V3 || isY15W7V2 || isY15W7V4 || isY15W7Vo10 || isY15W7Vo20 || isY15W7Nlh || isY15W7NlhSo || isY15W7NlhSo2 || isY15W7NlhCh35 || isY15W7NlhCh40 || isY15W7NlhFc || isY15W7NlhD15 || isY15W7Nlh8rP50 || isY15W7Nlh8rP55 || isY15W7Nlh8rSw2 || isY15W7Nlh8rC45 || isY15W7Nlh8rC50 || isY15W7S20 || isNcY15W7NlhShare || isNcY15W78rP50Share) {
    note = 'K 线源：原生 4h；组合约 8 个 USDT 永续。';
  } else if (isD5m) {
    note = '早期 D5M 档可能非 native4h，以档名为准。';
  }

  const sections: HelpSection[] = [
    { key: 'signal', title: '信号', lines: signal },
    { key: 'entry', title: '入场', lines: entry },
    { key: 'stops', title: '止损 / 止盈', lines: stops },
    { key: 'sizing', title: '仓位 / maxOpen', lines: sizing },
  ];

  // 对照表「说明」同时展示库里导入的完整规则，避免新档尚未写入 explainRun 分支时
  // 被误判成父策略（例如 M10_SLP_NC 的 2.5R 止盈 / D5M 入场）。
  const importedDesc = String(row.description || '').trim();
  if (importedDesc) {
    sections.unshift({
      key: 'extra',
      title: '完整规则',
      lines: [{ text: importedDesc }],
    });
  }

  return { key: rid || label, title: label, sections, note: note || undefined };
}

function helpFromProfile(row: RunRow): RuleHelp | null {
  const src = row?.help;
  if (!src || !Array.isArray(src.sections) || !src.sections.length) return null;
  const title = String(src.title || row.label || row.runId || '说明');
  const sections = src.sections.map((sec) => ({
    key: String(sec.key || ''),
    title: String(sec.title || ''),
    lines: Array.isArray(sec.lines) ? sec.lines.map((ln) => ({ ...ln })) : [],
  }));
  const importedDesc = String(row.description || '').trim();
  if (importedDesc && !sections.some((s) => s.key === 'extra')) {
    sections.unshift({
      key: 'extra',
      title: '完整规则',
      lines: [{ text: importedDesc }],
    });
  }
  return { key: String(src.key || row.runId || title), title, sections, note: src.note };
}

function openHelp(row: RunRow) {
  try {
    helpItem.value = helpFromProfile(row) || explainRun(row);
  } catch (e: any) {
    console.error('explainRun failed', e);
    const title = String(row?.label || row?.runId || '未命名');
    helpItem.value = {
      key: String(row?.runId || title),
      title,
      sections: [
        {
          key: 'signal',
          title: '信号',
          lines: [{ text: '说明生成失败，已显示兜底文案。' }],
        },
        {
          key: 'error',
          title: '说明',
          lines: [
            { text: `错误：${e?.message || e}`, muted: true },
            { text: `runId=${row?.runId || '—'}`, muted: true },
          ],
        },
      ],
      note: '请刷新页面；若仍如此请联系维护者。',
    };
  }
  if (!helpItem.value) {
    helpItem.value = {
      key: 'fallback',
      title: String(row?.label || '未命名'),
      sections: [{ key: 'signal', title: '说明', lines: [{ text: '暂无规则详情（兜底）。' }] }],
    };
  }
  helpVisible.value = true;
}


const dialogTitle = computed(() => {
  const r = currentRun.value;
  if (!r) return '订单详情';
  const g = r.group ? `${r.group} · ` : '';
  return `${g}${r.label} · 订单详情（起资 ${r.initialCapital} / 保证金 ${r.margin}×${r.leverage}）`;
});

function symbolShort(inst?: string | null): string {
  const s = String(inst || '').trim();
  if (!s) return '';
  const i = s.indexOf('-');
  return i > 0 ? s.slice(0, i) : s;
}

const overviewSymbolOptions = computed(() => {
  const set = new Set<string>();
  for (const row of overviewOrders.value) {
    const inst = String(row.inst || '').trim();
    if (inst) set.add(inst);
  }
  return Array.from(set)
    .sort()
    .map((value) => ({ value, label: `${symbolShort(value)}（${value}）` }));
});

const reasonFilterOptions = computed(() => {
  const set = new Set<string>();
  for (const row of overviewOrders.value) {
    const reason = String(row.reason || '').trim();
    if (reason) set.add(reason);
  }
  return Array.from(set)
    .sort((a, b) => a.localeCompare(b, 'zh-CN'))
    .map((value) => ({ value, label: value }));
});

const overviewSymbolShort = computed(() => symbolShort(overviewSymbol.value));

const filteredOverviewOrders = computed(() => {
  const sym = overviewSymbol.value;
  if (!sym) return overviewOrders.value;
  return overviewOrders.value.filter((r) => String(r.inst || '') === sym);
});

/** 全部=官方 run 指标；单币=从过滤订单聚合 */
const overviewStats = computed(() => {
  const run = currentRun.value;
  const list = filteredOverviewOrders.value;
  const init = Number(run?.initialCapital) || 100;
  if (!overviewSymbol.value && run) {
    const net = Number(run.finalCapital) - init;
    return {
      finalCapital: Number(run.finalCapital) || 0,
      netPnl: Number.isFinite(net) ? net : 0,
      winRatePct: Number(run.winRatePct) || 0,
      trades: Number(run.trades) || list.length,
      maxDrawdownPct: Number(run.maxDrawdownPct) || 0,
    };
  }
  let wins = 0;
  let net = 0;
  let capital = init;
  let peak = init;
  let maxDdPct = 0;
  const sorted = [...list].sort((a, b) =>
    String(a.closeTime || '').localeCompare(String(b.closeTime || '')),
  );
  for (const r of sorted) {
    const pnl = Number(r.pnl) || 0;
    net += pnl;
    if (pnl > 0) wins += 1;
    capital += pnl;
    if (capital > peak) peak = capital;
    if (peak > 0) {
      const dd = ((peak - capital) / peak) * 100;
      if (dd > maxDdPct) maxDdPct = dd;
    }
  }
  const n = list.length;
  return {
    finalCapital: init + net,
    netPnl: net,
    winRatePct: n ? (wins / n) * 100 : 0,
    trades: n,
    maxDrawdownPct: maxDdPct,
  };
});

function onOverviewSymbolChange() {
  void nextTick(() => renderOverviewCharts());
  // 与详情「合约」下拉同步（用完整 instId）
  instFilter.value = overviewSymbol.value || '';
  if (dialogTab.value === 'detail') {
    void reloadOrders(true);
  }
}

function onInstFilterChange() {
  overviewSymbol.value = instFilter.value || '';
  void nextTick(() => renderOverviewCharts());
  void reloadOrders(true);
}

/** 按日 / 按月：重算 bucket 并重绘全部总览图 */
function onOverviewGrainChange() {
  void nextTick(() => {
    renderOverviewCharts();
    // 布局/数据切换后再 resize，避免切月后高度异常
    window.setTimeout(() => {
      ovEquityChart?.resize();
      ovTrendChart?.resize();
      ovDailyCountChart?.resize();
    }, 50);
  });
}

const chartTitle = computed(() => {
  const o = chartOrder.value;
  if (!o) return '订单 K 线';
  return `${o.inst} · ${o.side} · K 线（开/平仓标记）`;
});

const chartTradeOrders = computed<TradeOrder[]>(() => {
  const o = chartOrder.value;
  const id = chartOrderId.value;
  if (!o || !id) return [];
  return [
    {
      id,
      name: `${o.inst} · ${o.side}`,
      timeLabel: o.openTime || '',
      timestamp: Date.parse(String(o.openTime || '').replace(/-/g, '/')) || Date.now(),
      side: o.side === 'SHORT' ? 'sell' : 'buy',
      status: o.status || 'CLOSED',
      barIndex: 0,
      price: Number(o.openPx) || 0,
      instId: o.inst,
      openTime: o.openTime,
      pnl: o.pnl,
      closeReasonText: o.reason,
    },
  ];
});

function tone(n?: number | null) {
  if (n == null || Number.isNaN(n)) return '';
  if (n > 0) return 'rise';
  if (n < 0) return 'fall';
  return '';
}

/** 回撤≤20% 绿色（可接受），否则红色 */
function drawdownTone(n?: number | null) {
  if (n == null || Number.isNaN(Number(n))) return "";
  return Number(n) <= 20 ? "rise" : "fall";
}

/** 胜率超过 40% 用与回撤≤20% 相同的绿色；40% 及以下不着色 */
function winRateTone(n?: number | null) {
  if (n == null || Number.isNaN(Number(n))) return "";
  return Number(n) > 40 ? "rise" : "";
}

/** 收益% 达到 500% 及以上用相同绿色；不到 500% 用普通字（不标红） */
function returnPctTone(n?: number | null) {
  if (n == null || Number.isNaN(Number(n))) return "";
  return Number(n) >= 500 ? "rise" : "";
}

function fmtNum(n?: number | null, digits = 2) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return Number(n).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtPct(n?: number | null) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${Number(n).toFixed(1)}%`;
}

function fmtPx(n?: number | null) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const abs = Math.abs(n);
  const digits = abs >= 100 ? 2 : abs >= 1 ? 4 : 6;
  return Number(n).toFixed(digits);
}

function fmtHoldDays(n?: number | null) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return Number(n).toFixed(2);
}

function parseWindowBounds(raw?: string | null): { start: string; end: string } | null {
  if (!raw) return null;
  const dates = String(raw).match(/\d{4}-\d{2}-\d{2}/g);
  if (!dates || dates.length < 2) return null;
  return { start: dates[0], end: dates[1] };
}

/** 历日天数，含起止当天。例如 2026-08-27→2026-11-26 = 92。 */
function inclusiveCalendarDays(start: string, end: string): number | null {
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start);
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(end);
  if (!m1 || !m2) return null;
  const a = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const b = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
  return Math.round((b - a) / 86400000) + 1;
}

/**
 * 该档回测窗口文本：优先行内 window（含从 compare.json 按 runId 补上的），
 * 其次说明里「窗口/官方窗口 + 起止日」，再退回页头总窗口。
 * 不用说明里第一对日期，避免误用选币回看窗口。
 */
function runWindowText(row: RunRow): string | null {
  const w = String(row.window || '').trim();
  if (w) return w;
  const desc = String(row.description || '');
  const m = desc.match(/窗口\s*(\d{4}-\d{2}-\d{2})\s*[→~\-至到]+\s*(\d{4}-\d{2}-\d{2})/);
  if (m) return `${m[1]}→${m[2]}`;
  const mw = String(meta.value.window || '').trim();
  return mw || null;
}

function runBacktestDays(row: RunRow): number | null {
  const bounds = parseWindowBounds(runWindowText(row));
  if (!bounds) return null;
  return inclusiveCalendarDays(bounds.start, bounds.end);
}

function formatBacktestDays(n?: number | null) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return String(Math.round(Number(n)));
}

function numOrNeg(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : Number.NEGATIVE_INFINITY;
}
function sortByCreatedAt(a: RunRow, b: RunRow) {
  return createdAtKey(a.createdAt) - createdAtKey(b.createdAt);
}
function sortByBacktestDays(a: RunRow, b: RunRow) {
  return numOrNeg(runBacktestDays(a)) - numOrNeg(runBacktestDays(b));
}
function sortByInitial(a: RunRow, b: RunRow) {
  return numOrNeg(a.initialCapital) - numOrNeg(b.initialCapital);
}
function sortByMargin(a: RunRow, b: RunRow) {
  return numOrNeg(a.margin) - numOrNeg(b.margin);
}
function sortByFinal(a: RunRow, b: RunRow) {
  return numOrNeg(a.finalCapital) - numOrNeg(b.finalCapital);
}
function sortByReturn(a: RunRow, b: RunRow) {
  return numOrNeg(a.returnPct) - numOrNeg(b.returnPct);
}
function sortByWinRate(a: RunRow, b: RunRow) {
  return numOrNeg(a.winRatePct) - numOrNeg(b.winRatePct);
}
function sortByAvgHold(a: RunRow, b: RunRow) {
  return numOrNeg(a.avgHoldDays) - numOrNeg(b.avgHoldDays);
}
function sortByDrawdown(a: RunRow, b: RunRow) {
  return numOrNeg(a.maxDrawdownPct) - numOrNeg(b.maxDrawdownPct);
}

type LiveApplyTarget = { key: string; name: string; ruleProfileId?: string; };

const LIVE_APPLY_Y = new Set(['m12y90d3m', 'm12y_live30d', 'm12y_live1113', 'm12y_lmt1113', 'm12y_lmt3m', 'm12y']);
const LIVE_APPLY_MF = new Set(['lmty0c1mf', 'lmty0c1mfj8']);
const LIVE_APPLY_NA = new Set(['lmty0c1mfna', 'lmty0c1mfnaj8', 'na', 'naj8']);

function shortCompareRunId(runId: string): string {
  const s = String(runId || '').trim();
  const i = s.lastIndexOf('_l2_');
  return i >= 0 ? s.slice(i + 4) : s;
}

function applyDisabledReason(row: Pick<RunRow, 'runId' | 'cannotApplyReason' | 'canApply' | 'applyReady'> | null | undefined): string {
  const reason = String(row?.cannotApplyReason || '').trim();
  return reason || '这套还不能直接切到实盘';
}

/** 优先用汇总表的规则配置：可落地且当前实盘包已支持的才能点应用。 */
function liveApplyTarget(row: Pick<RunRow, 'runId' | 'canApply' | 'applyReady' | 'liveStrategyKey' | 'liveStrategyName' | 'ruleProfileId'> | null | undefined): LiveApplyTarget | null {
  if (!row) return null;
  // Prefer this row's own ruleProfileId so apply lands the same rules the backtest row used.
  const profileFromRow = String((row as any).ruleProfileId || '').trim();
  const keyFromRow = String(profileFromRow || row.liveStrategyKey || '').trim();
  const nameFromRow = String(row.liveStrategyName || '').trim();
  if (row.canApply && row.applyReady && keyFromRow) {
    return { key: keyFromRow, name: nameFromRow || keyFromRow, ruleProfileId: profileFromRow || keyFromRow };
  }
  if (row.canApply && row.applyReady === false) {
    return null;
  }
  // 兼容尚未带回填字段的旧响应：仍按精确短 id 映射三套已在跑的包。
  const raw = String(row.runId || '').trim();
  if (!raw) return null;
  const short = shortCompareRunId(raw);
  if (LIVE_APPLY_NA.has(short) || raw === 'lmty0c1mfna') {
    return { key: 'lmty0c1mfna', name: nameFromRow || '按月冻结cat1 关让路取消ATR' };
  }
  if (LIVE_APPLY_MF.has(short) || raw === 'lmty0c1mf') {
    return { key: 'lmty0c1mf', name: nameFromRow || '按月冻结cat1 关让路' };
  }
  if (LIVE_APPLY_Y.has(short)) {
    return { key: 'm12y', name: nameFromRow || '滚动选币 Y规则' };
  }
  return null;
}

const applyingRunId = ref('');
/** 实盘当前落地策略 key，用来标出对照表里「实盘正在应用」的行。 */
const liveAppliedStrategyKey = ref('');

function canonicalLiveStrategyKey(raw: string | null | undefined): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const short = shortCompareRunId(s);
  if (LIVE_APPLY_NA.has(s) || LIVE_APPLY_NA.has(short) || s === 'lmty0c1mfna') return 'lmty0c1mfna';
  if (LIVE_APPLY_MF.has(s) || LIVE_APPLY_MF.has(short) || s === 'lmty0c1mf') return 'lmty0c1mf';
  if (LIVE_APPLY_Y.has(s) || LIVE_APPLY_Y.has(short)) return 'm12y';
  return s;
}

function rowLiveStrategyKey(row: Pick<RunRow, 'runId' | 'liveStrategyKey' | 'ruleProfileId'> | null | undefined): string {
  if (!row) return '';
  const fromProfile = canonicalLiveStrategyKey((row as any).ruleProfileId);
  if (fromProfile) return fromProfile;
  const fromField = canonicalLiveStrategyKey(row.liveStrategyKey);
  if (fromField) return fromField;
  return canonicalLiveStrategyKey(row.runId);
}

function isLiveAppliedRun(row: Pick<RunRow, 'runId' | 'liveStrategyKey' | 'ruleProfileId'> | null | undefined): boolean {
  const cur = canonicalLiveStrategyKey(liveAppliedStrategyKey.value);
  const rowKey = rowLiveStrategyKey(row);
  return Boolean(cur && rowKey && rowKey === cur);
}

function liveAppliedRowClassName({ row }: { row: RunRow }): string {
  return isLiveAppliedRun(row) ? 'is-live-applied' : '';
}

const atrTableRef = ref<{ $el?: HTMLElement } | null>(null);
let atrLiveFrameRo: ResizeObserver | null = null;

/** 量出主表可见行宽（不含右侧固定列），给整行矩形边框用。 */
function syncLiveAppliedFrame() {
  const root = atrTableRef.value?.$el;
  if (!root) return;
  const bodyWrap = root.querySelector('.el-table__body-wrapper') as HTMLElement | null;
  const fixed = root.querySelector('.el-table__fixed-right') as HTMLElement | null;
  const row = (root.querySelector('.el-table__body-wrapper tbody tr') as HTMLElement | null);
  const fixedW = fixed ? fixed.getBoundingClientRect().width : 0;
  let frameW = 0;
  if (row && row.offsetWidth > 0) {
    frameW = Math.max(0, row.offsetWidth - fixedW);
  } else if (bodyWrap) {
    frameW = Math.max(0, bodyWrap.clientWidth - fixedW);
  }
  if (frameW > 0) {
    root.style.setProperty('--atr-live-frame-width', `${Math.round(frameW)}px`);
  }
  root.style.setProperty('--atr-live-fixed-width', `${Math.round(fixedW)}px`);
}

async function refreshLiveAppliedStrategy() {
  try {
    if (!getToken()) return;
    const res = await get<ApiEnvelope<{ currentKey?: string; strategyKey?: string }>>({
      url: '/okx/okxShare100LiveSwitchableStrategies',
      skipErrorNotify: true,
    });
    const data = res?.data;
    const key = canonicalLiveStrategyKey(String(data?.currentKey || data?.strategyKey || ''));
    if (key) liveAppliedStrategyKey.value = key;
  } catch {
    // 对照表仍可浏览；拿不到实盘当前策略时不高亮。
  }
}


function friendlyLiveSwitchError(err: unknown, fallback: string): string {
  const anyErr = err as any;
  const status = anyErr?.response?.status ?? anyErr?.status;
  const pieces = [
    anyErr?.response?.data?.msg,
    anyErr?.response?.data?.message,
    anyErr?.msg,
    anyErr?.message,
    typeof err === 'string' ? err : '',
  ]
    .map((x) => (x == null ? '' : String(x).trim()))
    .filter(Boolean);
  const text = pieces[0] || '';
  const blob = `${status || ''} ${text} ${JSON.stringify(anyErr?.response?.data || {})}`.toLowerCase();
  if (
    status === 404
    || status === 405
    || status === 501
    || /404|405|not found|no static resource|cannot post|method not allowed|未找到|不支持/.test(blob)
  ) {
    return '当前服务还不支持在线切换';
  }
  if (/持仓|挂单/.test(text)) {
    return text;
  }
  if (/对不上|不能切换|写入配置失败/.test(text)) {
    return text;
  }
  if (!text) {
    return fallback;
  }
  // 避免把堆栈、路径、HTML 错误页直接摊给页面
  if (/exception|stack|apache|nginx|whitelabel|java\.|\/okx\//i.test(text) || text.length > 180) {
    return '当前服务还不支持在线切换';
  }
  return text;
}

async function confirmApplyLiveStrategy(row: RunRow) {
  const target = liveApplyTarget(row);
  if (!target) {
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确认将实盘策略切换为${target.name}？\n现有持仓会保留，不平时、不改张数和方向，也不按新规则重开。未成交的开仓限价（含本地远限价监控）不会取消，会继续按原监控走。持仓上的保护止损/止盈不会因切换被撤销。`,
      '确认',
      {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        distinguishCancelAndClose: true,
      },
    );
  } catch {
    return;
  }
  applyingRunId.value = String(row.runId || '');
  try {
    const res = await post<ApiEnvelope<{ switched?: boolean; message?: string; strategyName?: string }>>({
      url: '/okx/okxShare100LiveSwitchStrategy',
      data: { runId: row.runId, strategyKey: target.key, ruleProfileId: (target as any).ruleProfileId || target.key || (row as any).ruleProfileId },
      skipErrorNotify: true,
    });
    if (res?.result === false) {
      ElMessage.error(friendlyLiveSwitchError(res, '当前服务还不支持在线切换'));
      return;
    }
    const name = res?.data?.strategyName || target.name;
    const switchedKey = canonicalLiveStrategyKey(String(res?.data?.strategyKey || target.key || ''));
    if (switchedKey) liveAppliedStrategyKey.value = switchedKey;
    ElMessage.success(String(res?.data?.message || res?.msg || `已切换为${name}`));
  } catch (e) {
    ElMessage.error(friendlyLiveSwitchError(e, '当前服务还不支持在线切换'));
  } finally {
    applyingRunId.value = '';
  }
}

async function confirmDeleteRun(row: RunRow) {
  if (!row?.runId) {
    ElMessage.warning('缺少 runId');
    return;
  }
  const label = row.label || row.runId;
  const trades = row.trades != null ? row.trades : '—';
  try {
    await ElMessageBox.confirm(
      `确认删除对照档「${label}」？\n将删除钱包 cmp:${row.runId} 及该档 ATR_COMPARE 订单（约 ${trades} 笔）。此操作不可恢复。`,
      '删除确认',
      {
        type: 'warning',
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        distinguishCancelAndClose: true,
      },
    );
  } catch {
    return;
  }
  try {
    const res = await del<ApiEnvelope<{ runId?: string; ordersDeleted?: number }>>({
      url: `/okx/backtest-runs/${encodeURIComponent(row.runId)}`,
    });
    if (res?.result === false) {
      ElMessage.error(String(res?.msg || '删除失败'));
      return;
    }
    const n = res?.data?.ordersDeleted;
    evictCachesForRun(row.runId);
    ElMessage.success(
      n != null ? `已删除「${label}」（订单 ${n} 笔）` : `已删除「${label}」`,
    );
    await loadCompare();
  } catch (e: any) {
    ElMessage.error(`删除失败：${e?.message || e}`);
  }
}


type ProgressData = {
  running?: boolean;
  finished?: boolean;
  cancelled?: boolean;
  percent?: number;
  processedTicks?: number;
  totalTicks?: number;
  startTime?: string;
  endTime?: string;
  currentTick?: string;
  openPositions?: number;
  capital?: number | string | null;
  strategy?: string | null;
  strategyDescription?: string | null;
  strategyIndex?: number;
  strategyCount?: number;
  requestedStrategies?: string[] | Array<{ id?: string; description?: string }>;
};

const progressVisible = ref(false);
const progressLoading = ref(false);
const progressPollSec = 4;
const progressLive = reactive<ProgressData>({
  running: false,
  finished: false,
  cancelled: false,
  percent: 0,
  processedTicks: 0,
  totalTicks: 0,
  startTime: '',
  endTime: '',
  currentTick: '',
  openPositions: 0,
  capital: null,
  strategy: null,
  strategyDescription: null,
  strategyIndex: 0,
  strategyCount: 1,
  requestedStrategies: [],
});
const progressHasSnapshot = ref(false);
let progressPollTimer: ReturnType<typeof setInterval> | null = null;
/** 本轮运行开始的本地时间戳（用于已用时） */
let progressRunStartedAt: number | null = null;
let progressLastStrategyKey = '';
const progressNowTick = ref(Date.now());
let progressClockTimer: ReturnType<typeof setInterval> | null = null;

const progressPercent = computed(() => {
  const p = Number(progressLive.percent);
  if (!Number.isFinite(p)) return 0;
  return Math.min(100, Math.max(0, Math.round(p)));
});

const progressIndeterminate = computed(
  () => Boolean(progressLive.running) && Number(progressLive.totalTicks || 0) <= 0,
);

const progressPercentLabel = computed(() => {
  if (progressIndeterminate.value) return '启动中…';
  if (progressLive.cancelled && !progressLive.running) return `已中断 ${progressPercent.value}%`;
  return `${progressPercent.value}%`;
});

const progressBarStatus = computed(() => {
  if (progressLive.running) return undefined;
  if (progressLive.cancelled) return 'warning';
  if (progressLive.finished || progressPercent.value >= 100) return 'success';
  return undefined;
});

const progressStrategyLabel = computed(() => {
  const desc = String(progressLive.strategyDescription || '').trim();
  if (desc) return desc;
  const id = String(progressLive.strategy || '').trim();
  if (id) return id;
  return '—';
});

const progressWindowLabel = computed(() => {
  const a = progressLive.startTime || '—';
  const b = progressLive.endTime || '—';
  return `${a} 至 ${b}`;
});

const progressElapsedLabel = computed(() => {
  void progressNowTick.value;
  if (!progressLive.running || progressRunStartedAt == null) {
    if (!progressLive.running) return progressHasSnapshot.value ? '已结束' : '—';
    return '—';
  }
  const sec = Math.max(0, Math.floor((Date.now() - progressRunStartedAt) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}小时${String(m).padStart(2, '0')}分${String(s).padStart(2, '0')}秒`;
  if (m > 0) return `${m}分${String(s).padStart(2, '0')}秒`;
  return `${s}秒`;
});

const progressDetailText = computed(() => {
  const total = Number(progressLive.totalTicks || 0);
  const done = Number(progressLive.processedTicks || 0);
  const tickPart =
    total > 0
      ? `进度：${done} / ${total} 根（${progressPercent.value}%）`
      : progressLive.running
        ? '正在初始化回测…'
        : '暂无 tick 数据';
  const cur = progressLive.currentTick ? `当前时刻：${progressLive.currentTick}` : '';
  const state = progressLive.running
    ? '运行中'
    : progressLive.cancelled
      ? '已中断'
      : progressLive.finished
        ? '已完成'
        : '空闲';
  return [state, tickPart, cur].filter(Boolean).join(' · ');
});

const progressQueue = computed(() => {
  const raw = progressLive.requestedStrategies;
  if (!Array.isArray(raw) || raw.length <= 1) return [] as Array<{ id: string; label: string }>;
  return raw.map((item) => {
    if (typeof item === 'string') return { id: item, label: item };
    const id = String(item?.id || '').trim() || '—';
    const label = String(item?.description || id).trim() || id;
    return { id, label };
  });
});

function queueTagType(qi: number): 'success' | 'warning' | 'info' {
  const idx = Number(progressLive.strategyIndex || 0);
  if (qi + 1 < idx) return 'success';
  if (qi + 1 === idx) return 'warning';
  return 'info';
}

function queueTagText(qi: number): string {
  const idx = Number(progressLive.strategyIndex || 0);
  if (qi + 1 < idx) return '已完成';
  if (qi + 1 === idx) return progressLive.running ? '进行中' : '当前';
  return '排队';
}

function unwrapProgress(res: unknown): ProgressData | undefined {
  if (!res || typeof res !== 'object') return undefined;
  const r = res as Record<string, unknown>;
  const d = r.data;
  if (d && typeof d === 'object') return d as ProgressData;
  if ('running' in r || 'percent' in r) return r as ProgressData;
  return undefined;
}

function applyProgress(d: ProgressData | undefined) {
  if (!d) return;
  const running = Boolean(d.running);
  const stratKey = `${d.strategy || ''}|${d.startTime || ''}|${d.endTime || ''}`;
  if (running) {
    if (!progressRunStartedAt || stratKey !== progressLastStrategyKey) {
      progressRunStartedAt = Date.now();
      progressLastStrategyKey = stratKey;
    }
  }
  progressLive.running = running;
  progressLive.finished = Boolean(d.finished);
  progressLive.cancelled = Boolean(d.cancelled);
  progressLive.percent = Number(d.percent ?? 0) || 0;
  progressLive.processedTicks = Number(d.processedTicks ?? 0) || 0;
  progressLive.totalTicks = Number(d.totalTicks ?? 0) || 0;
  progressLive.startTime = d.startTime ? String(d.startTime) : '';
  progressLive.endTime = d.endTime ? String(d.endTime) : '';
  progressLive.currentTick = d.currentTick ? String(d.currentTick) : '';
  progressLive.openPositions = Number(d.openPositions ?? 0) || 0;
  progressLive.capital = d.capital == null || d.capital === '' ? null : d.capital;
  progressLive.strategy = d.strategy ? String(d.strategy) : null;
  progressLive.strategyDescription = d.strategyDescription
    ? String(d.strategyDescription)
    : null;
  progressLive.strategyIndex = Number(d.strategyIndex ?? 0) || 0;
  progressLive.strategyCount = Number(d.strategyCount ?? 1) || 1;
  progressLive.requestedStrategies = Array.isArray(d.requestedStrategies)
    ? d.requestedStrategies
    : [];
  const hasTicks = progressLive.totalTicks > 0 || progressLive.processedTicks > 0;
  const hasStrat = Boolean(progressLive.strategy);
  progressHasSnapshot.value = hasTicks || hasStrat || Boolean(progressLive.finished);
}

async function fetchProgressSnapshot(): Promise<ProgressData | undefined> {
  try {
    let res: unknown;
    try {
      res = await get<ApiEnvelope<ProgressData> | ProgressData>({
        url: '/okx/okxLocalHistoryBacktestProgress',
      });
    } catch {
      res = await post<ApiEnvelope<ProgressData> | ProgressData>({
        url: '/okx/okxLocalHistoryBacktestProgress',
        data: {},
      });
    }
    const data = unwrapProgress(res);
    applyProgress(data);
    return data;
  } catch (e: any) {
    console.warn('fetch progress failed', e);
    return undefined;
  }
}

function stopProgressPolling() {
  if (progressPollTimer) {
    clearInterval(progressPollTimer);
    progressPollTimer = null;
  }
  if (progressClockTimer) {
    clearInterval(progressClockTimer);
    progressClockTimer = null;
  }
}

function startProgressPolling() {
  stopProgressPolling();
  progressPollTimer = setInterval(() => {
    void fetchProgressSnapshot();
  }, progressPollSec * 1000);
  progressClockTimer = setInterval(() => {
    progressNowTick.value = Date.now();
  }, 1000);
}

async function refreshProgressOnce() {
  progressLoading.value = true;
  try {
    await fetchProgressSnapshot();
  } finally {
    progressLoading.value = false;
  }
}

async function openProgressDialog() {
  progressVisible.value = true;
  progressLoading.value = true;
  try {
    await fetchProgressSnapshot();
  } finally {
    progressLoading.value = false;
  }
  startProgressPolling();
}

function onProgressDialogClosed() {
  stopProgressPolling();
}


function normalizeSleeve(raw: unknown): string | null {
  const s = String(raw ?? '').trim().toUpperCase();
  return s === 'NC' || s === 'Y15' ? s : null;
}

const sleeveMaps = new Map<string, Map<string, string>>();
const sleeveMapLoads = new Map<string, Promise<Map<string, string>>>();

function orderSleeveKey(o: { inst?: string; openTime?: string; closeTime?: string }): string {
  return `${o.inst || ''}|${o.openTime || ''}|${o.closeTime || ''}`;
}

async function loadSleeveMap(runId: string): Promise<Map<string, string>> {
  const hit = sleeveMaps.get(runId);
  if (hit) return hit;
  const pending = sleeveMapLoads.get(runId);
  if (pending) return pending;
  const job = (async () => {
    const map = new Map<string, string>();
    try {
      const res = await fetch(`/reports/atr-compare/orders/${encodeURIComponent(runId)}.json`);
      if (res.ok) {
        const arr = await res.json();
        if (Array.isArray(arr)) {
          for (const o of arr) {
            const s = normalizeSleeve(o?.sleeve ?? o?.exchangeAlgoId);
            if (!s) continue;
            map.set(orderSleeveKey(o), s);
            if (o?.i != null) map.set(`i:${o.i}`, s);
          }
        }
      }
    } catch {
      // 旧档或无订单文件时表格显示 —
    }
    sleeveMaps.set(runId, map);
    return map;
  })();
  sleeveMapLoads.set(runId, job);
  try {
    return await job;
  } finally {
    sleeveMapLoads.delete(runId);
  }
}

function applySleevesToList(runId: string, list: OrderRow[]): OrderRow[] {
  const map = sleeveMaps.get(runId);
  const prefix = `cmp-${runId}-`;
  return list.map((o) => {
    const existing = normalizeSleeve(o.sleeve);
    if (existing) return { ...o, sleeve: existing };
    if (!map || map.size === 0) return o;
    let s: string | undefined;
    if (o.id && o.id.startsWith(prefix)) {
      s = map.get(`i:${o.id.slice(prefix.length)}`);
    }
    if (!s) s = map.get(orderSleeveKey(o));
    return s ? { ...o, sleeve: s } : o;
  });
}

async function withSleeves(runId: string, list: OrderRow[]): Promise<OrderRow[]> {
  await loadSleeveMap(runId);
  return applySleevesToList(runId, list);
}

async function postFavorites(payload: Record<string, unknown>) {
  const res = await fetch('/reports/atr-compare/favorites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok?: boolean; keys?: string[]; onlyFavorites?: boolean; message?: string };
  if (data && data.ok === false) {
    throw new Error(String(data.message || '收藏更新失败'));
  }
  if (Array.isArray(data.keys)) favoriteKeys.value = data.keys;
  if (typeof data.onlyFavorites === 'boolean') onlyFavorites.value = data.onlyFavorites;
  return data;
}

async function toggleOnlyFavorites() {
  const next = !onlyFavorites.value;
  onlyFavorites.value = next;
  onlyFavoritesHydrated = true;
  runPage.value = 1;
  try {
    await postFavorites({ onlyFavorites: next });
    await loadCompare();
  } catch (e: any) {
    onlyFavorites.value = !next;
    ElMessage.error(`切换收藏筛选失败：${e?.message || e}`);
  }
}

async function toggleFavorite(row: RunRow) {
  if (!row?.runId || favBusy) return;
  const next = !row.favorited;
  favBusy = true;
  row.favorited = next;
  try {
    await postFavorites({ runId: row.runId, favorite: next });
    await loadCompare();
  } catch (e: any) {
    row.favorited = !next;
    ElMessage.error(`收藏失败：${e?.message || e}`);
  } finally {
    favBusy = false;
  }
}

async function loadCompare() {
  loading.value = true;
  void refreshLiveAppliedStrategy();
  const seq = ++compareReqSeq;
  const params = new URLSearchParams();
  params.set('page', String(Math.max(1, runPage.value || 1)));
  params.set('pageSize', String(runPageSize.value || 20));
  const q = labelQuery.value.trim();
  if (q) params.set('q', q);
  const lo = finalMin.value.trim();
  const hi = finalMax.value.trim();
  if (lo) params.set('finalMin', lo);
  if (hi) params.set('finalMax', hi);
  if (runSortProp.value) params.set('sortProp', runSortProp.value);
  if (runSortOrder.value) params.set('sortOrder', runSortOrder.value);
  if (onlyFavoritesHydrated) {
    params.set('favoritesOnly', onlyFavorites.value ? '1' : '0');
  }
  try {
    const res = await fetch(`/reports/atr-compare/runs?${params.toString()}`, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as ComparePayload & {
      total?: number;
      totalAll?: number;
      page?: number;
      runs?: RunRow[];
      favoriteKeys?: string[];
      onlyFavorites?: boolean;
    };
    if (seq !== compareReqSeq) return;
    meta.value = {
      title: data.title,
      window: data.window,
      universe: data.universe,
      note: data.note,
    };
    const nextRuns = Array.isArray(data.runs) ? data.runs : [];
    if (Array.isArray(data.favoriteKeys)) {
      favoriteKeys.value = data.favoriteKeys;
    }
    if (typeof data.onlyFavorites === 'boolean' && !onlyFavoritesHydrated) {
      onlyFavorites.value = data.onlyFavorites;
    }
    onlyFavoritesHydrated = true;
    const prev = currentRun.value;
    const prevFp = prev ? runCacheFp(prev) : null;
    runs.value = nextRuns;
    runTotal.value = Number(data.total ?? nextRuns.length) || 0;
    runTotalAll.value = Number(data.totalAll ?? data.total ?? nextRuns.length) || 0;
    if (Number(data.page) > 0 && Number(data.page) !== runPage.value) {
      runPage.value = Number(data.page);
    }
    if (prev?.runId) {
      const updated = nextRuns.find((r) => r.runId === prev.runId) || null;
      if (!updated) {
        // 当前页可能不含已打开的那一行，不因此关掉订单弹窗
      } else {
        currentRun.value = updated;
        if (runCacheFp(updated) !== prevFp) {
          evictCachesForRun(updated.runId);
          overviewOrders.value = [];
          orders.value = [];
          orderTotal.value = 0;
          if (dialogVisible.value) {
            void loadOverviewOrders();
            void reloadOrders(false, true);
          }
        }
      }
    }
  } catch (e: any) {
    if (seq !== compareReqSeq) return;
    ElMessage.error(`加载对照失败：${e?.message || e}`);
  } finally {
    if (seq === compareReqSeq) loading.value = false;
  }
}

async function openOrders(row: RunRow) {
  overviewReqSeq += 1;
  ordersReqSeq += 1;
  currentRun.value = row;
  dialogTab.value = 'overview';
  dialogVisible.value = true;
  instFilter.value = '';
  sideFilter.value = '';
  reasonFilter.value = '';
  overviewSymbol.value = '';
  overviewGrain.value = 'day';
  page.value = 1;
  sortProp.value = 'pnl';
  sortOrder.value = 'descending';
  const ovHit = lruGet(overviewCache, overviewCacheKey(row));
  overviewOrders.value = ovHit ? ovHit : [];
  const dHit = lruGet(detailCache, currentDetailKey(row));
  if (dHit) {
    orders.value = applySleevesToList(row.runId, dHit.list);
    orderTotal.value = dHit.total;
    void withSleeves(row.runId, dHit.list).then((list) => {
      if (currentRun.value?.runId !== row.runId) return;
      orders.value = list;
    });
  } else {
    orders.value = [];
    orderTotal.value = 0;
    void loadSleeveMap(row.runId);
  }
  if (ovHit) {
    void nextTick(() => {
      if (dialogVisible.value && dialogTab.value === 'overview' && currentRun.value?.runId === row.runId) {
        renderOverviewCharts();
      }
    });
  } else {
    void loadOverviewOrders();
  }
  if (!dHit) void reloadOrders(false);
}

async function reloadOrders(resetPage: boolean, force = false) {
  const row = currentRun.value;
  if (!row?.runId) return;
  if (resetPage) page.value = 1;
  const cacheKey = currentDetailKey(row);
  const seq = ++ordersReqSeq;
  if (!force) {
    const hit = lruGet(detailCache, cacheKey);
    if (hit) {
      if (seq !== ordersReqSeq || currentRun.value?.runId !== row.runId) return;
      orders.value = applySleevesToList(row.runId, hit.list);
      orderTotal.value = hit.total;
      ordersLoading.value = false;
      void withSleeves(row.runId, hit.list).then((list) => {
        if (seq !== ordersReqSeq || currentRun.value?.runId !== row.runId) return;
        orders.value = list;
      });
      return;
    }
  }
  ordersLoading.value = true;
  try {
    const params: Record<string, string | number> = {
      page: page.value,
      pageSize: pageSize.value,
      sortProp: sortProp.value || 'seq',
      sortOrder: sortOrder.value === 'ascending' ? 'asc' : 'desc',
    };
    if (sideFilter.value) params.side = sideFilter.value;
    if (instFilter.value) params.symbol = instFilter.value;
    // 平仓原因走既有 q（后端 like closeReason / inst / side）；选完整原因文案即可精确命中
    if (reasonFilter.value.trim()) params.q = reasonFilter.value.trim();
    const res = await get<ApiEnvelope<OrdersPayload>>({
      url: `/okx/backtest-runs/${encodeURIComponent(row.runId)}/orders`,
      params,
    });
    if (seq !== ordersReqSeq || currentRun.value?.runId !== row.runId) return;
    if (res?.result === false) {
      orders.value = [];
      orderTotal.value = 0;
      ElMessage.error(String(res?.msg || '加载订单失败'));
      return;
    }
    const data = res?.data || {};
    const list = Array.isArray(data.list) ? data.list : [];
    const total = Number(data.total || 0);
    const tagged = await withSleeves(row.runId, list);
    if (seq !== ordersReqSeq || currentRun.value?.runId !== row.runId) return;
    orders.value = tagged;
    orderTotal.value = total;
    lruSet(detailCache, cacheKey, { list: tagged, total }, VIEW_CACHE_MAX.detail);
  } catch (e: any) {
    if (seq !== ordersReqSeq || currentRun.value?.runId !== row.runId) return;
    orders.value = [];
    orderTotal.value = 0;
    ElMessage.error(`加载订单失败：${e?.message || e}`);
  } finally {
    if (seq === ordersReqSeq) ordersLoading.value = false;
  }
}

function onPageSizeChange() {
  page.value = 1;
  void reloadOrders(false);
}

function onSortChange(payload: { prop: string; order: 'ascending' | 'descending' | null }) {
  if (payload.prop === 'pnl' || payload.prop === 'holdDays' || payload.prop === 'closeTime' || payload.prop === 'openTime') {
    sortProp.value = payload.prop;
    sortOrder.value = payload.order;
  } else {
    sortProp.value = '';
    sortOrder.value = null;
  }
  page.value = 1;
  void reloadOrders(false);
}

function onDialogClosed() {
  orders.value = [];
  orderTotal.value = 0;
  overviewOrders.value = [];
  overviewSymbol.value = '';
  overviewGrain.value = 'day';
  currentRun.value = null;
  dialogTab.value = 'overview';
  chartVisible.value = false;
  disposeOverviewCharts();
}

function onDialogOpened() {
  if (dialogTab.value === 'overview') {
    void nextTick(() => renderOverviewCharts());
  }
}

function onDialogTabChange(name: string | number) {
  if (name === 'overview') {
    void nextTick(() => renderOverviewCharts());
  } else if (name === 'detail' && (!orders.value.length || orderTotal.value === 0)) {
    void reloadOrders(false);
  }
}

function disposeOverviewCharts() {
  ovEquityChart?.dispose();
  ovTrendChart?.dispose();
  ovDailyCountChart?.dispose();
  ovEquityChart = null;
  ovTrendChart = null;
  ovDailyCountChart = null;
}

function ensureOverviewCharts() {
  if (ovEquityRef.value && !ovEquityChart) ovEquityChart = echarts.init(ovEquityRef.value);
  if (ovTrendRef.value && !ovTrendChart) ovTrendChart = echarts.init(ovTrendRef.value);
  if (ovDailyCountRef.value && !ovDailyCountChart) ovDailyCountChart = echarts.init(ovDailyCountRef.value);
}

function emptyGraphic(hasData: boolean) {
  return hasData
    ? undefined
    : {
        type: 'text',
        left: 'center',
        top: 'middle',
        style: { text: '暂无数据', fill: '#94a3b8', fontSize: 13 },
      };
}

function ovBucketKey(closeTime: string): string | null {
  const d = String(closeTime).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  return overviewGrain.value === 'month' ? d.slice(0, 7) : d;
}

function buildOvDailyPnl() {
  const map = new Map<string, number>();
  for (const r of filteredOverviewOrders.value) {
    const ct = r.closeTime;
    if (!ct) continue;
    const key = ovBucketKey(String(ct));
    if (!key) continue;
    map.set(key, (map.get(key) ?? 0) + (Number(r.pnl) || 0));
  }
  const dates = Array.from(map.keys()).sort();
  return { dates, values: dates.map((d) => map.get(d) ?? 0) };
}

function buildOvDailyCount() {
  const winByDay = new Map<string, number>();
  const lossByDay = new Map<string, number>();
  const flatByDay = new Map<string, number>();
  for (const r of filteredOverviewOrders.value) {
    const ct = r.closeTime;
    if (!ct) continue;
    const key = ovBucketKey(String(ct));
    if (!key) continue;
    const pnl = Number(r.pnl) || 0;
    if (pnl > 0) winByDay.set(key, (winByDay.get(key) ?? 0) + 1);
    else if (pnl < 0) lossByDay.set(key, (lossByDay.get(key) ?? 0) + 1);
    else flatByDay.set(key, (flatByDay.get(key) ?? 0) + 1);
  }
  const dateSet = new Set<string>([...winByDay.keys(), ...lossByDay.keys(), ...flatByDay.keys()]);
  const dates = Array.from(dateSet).sort();
  return {
    dates,
    wins: dates.map((d) => winByDay.get(d) ?? 0),
    losses: dates.map((d) => lossByDay.get(d) ?? 0),
    flats: dates.map((d) => flatByDay.get(d) ?? 0),
  };
}

/** 单笔净盈亏：价差盈亏（pnl，已含滑点）减去开仓费、平仓费、资金费；不扣开/平仓滑点。 */
function orderNetPnl(r: OrderRow): number {
  const pnl = Number(r.pnl) || 0;
  const openFee = Number(r.openFee) || 0;
  const closeFee = Number(r.closeFee) || 0;
  const fundingFee = Number(r.fundingFee) || 0;
  return pnl - openFee - closeFee - fundingFee;
}

function windowEndBucketKey(): string | null {
  const w = String(meta.value.window || '');
  const m = w.match(/(\d{4}-\d{2}-\d{2})\s*$/);
  if (!m) return null;
  const d = m[1];
  return overviewGrain.value === 'month' ? d.slice(0, 7) : d;
}

/** 资产总额曲线：按平仓时间累计净权益（起资 + 价差盈亏 − 开仓费 − 平仓费 − 资金费）。滑点已打在成交价里，不再扣。全部=组合；单币=该币口径。全部口径若官方终资仍高于已平仓净权益（未平仓 MTM），在窗口末日补上该差额。 */
function buildOvEquityCurve() {
  const init = Number(currentRun.value?.initialCapital) || 100;
  const sorted = [...filteredOverviewOrders.value].sort((a, b) =>
    String(a.closeTime || '').localeCompare(String(b.closeTime || '')),
  );
  const bucketLast = new Map<string, number>();
  let equity = init;
  for (const r of sorted) {
    const ct = r.closeTime;
    if (!ct) continue;
    const key = ovBucketKey(String(ct));
    if (!key) continue;
    equity += orderNetPnl(r);
    bucketLast.set(key, equity);
  }
  const dates = Array.from(bucketLast.keys()).sort();
  const values = dates.map((d) => bucketLast.get(d) ?? init);
  // 全部代币：已平仓净权益与官方终资的差额视为窗口末未平仓 MTM
  if (!overviewSymbol.value && currentRun.value && values.length) {
    const official = Number(currentRun.value.finalCapital);
    if (Number.isFinite(official) && Math.abs(official - values[values.length - 1]) > 0.005) {
      const endKey = windowEndBucketKey();
      const lastDate = dates[dates.length - 1];
      if (endKey && endKey > lastDate) {
        dates.push(endKey);
        values.push(official);
      } else {
        values[values.length - 1] = official;
      }
    }
  }
  return { dates, values, init };
}

function renderOverviewCharts() {
  ensureOverviewCharts();
  if (!ovEquityChart || !ovTrendChart || !ovDailyCountChart) return;

  // 仅 inside 缩放：保留滚轮/拖拽缩放，不渲染 slider 横向滚动条
  const insideZoom = [
    {
      type: 'inside',
      zoomOnMouseWheel: true,
      moveOnMouseMove: true,
      moveOnMouseWheel: false,
      preventDefaultMouseMove: true,
    },
  ];

  const equity = buildOvEquityCurve();
  ovEquityChart.setOption({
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
      // 少画横线：默认 split 偏密；固定约 3 段（约 4 条线含边界）
      splitNumber: 3,
      axisLabel: { formatter: (v: number) => Number(v).toFixed(0) },
      splitLine: {
        show: true,
        lineStyle: { color: 'rgba(200, 150, 110, 0.12)', width: 1 },
      },
    },
    series: [{
      name: '资产总额',
      type: 'line',
      smooth: true,
      showSymbol: false,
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
    }],
    graphic: emptyGraphic(equity.dates.length > 0),
  }, true);



  const trend = buildOvDailyPnl();
  ovTrendChart.setOption({
    tooltip: {
      trigger: 'axis',
      valueFormatter: (v: unknown) => {
        const n = Number(v);
        return Number.isFinite(n) ? n.toFixed(2) : String(v ?? '');
      },
    },
    grid: { left: 52, right: 16, top: 24, bottom: 28 },
    dataZoom: insideZoom,
    xAxis: { type: 'category', data: trend.dates },
    yAxis: {
      type: 'value',
      scale: true,
      axisLabel: { formatter: (v: number) => Number(v).toFixed(2) },
    },
    series: [{ type: 'line', smooth: true, showSymbol: false, data: trend.values, areaStyle: { opacity: 0.18 } }],
    graphic: emptyGraphic(trend.dates.length > 0),
  }, true);

  const daily = buildOvDailyCount();
  ovDailyCountChart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { top: 0 },
    grid: { left: 48, right: 16, top: 36, bottom: 28 },
    dataZoom: insideZoom,
    xAxis: { type: 'category', data: daily.dates },
    yAxis: { type: 'value', minInterval: 1 },
    series: [
      { name: '盈利', type: 'bar', stack: 't', data: daily.wins, itemStyle: { color: '#3FBFAB' } },
      { name: '亏损', type: 'bar', stack: 't', data: daily.losses, itemStyle: { color: '#F07D58' } },
      { name: '持平', type: 'bar', stack: 't', data: daily.flats, itemStyle: { color: '#94a3b8' } },
    ],
    graphic: emptyGraphic(daily.dates.length > 0),
  }, true);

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
  // 布局结算后再刷一次，避免 flex/grid 首次高度为 0
  window.setTimeout(resizeAll, 50);
  window.setTimeout(resizeAll, 200);
}

async function loadOverviewOrders(force = false) {
  const row = currentRun.value;
  if (!row?.runId) return;
  const cacheKey = overviewCacheKey(row);
  const seq = ++overviewReqSeq;
  if (!force) {
    const hit = lruGet(overviewCache, cacheKey);
    if (hit) {
      if (seq !== overviewReqSeq || currentRun.value?.runId !== row.runId) return;
      overviewOrders.value = hit;
      overviewLoading.value = false;
      await nextTick();
      if (
        seq === overviewReqSeq
        && dialogVisible.value
        && dialogTab.value === 'overview'
        && currentRun.value?.runId === row.runId
      ) {
        renderOverviewCharts();
      }
      return;
    }
  }
  overviewLoading.value = true;
  try {
    const all: OrderRow[] = [];
    let pageNo = 1;
    const ps = 500;
    let total = Infinity;
    while (all.length < total && pageNo <= 40) {
      if (seq !== overviewReqSeq || currentRun.value?.runId !== row.runId) return;
      const res = await get<ApiEnvelope<OrdersPayload>>({
        url: `/okx/backtest-runs/${encodeURIComponent(row.runId)}/orders`,
        params: { page: pageNo, pageSize: ps, sortProp: 'closeTime', sortOrder: 'asc' },
      });
      if (seq !== overviewReqSeq || currentRun.value?.runId !== row.runId) return;
      if (res?.result === false) {
        ElMessage.error(String(res?.msg || '加载总览失败'));
        break;
      }
      const data = res?.data || {};
      const list = Array.isArray(data.list) ? data.list : [];
      total = Number(data.total || 0);
      all.push(...list);
      if (!list.length || list.length < ps) break;
      pageNo += 1;
    }
    if (seq !== overviewReqSeq || currentRun.value?.runId !== row.runId) return;
    overviewOrders.value = all;
    lruSet(overviewCache, cacheKey, all, VIEW_CACHE_MAX.overview);
    await nextTick();
    if (
      seq === overviewReqSeq
      && dialogVisible.value
      && dialogTab.value === 'overview'
      && currentRun.value?.runId === row.runId
    ) {
      renderOverviewCharts();
    }
  } catch (e: any) {
    if (seq !== overviewReqSeq || currentRun.value?.runId !== row.runId) return;
    ElMessage.error(`加载总览失败：${e?.message || e}`);
  } finally {
    if (seq === overviewReqSeq) overviewLoading.value = false;
  }
}

async function openOrderChart(row: OrderRow) {
  if (!row?.id) {
    ElMessage.warning('订单缺少 id，无法加载 K 线（请刷新后端后再试）');
    return;
  }
  chartOrder.value = row;
  chartOrderId.value = String(row.id);
  chartBarType.value = '4h';
  chartVisible.value = true;
  await fetchChartDetail();
}

async function fetchChartDetail(force = false) {
  const id = chartOrderId.value;
  const run = currentRun.value;
  const bar = chartBarType.value;
  if (!id || !run?.runId) return;
  const cacheKey = chartCacheKey(run, String(id), bar);
  const seq = ++chartReqSeq;
  if (!force) {
    const hit = lruGet(chartCache, cacheKey);
    if (hit) {
      if (seq !== chartReqSeq || chartOrderId.value !== id || chartBarType.value !== bar) return;
      chartDetail.value = hit;
      chartLoading.value = false;
      return;
    }
  }
  chartLoading.value = true;
  chartDetail.value = null;
  try {
    const res = await post<ApiEnvelope<OrderDetail>>({
      url: '/okx/okxPaperOrderDetail',
      data: { id, barType: bar },
    });
    if (seq !== chartReqSeq || chartOrderId.value !== id || chartBarType.value !== bar) return;
    if (res?.result === false) {
      ElMessage.error(String(res?.msg || '加载 K 线失败'));
      chartDetail.value = null;
      return;
    }
    const data = res?.data || null;
    if (!data || !Array.isArray(data.klineData) || data.klineData.length === 0) {
      ElMessage.warning('该订单窗口暂无 K 线');
      chartDetail.value = data;
      return;
    }
    const o = chartOrder.value;
    if (o) {
      data.openTime = o.openTime || data.openTime;
      data.closeTime = o.closeTime || data.closeTime;
      data.openPrice = o.openPx ?? data.openPrice;
      data.closePrice = o.closePx ?? data.closePrice;
      data.instId = o.inst || data.instId;
      data.side = o.side || data.side;
    }
    if (seq !== chartReqSeq || chartOrderId.value !== id || chartBarType.value !== bar) return;
    chartDetail.value = data;
    lruSet(chartCache, cacheKey, data, VIEW_CACHE_MAX.chart);
  } catch (e: any) {
    if (seq !== chartReqSeq || chartOrderId.value !== id || chartBarType.value !== bar) return;
    chartDetail.value = null;
    ElMessage.error(`加载 K 线失败：${e?.message || e}`);
  } finally {
    if (seq === chartReqSeq) chartLoading.value = false;
  }
}

function onChartClosed() {
  chartDetail.value = null;
  chartOrder.value = null;
  chartOrderId.value = null;
}

watch(chartBarType, () => {
  if (chartVisible.value && chartOrderId.value) {
    void fetchChartDetail();
  }
});

onMounted(() => {
  loadCompare();
  void nextTick(() => {
    syncLiveAppliedFrame();
    const root = atrTableRef.value?.$el;
    if (root && typeof ResizeObserver !== 'undefined') {
      atrLiveFrameRo = new ResizeObserver(() => syncLiveAppliedFrame());
      atrLiveFrameRo.observe(root);
      const bodyWrap = root.querySelector('.el-table__body-wrapper');
      if (bodyWrap) atrLiveFrameRo.observe(bodyWrap);
    }
  });
});

watch(runs, () => {
  void nextTick(() => syncLiveAppliedFrame());
});

onBeforeUnmount(() => {
  atrLiveFrameRo?.disconnect();
  atrLiveFrameRo = null;
  stopProgressPolling();
  disposeOverviewCharts();
});
</script>

<style lang="less" scoped>
.atr-compare-root {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 0;
  box-sizing: border-box;
  overflow: auto;
  color: var(--lp-ink, #3A2C24);
}

.atr-head-card,
.atr-body-shell {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.atr-body-shell .atr-table {
  flex: 1;
  min-height: 0;
}
.atr-compare-pager {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
  padding: 8px 4px 2px;
}
.atr-body-card {
  border-radius: 10px;
}

.atr-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 0;
}

/* Header shell now only wraps title + window/universe; drop leftover
   bottom gap that used to sit under the hidden legend. */
.atr-compare-root > .lp-glass-shell:not(.lp-glass-shell--lower) {
  padding: 14px 22px 12px;
}

.atr-head-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.atr-head-actions :deep(.el-input__wrapper) {
  min-height: 36px;
  height: 36px;
  box-sizing: border-box;
}

.atr-head-actions :deep(.el-tag) {
  height: 36px;
  line-height: 34px;
  box-sizing: border-box;
}

.atr-head-actions .lp-pill-btn {
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: 0 18px;
}

.atr-label-query {
  width: 240px;
}

.atr-equity-filter {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
}

.atr-equity-label {
  font-size: 13px;
  color: var(--lp-muted, var(--el-text-color-secondary));
  white-space: nowrap;
}

.atr-equity-input {
  width: 100px;
}

.atr-equity-sep {
  color: var(--lp-muted, var(--el-text-color-secondary));
  font-size: 13px;
}

.atr-head-actions .atr-fav-filter-btn.is-on {
  background: #f3d7a0;
  border-color: #e0b34a;
  color: #5a3d12;
  font-weight: 650;
}

.atr-fav-btn {
  appearance: none;
  -webkit-appearance: none;
  margin: 0;
  padding: 0;
  width: 32px;
  height: 32px;
  border: none;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: #b08960;
  box-shadow: none;
}

.atr-fav-btn svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linejoin: round;
  pointer-events: none;
}

.atr-fav-btn.is-on {
  color: #d4920f;
}

.atr-fav-btn.is-on svg {
  fill: #ffc94a;
  stroke: #d4920f;
}

/* 星标不要悬停变色，已收藏/未收藏只靠实心与空心区分 */
.atr-fav-btn:hover,
.atr-fav-btn:focus,
.atr-fav-btn:focus-visible,
.atr-fav-btn.is-on:hover,
.atr-fav-btn.is-on:focus,
.atr-fav-btn.is-on:focus-visible {
  background: transparent !important;
  box-shadow: none !important;
  filter: none !important;
  outline: none;
}

.atr-table :deep(td.atr-fav-col .cell) {
  padding-left: 4px;
  padding-right: 4px;
}

.atr-title {
  font-size: 18px;
  font-weight: 650;
  color: var(--el-text-color-primary);
}

.atr-sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}

.atr-body-card {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;

  :deep(.el-card__body) {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding-top: 12px;
    overflow: hidden;
  }
}

.atr-table {
  width: 100%;
  height: 100%;
}
.atr-label-link {
  cursor: pointer;
  font-size: inherit;
  font-weight: inherit;
  height: auto;
  line-height: inherit;
  padding: 2px 8px;
}
.atr-table :deep(.atr-label-link.el-tag) {
  font-size: inherit;
  height: auto;
  line-height: 1.4;
  padding: 2px 8px;
}

.atr-orders-table {
  cursor: pointer;
}

.rise {
  color: #2EAE96;
  font-weight: 600;
}
.fall {
  color: #EE7C68;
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
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 0;
  flex-shrink: 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.atr-overview-meta :deep(.el-select__wrapper) {
  min-height: 36px;
  height: 36px;
  box-sizing: border-box;
}

.atr-overview-meta :deep(.el-radio-button__inner) {
  height: 36px;
  min-height: 36px;
  padding: 0 16px;
  display: inline-flex;
  align-items: center;
  box-sizing: border-box;
  line-height: 1;
}

.atr-overview-meta :deep(.el-tag) {
  height: 36px;
  line-height: 34px;
  box-sizing: border-box;
}

.atr-ov-symbol {
  width: 240px;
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


.atr-help-dialog :deep(.el-dialog__header) {
  margin-right: 0;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.atr-help-dialog :deep(.el-dialog__body) {
  padding-top: 14px;
  max-height: 72vh;
  overflow: auto;
}
.atr-help-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding-right: 28px;
}
.atr-help-head-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.atr-help-head-tag {
  max-width: 100%;
  height: auto;
  white-space: normal;
  line-height: 1.35;
  padding: 4px 8px;
}
.atr-help-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.atr-help-sec {
  background: rgba(255, 255, 255, 0.4);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  padding: 12px 14px 10px;
}
.atr-help-sec-h {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 8px;
}
.atr-help-sec-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #909399;
  flex-shrink: 0;
}
.atr-help-sec-dot.dot-signal { background: #E8A15C; }
.atr-help-sec-dot.dot-entry { background: #3FBFAB; }
.atr-help-sec-dot.dot-stops { background: #F07D58; }
.atr-help-sec-dot.dot-sizing { background: #e6a23c; }
.atr-help-sec-dot.dot-extra { background: #8b5cf6; }
.atr-help-list {
  margin: 0;
  padding: 0 0 0 2px;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.atr-help-list li {
  position: relative;
  padding-left: 14px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
}
.atr-help-list li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.65em;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--el-border-color);
}
.atr-help-code {
  display: inline-block;
  margin: 0 0 2px;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  color: #b45309;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.01em;
}
.atr-help-muted {
  color: var(--el-text-color-secondary);
  font-size: 12.5px;
}
.atr-help-foot {
  margin-top: 2px;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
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

.atr-progress-btn {
  position: relative;
}
.atr-prog-btn-pct {
  margin-left: 6px;
  font-weight: 650;
}
.atr-prog-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  border-radius: 50%;
  background: #ef4444;
  box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.55);
  animation: atr-prog-pulse 1.4s ease-out infinite;
}
@keyframes atr-prog-pulse {
  0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.55); }
  70% { box-shadow: 0 0 0 8px rgba(239, 68, 68, 0); }
  100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
}
.atr-prog-btn-tag {
  margin-left: 6px;
  vertical-align: middle;
}
.atr-prog-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.atr-prog-head-title {
  font-size: 16px;
  font-weight: 650;
}
.atr-prog-head-hint {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.atr-prog-body {
  min-height: 120px;
}
.atr-prog-idle {
  padding: 28px 12px;
  text-align: center;
}
.atr-prog-idle--soft {
  padding: 12px;
  margin-top: 8px;
  border-radius: 8px;
  background: var(--el-fill-color-light);
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.atr-prog-idle-title {
  font-size: 16px;
  font-weight: 650;
  color: var(--el-text-color-primary);
}
.atr-prog-idle-sub {
  margin-top: 8px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}
.atr-prog-meta {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 14px;
}
.atr-prog-row {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: 8px;
  align-items: start;
  font-size: 13px;
}
.atr-prog-k {
  color: var(--el-text-color-secondary);
}
.atr-prog-v {
  color: var(--el-text-color-primary);
  word-break: break-word;
}
.atr-prog-code {
  font-size: 12px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--el-fill-color);
  word-break: break-all;
}
.atr-prog-bar-wrap {
  margin: 4px 0 8px;
}
.atr-prog-percent {
  margin: 8px 0 0;
  font-size: 20px;
  font-weight: 700;
  text-align: center;
}
.atr-prog-detail {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: center;
  line-height: 1.5;
}
.atr-prog-queue {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.atr-prog-queue-title {
  font-size: 13px;
  font-weight: 650;
  margin-bottom: 8px;
}
.atr-prog-queue-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 220px;
  overflow: auto;
}
.atr-prog-queue-list li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.4);
  border: 1px solid var(--el-border-color-lighter);
  font-size: 12px;
}
.atr-prog-queue-list li.is-current {
  border-color: var(--el-color-warning);
  background: var(--el-color-warning-light-9);
}
.atr-prog-queue-list li.is-done {
  opacity: 0.72;
}
.atr-prog-qi {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--el-fill-color);
  font-weight: 650;
  flex-shrink: 0;
}
.atr-prog-qlabel {
  flex: 1;
  min-width: 0;
  word-break: break-all;
}


/* 禁用「应用」：只灰字、不要底色。可点的保持绿色链接。 */
.atr-table :deep(.el-button.atr-apply-btn.is-disabled),
.atr-table :deep(.el-button.atr-apply-btn.is-disabled:hover),
.atr-table :deep(.el-button.atr-apply-btn.is-disabled:focus),
.atr-table :deep(.el-button.atr-apply-btn.is-link.is-disabled),
.atr-table :deep(.el-button.atr-apply-btn.is-link.is-success.is-disabled),
.atr-table :deep(.el-button.atr-apply-btn.is-success.is-link.is-disabled) {
  --el-button-text-color: #8a8f99;
  --el-button-disabled-text-color: #8a8f99;
  --el-button-bg-color: transparent;
  --el-button-disabled-bg-color: transparent;
  --el-button-hover-text-color: #8a8f99;
  --el-button-hover-link-text-color: #8a8f99;
  --el-button-hover-bg-color: transparent;
  color: #8a8f99 !important;
  -webkit-text-fill-color: #8a8f99 !important;
  background-color: transparent !important;
  background-image: none !important;
  border-color: transparent !important;
  box-shadow: none !important;
  opacity: 1 !important;
  cursor: not-allowed;
}

/* 对照表固定操作列：与实盘/本地订单表相同的不透明实色，避免玻璃透明底把后面的字透出来。
   颜色从实盘页 .okx-account-table-wrap 操作列取样。
   与数据列一样保留隔行底色（普通 #f2d0aa、隔行 #f8e6d2，表头 #fef6ea）。
   注意：.atr-table 与 .el-table--striped 在同一个 el-table 上，隔行规则必须写
   tr.el-table__row--striped，不能写成 .atr-table .el-table--striped 后代（会匹配不到）。
   鼠标落在按钮列上，或行悬停 / 当前行把这一列带起来时，不要额外变色、发光或换底，
   只保持该行原来的隔行底色。其它数据列的行悬停保留。实盘金框（::after）不改。 */
.atr-table :deep(.el-table__fixed-right),
.atr-table :deep(.el-table__fixed-right-patch) {
  background: #f2d0aa !important;
  background-color: #f2d0aa !important;
  background-image: none !important;
}

.atr-table :deep(th.el-table-fixed-column--right),
.atr-table :deep(th.el-table-fixed-column--right.el-table__cell),
.atr-table :deep(.el-table__fixed-right th),
.atr-table :deep(.el-table__fixed-right th.el-table__cell),
.atr-table :deep(.el-table__fixed-right th:hover),
.atr-table :deep(.el-table__fixed-right th.el-table__cell:hover),
.atr-table :deep(th.el-table-fixed-column--right:hover) {
  background: #fef6ea !important;
  background-color: #fef6ea !important;
  background-image: none !important;
  box-shadow: none !important;
  filter: none !important;
}

.atr-table :deep(td.el-table-fixed-column--right),
.atr-table :deep(td.el-table-fixed-column--right.el-table__cell),
.atr-table :deep(.el-table__fixed-right td),
.atr-table :deep(.el-table__fixed-right td.el-table__cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr > td),
.atr-table :deep(.el-table__body tr > td.el-table-fixed-column--right),
.atr-table :deep(.el-table__body tr:hover > td.el-table-fixed-column--right),
.atr-table :deep(.el-table__body tr:hover > td.el-table-fixed-column--right.el-table__cell),
.atr-table :deep(.el-table__body tr.hover-row > td.el-table-fixed-column--right),
.atr-table :deep(.el-table__body tr.hover-row > td.el-table-fixed-column--right.el-table__cell),
.atr-table :deep(.el-table__body tr.current-row > td.el-table-fixed-column--right),
.atr-table :deep(.el-table__body tr.current-row > td.el-table-fixed-column--right.el-table__cell),
.atr-table :deep(.el-table__body tr > td.el-table-fixed-column--right.hover-cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr:hover > td),
.atr-table :deep(.el-table__fixed-right .el-table__body tr:hover > td.el-table__cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.hover-row > td),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.hover-row > td.el-table__cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.current-row > td),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.current-row > td.el-table__cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr > td:hover),
.atr-table :deep(.el-table__fixed-right .el-table__body tr > td.hover-cell),
.atr-table :deep(.el-table__body td.el-table-fixed-column--right:hover) {
  background: #f2d0aa !important;
  background-color: #f2d0aa !important;
  background-image: none !important;
  box-shadow: none !important;
  filter: none !important;
  outline: none !important;
}

/* 隔行：用行 class，兼容 .atr-table 与 .el-table--striped 同元素。含 hover/current，底色不变。 */
.atr-table :deep(.el-table__body tr.el-table__row--striped > td.el-table-fixed-column--right),
.atr-table :deep(.el-table__body tr.el-table__row--striped > td.el-table-fixed-column--right.el-table__cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.el-table__row--striped > td),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.el-table__row--striped > td.el-table__cell),
.atr-table :deep(.el-table__body tr.el-table__row--striped:hover > td.el-table-fixed-column--right),
.atr-table :deep(.el-table__body tr.el-table__row--striped:hover > td.el-table-fixed-column--right.el-table__cell),
.atr-table :deep(.el-table__body tr.el-table__row--striped.hover-row > td.el-table-fixed-column--right),
.atr-table :deep(.el-table__body tr.el-table__row--striped.hover-row > td.el-table-fixed-column--right.el-table__cell),
.atr-table :deep(.el-table__body tr.el-table__row--striped.current-row > td.el-table-fixed-column--right),
.atr-table :deep(.el-table__body tr.el-table__row--striped.current-row > td.el-table-fixed-column--right.el-table__cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.el-table__row--striped:hover > td),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.el-table__row--striped:hover > td.el-table__cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.el-table__row--striped.hover-row > td),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.el-table__row--striped.hover-row > td.el-table__cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.el-table__row--striped.current-row > td),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.el-table__row--striped.current-row > td.el-table__cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.el-table__row--striped > td:hover),
.atr-table :deep(.el-table__body tr.el-table__row--striped > td.el-table-fixed-column--right:hover),
.atr-table :deep(.el-table__body tr.el-table__row--striped > td.el-table-fixed-column--right.hover-cell) {
  background: #f8e6d2 !important;
  background-color: #f8e6d2 !important;
  background-image: none !important;
  box-shadow: none !important;
  filter: none !important;
  outline: none !important;
}

/* 按钮列里的链接按钮：悬停/聚焦不要底色、边框或发光；文字色保留。不要盖住行的隔行底色。 */
.atr-table :deep(.el-table__fixed-right .el-button:not(.is-disabled):hover),
.atr-table :deep(.el-table__fixed-right .el-button:not(.is-disabled):focus),
.atr-table :deep(td.el-table-fixed-column--right .el-button:not(.is-disabled):hover),
.atr-table :deep(td.el-table-fixed-column--right .el-button:not(.is-disabled):focus) {
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
  border-color: transparent !important;
  box-shadow: none !important;
  filter: none !important;
}

/* 实盘正在应用：整行一条亮金矩形边框 + 外发光，不在单元格上描边。 */
@keyframes atr-live-applied-breathe {
  0%, 100% {
    box-shadow:
      0 0 6px 1px rgba(255, 211, 74, 0.90),
      0 0 16px 4px rgba(255, 211, 74, 0.60),
      0 0 28px 8px rgba(255, 229, 107, 0.40);
  }
  50% {
    box-shadow:
      0 0 8px 2px rgba(255, 224, 90, 0.95),
      0 0 22px 6px rgba(255, 211, 74, 0.75),
      0 0 36px 12px rgba(255, 229, 107, 0.50);
  }
}

.atr-table :deep(.el-table__body tr.is-live-applied > td.el-table__cell),
.atr-table :deep(.el-table__fixed-right .el-table__body tr.is-live-applied > td.el-table__cell) {
  box-shadow: none !important;
  animation: none !important;
}

.atr-table :deep(.el-table__body-wrapper tbody tr.is-live-applied),
.atr-table :deep(.el-table__fixed-right tbody tr.is-live-applied) {
  position: relative;
  z-index: 8;
}

/* 主表：从首格拉出覆盖到固定列左侧的整行矩形（中间格子不再各自描边） */
.atr-table :deep(.el-table__body-wrapper tbody tr.is-live-applied > td.el-table__cell:first-child) {
  position: relative;
  z-index: 8;
  overflow: visible;
}

.atr-table :deep(.el-table__body-wrapper tbody tr.is-live-applied > td.el-table__cell:first-child::after) {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  width: var(--atr-live-frame-width, 100%);
  box-sizing: border-box;
  pointer-events: none;
  z-index: 12;
  border: 3px solid #ffd34a;
  border-right: none;
  box-shadow:
    0 0 6px 1px rgba(255, 211, 74, 0.90),
    0 0 16px 4px rgba(255, 211, 74, 0.60),
    0 0 28px 8px rgba(255, 229, 107, 0.40);
  animation: atr-live-applied-breathe 2.4s ease-in-out infinite;
}

/* 固定操作列：同一条框的右半段，不画左边框，也不给按钮格单独描边 */
.atr-table :deep(.el-table__fixed-right tbody tr.is-live-applied > td.el-table__cell) {
  position: relative;
  z-index: 9;
  overflow: visible;
}

.atr-table :deep(.el-table__fixed-right tbody tr.is-live-applied > td.el-table__cell::after) {
  content: "";
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  pointer-events: none;
  z-index: 12;
  border: 3px solid #ffd34a;
  border-left: none;
  box-shadow:
    0 0 6px 1px rgba(255, 211, 74, 0.90),
    0 0 16px 4px rgba(255, 211, 74, 0.60),
    0 0 28px 8px rgba(255, 229, 107, 0.40);
  animation: atr-live-applied-breathe 2.4s ease-in-out infinite;
}

.atr-table :deep(.el-table__fixed-right),
.atr-table :deep(.el-table__fixed-right-patch) {
  overflow: visible !important;
}

html.dark .atr-table :deep(.el-table__body-wrapper tbody tr.is-live-applied > td.el-table__cell:first-child::after),
html.dark .atr-table :deep(.el-table__fixed-right tbody tr.is-live-applied > td.el-table__cell::after),
.dark .atr-compare-root .atr-table :deep(.el-table__body-wrapper tbody tr.is-live-applied > td.el-table__cell:first-child::after),
.dark .atr-compare-root .atr-table :deep(.el-table__fixed-right tbody tr.is-live-applied > td.el-table__cell::after) {
  border-color: #ffe56b;
}

@media (prefers-reduced-motion: reduce) {
  .atr-table :deep(.el-table__body-wrapper tbody tr.is-live-applied > td.el-table__cell:first-child::after),
  .atr-table :deep(.el-table__fixed-right tbody tr.is-live-applied > td.el-table__cell::after) {
    animation: none;
  }
}

</style>
