<template>
  <el-dialog
    :model-value="modelValue"
    width="1180px"
    top="4vh"
    append-to-body
    destroy-on-close
    :class="['atr-orders-dialog', 'lp-scan-dialog', 'lp-glass-dialog']"
    @update:model-value="emit('update:modelValue', $event)"
    @opened="emit('opened')"
    @closed="emit('closed')"
  >
    <template #header>
      <div class="lp-scan-dialog__title">
        <div class="lp-scan-dialog__title-main">
          <span>扫描信息</span>
          <span v-if="data?.generatedAt" class="lp-scan-dialog__gen">
            {{ data.generatedAt }}（Asia/Shanghai）
          </span>
        </div>
        <div class="lp-scan-dialog__header-actions">
          <el-radio-group v-model="scanViewMode" size="small" class="lp-scan-view-toggle">
            <el-radio-button label="anim">动画</el-radio-button>
            <el-radio-button label="classic">经典</el-radio-button>
          </el-radio-group>
          <el-button size="small" :loading="loading" @click="emit('refresh')">刷新</el-button>
        </div>
      </div>
    </template>

    <div v-loading="loading" class="lp-scan">
      <div v-if="error" class="lp-scan-banner lp-scan-banner--error">{{ error }}</div>
      <template v-else-if="data">
        <ScanLiquidCardsStage
          v-if="scanViewMode === 'anim' && animReady !== false"
          :active="modelValue && scanViewMode === 'anim'"
          :universe="universeList"
          :closes="closes"
          :pending="pending"
          :opens="opens"
          :actions="rawScanActions"
          :first-touch-cancels="(data && data.firstTouchCancels) || []"
          :klines="klines"
          :round-key="animRoundKey"
          :scan-display="scanDisplay"
          @open-curve="onLiquidOpenCurve"
        />

        <template v-if="scanViewMode === 'classic'">
        <p v-if="data.note" class="lp-scan-note">{{ data.note }}</p>

        <div class="lp-scan-status">
          <div class="lp-scan-stat">
            <span class="lp-scan-stat__label">循环</span>
            <span class="lp-scan-stat__value">
              <el-tag size="small" :type="loopTagType" effect="plain">{{ loopLabel }}</el-tag>
            </span>
          </div>
          <div class="lp-scan-stat">
            <span class="lp-scan-stat__label">最近一轮</span>
            <span class="lp-scan-stat__value">
              {{ header.lastLoopStartAt || header.lastLoopAt || '—' }}
              <em v-if="header.lastLoopAgeSec != null">{{ scanAge(header.lastLoopAgeSec) }}</em>
            </span>
          </div>
          <div class="lp-scan-stat">
            <span class="lp-scan-stat__label">间隔</span>
            <span class="lp-scan-stat__value">
              {{ header.loopIntervalSec ? `约 ${header.loopIntervalSec} 秒` : '—' }}
            </span>
          </div>
          <div class="lp-scan-stat">
            <span class="lp-scan-stat__label">策略</span>
            <span class="lp-scan-stat__value lp-scan-stat__value--ellipsis" :title="header.strategyId || ''">
              {{ strategyLabel }}
            </span>
          </div>
          <div class="lp-scan-stat">
            <span class="lp-scan-stat__label">现金 / 权益</span>
            <span class="lp-scan-stat__value lp-scan-stat__value--num">
              {{ formatMoney(header.cash) }} / {{ formatMoney(header.equity) }}
            </span>
          </div>
          <div class="lp-scan-stat">
            <span class="lp-scan-stat__label">持仓 / 挂单</span>
            <span class="lp-scan-stat__value lp-scan-stat__value--num">
              {{ header.openSleeves ?? 0 }} / {{ header.pendingCount ?? 0 }}
            </span>
          </div>
        </div>

        <section v-if="showUniversePanel" class="lp-scan-sec lp-scan-universe">
          <div class="lp-scan-sec__head">
            <div class="lp-scan-universe__title">
              <h3>扫描代币</h3>
              <el-button
                v-if="allowUniverseEdit"
                size="small"
                type="success"
                class="lp-uni-btn"
                @click="openUniversePicker"
              >
                重新计算 / 选择代币
              </el-button>
            </div>
            <p>
              共 {{ universeCount }} 个
              <template v-if="hasUniverseParts">
                （自动 {{ universeComputedCount }} · 手动 {{ universeManualCount }}）
              </template>
              <template v-if="universe.computedAt"> · 上次计算 {{ universe.computedAt }}（Asia/Shanghai）</template>
            </p>
            <p v-if="isMonthlyFreeze || universe.lookbackStart || universe.lookbackEnd || universeSourceLabel || universeFilterHint" class="lp-scan-sec__hint">
              <template v-if="isMonthlyFreeze">
                按月冻结 {{ universe.freezeMonth || '当月' }} 加密 cat1 名单，月中不再日更
              </template>
              <template v-else-if="universeModeLabel === 'rolling'">
                滚动选币，名单按日更新
              </template>
              <template v-if="universe.lookbackStart || universe.lookbackEnd">
                <template v-if="isMonthlyFreeze"> · </template>
                回看窗口 {{ universe.lookbackStart || '—' }} 至 {{ universe.lookbackEnd || '—' }}
              </template>
              <template v-if="universeSourceLabel"> · {{ universeSourceLabel }}</template>
              <template v-if="universeFilterHint"> · {{ universeFilterHint }}</template>
            </p>
          </div>
          <div v-if="!universeList.length" class="lp-scan-empty">暂无扫描代币名单</div>
          <ul v-else class="lp-scan-universe__list">
            <li v-for="row in universeList" :key="row.instId" class="lp-scan-universe__item">
              <span class="lp-scan-universe__sym">{{ row.symbol }}</span>
              <span class="lp-scan-chip" :class="row.manual ? 'is-info' : 'is-good'">
                {{ row.manual ? '手动' : '自动' }}
              </span>
            </li>
          </ul>
        </section>

        <div class="lp-scan-kline">
          <div class="lp-scan-kline__card">
            <div class="lp-scan-kline__head">
              <strong>已收盘 4h</strong>
              <el-tag v-if="klines.anyStale4h" size="small" type="danger" effect="plain">偏旧</el-tag>
              <el-tag v-else size="small" type="success" effect="plain">新鲜</el-tag>
            </div>
            <div class="lp-scan-kline__body">
              {{ klines.lastClosed4hOpen || '—' }} 开
              <span class="lp-scan-kline__sep">→</span>
              {{ klines.lastClosed4hClose || '—' }} 收
              <span class="lp-scan-kline__next">下一根 {{ klines.next4hClose || '—' }} 收盘</span>
            </div>
          </div>
          <div class="lp-scan-kline__card">
            <div class="lp-scan-kline__head">
              <strong>已收盘 5m</strong>
              <el-tag v-if="klines.anyStale5m" size="small" type="danger" effect="plain">偏旧</el-tag>
              <el-tag v-else size="small" type="success" effect="plain">新鲜</el-tag>
            </div>
            <div class="lp-scan-kline__body">
              {{ klines.lastClosed5mOpen || '—' }} 开
              <span class="lp-scan-kline__sep">→</span>
              {{ klines.lastClosed5mClose || '—' }} 收
              <span class="lp-scan-kline__next">下一根 {{ klines.next5mClose || '—' }} 收盘</span>
            </div>
          </div>
        </div>

        <div v-if="header.lastError" class="lp-scan-banner lp-scan-banner--error">错误：{{ header.lastError }}</div>
        <div v-else-if="header.lastEvent && header.lastEvent !== 'ok'" class="lp-scan-banner">
          上次事件：{{ header.lastEvent }}
        </div>

        <section class="lp-scan-sec">
          <div class="lp-scan-sec__head">
            <h3>4h 收盘评估</h3>
            <p>只在已收盘的 4h 上判断开仓规则，仅显示最近一组，并且只列出扫描名单里的代币。</p>
          </div>
          <div v-if="!closes.length" class="lp-scan-empty">暂无 4h 评估记录</div>
          <article v-for="c in closes" :key="c.asOf" class="lp-scan-close">
            <div class="lp-scan-close__head">
              <div class="lp-scan-close__when">
                <strong>{{ c.asOf || '—' }} 收盘</strong>
                <span v-if="c.barOpen">K线 {{ c.barOpen }}–{{ c.asOf }}</span>
              </div>
              <div class="lp-scan-close__chips">
                <el-tag size="small" effect="plain" :type="c.matchCount ? 'success' : 'info'">
                  符合 {{ c.matchCount ?? 0 }}
                </el-tag>
                <el-tag size="small" effect="plain" type="danger">不符合 {{ c.noMatchCount ?? 0 }}</el-tag>
                <el-tag v-if="c.skipCount" size="small" effect="plain" type="warning">跳过 {{ c.skipCount }}</el-tag>
                <el-tag v-if="c.missingCount" size="small" effect="plain" type="warning">缺失 {{ c.missingCount }}</el-tag>
              </div>
              <span v-if="c.scannedAtFrom" class="lp-scan-close__scanned">
                扫描于 {{ c.scannedAtFrom }}<template v-if="c.scannedAtTo && c.scannedAtTo !== c.scannedAtFrom">–{{ String(c.scannedAtTo).slice(11) }}</template>
              </span>
              <span v-if="c.hiddenOffList" class="lp-scan-close__scanned">已隐藏 {{ c.hiddenOffList }} 个不在扫描名单的代币</span>
            </div>
            <div v-if="!(c.coins || []).length" class="lp-scan-empty lp-scan-empty--tight">这一根没有币种结果</div>
            <ul v-else class="lp-scan-coins">
              <li
                v-for="row in c.coins"
                :key="(row.instId || row.symbol) + (row.result || '')"
                class="lp-scan-coin"
                :class="['is-' + scanResultKind(row.result), { 'is-clickable': !!(row.instId || row.symbol) }]"
                role="button"
                :tabindex="(row.instId || row.symbol) ? 0 : -1"
                :title="(row.instId || row.symbol) ? '查看 K 线曲线' : ''"
                @click="openCoinCurve(row, c)"
                @keydown.enter.prevent="openCoinCurve(row, c)"
                @keydown.space.prevent="openCoinCurve(row, c)"
              >
                <div class="lp-scan-coin__top">
                  <span class="lp-scan-coin__sym">{{ row.symbol || shortInst(row.instId) }}</span>
                  <span class="lp-scan-chip" :class="'is-' + scanResultKind(row.result)">{{ row.resultText || resultFallback(row.result) }}</span>
                </div>
                <p class="lp-scan-coin__reason">{{ tidyReason(row.reason) }}</p>
              </li>
            </ul>
          </article>
        </section>

        <section class="lp-scan-sec">
          <div class="lp-scan-sec__head">
            <h3>{{ pendingSectionTitle }}</h3>
            <p v-if="pendingSectionHint" class="lp-scan-sec__hint">{{ pendingSectionHint }}</p>
          </div>
          <div v-if="!pendingCards.length" class="lp-scan-empty">{{ pendingEmptyText }}</div>
          <div v-else class="lp-scan-cards">
            <article
              v-for="row in pendingCards"
              :key="(row.instId || row.symbol) + String(row.side || '') + String(row.limitPx || row.entryTargetPx || '') + (row.cancelled ? '-x' : '')"
              class="lp-scan-card"
              :class="{ 'is-cancelled': !!row.cancelled }"
            >
              <div class="lp-scan-card__top">
                <strong>{{ row.symbol || shortInst(row.instId) }}</strong>
                <span class="lp-scan-chip is-info">{{ row.sleeve || 'Y15' }}</span>
                <el-tag size="small" effect="plain" :type="scanSideTagType(row)">
                  {{ scanSideLabel(row) }}
                </el-tag>
                <el-tag size="small" effect="plain" :type="row.cancelled ? 'info' : (row.onExchange ? 'warning' : 'info')">
                  {{ pendingStatusLabel(row) }}
                </el-tag>
                <el-tag
                  v-if="!row.cancelled"
                  size="small"
                  effect="plain"
                  :type="pendingTouched(row) ? 'success' : (row.approachedLimit ? 'warning' : 'info')"
                >
                  {{ pendingTouchLabel(row) }}
                </el-tag>
                <el-tag v-if="row.firstTouchWinner" size="small" effect="dark" type="success">先触发</el-tag>
                <el-tag v-if="row.cancelled" size="small" effect="plain" type="info">已取消</el-tag>
              </div>
              <div class="lp-scan-metrics">
                <div><span>{{ pendingPxLabel }}</span><b>{{ formatPx(row.entryTargetPx ?? row.targetPx ?? row.limitPx) }}</b></div>
                <div><span>现价</span><b>{{ formatPx(row.lastPx) }}</b></div>
                <div><span>距{{ pendingPxLabel }}</span><b>{{ row.distanceText || '—' }}</b></div>
                <div><span>到期</span><b>{{ row.windowEnd || '—' }}</b></div>
                <div><span>还剩</span><b>{{ scanRemain(row) }}</b></div>
              </div>
              <p v-if="scanPendingNote(row)" class="lp-scan-card__note">{{ scanPendingNote(row) }}</p>
            </article>
          </div>
        </section>

        <section class="lp-scan-sec">
          <div class="lp-scan-sec__head">
            <h3>持仓出场监控</h3>
          </div>
          <div v-if="!opens.length" class="lp-scan-empty">
            当前没有持仓在监控止损/止盈。
            <span v-if="lastCloseAction">最近平仓：{{ lastCloseAction.ts }} {{ lastCloseAction.reason }}</span>
          </div>
          <div v-else class="lp-scan-cards">
            <article v-for="row in opens" :key="(row.instId || row.symbol) + String(row.sleeve)" class="lp-scan-card">
              <div class="lp-scan-card__top">
                <strong>{{ row.symbol || shortInst(row.instId) }}</strong>
                <span class="lp-scan-chip is-info">{{ row.sleeve || '—' }}</span>
                <el-tag size="small" effect="plain" :type="row.touched ? 'danger' : 'info'">
                  {{ row.touched ? '已触及出场价' : '未触及止损/止盈' }}
                </el-tag>
              </div>
              <div class="lp-scan-metrics">
                <div><span>开仓价</span><b>{{ formatPx(row.openPrice) }}</b></div>
                <div><span>现价</span><b>{{ formatPx(row.lastPx) }}</b></div>
                <div><span>止损</span><b>{{ formatPx(row.stop) }}</b></div>
                <div><span>止盈</span><b>{{ row.tp != null ? formatPx(row.tp) : '无固定止盈' }}</b></div>
              </div>
              <p v-if="row.note" class="lp-scan-card__note">{{ row.note }}</p>
            </article>
          </div>
        </section>

        <section class="lp-scan-sec">
          <div class="lp-scan-sec__head">
            <h3>近期成交 / 放弃 / 异常</h3>
          </div>
          <div v-if="!recentActions.length" class="lp-scan-empty lp-scan-empty--compact">窗口内没有成交、放弃或告警</div>
          <ol v-else class="lp-scan-timeline">
            <li v-for="(a, i) in recentActions" :key="i" :class="'is-' + scanActionKind(a.kind)">
              <span class="lp-scan-timeline__time">{{ a.ts }}</span>
              <el-tag size="small" effect="plain" :type="scanActionType(a.kind)">{{ scanActionLabel(a.kind) }}</el-tag>
              <span class="lp-scan-timeline__text">
                {{ a.instId ? shortInst(a.instId) : '' }}
                {{ a.sleeve || '' }}
                {{ a.reason }}
              </span>
            </li>
          </ol>
        </section>

        <section class="lp-scan-sec">
          <div class="lp-scan-sec__head">
            <h3>近几轮扫描</h3>
            <p class="lp-scan-sec__hint">每条约 {{ loopIntervalHint }} 一轮（按本轮开始时间计），用来确认循环还在跑。多数轮次只巡检持仓、监控和 5m 触价。</p>
          </div>
          <div v-if="!loops.length" class="lp-scan-empty">还没有巡检记录</div>
          <ol v-else class="lp-scan-timeline lp-scan-timeline--loops">
            <li v-for="(a, i) in loops" :key="i">
              <span class="lp-scan-timeline__time">{{ a.startTs || a.ts }}</span>
              <span class="lp-scan-timeline__text">{{ a.summary }}</span>
            </li>
          </ol>
        </section>
        </template>
      </template>
      <div v-else class="lp-scan-empty">暂无扫描数据</div>
    </div>
  </el-dialog>

  <el-dialog
    v-if="allowUniverseEdit"
    v-model="universePickerVisible"
    width="920px"
    top="8vh"
    append-to-body
    destroy-on-close
    :class="['atr-orders-dialog', 'lp-glass-dialog', 'lp-universe-picker']"
  >
    <template #header>
      <div class="lp-scan-dialog__title">
        <div class="lp-scan-dialog__title-main">
          <span>重新计算与选择扫描代币</span>
        </div>
      </div>
    </template>
    <p class="lp-scan-note">
      <template v-if="isMonthlyFreeze">
        当前按月冻结加密 cat1 名单（{{ universe?.freezeMonth || '当月' }}），回看上月之前的 90 个已收盘日，月中不再按日更换。自动入选的不可取消；可额外勾选其他合约加入扫描名单。列表中的统计同为这一窗口：日线根数、振幅超过 10% 的天数、占比、日均振幅、日均成交额。
      </template>
      <template v-else>
        每天 23:00（Asia/Shanghai）按最近 90 个已收盘日自动计算活跃合约，范围包括加密、股票和黄金等大宗商品的 USDT 永续。自动入选的不可取消；可额外勾选其他合约加入扫描名单。列表中的统计同为这一窗口：日线根数、振幅超过 10% 的天数、占比、日均振幅、日均成交额。
      </template>
    </p>
    <div class="lp-universe-picker__toolbar">
      <el-button type="success" class="lp-uni-btn" :loading="universeComputing" @click="recomputeUniverse">
        开始计算
      </el-button>
      <el-input
        v-model="universeQuery"
        clearable
        size="small"
        placeholder="搜索代币名称或合约"
        class="lp-universe-picker__search"
      />
      <span class="lp-universe-picker__count">已选 {{ selectedUniverseCount }} / 候选 {{ filteredCandidates.length }}</span>
    </div>
    <div v-if="universePickerError" class="lp-scan-banner lp-scan-banner--error">{{ universePickerError }}</div>
    <div v-loading="universePickerLoading || universeComputing" class="lp-universe-picker__list">
      <label
        v-for="row in filteredCandidates"
        :key="row.instId"
        class="lp-universe-picker__row"
        :class="{ 'is-computed': isComputedInst(row.instId), 'is-on': isCheckedInst(row.instId) }"
      >
        <el-checkbox
          :model-value="isCheckedInst(row.instId)"
          :disabled="isComputedInst(row.instId)"
          @change="(val) => toggleManualInst(row.instId, val === true || val === 'true')"
        />
        <div class="lp-universe-picker__body">
          <div class="lp-universe-picker__top">
            <span class="lp-scan-universe__sym">{{ row.symbol || shortInst(row.instId) }}</span>
            <span v-if="categoryLabel(row.instCategory)" class="lp-scan-chip is-info">{{ categoryLabel(row.instCategory) }}</span>
            <span class="lp-scan-chip" :class="isComputedInst(row.instId) || row.qualify ? 'is-good' : 'is-bad'">
              {{ isComputedInst(row.instId) ? '自动入选' : (row.qualify ? '活跃' : rejectLabel(row.reject)) }}
            </span>
            <span class="lp-universe-picker__inst">{{ row.instId }}</span>
          </div>
          <div class="lp-universe-picker__stats">
            <span>日线 {{ formatStatInt(row.days) }}</span>
            <span>振幅&gt;10% {{ formatStatInt(row.gt10) }} 天</span>
            <span>占比 {{ formatPct(row.share) }}</span>
            <span>日均振幅 {{ formatPct(row.meanAmp) }}</span>
            <span>日均成交额 {{ formatVolq(row.meanVolq) }}</span>
          </div>
        </div>
      </label>
      <div v-if="!filteredCandidates.length" class="lp-scan-empty">
        {{ universeQuery ? '没有匹配的代币' : '请先点击「开始计算」拉取候选池，或等待已保存的名单加载' }}
      </div>
    </div>
    <template #footer>
      <el-button @click="universePickerVisible = false">取消</el-button>
      <el-button type="success" class="lp-uni-btn" :loading="universeSaving" @click="saveUniverseManual">
        保存到扫描名单
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import ScanLiquidCardsStage from './ScanLiquidCardsStage.vue';
import { ElMessage } from 'element-plus';
import { getToken } from '@/utils/auth';

type ScanAction = {
  ts?: string;
  kind?: string;
  instId?: string | null;
  sleeve?: string | null;
  reason?: string;
};

const props = defineProps<{
  modelValue: boolean;
  data?: any;
  loading?: boolean;
  /** t168: false until the fetch started when the dialog opened has finished. */
  animReady?: boolean;
  error?: string;
  variant?: string;
  allowUniverseEdit?: boolean;
}>();

export type ScanCurvePayload = {
  instId?: string | null;
  symbol?: string | null;
  asOf?: string | null;
  barOpen?: string | null;
  /** t171: local order snapshot from the animation tab, if the token has one. */
  localOrder?: Record<string, unknown> | null;
};

const emit = defineEmits<{
  'update:modelValue': [boolean];
  refresh: [];
  opened: [];
  closed: [];
  'open-curve': [row: ScanCurvePayload];
}>();

const scanViewMode = ref<'anim' | 'classic'>('anim');

const rawScanActions = computed(() => (Array.isArray(props.data?.actions) ? props.data.actions : []) as ScanAction[]);

function onLiquidOpenCurve(row: {
  instId?: string | null;
  symbol?: string | null;
  asOf?: string | null;
  barOpen?: string | null;
  localOrder?: Record<string, unknown> | null;
}) {
  const instId = String(row?.instId ?? '').trim();
  const symbol = String(row?.symbol ?? '').trim();
  if (!instId && !symbol) return;
  emit('open-curve', {
    instId: instId || null,
    symbol: symbol || null,
    asOf: row?.asOf ?? null,
    barOpen: row?.barOpen ?? null,
    localOrder: row?.localOrder ?? null,
  });
}

function openCoinCurve(row: any, close: any) {
  const instId = String(row?.instId ?? '').trim();
  const symbol = String(row?.symbol ?? '').trim();
  if (!instId && !symbol) return;
  emit('open-curve', {
    instId: instId || null,
    symbol: symbol || null,
    asOf: close?.asOf ?? null,
    barOpen: close?.barOpen ?? null,
  });
}

const header = computed(() => props.data?.header || {});
const klines = computed(() => props.data?.klines || {});
/** Prefer lastLoopAt so silent polls (new generatedAt) do not replay the radar. */
const animRoundKey = computed(() => {
  // t172: key rounds by the loop start time when the backend provides it (stable 30s cadence).
  const loopStart = String(header.value?.lastLoopStartAt || '').trim();
  if (loopStart) return loopStart;
  const loopAt = String(header.value?.lastLoopAt || '').trim();
  if (loopAt) return loopAt;
  // Never fall back to generatedAt: it changes on every fetch and would replay the animation.
  const loops = Array.isArray(props.data?.loops) ? props.data.loops : [];
  const latest = String(loops[0]?.ts || '').trim();
  return latest ? `loop:${latest}` : '';
});
function isOffMonthlyList(row: any): boolean {
  const text = String(row?.resultText || '');
  const reason = String(row?.reason || '');
  return (
    text.includes('不在扫描名单') ||
    text.includes('不在当月名单') ||
    reason.includes('扫描名单不含此币') ||
    reason.includes('当月名单不含此币')
  );
}

type UniverseView = {
  computed?: string[];
  manual?: string[];
  list?: string[];
  computedAt?: string;
  lookbackStart?: string;
  lookbackEnd?: string;
  freezeMonth?: string;
  freezeAsOf?: string;
  instCategories?: string[];
  source?: string;
  timezone?: string;
  candidates?: UniverseCandidate[];
};

type UniverseCandidate = {
  instId: string;
  symbol?: string;
  qualify?: boolean;
  reject?: string | null;
  days?: number;
  gt10?: number;
  share?: number;
  meanAmp?: number;
  meanVolq?: number | null;
  instCategory?: string | null;
};

const universePickerVisible = ref(false);
const universePickerLoading = ref(false);
const universeComputing = ref(false);
const universeSaving = ref(false);
const universePickerError = ref('');
const universeQuery = ref('');
const pickerComputed = ref<string[]>([]);
const pickerChecked = ref<string[]>([]);
const pickerCandidates = ref<UniverseCandidate[]>([]);

const universe = computed<UniverseView | null>(() => {
  const raw = props.data?.universe;
  if (!raw) return null;
  if (Array.isArray(raw)) {
    const list = raw.map((x) => String(x)).filter(Boolean);
    return { list, computed: list, manual: [] };
  }
  if (typeof raw === 'object') {
    const list = Array.isArray(raw.list) ? raw.list.map((x: unknown) => String(x)) : [];
    const computedList = Array.isArray(raw.computed) ? raw.computed.map((x: unknown) => String(x)) : list;
    const manualList = Array.isArray(raw.manual) ? raw.manual.map((x: unknown) => String(x)) : [];
    return { ...raw, list, computed: computedList, manual: manualList };
  }
  return null;
});

const hasUniverseParts = computed(() => {
  const u = universe.value;
  return !!(u && (u.computed?.length || u.manual?.length));
});
const showUniversePanel = computed(() => {
  const u = universe.value;
  if (!u) return false;
  if (props.allowUniverseEdit) return true;
  return !!(u.source || u.computedAt || u.lookbackStart || hasUniverseParts.value);
});
const universeComputedCount = computed(() => universe.value?.computed?.length ?? 0);
const universeManualCount = computed(() => universe.value?.manual?.length ?? 0);
const universeCount = computed(() => universe.value?.list?.length ?? 0);
const universeList = computed(() => {
  const u = universe.value;
  if (!u) return [] as { instId: string; symbol: string; manual: boolean }[];
  const manualSet = new Set(u.manual || []);
  const computedSet = new Set(u.computed || []);
  const list = (u.list && u.list.length ? u.list : [...(u.computed || []), ...(u.manual || [])]) as string[];
  const seen = new Set<string>();
  const rows: { instId: string; symbol: string; manual: boolean }[] = [];
  for (const instId of list) {
    if (!instId || seen.has(instId)) continue;
    seen.add(instId);
    rows.push({
      instId,
      symbol: shortInst(instId),
      manual: manualSet.has(instId) && !computedSet.has(instId),
    });
  }
  return rows;
});

function strategyIdLooksMonthlyFreeze(id: string): boolean {
  return id.includes('M12YMFNA') || id.includes('Y15WF4M12YMFNA') || id.includes('M12YMF') || id.includes('Y15WF4M12YMF');
}

const headerRuleConfig = computed(() => {
  const h = header.value as Record<string, unknown>;
  const cfg = h.ruleConfig || h.rule_config;
  return cfg && typeof cfg === 'object' ? (cfg as Record<string, unknown>) : null;
});

const universeModeLabel = computed(() => {
  const h = header.value as Record<string, unknown>;
  const fromHeader = String(h.universeMode || h.universe_mode || '').trim();
  if (fromHeader) return fromHeader;
  const cfg = headerRuleConfig.value;
  if (cfg && cfg.universeMode) return String(cfg.universeMode);
  if (h.monthlyFreezeUniverse === true || (cfg && cfg.monthlyFreeze === true)) return 'monthly_freeze';
  return strategyIdLooksMonthlyFreeze(String(header.value.strategyId || '')) ? 'monthly_freeze' : '';
});

const isMonthlyFreeze = computed(() => {
  const h = header.value as Record<string, unknown>;
  if (h.monthlyFreezeUniverse === true) return true;
  if (h.monthlyFreezeUniverse === false) return false;
  const cfg = headerRuleConfig.value;
  if (cfg && cfg.monthlyFreeze === true) return true;
  if (cfg && cfg.monthlyFreeze === false) return false;
  if (universeModeLabel.value === 'monthly_freeze') return true;
  if (universeModeLabel.value === 'rolling') return false;
  return strategyIdLooksMonthlyFreeze(String(header.value.strategyId || ''));
});

const universeFilterHint = computed(() => {
  const h = header.value as Record<string, unknown>;
  const explicit = String(h.universeFilterHint || h.ampFilterLabel || '').trim();
  if (explicit) return explicit;
  const cfg = headerRuleConfig.value || {};
  const amp = String(h.ampFilter || cfg.ampFilter || 'none');
  const bits: string[] = [];
  if (amp === 'amp40c') bits.push('振幅大于0.40或连续两月最高则剔除');
  else if (amp === 'amp40') bits.push('月初振幅大于0.40则剔除');
  else if (amp === 'amp2c') bits.push('连续两月振幅最高则剔除');
  const cooldown = Number(h.reentryCooldownHours ?? cfg.reentryCooldownHours ?? 0);
  if (cooldown > 0) bits.push(`亏损后再入场间隔${cooldown}小时`);
  if (h.yieldToOpposite === false || cfg.yieldToOpposite === false) bits.push('关让路');
  if (h.noAtrHardStop === true || cfg.noAtrHardStop === true) bits.push('取消ATR硬止');
  return bits.join('，');
});

const universeSourceLabel = computed(() => {
  const source = String(universe.value?.source || '');
  if (!source) return '';
  if (isMonthlyFreeze.value && (source === 'startup' || source.startsWith('startup') || source === 'scheduled-23:00' || source.startsWith('scheduled-23:00') || source.startsWith('computed:') || source === 'strategy-switch' || source.startsWith('strategy-switch'))) {
    return '来源：按月冻结名单';
  }
  if (source === 'scheduled-23:00' || source.startsWith('scheduled-23:00')) return '来源：每日 23:00 自动计算';
  if (source === 'manual' || source.startsWith('manual')) return '来源：手动重算';
  if (source === 'startup' || source.startsWith('startup')) return '来源：启动补算';
  if (source.startsWith('hardcoded-fallback')) return '来源：写死名单回退';
  if (source.startsWith('computed:')) return '来源：历史按月计算';
  return `来源：${source}`;
});

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { authorization: String(token) } : {};
}

async function liveUniverseFetch(path: string, init?: RequestInit) {
  const headers: Record<string, string> = { ...authHeaders() };
  if (init?.body && !headers['Content-Type'] && !headers['content-type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`/api/okx/${path}?t=${Date.now()}`, {
    cache: 'no-store',
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body?.msg || `${path} HTTP ${res.status}`;
    throw new Error(msg);
  }
  if (body && body.result === false) {
    throw new Error(body.msg || '请求失败');
  }
  return (body?.data ?? body) as any;
}

function applyPickerUniverse(data: any) {
  const computedList = Array.isArray(data?.computed) ? data.computed.map((x: unknown) => String(x)) : [];
  const manualList = Array.isArray(data?.manual) ? data.manual.map((x: unknown) => String(x)) : [];
  const list = Array.isArray(data?.list) ? data.list.map((x: unknown) => String(x)) : [...computedList, ...manualList];
  pickerComputed.value = computedList;
  const checked = new Set<string>([...computedList, ...manualList, ...list]);
  pickerChecked.value = [...checked];
  const incoming = Array.isArray(data?.candidates) ? (data.candidates as UniverseCandidate[]) : [];
  const byId = new Map<string, UniverseCandidate>();
  for (const row of incoming) {
    if (!row?.instId) continue;
    byId.set(row.instId, { ...row, symbol: row.symbol || shortInst(row.instId) });
  }
  for (const instId of checked) {
    if (!byId.has(instId)) {
      byId.set(instId, {
        instId,
        symbol: shortInst(instId),
        qualify: computedList.includes(instId),
        reject: computedList.includes(instId) ? null : 'manual',
      });
    }
  }
  const computedSet = new Set(computedList);
  pickerCandidates.value = [...byId.values()].sort((a, b) => {
    const aComp = computedSet.has(a.instId) ? 0 : 1;
    const bComp = computedSet.has(b.instId) ? 0 : 1;
    if (aComp !== bComp) return aComp - bComp;
    const aQual = a.qualify ? 0 : 1;
    const bQual = b.qualify ? 0 : 1;
    if (aQual !== bQual) return aQual - bQual;
    return String(a.symbol || a.instId).localeCompare(String(b.symbol || b.instId));
  });
}

const filteredCandidates = computed(() => {
  const q = universeQuery.value.trim().toLowerCase();
  if (!q) return pickerCandidates.value;
  return pickerCandidates.value.filter((row) => {
    const inst = String(row.instId || '').toLowerCase();
    const sym = String(row.symbol || shortInst(row.instId)).toLowerCase();
    const cat = categoryLabel(row.instCategory).toLowerCase();
    return inst.includes(q) || sym.includes(q) || (cat && cat.includes(q));
  });
});

const selectedUniverseCount = computed(() => pickerChecked.value.length);

function isComputedInst(instId: string) {
  return pickerComputed.value.includes(instId);
}
function isCheckedInst(instId: string) {
  return isComputedInst(instId) || pickerChecked.value.includes(instId);
}
function toggleManualInst(instId: string, checked: boolean) {
  if (isComputedInst(instId)) return;
  const set = new Set(pickerChecked.value);
  if (checked) set.add(instId);
  else set.delete(instId);
  pickerChecked.value = [...set];
}
function categoryLabel(cat?: string | null) {
  if (cat === '1') return '加密';
  if (cat === '3') return '股票';
  if (cat === '4') return '大宗';
  return '';
}
function formatStatInt(v?: number | null) {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  return String(Math.round(Number(v)));
}
function formatPct(v?: number | null) {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  return `${(Number(v) * 100).toFixed(1)}%`;
}
function formatVolq(v?: number | null) {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  const n = Number(v);
  const trim = (x: number) => (x >= 100 ? String(Math.round(x)) : String(Number(x.toFixed(2))));
  if (n >= 100_000_000) return `${trim(n / 100_000_000)} 亿`;
  if (n >= 10_000) return `${trim(n / 10_000)} 万`;
  return trim(n);
}
function rejectLabel(reject?: string | null) {
  if (reject === 'days') return '日线不足';
  if (reject === 'gt10') return '振幅天数不足';
  if (reject === 'no_volq') return '无成交额';
  if (reject === 'volq') return '成交额不足';
  if (reject === 'manual') return '已手动加入';
  return '未入选';
}

async function openUniversePicker() {
  universePickerVisible.value = true;
  universePickerError.value = '';
  universeQuery.value = '';
  applyPickerUniverse(universe.value || {});
  universePickerLoading.value = true;
  try {
    const data = await liveUniverseFetch('okxShare100LiveUniverse');
    applyPickerUniverse(data);
  } catch (e: any) {
    universePickerError.value = e?.message || String(e);
  } finally {
    universePickerLoading.value = false;
  }
}

async function recomputeUniverse() {
  universeComputing.value = true;
  universePickerError.value = '';
  try {
    const data = await liveUniverseFetch('okxShare100LiveUniverseRecompute', { method: 'POST' });
    applyPickerUniverse(data);
    if (data?.keptExisting) {
      ElMessage.warning(data.warning || '计算为空，已保留当前名单');
    } else {
      ElMessage.success(`已重算，自动入选 ${pickerComputed.value.length} 个`);
    }
    emit('refresh');
  } catch (e: any) {
    universePickerError.value = e?.message || String(e);
  } finally {
    universeComputing.value = false;
  }
}

async function saveUniverseManual() {
  universeSaving.value = true;
  universePickerError.value = '';
  try {
    const computedSet = new Set(pickerComputed.value);
    const manual = pickerChecked.value.filter((instId) => instId && !computedSet.has(instId));
    const data = await liveUniverseFetch('okxShare100LiveUniverseUpdate', {
      method: 'POST',
      body: JSON.stringify({ manual }),
    });
    applyPickerUniverse(data);
    ElMessage.success(`已保存扫描名单，共 ${data?.list?.length ?? pickerChecked.value.length} 个`);
    emit('refresh');
    universePickerVisible.value = false;
  } catch (e: any) {
    universePickerError.value = e?.message || String(e);
  } finally {
    universeSaving.value = false;
  }
}

function recountClose(close: any) {
  const raw = Array.isArray(close?.coins) ? close.coins : [];
  const hiddenOffList = raw.filter((row: any) => isOffMonthlyList(row)).length;
  const filtered = raw.filter((row: any) => !isOffMonthlyList(row));
  const latest = new Map<string, any>();
  const anonymous: any[] = [];
  for (const row of filtered) {
    const instId = String(row?.instId || row?.symbol || '').trim();
    if (!instId) {
      anonymous.push(row);
      continue;
    }
    const prev = latest.get(instId);
    if (!prev || String(row?.scannedAt || '') >= String(prev?.scannedAt || '')) {
      latest.set(instId, row);
    }
  }
  const coins = [...latest.values(), ...anonymous];
  let matchCount = 0;
  let noMatchCount = 0;
  let skipCount = 0;
  let missingCount = 0;
  for (const row of coins) {
    const result = String(row?.result || '');
    if (result === 'signal_long' || result === 'signal_short' || result === 'arm_nc' || result === 'arm_y15') {
      matchCount += 1;
    } else if (result === 'missing') {
      missingCount += 1;
    } else if (result === 'skip') {
      skipCount += 1;
    } else {
      noMatchCount += 1;
    }
  }
  return { ...close, coins, matchCount, noMatchCount, skipCount, missingCount, hiddenOffList };
}

const closes = computed(() => (props.data?.closes || []).slice(0, 1).map(recountClose));
function isScanPendingOnExchange(row: { onExchange?: unknown; exchOrdId?: unknown } | unknown): boolean {
  const r = (row ?? {}) as { onExchange?: unknown; exchOrdId?: unknown };
  if (r.onExchange === true) return true;
  if (r.onExchange === false) return false;
  return String(r.exchOrdId ?? '').trim() !== '';
}

function scanPendingDirectionRank(row: { side?: unknown } | unknown): number {
  const side = String((row as { side?: unknown } | undefined)?.side ?? '').toUpperCase();
  return side === 'SHORT' || side === 'SELL' ? 1 : 0;
}

/** Current applied-strategy scan labels from backend scanDisplay / ruleConfig. */
const scanDisplay = computed(() => {
  const d = props.data as Record<string, unknown> | null | undefined;
  const h = (d?.header ?? {}) as Record<string, unknown>;
  const top = d?.scanDisplay;
  const fromHeader = h.scanDisplay;
  const raw =
    (top && typeof top === 'object' ? top : null) ||
    (fromHeader && typeof fromHeader === 'object' ? fromHeader : null) ||
    null;
  if (raw) return raw as Record<string, unknown>;
  // Fallback from ruleConfig flags if an older jar has not emitted scanDisplay yet.
  const cfg = (h.ruleConfig || h.rule_config || {}) as Record<string, unknown>;
  const market =
    h.y15MarketEntryActive === true ||
    d?.y15MarketEntryActive === true ||
    cfg.y15MarketEntry === true ||
    h.y15MarketEntry === true;
  const mode = String(h.sameCoinNoHedgeMode || cfg.sameCoinNoHedgeMode || '').trim();
  const firstTouch =
    h.sameCoinFirstTouch === true ||
    d?.sameCoinFirstTouch === true ||
    mode.toLowerCase() === 'firsttouch';
  const prox = Number(cfg.y15PlaceProximity ?? 0.05);
  const proxPct = Number.isFinite(prox) ? Math.round(prox * 100) : 5;
  const pxLabel = market ? '目标价' : '限价';
  const hints: string[] = [];
  if (firstTouch) hints.push('同币可同时监控多空；哪边先触达' + pxLabel + '就只做那边，另一边取消');
  else if (mode.toLowerCase() === 'skipsignal') hints.push('同币已占用时不再开新信号（方法一跳过信号）');
  else if (mode.toLowerCase() === 'flownoorder') hints.push('同币已占用时流程可继续，确认后仍占用则不下单（方法二）');
  else if (cfg.allowSameCoinHedge === true || h.allowSameCoinHedge === true) hints.push('允许同币对冲');
  if (market) hints.push('触价看已收盘 5m 高低点，连续 2 根同向 5m 确认后市价入场');
  else hints.push('Y15 先在本地监控，现价离限价不超过 ' + proxPct + '% 才挂到交易所');
  return {
    marketEntry: market,
    firstTouch,
    sameCoinNoHedgeMode: mode,
    pxLabel,
    orderCatLabel: market ? '待市价' : '挂单',
    pendingSectionTitle: market ? 'Y15 监控（触价确认后市价）' : 'Y15 限价（含本地监控）',
    pendingSectionHint: hints.length ? hints.join('。') + '。' : '',
    pendingEmptyText: market
      ? '当前没有本地监控或待市价入场的意向'
      : '当前没有本地监控或已挂出的限价单',
    orderBadgeLatched: market ? '确认完成 · 待市价' : '确认完成 · 待挂出',
    placeProximityPct: proxPct,
  } as Record<string, unknown>;
});

function isMarketEntryScan(): boolean {
  if (scanDisplay.value.marketEntry === true) return true;
  const d = props.data as Record<string, unknown> | null | undefined;
  const h = (d?.header ?? {}) as Record<string, unknown>;
  if (h.y15MarketEntryActive === true || d?.y15MarketEntryActive === true) return true;
  const rows = (d?.pending as Array<Record<string, unknown>> | undefined) || [];
  return rows.some((r) => r?.y15MarketEntry === true);
}

function isFirstTouchScan(): boolean {
  if (scanDisplay.value.firstTouch === true) return true;
  const mode = String(scanDisplay.value.sameCoinNoHedgeMode || '').toLowerCase();
  if (mode === 'firsttouch') return true;
  const d = props.data as Record<string, unknown> | null | undefined;
  const h = (d?.header ?? {}) as Record<string, unknown>;
  if (h.sameCoinFirstTouch === true || d?.sameCoinFirstTouch === true) return true;
  const rows = (d?.pending as Array<Record<string, unknown>> | undefined) || [];
  return rows.some((r) => r?.sameCoinFirstTouch === true);
}

const pendingSectionTitle = computed(() =>
  String(scanDisplay.value.pendingSectionTitle || (isMarketEntryScan() ? 'Y15 监控（触价确认后市价）' : 'Y15 限价（含本地监控）')),
);
const pendingSectionHint = computed(() => String(scanDisplay.value.pendingSectionHint || ''));
const pendingEmptyText = computed(() =>
  String(
    scanDisplay.value.pendingEmptyText ||
      (isMarketEntryScan() ? '当前没有本地监控或待市价入场的意向' : '当前没有本地监控或已挂出的限价单'),
  ),
);
const pendingPxLabel = computed(() =>
  String(scanDisplay.value.pxLabel || (isMarketEntryScan() ? '目标价' : '限价')),
)
const loopIntervalHint = computed(() => {
  const sec = Number((props.data as any)?.header?.loopIntervalSec);
  if (Number.isFinite(sec) && sec > 0) {
    if (sec < 60) return sec + ' 秒';
    if (sec % 60 === 0) return sec / 60 + ' 分钟';
    return sec + ' 秒';
  }
  return '30 秒';
});

function scanSideLabel(row: { side?: unknown } | unknown): string {
  const side = String((row as { side?: unknown } | undefined)?.side ?? '').toUpperCase();
  if (side === 'SHORT' || side === 'SELL') return '空';
  if (side === 'LONG' || side === 'BUY') return '多';
  return '方向?';
}
function scanSideTagType(row: { side?: unknown } | unknown): 'danger' | 'success' | 'info' {
  const side = String((row as { side?: unknown } | undefined)?.side ?? '').toUpperCase();
  if (side === 'SHORT' || side === 'SELL') return 'danger';
  if (side === 'LONG' || side === 'BUY') return 'success';
  return 'info';
}
function pendingTouched(row: Record<string, unknown>): boolean {
  if (row?.entryTargetTouched === true) return true;
  if (row?.touchedLimit === true) return true;
  return false;
}
function pendingTouchLabel(row: Record<string, unknown>): string {
  const px = pendingPxLabel.value;
  if (pendingTouched(row)) return '已触及' + px;
  if (row?.approachedLimit) return '已接近' + px;
  return '尚未触达';
}
function pendingStatusLabel(row: Record<string, unknown>): string {
  if (row?.cancelled) return '已取消（先触发另一边）';
  if (isScanPendingOnExchange(row)) return isMarketEntryScan() ? '交易所挂单' : '已挂交易所';
  if (row?.entryGateLatched || row?.limitFrozenByGate)
    return String(scanDisplay.value.orderBadgeLatched || (isMarketEntryScan() ? '确认完成 · 待市价' : '确认完成 · 待挂出'));
  if (pendingTouched(row) && isMarketEntryScan()) return '等确认';
  return '本地监控';
}

function scanPendingNote(row: {
  note?: unknown;
  onExchange?: unknown;
  exchOrdId?: unknown;
  localHoldReason?: unknown;
  approachedLimit?: unknown;
  cancelled?: unknown;
  reason?: unknown;
  y15MarketEntry?: unknown;
  entryGateLatched?: unknown;
  limitFrozenByGate?: unknown;
  entryTargetTouched?: unknown;
} | unknown): string {
  const r = (row ?? {}) as Record<string, unknown>;
  if (r.cancelled) return String(r.note ?? r.reason ?? '').trim() || '同币另一方向先触发价格，本方向已取消';
  if (isScanPendingOnExchange(row)) {
    return String(r.note ?? '').trim() || (isMarketEntryScan() ? '已挂到交易所（待成交）' : '已挂到交易所');
  }
  const hold = String(r.localHoldReason ?? '').trim();
  if (hold) return hold;
  const note = String(r.note ?? '').trim();
  if (note) return note;
  if (isMarketEntryScan()) {
    if (r.entryGateLatched || r.limitFrozenByGate)
      return String(scanDisplay.value.orderBadgeLatched || '确认完成 · 待市价');
    if (r.entryTargetTouched)
      return String(scanDisplay.value.confirmWaitDetail || '已触价，等待确认');
    if (isFirstTouchScan()) {
      const armed = String(scanDisplay.value.armedWatchDetail || '').trim();
      return armed || String(scanDisplay.value.pendingSectionHint || '同币双向监控·先触发价格');
    }
    return String(scanDisplay.value.armedWatchDetail || '本地监控，等待触达目标价后确认市价入场');
  }
  if (r.approachedLimit) return '已接近' + pendingPxLabel.value + '，未挂到交易所，继续本地监控';
  const prox = scanDisplay.value.placeProximityPct;
  const proxTxt = prox != null && String(prox).trim() !== '' ? String(prox) : '5';
  return '本地监控，现价离限价不超过' + proxTxt + '%才挂上';
}

const pending = computed(() => {
  const rows = [...(props.data?.pending || [])];
  rows.sort((a: { onExchange?: unknown; exchOrdId?: unknown; side?: unknown }, b: typeof a) => {
    const sa = isScanPendingOnExchange(a) ? 0 : 1;
    const sb = isScanPendingOnExchange(b) ? 0 : 1;
    return sa - sb || scanPendingDirectionRank(a) - scanPendingDirectionRank(b);
  });
  return rows;
});

const pendingCards = computed(() => {
  const live = pending.value.map((r: any) => ({ ...r, cancelled: false }));
  const cancels = Array.isArray((props.data as any)?.firstTouchCancels)
    ? ((props.data as any).firstTouchCancels as any[])
    : [];
  const liveKeys = new Set(
    live.map((r: any) => String(r.instId || '') + '|' + String(r.side || '').toUpperCase()),
  );
  const dualInst = new Set<string>();
  const byInst = new Map<string, any[]>();
  for (const r of live) {
    const id = String(r.instId || '');
    if (!id) continue;
    if (!byInst.has(id)) byInst.set(id, []);
    byInst.get(id)!.push(r);
  }
  for (const [id, rows] of byInst) {
    const sides = new Set(rows.map((x) => String(x.side || '').toUpperCase()));
    if (sides.has('LONG') && sides.has('SHORT')) dualInst.add(id);
  }
  const cancelRows: any[] = [];
  for (const c of cancels) {
    const id = String(c?.instId || '').trim();
    const side = String(c?.side || '').toUpperCase();
    if (!id || !side) continue;
    const key = id + '|' + side;
    if (liveKeys.has(key)) continue;
    cancelRows.push({
      ...c,
      cancelled: true,
      onExchange: false,
      note: c?.reason || c?.why || '同币另一方向先触发价格，本方向已取消',
      entryTargetPx: c?.entryTargetPx ?? c?.limitPx,
      limitPx: c?.limitPx ?? c?.entryTargetPx,
    });
  }
  const winnerInst = new Set<string>();
  for (const c of cancelRows) winnerInst.add(String(c.instId || ''));
  for (const r of live) {
    const id = String(r.instId || '');
    if (winnerInst.has(id) && !dualInst.has(id)) r.firstTouchWinner = true;
    if (dualInst.has(id)) r.dualMonitor = true;
  }
  const merged = [...live, ...cancelRows];
  merged.sort((a: any, b: any) => {
    const ia = String(a.instId || '');
    const ib = String(b.instId || '');
    if (ia !== ib) return ia.localeCompare(ib);
    const ca = a.cancelled ? 1 : 0;
    const cb = b.cancelled ? 1 : 0;
    return ca - cb || scanPendingDirectionRank(a) - scanPendingDirectionRank(b);
  });
  return merged;
});

const opens = computed(() => props.data?.opens || []);
const LOOP_DISPLAY_LIMIT = 5;
const ACTION_DISPLAY_LIMIT = 5;
const loops = computed(() => {
  const rows = Array.isArray(props.data?.loops) ? props.data.loops : [];
  return rows.slice(0, LOOP_DISPLAY_LIMIT);
});

const allRecentActions = computed(() => {
  const rows = (props.data?.actions ?? []) as ScanAction[];
  return rows.filter((a) =>
    ['open', 'close', 'abandon', 'warn', 'skip', 'arm_nc', 'arm_y15'].includes(String(a.kind || '')),
  );
});

// Dialog only: newest first, cap at 5. Do not truncate the payload used elsewhere.
const recentActions = computed(() => allRecentActions.value.slice(0, ACTION_DISPLAY_LIMIT));

const lastCloseAction = computed(() => allRecentActions.value.find((a) => a.kind === 'close') || null);

const loopLabel = computed(() => {
  if (header.value.loopAlive) return '循环正常';
  if (header.value.running) return '循环可能卡住';
  return '未运行';
});

const loopTagType = computed(() => {
  if (header.value.loopAlive) return 'success';
  if (header.value.running) return 'warning';
  return 'info';
});

const strategyLabel = computed(() => {
  const named = String((header.value as { strategyName?: string; strategyLabel?: string }).strategyName || (header.value as { strategyLabel?: string }).strategyLabel || '').trim();
  if (named) return named;
  const id = String(header.value.strategyId || '');
  if (!id) return '—';
  // 必须先匹配 M12YMFNA / M12YMF，避免被更短的 M12Y / Y15WF4M12Y 前缀误判成滚动选币
  if (id.includes('M12YMFNA') || id.includes('Y15WF4M12YMFNA')) return '按月冻结cat1 关让路取消ATR';
  if (id.includes('M12YMF') || id.includes('Y15WF4M12YMF')) return '按月冻结cat1 关让路';
  if (id.includes('M12Y') || id.includes('Y15WF4M12Y')) return '滚动选币 Y15 多空 · Y规则';
  if (id.includes('M12K') || id.includes('V110K') || id.includes('Y15WF4M12K')) return '滚动选币 Y15 多空 · K规则';
  if (id.includes('Y15WF4') || id.includes('滚动选币')) return '滚动选币 Y15 多空';
  if (id.includes('NC_Y15') || id.includes('SHARE100')) return 'NC+Y15 合仓';
  return id.length > 28 ? `${id.slice(0, 26)}…` : id;
});

function formatMoney(v: unknown): string {
  const n = Number(v);
  if (v == null || v === '' || !Number.isFinite(n)) return '—';
  return n.toFixed(2);
}

function formatPx(v: unknown): string {
  const n = Number(v);
  if (v == null || v === '' || !Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1) return n.toFixed(4).replace(/\.?0+$/, '') || '0';
  return n.toFixed(6).replace(/\.?0+$/, '') || '0';
}

function shortInst(instId: unknown): string {
  return String(instId ?? '').replace(/-USDT-SWAP$/i, '') || '—';
}

function scanAge(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(Number(sec))) return '';
  const s = Math.max(0, Math.floor(Number(sec)));
  if (s < 60) return `${s} 秒前`;
  if (s < 3600) return `${Math.floor(s / 60)} 分${s % 60 ? s % 60 + ' 秒' : ''}前`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h} 小时${m ? m + ' 分' : ''}前`;
}

function scanRemain(row: any): string {
  if (row?.remainSec == null) return '—';
  const s = Math.max(0, Number(row.remainSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const bars = row.remain4hBars;
  const t = h ? `${h} 小时${m ? m + ' 分' : ''}` : `${m} 分`;
  return bars != null ? `${t}（约 ${bars} 根 4h）` : t;
}

function scanResultKind(result?: string): string {
  if (result === 'signal_long' || result === 'signal_short' || result === 'arm_nc' || result === 'arm_y15') return 'good';
  if (result === 'no_long') return 'bad';
  if (result === 'margin' || result === 'cash') return 'danger';
  if (result === 'missing') return 'warn';
  return 'warn';
}

function resultFallback(result?: string): string {
  const map: Record<string, string> = {
    signal_long: '符合开多',
    signal_short: '符合开空',
    no_long: '不符合',
    margin: '保证金不足',
    cash: '保证金不足',
    missing: '数据不足',
    skip: '已处理跳过',
    overlap: '重叠减仓或跳过',
    arm_nc: '已挂 NC',
    arm_y15: '已挂 Y15',
  };
  return map[String(result || '')] || '其他';
}

function scanActionType(kind?: string): 'success' | 'info' | 'warning' | 'danger' {
  if (kind === 'open' || kind === 'arm_nc' || kind === 'arm_y15') return 'success';
  if (kind === 'close') return 'warning';
  if (kind === 'abandon' || kind === 'warn' || kind === 'skip') return 'danger';
  return 'info';
}

function scanActionKind(kind?: string): string {
  if (kind === 'open' || kind === 'arm_nc' || kind === 'arm_y15') return 'good';
  if (kind === 'close') return 'warn';
  if (kind === 'abandon' || kind === 'warn' || kind === 'skip') return 'danger';
  return 'info';
}

function scanActionLabel(kind?: string): string {
  const map: Record<string, string> = {
    open: '成交开仓',
    close: '平仓',
    abandon: '放弃',
    warn: '告警',
    skip: '跳过',
    arm_nc: '挂 NC',
    arm_y15: '挂 Y15',
    lifecycle: '启停',
  };
  return map[String(kind || '')] || String(kind || '事件');
}

function tidyReason(reason?: string): string {
  const raw = String(reason || '').trim();
  if (!raw) return '—';
  const parts = raw
    .split(/[；;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const p of parts) {
    if (seen.has(p)) continue;
    seen.add(p);
    unique.push(p);
  }
  return unique.join('；') || '—';
}
</script>

<style scoped>
.lp-scan-dialog__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding-right: 28px;
}
.lp-scan-dialog__header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.lp-scan-view-toggle {
  margin-right: 2px;
}
.lp-scan-universe-slim {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  background: rgba(255, 255, 255, 0.45);
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.lp-scan-dialog__title-main {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-width: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.lp-scan-dialog__gen {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lp-scan {
  display: flex;
  flex-direction: column;
  gap: 22px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  --okx-rise: #0ecb81;
  --okx-fall: #f5465c;
}
.lp-scan-note {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--el-text-color-secondary);
}
.lp-scan-status {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 14px 16px;
  padding: 16px 18px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.55);
  box-shadow: 0 8px 20px rgba(90, 58, 36, 0.06);
}
.lp-scan-stat {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.lp-scan-stat__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.lp-scan-stat__value {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  line-height: 1.5;
}
.lp-scan-stat__value em {
  margin-left: 4px;
  font-style: normal;
  font-weight: 400;
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.lp-scan-stat__value--num {
  font-variant-numeric: tabular-nums;
}
.lp-scan-stat__value--ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lp-scan-kline {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.lp-scan-kline__card {
  padding: 14px 16px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.55);
  box-shadow: 0 8px 20px rgba(90, 58, 36, 0.06);
  min-width: 0;
}
.lp-scan-kline__head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.lp-scan-kline__head strong {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.lp-scan-kline__body {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-regular);
  line-height: 1.65;
}
.lp-scan-kline__sep {
  margin: 0 8px;
  color: var(--el-text-color-secondary);
}
.lp-scan-kline__next {
  display: inline-block;
  margin-left: 12px;
  color: var(--el-text-color-secondary);
}
.lp-scan-banner {
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.6;
  word-break: break-word;
}
.lp-scan-banner--error {
  color: var(--okx-fall);
  background: color-mix(in srgb, var(--okx-fall) 10%, transparent);
}
.lp-scan-sec {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.lp-scan-sec__head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.lp-scan-sec__head p {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  line-height: 1.65;
}
.lp-scan-sec__hint {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
}
.lp-scan-empty {
  padding: 8px 14px;
  text-align: center;
  color: var(--el-text-color-secondary);
  background: rgba(255, 255, 255, 0.45);
  border: 1px dashed rgba(224, 200, 176, 0.45);
  border-radius: 12px;
  line-height: 1.5;
  font-size: 12px;
}
.lp-scan-empty--tight {
  padding: 6px 10px;
  font-size: 12px;
}
.lp-scan-empty--compact {
  padding: 6px 12px;
  font-size: 12px;
  line-height: 1.45;
}
.lp-scan-close {
  padding: 16px 18px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.5);
  box-shadow: 0 8px 20px rgba(90, 58, 36, 0.06);
}
.lp-scan-close + .lp-scan-close {
  margin-top: 0;
}
.lp-scan-close__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  margin-bottom: 14px;
}
.lp-scan-close__when {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.lp-scan-close__when strong {
  font-size: 13px;
  color: var(--el-text-color-primary);
}
.lp-scan-close__when span,
.lp-scan-close__scanned {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.lp-scan-close__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-left: auto;
}
.lp-scan-coins {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.lp-scan-coin {
  min-width: 0;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-blank);
  border-left-width: 3px;
}
.lp-scan-coin.is-clickable {
  cursor: pointer;
  transition: box-shadow 0.15s ease, background 0.15s ease;
}
.lp-scan-coin.is-clickable:hover,
.lp-scan-coin.is-clickable:focus-visible {
  box-shadow: 0 6px 16px rgba(46, 174, 150, 0.14);
  outline: none;
}
.lp-scan-coin.is-good {
  border-left-color: var(--okx-rise);
  background: color-mix(in srgb, var(--okx-rise) 8%, var(--el-bg-color));
}
.lp-scan-coin.is-bad {
  border-left-color: var(--okx-fall);
}
.lp-scan-coin.is-danger {
  border-left-color: var(--okx-fall);
  background: color-mix(in srgb, var(--okx-fall) 8%, var(--el-bg-color));
}
.lp-scan-coin.is-warn {
  border-left-color: #e6a23c;
}
.lp-scan-coin__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}
.lp-scan-coin__sym {
  font-weight: 700;
  color: var(--el-text-color-primary);
  letter-spacing: 0.02em;
}
.lp-scan-coin__reason {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  word-break: break-word;
}
.lp-scan-chip {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  background: var(--el-fill-color);
  color: var(--el-text-color-regular);
}
.lp-scan-chip.is-good {
  background: color-mix(in srgb, var(--okx-rise) 16%, transparent);
  color: var(--okx-rise);
}
.lp-scan-chip.is-bad {
  background: color-mix(in srgb, var(--okx-fall) 14%, transparent);
  color: var(--okx-fall);
}
.lp-scan-chip.is-danger {
  background: color-mix(in srgb, var(--okx-fall) 18%, transparent);
  color: var(--okx-fall);
}
.lp-scan-chip.is-warn {
  background: color-mix(in srgb, #e6a23c 18%, transparent);
  color: #e6a23c;
}
.lp-scan-chip.is-info {
  background: var(--el-fill-color);
  color: var(--el-text-color-regular);
}
.lp-scan-cards {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.lp-scan-card {
  padding: 16px 18px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.55);
  box-shadow: 0 8px 20px rgba(90, 58, 36, 0.06);
}
.lp-scan-card__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}
.lp-scan-card__top strong {
  font-size: 14px;
  color: var(--el-text-color-primary);
}
.lp-scan-metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 14px 28px;
}
.lp-scan-metrics div {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.lp-scan-metrics span {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.lp-scan-metrics b {
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
  word-break: break-word;
}
.lp-scan-card.is-cancelled {
  opacity: 0.55;
  filter: grayscale(0.25);
}
.lp-scan-card.is-cancelled strong,
.lp-scan-card.is-cancelled .lp-scan-metrics b,
.lp-scan-card.is-cancelled .lp-scan-card__note {
  text-decoration: line-through;
}
.lp-scan-card__note {
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 1.65;
  color: var(--el-text-color-secondary);
}
.lp-scan-timeline {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  /* No inner scrollbar: only the dialog body may scroll. Five scan rows fit without a bar. */
  max-height: none;
  overflow: visible;
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.5);
}
.lp-scan-timeline li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 14px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--el-border-color-extra-light);
  line-height: 1.6;
}
.lp-scan-timeline li:last-child {
  border-bottom: 0;
}
.lp-scan-timeline__time {
  flex: 0 0 150px;
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.lp-scan-timeline__text {
  flex: 1 1 220px;
  min-width: 0;
  word-break: break-word;
}
.lp-scan-timeline--loops li {
  padding: 12px 16px;
}

.lp-scan-universe__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.lp-scan-universe__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.lp-scan-universe__item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid rgba(46, 174, 150, 0.22);
  background: rgba(255, 255, 255, 0.55);
}
.lp-scan-universe__sym {
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--el-text-color-primary);
}
.lp-uni-btn {
  --el-button-hover-bg-color: #2e8f7c;
  --el-button-hover-border-color: #2e8f7c;
  --el-button-active-bg-color: #277a6a;
  --el-button-active-border-color: #277a6a;
}
.lp-universe-picker__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.lp-universe-picker__search {
  flex: 1 1 220px;
  min-width: 180px;
}
.lp-universe-picker__count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}
.lp-universe-picker__list {
  max-height: min(58vh, 560px);
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 4px 2px 8px;
}
.lp-universe-picker__row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  background: rgba(255, 255, 255, 0.5);
  cursor: pointer;
}
.lp-universe-picker__row.is-computed,
.lp-universe-picker__row.is-on {
  border-color: rgba(46, 174, 150, 0.45);
  background: color-mix(in srgb, #2EAE96 10%, rgba(255, 255, 255, 0.65));
}
.lp-universe-picker__row .el-checkbox {
  margin-top: 2px;
}
.lp-universe-picker__body {
  flex: 1 1 auto;
  min-width: 0;
}
.lp-universe-picker__top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.lp-universe-picker__inst {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}
.lp-universe-picker__stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

@media (max-width: 900px) {
  .lp-scan-status {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .lp-scan-kline,
  .lp-scan-coins {
    grid-template-columns: 1fr;
  }
  .lp-scan-close__chips {
    margin-left: 0;
  }
  .lp-scan-universe__title {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>

<style>
.lp-scan-dialog {
  width: min(1180px, 96vw) !important;
  max-width: 94vw;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  /* Glass chrome (frost, blur, border, shadow) is applied globally in glass-theme.less */
}
.lp-scan-dialog .el-dialog__body {
  padding: 12px 24px 24px;
  flex: 1 1 auto;
  min-height: 0;
  max-height: none;
  overflow: auto;
}
.lp-scan-dialog .el-dialog__header {
  margin-right: 0;
  padding: 18px 24px 14px;
  flex: 0 0 auto;
}
.lp-universe-picker {
  width: min(920px, 94vw) !important;
  max-width: 94vw;
}
.lp-universe-picker .el-dialog__body {
  padding: 8px 24px 16px;
}
.lp-universe-picker .el-dialog__header {
  margin-right: 0;
  padding: 18px 24px 10px;
}
.lp-universe-picker .el-checkbox.is-disabled {
  cursor: not-allowed;
}
</style>
