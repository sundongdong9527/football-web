<template>
  <section class="sra" :class="{ 'is-reduced': reducedMotion }">
    <div class="sra__panel">
      <div class="sra__meta">
        <div class="sra__meta-left">
          <strong>扫描雷达</strong>
          <span class="sra__phase">{{ phaseLabel }}</span>
        </div>
        <div class="sra__meta-right">
          <span>扫描代币 {{ allCards.length }}</span>
          <span v-if="closeAsOf">· 4h {{ closeAsOf }}</span>
          <span v-if="roundKey">· 轮次 {{ roundKeyShort }}</span>
        </div>
      </div>

      <div ref="boardRef" class="sra__board">
        <div
          v-if="radarOn"
          class="sra__radar"
          :class="'is-wave-' + ((waveIndex % 3) + 1)"
          :style="{ '--sra-radar-ms': radarMs + 'ms' }"
        >
          <i class="sra__radar-trail" />
          <i class="sra__radar-glow" />
          <i class="sra__radar-core" />
        </div>

        <div
          class="sra__grid"
          :style="{
            gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${gridRows}, minmax(0, 1fr))`,
          }"
        >
          <div
            v-for="(card, idx) in allCards"
            :key="card.id"
            class="sra-slot"
          >
            <button
              v-if="slotAlive(card.id)"
              type="button"
              class="sra-chip"
              :class="[
                'is-' + chipCat(card),
                {
                  'is-leaving': leavingIds.has(card.id),
                  'is-fly': phase === 'flyin',
                  'is-swept': sweptIds.has(card.id),
                  'is-ghost': !slotShown(card.id),
                },
              ]"
              :style="chipStyle(card, idx)"
              :title="chipTitle(card)"
              @click="onCardClick(card)"
            >
              <span class="sra-chip__head">
                <span class="sra-chip__px">
                  <em v-if="card.lastPx != null">{{ formatPx(card.lastPx) }}</em>
                </span>
                <span
                  v-if="card.m5Pct != null"
                  class="sra-chip__pct"
                  :class="{
                    'is-up': card.m5Pct > 0,
                    'is-down': card.m5Pct < 0,
                    'is-flat': card.m5Pct === 0,
                  }"
                  :title="'最近已收盘 5m 涨跌幅 ' + formatPct(card.m5Pct)"
                >{{ formatPct(card.m5Pct) }}</span>
              </span>
              <span class="sra-chip__sym">{{ card.symbol }}</span>
              <span v-if="card.finalCat === 'waiting'" class="sra-chip__tag">等信号</span>
              <span v-else-if="card.finalCat && chipCat(card) !== 'scan'" class="sra-chip__tag">{{ catLabel(card.finalCat) }}</span>
            </button>
          </div>
        </div>

        <div v-if="phase === 'hold' && !survivorCount" class="sra__empty">
          本轮没有等信号 / 等触价 / 等确认 / 挂单 / 持仓
        </div>
      </div>

      <div class="sra__legend">
        <span class="sra-leg is-waiting"><i />等信号 {{ countCat('waiting') }}</span>
        <span class="sra-leg is-armed"><i />等触价 {{ countCat('armed') }}</span>
        <span class="sra-leg is-confirm"><i />等确认 {{ countCat('confirm') }}</span>
        <span class="sra-leg is-order"><i />挂单 {{ countCat('order') }}</span>
        <span class="sra-leg is-position"><i />持仓 {{ countCat('position') }}</span>
      </div>

    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { getToken } from '@/utils/auth';

export type LiquidCurvePayload = {
  instId?: string | null;
  symbol?: string | null;
  asOf?: string | null;
  barOpen?: string | null;
  /** t171: set when the token has a local order (pending / position) → open the local-order curve. */
  localOrder?: Record<string, unknown> | null;
};

type FinalCat = 'waiting' | 'armed' | 'confirm' | 'order' | 'position';
type M5Dir = 'up' | 'down' | 'flat' | null;

type Card = {
  id: string;
  instId: string;
  symbol: string;
  seed: number;
  result: string;
  resultText: string;
  reason: string;
  finalCat: FinalCat | null;
  badge: string;
  detail: string;
  asOf?: string | null;
  barOpen?: string | null;
  dieAtWave: number;
  lastPx: number | null;
  m5Dir: M5Dir;
  /** t172: latest closed 5m change %, (close - open) / open * 100. */
  m5Pct: number | null;
  /** t171: local order row snapshot (pending or open position) for this token, if any. */
  localOrder?: Record<string, unknown> | null;
};

const props = defineProps<{
  universe?: { instId: string; symbol: string }[];
  closes?: any[];
  pending?: any[];
  opens?: any[];
  actions?: { kind?: string; instId?: string | null; reason?: string; ts?: string }[];
  klines?: any;
  /** Stable id of the live trading scan round (prefer header.lastLoopAt). */
  roundKey?: string | null;
  active?: boolean;
}>();

const emit = defineEmits<{
  'open-curve': [row: LiquidCurvePayload];
}>();

const reducedMotion = ref(false);
const boardRef = ref<HTMLElement | null>(null);

type Phase = 'idle' | 'clear' | 'flyin' | 'radar' | 'eliminate' | 'hold';
const phase = ref<Phase>('idle');
const waveIndex = ref(0);
const radarOn = ref(false);
const radarMs = 1400;
const visibleIds = ref<string[]>([]);
const leavingIds = ref<Set<string>>(new Set());
const sweptIds = ref<Set<string>>(new Set());
const quoteByInst = ref<Record<string, { lastPx: number | null; m5Dir: M5Dir; m5Pct?: number | null }>>({});
/** t171: close of the latest closed 5m bar fetched for the up/down arrow, used when no last price. */
const closed5mPxMap = ref<Record<string, number | null>>({});

let timer: ReturnType<typeof setTimeout> | null = null;
let sweepTimer: ReturnType<typeof setInterval> | null = null;
let sweepTimers: ReturnType<typeof setTimeout>[] = [];
let playToken = 0;
let lastPlayedRound = '';
let quoteFetchToken = 0;

const WAVE_DEFS = [
  {
    key: 'rule4h',
    label: '雷达 1 · 4h 开仓规则',
    hint: '不符合已收盘 4h 开仓规则的慢慢消失（持仓/挂单链路保留）',
  },
  {
    key: 'skipmiss',
    label: '雷达 2 · 跳过 / 数据不足',
    hint: '跳过、缺 K 线、保证金不足等慢慢消失',
  },
  {
    key: 'inactive',
    label: '雷达 3 · 未进入触价监控',
    hint: '仅有信号或仍在等待池、尚未进入等触价/确认/挂单/持仓的慢慢消失',
  },
] as const;

function shortInst(instId: unknown): string {
  return String(instId ?? '').replace(/-USDT-SWAP$/i, '') || '—';
}

function seedOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % 1000;
}

function tidy(reason?: string): string {
  const raw = String(reason || '').trim();
  if (!raw) return '';
  return raw
    .split(/[；;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((v, i, a) => a.indexOf(v) === i)
    .join('；');
}

function resultIsMatch(result: string): boolean {
  return result === 'signal_long' || result === 'signal_short' || result === 'arm_y15' || result === 'arm_nc';
}

function isOnExchange(row: any): boolean {
  if (row?.onExchange === true) return true;
  if (row?.onExchange === false) return false;
  return String(row?.exchOrdId ?? '').trim() !== '';
}

function truthy(v: unknown): boolean {
  return v === true || v === 1 || v === '1' || v === 'true';
}

function numOrNull(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function formatPx(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (a >= 1) return v.toFixed(4);
  if (a >= 0.01) return v.toFixed(5);
  return v.toPrecision(4);
}

function formatPct(v: number): string {
  const s = Math.abs(v).toFixed(2);
  if (v > 0) return `+${s}%`;
  if (v < 0) return `-${s}%`;
  return '0.00%';
}

function m5DirLabel(d: M5Dir): string {
  if (d === 'up') return '上升';
  if (d === 'down') return '下降';
  if (d === 'flat') return '平盘';
  return '—';
}

const closeGroup = computed(() => {
  const list = Array.isArray(props.closes) ? props.closes : [];
  return list[0] || null;
});

const closeAsOf = computed(() => String(closeGroup.value?.asOf || '') || '');

const roundKeyShort = computed(() => {
  const k = String(props.roundKey || '').trim();
  if (!k) return '';
  return k.length > 19 ? k.slice(5, 19) : k;
});

const klinePxMap = computed(() => {
  const map = new Map<string, number | null>();
  const rows = Array.isArray(props.klines?.symbols) ? props.klines.symbols : [];
  for (const row of rows) {
    const id = String(row?.instId || '').trim();
    if (!id) continue;
    map.set(id, numOrNull(row?.lastPx));
  }
  return map;
});

/** t171: fallback price = latest scan action price recorded for the token. */
const actionPxMap = computed(() => {
  const map = new Map<string, number>();
  for (const a of props.actions || []) {
    const id = String(a?.instId || '').trim();
    const px = numOrNull((a as any)?.px);
    // actions are newest first: keep the first (latest) price per token.
    if (id && px != null && px > 0 && !map.has(id)) map.set(id, px);
  }
  return map;
});

function fallbackPx(instId: string, rowPx?: unknown): number | null {
  const k = klinePxMap.value.get(instId);
  if (k != null) return k;
  const c = closed5mPxMap.value[instId];
  if (c != null) return c;
  const r = numOrNull(rowPx);
  if (r != null) return r;
  return actionPxMap.value.get(instId) ?? null;
}

const gateOkSet = computed(() => {
  const set = new Set<string>();
  for (const a of props.actions || []) {
    if (String(a.kind || '') === 'entry_gate_ok') {
      const id = String(a.instId || '').trim();
      if (id) set.add(id);
    }
  }
  return set;
});

/**
 * 等确认：已触价，但还没等到 2 根目标方向的 5m（入场门尚未通过）。
 * 已闩门 / entry_gate_ok 的不算等确认。
 */
function isWaitingConfirm(row: any, instId: string): boolean {
  // 策略触价：信号后已收盘 5m 高低点碰过锁定的 Y15 目标价（服务端 entryTargetTouched）。
  // 不用当前最新价 touchedLimit，价格离开目标后它会变回 false。
  if (!truthy(row?.entryTargetTouched)) return false;
  if (truthy(row?.entryGateLatched)) return false;
  if (truthy(row?.limitFrozenByGate)) return false;
  if (gateOkSet.value.has(instId)) return false;
  return true;
}

function entryGatePassed(row: any, instId: string): boolean {
  return truthy(row?.entryGateLatched) || truthy(row?.limitFrozenByGate) || gateOkSet.value.has(instId);
}

const allCards = computed<Card[]>(() => {
  const map = new Map<string, Card>();
  const uni = Array.isArray(props.universe) ? props.universe : [];
  for (const u of uni) {
    const instId = String(u.instId || '').trim();
    if (!instId) continue;
    const q = quoteByInst.value[instId];
    map.set(instId, {
      id: instId,
      instId,
      symbol: String(u.symbol || shortInst(instId)),
      seed: seedOf(instId),
      result: '',
      resultText: '',
      reason: '',
      finalCat: null,
      badge: '扫描中',
      detail: '等待雷达筛选',
      asOf: closeGroup.value?.asOf ?? null,
      barOpen: closeGroup.value?.barOpen ?? null,
      dieAtWave: 2,
      lastPx: q?.lastPx ?? fallbackPx(instId),
      m5Dir: q?.m5Dir ?? null,
      m5Pct: q?.m5Pct ?? null,
    });
  }

  const evalCoins = Array.isArray(closeGroup.value?.coins) ? closeGroup.value.coins : [];
  for (const row of evalCoins) {
    const instId = String(row?.instId || '').trim();
    if (!instId) continue;
    const result = String(row?.result || '');
    if (!map.has(instId)) {
      const q = quoteByInst.value[instId];
      map.set(instId, {
        id: instId,
        instId,
        symbol: String(row?.symbol || shortInst(instId)),
        seed: seedOf(instId),
        result: '',
        resultText: '',
        reason: '',
        finalCat: null,
        badge: '扫描中',
        detail: '',
        asOf: closeGroup.value?.asOf ?? null,
        barOpen: closeGroup.value?.barOpen ?? row?.barOpen ?? null,
        dieAtWave: 2,
        lastPx: q?.lastPx ?? fallbackPx(instId),
        m5Dir: q?.m5Dir ?? null,
        m5Pct: q?.m5Pct ?? null,
      });
    }
    const card = map.get(instId)!;
    card.result = result;
    card.resultText = String(row?.resultText || '');
    card.reason = tidy(row?.reason);
    card.asOf = closeGroup.value?.asOf ?? null;
    card.barOpen = closeGroup.value?.barOpen ?? row?.barOpen ?? null;
    card.badge = card.resultText || result || '评估';
    card.detail = card.reason || card.detail;

    if (resultIsMatch(result)) {
      card.dieAtWave = 2;
      card.badge = card.resultText || '符合 · 待武装';
    } else if (result === 'no_signal' || result === 'no_long') {
      card.dieAtWave = 0;
      card.badge = card.resultText || '不符合';
    } else if (result === 'skip' || result === 'missing' || result === 'margin' || result === 'cash') {
      card.dieAtWave = 1;
      card.badge = card.resultText || result;
    } else if (result) {
      card.dieAtWave = 0;
    }
  }

  for (const row of props.pending || []) {
    const instId = String(row?.instId || '').trim();
    if (!instId) continue;
    const symbol = String(row?.symbol || shortInst(instId));
    if (!map.has(instId)) {
      const q = quoteByInst.value[instId];
      map.set(instId, {
        id: instId,
        instId,
        symbol,
        seed: seedOf(instId),
        result: '',
        resultText: '',
        reason: '',
        finalCat: null,
        badge: '',
        detail: '',
        dieAtWave: Number.POSITIVE_INFINITY,
        lastPx: q?.lastPx ?? fallbackPx(instId, row?.lastPx),
        m5Dir: q?.m5Dir ?? null,
        m5Pct: q?.m5Pct ?? null,
      });
    }
    const card = map.get(instId)!;
    card.dieAtWave = Number.POSITIVE_INFINITY;
    // t171: same row shape the 本地订单 tab builds for a pending order (pendingLocalRows).
    card.localOrder = {
      status: 'PENDING',
      sleeve: String(row?.sleeve ?? '').trim() || undefined,
      instId,
      side: row?.side ?? 'LONG',
      openPrice: row?.limitPx,
      openTime: row?.signalTime,
      closeTime: null,
      windowEnd: row?.windowEnd,
      exchangeOrdId: row?.exchOrdId,
      onExchange: row?.onExchange === true || String(row?.exchOrdId ?? '').trim() !== '',
      localHoldReason:
        row?.localHoldReason != null && String(row.localHoldReason).trim() !== ''
          ? String(row.localHoldReason).trim()
          : null,
    };
    const hold = String(row?.localHoldReason || '').trim();
    const note = String(row?.note || '').trim();
    const px = numOrNull(row?.lastPx);
    if (px != null) card.lastPx = px;

    if (isOnExchange(row)) {
      card.finalCat = 'order';
      card.badge = '挂单';
      card.detail = note || `限价 ${row?.limitPx ?? '—'} · 已挂交易所`;
    } else if (entryGatePassed(row, instId)) {
      // 确认已过、限价还在本地、尚未上交易所 → 归入挂单（不新增第五色，也不叫等触价/等确认）
      card.finalCat = 'order';
      card.badge = '挂单 · 本地';
      card.detail =
        note ||
        hold ||
        `确认已过、限价还在本地、尚未上交易所 · 限价 ${row?.limitPx ?? '—'}`;
    } else if (isWaitingConfirm(row, instId)) {
      card.finalCat = 'confirm';
      card.badge = '等确认';
      card.detail = note || '已触及目标，等待连续 2 根已收盘同向 5m';
    } else {
      // 未触价、未上交易所、门未过 → 等触价
      card.finalCat = 'armed';
      card.badge = hold
        ? '等触价 · 本地盯'
        : truthy(row?.approachedLimit)
          ? '等触价 · 接近'
          : '等触价';
      card.detail = hold || note || '本地监控，等待触价';
    }
  }

  for (const row of props.opens || []) {
    const instId = String(row?.instId || '').trim();
    if (!instId) continue;
    const symbol = String(row?.symbol || shortInst(instId));
    if (!map.has(instId)) {
      const q = quoteByInst.value[instId];
      map.set(instId, {
        id: instId,
        instId,
        symbol,
        seed: seedOf(instId),
        result: '',
        resultText: '',
        reason: '',
        finalCat: null,
        badge: '',
        detail: '',
        dieAtWave: Number.POSITIVE_INFINITY,
        lastPx: q?.lastPx ?? fallbackPx(instId, row?.lastPx),
        m5Dir: q?.m5Dir ?? null,
        m5Pct: q?.m5Pct ?? null,
      });
    }
    const card = map.get(instId)!;
    card.dieAtWave = Number.POSITIVE_INFINITY;
    // t171: same row shape the 本地订单 tab builds for an open position (openRowToLocal).
    card.localOrder = {
      status: 'OPEN',
      id: String(row?.id ?? '').trim() || undefined,
      sleeve: String(row?.sleeve ?? '').trim() || undefined,
      instId,
      side: row?.side ?? 'LONG',
      openPrice: row?.openPrice ?? row?.avgPx,
      openTime: row?.openTime ?? row?.cTime,
      closeTime: null,
      stop: row?.stop,
      hardStopDeferred: row?.hardStopDeferred === true,
      tp: row?.tp,
    };
    card.finalCat = 'position';
    card.badge = String(row?.sleeve || '持仓');
    const sl = row?.stop != null ? String(row.stop) : '—';
    const tp = row?.tp != null ? String(row.tp) : '无固定止盈';
    card.detail = `开仓 ${row?.openPrice ?? '—'} · 止损 ${sl} · 止盈 ${tp}`;
    const px = numOrNull(row?.lastPx);
    if (px != null) card.lastPx = px;
  }

  // t173: 等信号 = latest closed-4h eval is no signal, and the coin is not pending and not an open position.
  // Signal coins that did not enter touch monitoring (same-coin position/pending, gates, caps) keep disappearing.
  for (const card of map.values()) {
    if (card.finalCat != null) continue;
    if (card.result === 'no_signal' || card.result === 'no_long') {
      card.finalCat = 'waiting';
      card.dieAtWave = Number.POSITIVE_INFINITY;
      card.badge = '等信号';
      card.detail = card.reason || '最近一次已收盘 4h 无开仓信号，等待下一根 4h 信号';
    }
  }

  // Stable order by seed so grid slots never reshuffle when others vanish.
  return [...map.values()].sort((a, b) => a.seed - b.seed || a.symbol.localeCompare(b.symbol));
});

const gridCols = computed(() => {
  const n = Math.max(1, allCards.value.length || 24);
  if (n <= 4) return n;
  if (n <= 8) return 4;
  if (n <= 12) return 4;
  if (n <= 18) return 6;
  return 6;
});

const gridRows = computed(() => {
  const n = Math.max(1, allCards.value.length || 24);
  return Math.max(1, Math.ceil(n / gridCols.value));
});

const survivorCount = computed(() => allCards.value.filter((c) => c.finalCat != null).length);

const phaseLabel = computed(() => {
  if (phase.value === 'idle') return '等待扫描轮次…';
  if (phase.value === 'clear') return '清空面板…';
  if (phase.value === 'flyin') return '代币飞入…';
  if (phase.value === 'radar' || phase.value === 'eliminate') {
    const w = WAVE_DEFS[waveIndex.value];
    return w ? w.label : '雷达扫描…';
  }
  if (phase.value === 'hold') return '本轮结果 · 等信号 / 等触价 / 等确认 / 挂单 / 持仓';
  return '';
});

function catLabel(cat: FinalCat): string {
  if (cat === 'waiting') return '等信号';
  if (cat === 'armed') return '等触价';
  if (cat === 'confirm') return '等确认';
  if (cat === 'order') return '挂单';
  return '持仓';
}

function countCat(cat: FinalCat): number {
  if (phase.value === 'hold') {
    return allCards.value.filter((c) => c.finalCat === cat && visibleIds.value.includes(c.id)).length;
  }
  return allCards.value.filter((c) => c.finalCat === cat).length;
}

/** t170: cards whose status color was revealed when a radar wave passed their row. */
const revealedIds = ref<Set<string>>(new Set());

function chipCat(card: Card): string {
  // t173: 等信号 stays the same white glass as the initial fly-in.
  if (!card.finalCat || card.finalCat === 'waiting') return 'scan';
  if (revealedIds.value.has(card.id)) return card.finalCat;
  // Fallback: if the round reached the result without a sweep marking it, still show its color.
  if (phase.value === 'hold') return card.finalCat;
  return 'scan';
}

function revealSwept(ids: Set<string>) {
  if (!ids.size) return;
  const next = new Set(revealedIds.value);
  let changed = false;
  for (const id of ids) {
    const c = allCards.value.find((x) => x.id === id);
    // t173: 等触价 turns light blue when the wave passes its row; 等信号 never changes.
    if (c && c.finalCat && c.finalCat !== 'waiting' && !next.has(id)) {
      next.add(id);
      changed = true;
    }
  }
  if (changed) revealedIds.value = next;
}

function slotAlive(id: string): boolean {
  // Keep DOM node in grid for slots that have flown in at least once this round
  // and have not finished leaving; during clear before flyin, empty.
  if (phase.value === 'idle' || phase.value === 'clear') {
    return visibleIds.value.includes(id) || leavingIds.value.has(id);
  }
  return visibleIds.value.includes(id) || leavingIds.value.has(id);
}

function slotShown(id: string): boolean {
  return visibleIds.value.includes(id) && !leavingIds.value.has(id);
}

function chipStyle(card: Card, idx: number) {
  const delay = (idx % 24) * 18;
  return {
    '--sra-delay': `${delay}ms`,
  } as Record<string, string>;
}

function chipTitle(card: Card): string {
  const bits = [
    card.symbol,
    card.badge,
    card.lastPx != null ? `现价 ${formatPx(card.lastPx)}` : '',
    card.m5Pct != null ? `近5m ${formatPct(card.m5Pct)}` : '',
    card.detail,
  ].filter(Boolean);
  return bits.join(' · ');
}

function clearTimer() {
  if (timer != null) {
    clearTimeout(timer);
    timer = null;
  }
}

function clearSweep() {
  if (sweepTimer != null) {
    clearInterval(sweepTimer);
    sweepTimer = null;
  }
  for (const t of sweepTimers) clearTimeout(t);
  sweepTimers = [];
  sweptIds.value = new Set();
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      resolve();
    }, ms);
  });
}

function stopPlay() {
  playToken += 1;
  clearTimer();
  clearSweep();
  radarOn.value = false;
  leavingIds.value = new Set();
}

async function runRadarWave(token: number, wi: number, slow: boolean) {
  waveIndex.value = wi;
  phase.value = 'radar';
  radarOn.value = true;
  sweptIds.value = new Set();

  const cards = allCards.value;
  const cols = gridCols.value;
  const rows = Math.max(1, Math.ceil(cards.length / cols));
  const duration = slow ? 200 : radarMs;
  // t171: the beam travels from the top to ~96% of the board during `duration`.
  // Light row r when the beam reaches that row's vertical center, so every row
  // (including the last one) is lit while the beam is on it, and the last row
  // stays lit for a moment instead of being cleared in the same tick.
  const rowCount = Math.max(1, rows);
  clearSweep();
  const lightRow = (r: number) => {
    if (token !== playToken) return;
    const hit = new Set<string>();
    for (let i = 0; i < cards.length; i++) {
      if (Math.floor(i / cols) === r && visibleIds.value.includes(cards[i].id)) {
        hit.add(cards[i].id);
      }
    }
    sweptIds.value = hit;
    // Color change happens the moment the wave passes this row.
    revealSwept(hit);
  };
  const timers: ReturnType<typeof setTimeout>[] = [];
  for (let r = 0; r < rowCount; r++) {
    const at = Math.round((duration * ((r + 0.5) / rowCount)) / 0.96);
    timers.push(setTimeout(() => lightRow(r), Math.min(at, duration)));
  }
  sweepTimers = timers;

  await wait(duration + (slow ? 60 : 320));
  if (token !== playToken || props.active === false) return;
  radarOn.value = false;
  clearSweep();

  phase.value = 'eliminate';
  const doomed = visibleIds.value.filter((id) => {
    const c = allCards.value.find((x) => x.id === id);
    return c != null && c.finalCat == null && c.dieAtWave === wi;
  });
  if (doomed.length) {
    leavingIds.value = new Set(doomed);
    await wait(slow ? 120 : 850);
    if (token !== playToken || props.active === false) return;
    // Remove from visible but keep grid slot empty (slotAlive false → empty cell)
    const drop = new Set(doomed);
    visibleIds.value = visibleIds.value.filter((id) => !drop.has(id));
    leavingIds.value = new Set();
    await wait(slow ? 60 : 180);
  } else {
    await wait(slow ? 60 : 160);
  }
}

async function playRound(token: number) {
  const slow = reducedMotion.value;
  const cards = allCards.value;
  const ids = cards.map((c) => c.id);

  // 1) slowly clear previous hold/result
  phase.value = 'clear';
  radarOn.value = false;
  clearSweep();
  if (visibleIds.value.length) {
    leavingIds.value = new Set(visibleIds.value);
    await wait(slow ? 120 : 900);
    if (token !== playToken || props.active === false) return;
    visibleIds.value = [];
    leavingIds.value = new Set();
    await wait(slow ? 80 : 240);
    if (token !== playToken || props.active === false) return;
  } else {
    await wait(slow ? 40 : 120);
  }

  // 2) fly in all scan tokens into fixed slots
  revealedIds.value = new Set();
  phase.value = 'flyin';
  visibleIds.value = [...ids];
  await wait(slow ? 200 : Math.min(1400, 420 + ids.length * 28));
  if (token !== playToken || props.active === false) return;

  // 3) three radar waves
  for (let wi = 0; wi < WAVE_DEFS.length; wi++) {
    if (token !== playToken || props.active === false) return;
    await runRadarWave(token, wi, slow);
  }

  if (token !== playToken || props.active === false) return;
  const stray = visibleIds.value.filter((id) => {
    const c = allCards.value.find((x) => x.id === id);
    return !c || c.finalCat == null;
  });
  if (stray.length) {
    leavingIds.value = new Set(stray);
    await wait(slow ? 100 : 700);
    if (token !== playToken || props.active === false) return;
    const drop = new Set(stray);
    visibleIds.value = visibleIds.value.filter((id) => !drop.has(id));
    leavingIds.value = new Set();
  }

  phase.value = 'hold';
  // Stay on result until next scan round — do NOT loop.
}

function roundMs(key: string): number {
  const s = key.replace(/^loop:/, '').replace(' ', 'T');
  const ms = Date.parse(s + '+08:00');
  return Number.isFinite(ms) ? ms : Number.NaN;
}

function maybePlayForRound() {
  if (props.active === false) return;
  const key = String(props.roundKey || '').trim();
  // No real scan round yet: wait, do not play.
  if (!key) return;
  // Same scan round: never restart. New lastLoopAt (or first open) plays once, then holds.
  if (key === lastPlayedRound) return;
  // Older round than the one already shown (stale/out-of-order data): ignore.
  if (lastPlayedRound) {
    const a = roundMs(key);
    const b = roundMs(lastPlayedRound);
    if (Number.isFinite(a) && Number.isFinite(b) && a < b) return;
  }
  lastPlayedRound = key;
  stopPlay();
  const token = playToken;
  // Keep previous survivors visible so playRound's slow-clear can animate them away.
  // First open starts with empty visibleIds already.
  leavingIds.value = new Set();
  void playRound(token);
}

function onCardClick(card: Card) {
  // t171: click opens the curve directly; no selection hint below the panel.
  emitCurve(card);
}

function emitCurve(card: Card) {
  emit('open-curve', {
    instId: card.instId || null,
    symbol: card.symbol || null,
    asOf: card.asOf ?? closeGroup.value?.asOf ?? null,
    barOpen: card.barOpen ?? closeGroup.value?.barOpen ?? null,
    localOrder: card.localOrder ?? null,
  });
}

async function refreshQuotes() {
  const token = ++quoteFetchToken;
  const instIds = allCards.value.map((c) => c.instId);
  const next: Record<string, { lastPx: number | null; m5Dir: M5Dir }> = { ...quoteByInst.value };

  for (const id of instIds) {
    const px = klinePxMap.value.get(id) ?? next[id]?.lastPx ?? closed5mPxMap.value[id] ?? null;
    next[id] = { lastPx: px, m5Dir: next[id]?.m5Dir ?? null, m5Pct: next[id]?.m5Pct ?? null };
  }
  quoteByInst.value = next;

  const start5m = String(props.klines?.lastClosed5mOpen || '').trim();
  if (!start5m || !instIds.length) return;

  const auth = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth) headers.authorization = String(auth);

  const queue = async (instId: string) => {
    try {
      const res = await fetch('/api/okx/okxHistoryCurveDetailByStart', {
        method: 'POST',
        headers,
        cache: 'no-store',
        body: JSON.stringify({
          instId,
          startTime: start5m,
          barType: '5m',
          limit: 2,
        }),
      });
      if (!res.ok) return;
      const body = await res.json();
      const data = (body as any)?.data ?? body;
      const rows = Array.isArray(data?.klineData) ? data.klineData : [];
      if (!rows.length) return;
      // Prefer the bar matching lastClosed5mOpen; else last row.
      let bar = rows[rows.length - 1];
      for (const r of rows) {
        if (String(r?.dtime || '').startsWith(start5m.slice(0, 16)) || String(r?.dtime || '') === start5m) {
          bar = r;
          break;
        }
      }
      const o = numOrNull(bar?.open ?? bar?.o);
      const c = numOrNull(bar?.close ?? bar?.c);
      let dir: M5Dir = null;
      let pct: number | null = null;
      if (o != null && c != null) {
        dir = c > o ? 'up' : c < o ? 'down' : 'flat';
        // t172: closed 5m change vs its own open; skip a bar that is not yet closed.
        const confirmed = bar?.confirm == null || String(bar?.confirm) === '1' || bar?.confirm === true;
        if (o > 0 && confirmed) pct = ((c - o) / o) * 100;
      }
      if (token !== quoteFetchToken) return;
      if (c != null) closed5mPxMap.value = { ...closed5mPxMap.value, [instId]: c };
      const px = klinePxMap.value.get(instId) ?? next[instId]?.lastPx ?? c ?? null;
      next[instId] = { lastPx: px, m5Dir: dir, m5Pct: pct ?? next[instId]?.m5Pct ?? null };
      quoteByInst.value = { ...next };
    } catch {
      /* ignore read-only quote failures */
    }
  };

  const concurrency = 6;
  let i = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (i < instIds.length && token === quoteFetchToken) {
      const id = instIds[i++];
      await queue(id);
    }
  });
  await Promise.all(workers);
}

watch(
  () => props.active,
  (v) => {
    if (v === false) {
      stopPlay();
      visibleIds.value = [];
      phase.value = 'idle';
      lastPlayedRound = '';
    } else {
      maybePlayForRound();
      void refreshQuotes();
    }
  },
);

watch(
  () => String(props.roundKey || ''),
  () => {
    if (props.active === false) return;
    maybePlayForRound();
    void refreshQuotes();
  },
);

watch(
  () => String(props.klines?.lastClosed5mOpen || ''),
  (v, old) => {
    if (props.active === false || !v || v === old) return;
    // t172: a new 5m bar closed → refresh the 5m change %.
    void refreshQuotes();
  },
);

watch(
  () => props.klines,
  () => {
    if (props.active === false) return;
    // Update prices without replaying animation.
    const next = { ...quoteByInst.value };
    for (const [id, px] of klinePxMap.value.entries()) {
      next[id] = { lastPx: px ?? next[id]?.lastPx ?? closed5mPxMap.value[id] ?? null, m5Dir: next[id]?.m5Dir ?? null, m5Pct: next[id]?.m5Pct ?? null };
    }
    quoteByInst.value = next;
  },
);

onMounted(() => {
  try {
    reducedMotion.value = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
  } catch {
    reducedMotion.value = false;
  }
  if (props.active !== false) {
    maybePlayForRound();
    void refreshQuotes();
  }
});

onBeforeUnmount(() => {
  stopPlay();
  quoteFetchToken += 1;
});
</script>

<style scoped>
.sra {
  display: flex;
  flex-direction: column;
  min-height: 520px;
}
.sra__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1;
  min-height: 520px;
  padding: 16px 18px 14px;
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.72);
  background:
    radial-gradient(1200px 420px at 50% -10%, rgba(64, 158, 255, 0.12), transparent 60%),
    linear-gradient(160deg, rgba(255, 255, 255, 0.7), rgba(255, 248, 240, 0.42)),
    rgba(255, 255, 255, 0.36);
  box-shadow: 0 14px 32px rgba(90, 58, 36, 0.08);
  backdrop-filter: blur(14px);
  overflow: hidden;
}
.sra__meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.sra__meta-left {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}
.sra__meta-left strong {
  font-size: 15px;
  color: var(--el-text-color-primary);
}
.sra__phase {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.sra__meta-right {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}
.sra__board {
  position: relative;
  flex: 1;
  min-height: 380px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.55);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0.08)),
    rgba(20, 40, 70, 0.03);
  overflow: hidden;
}
.sra__radar {
  pointer-events: none;
  position: absolute;
  left: 0;
  right: 0;
  top: -10px;
  height: 10px;
  z-index: 3;
  --sra-beam-a: 0, 200, 255;
  --sra-beam-b: 120, 90, 255;
  --sra-beam-c: 255, 80, 200;
  animation: sra-radar-sweep var(--sra-radar-ms, 1400ms) linear forwards;
}
.sra__radar.is-wave-2 {
  --sra-beam-a: 255, 190, 40;
  --sra-beam-b: 255, 110, 60;
  --sra-beam-c: 255, 70, 150;
}
.sra__radar.is-wave-3 {
  --sra-beam-a: 170, 110, 255;
  --sra-beam-b: 70, 150, 255;
  --sra-beam-c: 40, 230, 220;
}
/* 拖尾：细线上方渐隐的彩色余光 */
.sra__radar-trail {
  position: absolute;
  left: 0;
  right: 0;
  top: 3px;
  bottom: 2px;
  background: linear-gradient(
    180deg,
    rgba(var(--sra-beam-b), 0) 0%,
    rgba(var(--sra-beam-b), 0.25) 50%,
    rgba(var(--sra-beam-a), 0.6) 100%
  );
}
/* 光晕：围绕细亮芯的彩色辉光 */
.sra__radar-glow {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -2px;
  height: 6px;
  background: linear-gradient(
    90deg,
    rgba(var(--sra-beam-a), 0.55),
    rgba(var(--sra-beam-b), 0.6) 50%,
    rgba(var(--sra-beam-c), 0.55)
  );
  filter: blur(2px);
}
/* 亮芯：2px 细线 */
.sra__radar-core {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  border-radius: 2px;
  background: linear-gradient(
    90deg,
    rgb(var(--sra-beam-a)) 0%,
    #ffffff 25%,
    rgb(var(--sra-beam-b)) 50%,
    #ffffff 75%,
    rgb(var(--sra-beam-c)) 100%
  );
  background-size: 200% 100%;
  box-shadow:
    0 0 2px rgba(255, 255, 255, 0.95),
    0 0 4px rgba(var(--sra-beam-a), 0.95),
    0 0 6px rgba(var(--sra-beam-c), 0.7);
  animation: sra-radar-shimmer 0.9s linear infinite;
}
.sra__grid {
  position: relative;
  z-index: 2;
  display: grid;
  gap: 10px;
  padding: 14px;
  width: 100%;
  height: 100%;
  min-height: 360px;
  box-sizing: border-box;
  align-content: stretch;
  justify-content: stretch;
}
.sra-slot {
  min-width: 0;
  min-height: 0;
  display: flex;
}
.sra__empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  z-index: 1;
  pointer-events: none;
}
.sra-chip {
  appearance: none;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 2px;
  flex: 1;
  width: 100%;
  min-height: 64px;
  padding: 8px 10px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.75);
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.38));
  box-shadow: 0 8px 18px rgba(60, 40, 20, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(10px) saturate(1.2);
  -webkit-backdrop-filter: blur(10px) saturate(1.2);
  color: #1b2735;
  cursor: pointer;
  text-align: left;
  transition:
    transform 0.45s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.45s ease,
    filter 0.45s ease,
    box-shadow 0.25s ease,
    border-color 0.25s ease,
    background 0.25s ease;
}
.sra-chip.is-fly {
  animation: sra-fly-in 0.42s cubic-bezier(0.16, 1, 0.3, 1) both;
  animation-delay: var(--sra-delay, 0ms);
}
.sra-chip.is-leaving {
  opacity: 0;
  transform: translateY(14px) scale(0.86);
  filter: blur(5px);
  pointer-events: none;
}
.sra-chip.is-ghost {
  opacity: 0;
  pointer-events: none;
}
/* t171: mouse hover shows the same highlight as a radar sweep. */
.sra-chip:hover:not(.is-leaving):not(.is-ghost),
.sra-chip.is-swept {
  border-color: rgba(120, 220, 255, 0.95);
  box-shadow:
    0 0 0 1px rgba(120, 220, 255, 0.55),
    0 10px 22px rgba(64, 180, 255, 0.28),
    inset 0 0 18px rgba(120, 220, 255, 0.22);
  filter: brightness(1.12) saturate(1.15);
  transform: translateY(-2px) scale(1.03);
}
.sra-chip__head {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  min-height: 16px;
}
/* t172: price is always visible and larger; 5m change shown as %. */
.sra-chip__px {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  opacity: 1;
  line-height: 1;
  color: #1b2735;
}
.sra-chip__px em {
  font-style: normal;
  font-weight: 700;
}
.sra-chip__pct {
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  white-space: nowrap;
  color: #4b5968;
}
.sra-chip__pct.is-up { color: #0a7d58; }
.sra-chip__pct.is-down { color: #c2410c; }
.sra-chip__pct.is-flat { color: #4b5968; }
.sra-chip__arrow {
  font-style: normal;
  font-size: 9px;
}
.sra-chip__px.is-up {
  color: #0a7d58;
}
.sra-chip__px.is-down {
  color: #c2410c;
}
.sra-chip__px.is-flat {
  color: #4b5968;
}
.sra-chip__sym {
  font-weight: 800;
  font-size: 13px;
  letter-spacing: 0.02em;
  color: inherit;
}
.sra-chip__tag {
  font-size: 11px;
  font-weight: 700;
  opacity: 1;
}
.sra-chip.is-scan {
  border-color: rgba(140, 160, 185, 0.6);
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.72), rgba(226, 236, 248, 0.4));
  color: #1b2735;
}
/* t173: 等信号 keeps the white glass of the initial fly-in. */
.sra-chip.is-waiting {
  border-color: rgba(140, 160, 185, 0.6);
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.72), rgba(226, 236, 248, 0.4));
  color: #1b2735;
}
/* t173: 等触价 is light blue glass. */
.sra-chip.is-armed {
  border-color: rgba(96, 165, 250, 0.7);
  box-shadow: 0 8px 18px rgba(96, 165, 250, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.85);
  background: linear-gradient(160deg, rgba(191, 219, 254, 0.66), rgba(147, 197, 253, 0.36));
  color: #0b3a6e;
}
.sra-chip.is-confirm {
  border-color: rgba(240, 160, 32, 0.75);
  box-shadow: 0 8px 18px rgba(240, 160, 32, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.85);
  background: linear-gradient(160deg, rgba(255, 214, 130, 0.66), rgba(245, 180, 70, 0.36));
  color: #5a3500;
}
.sra-chip.is-order {
  border-color: rgba(18, 184, 134, 0.7);
  box-shadow: 0 8px 18px rgba(18, 184, 134, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.85);
  background: linear-gradient(160deg, rgba(140, 230, 200, 0.62), rgba(60, 200, 160, 0.34));
  color: #06402f;
}
.sra-chip.is-position {
  border-color: rgba(132, 94, 247, 0.7);
  box-shadow: 0 8px 18px rgba(132, 94, 247, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.85);
  background: linear-gradient(160deg, rgba(196, 176, 255, 0.64), rgba(150, 120, 245, 0.36));
  color: #2a1466;
}
.sra__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}
.sra-leg {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.sra-leg i {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  display: inline-block;
}
.sra-leg.is-waiting i {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.95), rgba(226, 236, 248, 0.8));
  border: 1px solid rgba(140, 160, 185, 0.7);
  box-sizing: border-box;
}
.sra-leg.is-armed i {
  background: linear-gradient(160deg, rgba(191, 219, 254, 0.95), rgba(147, 197, 253, 0.8));
  border: 1px solid rgba(96, 165, 250, 0.7);
  box-sizing: border-box;
}
.sra-leg.is-confirm i { background: #f0a020; }
.sra-leg.is-order i { background: #12b886; }
.sra-leg.is-position i { background: #845ef7; }
.sra__selected {
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.sra__curve-btn {
  appearance: none;
  border: 1px solid rgba(64, 158, 255, 0.35);
  background: rgba(64, 158, 255, 0.1);
  color: #2f6fed;
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 12px;
  cursor: pointer;
}

.sra.is-reduced .sra-chip.is-fly,
.sra.is-reduced .sra__radar {
  animation: none !important;
}

@keyframes sra-radar-shimmer {
  0% { background-position: 0% 0; }
  100% { background-position: 200% 0; }
}
@keyframes sra-radar-sweep {
  0% { top: -10px; opacity: 0; }
  8% { opacity: 1; }
  100% { top: 96%; opacity: 0.75; }
}
@keyframes sra-fly-in {
  0% {
    opacity: 0;
    transform: translateY(-28px) scale(0.6) rotate(-3deg);
    filter: blur(5px);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1) rotate(0);
    filter: blur(0);
  }
}

@media (max-width: 900px) {
  .sra,
  .sra__panel {
    min-height: 420px;
  }
  .sra__board {
    min-height: 300px;
  }
  .sra__grid {
    gap: 8px;
    padding: 10px;
    min-height: 280px;
  }
}
</style>
