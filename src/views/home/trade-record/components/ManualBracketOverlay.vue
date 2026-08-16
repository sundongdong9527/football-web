<script lang="ts">
export const MANUAL_LEVERAGES = [5, 10, 20, 50, 100] as const;
export const DEFAULT_MANUAL_LEVERAGE = 10;
</script>

<script setup lang="ts">
/** TradingView 风格括号单：入场线 + 止盈/止损色带，整区可拖（限价），止盈/止损线可单独拖 */
import { computed, ref, watch } from 'vue';

export type ManualBracketStatus = 'PENDING' | 'OPEN';

export type ManualBracketOrder = {
  id: string;
  side: 'LONG' | 'SHORT';
  openPrice: number;
  tpPrice: number;
  slPrice: number;
  draft?: boolean;
  status?: ManualBracketStatus;
  leverage?: number;
};

export type BracketDragKind = 'tp' | 'sl' | 'entry' | 'body';

const props = defineProps<{
  orders: ManualBracketOrder[];
  priceToY: (price: number) => number | null;
  plotLeft: number;
  plotWidth: number;
  /** 父组件确认请求进行中 */
  confirming?: boolean;
}>();

const emit = defineEmits<{
  'drag-start': [
    payload: {
      id: string;
      kind: BracketDragKind;
      draft?: boolean;
      entry: number;
      side: 'LONG' | 'SHORT';
      tpPrice: number;
      slPrice: number;
      clientY: number;
    },
  ];
  confirm: [id: string];
  cancel: [id: string];
  close: [id: string];
  leverage: [payload: { id: string; leverage: number; draft?: boolean }];
}>();

function onBandPointerDown(
  e: PointerEvent,
  v: {
    id: string;
    draft?: boolean;
    movable: boolean;
    entry: number;
    side: 'LONG' | 'SHORT';
    tp: number;
    sl: number;
  },
  kind: BracketDragKind,
) {
  e.stopPropagation();
  e.preventDefault();
  if (!v.movable) return;
  emit('drag-start', {
    id: v.id,
    kind,
    draft: v.draft,
    entry: v.entry,
    side: v.side,
    tpPrice: v.tp,
    slPrice: v.sl,
    clientY: e.clientY,
  });
}

const layoutTick = ref(0);
const confirmingId = ref<string | null>(null);

watch(
  () => [props.orders, props.plotLeft, props.plotWidth],
  () => {
    layoutTick.value += 1;
  },
  { deep: true },
);

watch(
  () => props.confirming,
  (on) => {
    if (!on) confirmingId.value = null;
  },
);

function onConfirmClick(id: string) {
  if (props.confirming || confirmingId.value) return;
  confirmingId.value = id;
  emit('confirm', id);
}

const visuals = computed(() => {
  layoutTick.value;
  const out: Array<{
    id: string;
    side: 'LONG' | 'SHORT';
    draft?: boolean;
    pending: boolean;
    movable: boolean;
    entry: number;
    tp: number;
    sl: number;
    entryY: number;
    tpY: number;
    slY: number;
    tpBandTop: number;
    tpBandH: number;
    slBandTop: number;
    slBandH: number;
    leverage: number;
  }> = [];
  for (const o of props.orders) {
    if (!(o.openPrice > 0) || !(o.tpPrice > 0) || !(o.slPrice > 0)) continue;
    const entryY = props.priceToY(o.openPrice);
    const tpY = props.priceToY(o.tpPrice);
    const slY = props.priceToY(o.slPrice);
    if (entryY == null || tpY == null || slY == null) continue;
    const pending = !o.draft && o.status === 'PENDING';
    const movable = Boolean(o.draft || pending);
    const lev = MANUAL_LEVERAGES.includes(o.leverage as (typeof MANUAL_LEVERAGES)[number])
      ? Number(o.leverage)
      : DEFAULT_MANUAL_LEVERAGE;
    out.push({
      id: o.id,
      side: o.side,
      draft: o.draft,
      pending,
      movable,
      entry: o.openPrice,
      tp: o.tpPrice,
      sl: o.slPrice,
      entryY,
      tpY,
      slY,
      tpBandTop: Math.min(entryY, tpY),
      tpBandH: Math.abs(tpY - entryY),
      slBandTop: Math.min(entryY, slY),
      slBandH: Math.abs(slY - entryY),
      leverage: lev,
    });
  }
  return out;
});

function fmt(p: number) {
  if (!Number.isFinite(p)) return '—';
  if (p >= 100) return p.toFixed(2);
  if (p >= 1) return p.toFixed(4);
  return p.toFixed(6);
}

function entryLabel(v: { draft?: boolean; pending: boolean }) {
  if (v.draft) return '限价';
  if (v.pending) return '挂单';
  return '入场';
}

/** 做多 / 做空：操作面板都放在色带区域下方，避免挡住拖拽 */
function actionsStyle(v: { entryY: number; tpY: number; slY: number }) {
  const bottomY = Math.max(v.entryY, v.tpY, v.slY);
  return { top: `${bottomY + 10}px` };
}
</script>

<template>
  <div class="manual-brackets">
    <div
      v-for="v in visuals"
      :key="v.id"
      class="manual-brackets__item"
      :class="{ 'is-pending': v.pending || v.draft }"
      :style="{
        left: `${plotLeft}px`,
        width: `${Math.max(40, plotWidth)}px`,
      }"
    >
      <!-- 确认挂单后：入场～止盈/止损区间价格遮罩 -->
      <div
        v-if="v.pending"
        class="manual-brackets__price-mask"
        :style="{
          top: `${Math.min(v.tpY, v.slY)}px`,
          height: `${Math.max(4, Math.abs(v.tpY - v.slY))}px`,
        }"
      />
      <div
        class="manual-brackets__band is-tp"
        :class="{ 'is-movable': v.movable }"
        :style="{ top: `${v.tpBandTop}px`, height: `${Math.max(2, v.tpBandH)}px` }"
        @pointerdown="onBandPointerDown($event, v, 'body')"
      />
      <div
        class="manual-brackets__band is-sl"
        :class="{ 'is-movable': v.movable }"
        :style="{ top: `${v.slBandTop}px`, height: `${Math.max(2, v.slBandH)}px` }"
        @pointerdown="onBandPointerDown($event, v, 'body')"
      />
      <div
        v-if="v.pending"
        class="manual-brackets__entry-mask"
        :style="{ top: `${v.entryY - 14}px` }"
      />
      <div
        class="manual-brackets__line is-entry"
        :class="{ 'is-movable': v.movable }"
        :style="{ top: `${v.entryY}px` }"
        @pointerdown="onBandPointerDown($event, v, 'entry')"
      >
        <span class="manual-brackets__tag">{{ entryLabel(v) }} {{ v.leverage }}x {{ fmt(v.entry) }}</span>
      </div>
      <div
        class="manual-brackets__line is-tp-line"
        :class="{ 'is-movable': v.movable }"
        :style="{ top: `${v.tpY}px` }"
        @pointerdown="onBandPointerDown($event, v, 'tp')"
      >
        <span class="manual-brackets__tag">止盈 {{ fmt(v.tp) }}</span>
      </div>
      <div
        class="manual-brackets__line is-sl-line"
        :class="{ 'is-movable': v.movable }"
        :style="{ top: `${v.slY}px` }"
        @pointerdown="onBandPointerDown($event, v, 'sl')"
      >
        <span class="manual-brackets__tag">止损 {{ fmt(v.sl) }}</span>
      </div>
      <div
        class="manual-brackets__actions"
        :style="actionsStyle(v)"
      >
        <template v-if="v.draft">
          <div class="manual-brackets__panel">
            <div class="manual-brackets__levers" @pointerdown.stop>
              <span class="manual-brackets__panel-label">杠杆</span>
              <button
                v-for="n in MANUAL_LEVERAGES"
                :key="n"
                type="button"
                :class="{ 'is-on': v.leverage === n }"
                @click.stop="$emit('leverage', { id: v.id, leverage: n, draft: true })"
              >
                {{ n }}x
              </button>
            </div>
            <div class="manual-brackets__panel-sep" />
            <button
              type="button"
              class="is-ok"
              :disabled="Boolean(confirmingId === v.id || confirming)"
              @click="onConfirmClick(v.id)"
            >
              {{ confirmingId === v.id || confirming ? '提交中…' : '确认挂单' }}
            </button>
            <button
              type="button"
              class="is-ghost"
              :disabled="Boolean(confirming)"
              @click="$emit('cancel', v.id)"
            >
              取消
            </button>
          </div>
        </template>
        <template v-else-if="v.pending">
          <div class="manual-brackets__panel is-compact">
            <button type="button" class="is-ghost" @click="$emit('cancel', v.id)">取消挂单</button>
          </div>
        </template>
        <div v-else class="manual-brackets__panel is-compact">
          <button type="button" class="is-close" @click="$emit('close', v.id)">平仓</button>
        </div>
      </div>
    </div>
    <div
      v-if="confirmingId || confirming"
      class="manual-brackets__chart-veil"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped lang="less">
.manual-brackets {
  position: absolute;
  inset: 0;
  z-index: 6;
  overflow: hidden;
  pointer-events: none;
}
.manual-brackets__item {
  position: absolute;
  top: 0;
  bottom: 0;
}
.manual-brackets__price-mask {
  position: absolute;
  left: 0;
  right: 0;
  pointer-events: none;
  background: linear-gradient(
    180deg,
    rgba(64, 158, 255, 0.14) 0%,
    rgba(64, 158, 255, 0.06) 50%,
    rgba(64, 158, 255, 0.14) 100%
  );
  border-top: 1px dashed rgba(64, 158, 255, 0.45);
  border-bottom: 1px dashed rgba(64, 158, 255, 0.45);
  box-sizing: border-box;
}
.manual-brackets__entry-mask {
  position: absolute;
  left: 0;
  right: 0;
  height: 28px;
  pointer-events: none;
  background: rgba(64, 158, 255, 0.12);
  border-top: 1px solid rgba(64, 158, 255, 0.35);
  border-bottom: 1px solid rgba(64, 158, 255, 0.35);
  box-sizing: border-box;
}
.manual-brackets__band {
  position: absolute;
  left: 0;
  right: 0;
  pointer-events: none;
  &.is-tp {
    background: rgba(14, 203, 129, 0.16);
  }
  &.is-sl {
    background: rgba(246, 70, 93, 0.16);
  }
  &.is-movable {
    pointer-events: auto;
    cursor: ns-resize;
  }
}
.manual-brackets__item.is-pending .manual-brackets__band.is-tp {
  background: rgba(14, 203, 129, 0.22);
}
.manual-brackets__item.is-pending .manual-brackets__band.is-sl {
  background: rgba(246, 70, 93, 0.22);
}
.manual-brackets__line {
  position: absolute;
  left: 0;
  right: 0;
  height: 14px;
  margin-top: -7px;
  border-top: 1.5px dashed transparent;
  background: transparent;
  pointer-events: none;
  cursor: default;
  &.is-movable {
    pointer-events: auto;
    cursor: ns-resize;
  }
  &.is-entry {
    border-top: 2px solid #409eff;
    z-index: 3;
  }
  &.is-tp-line {
    border-top-color: #0ecb81;
    z-index: 2;
  }
  &.is-sl-line {
    border-top-color: #f6465d;
    z-index: 2;
  }
}
.manual-brackets__item.is-pending .manual-brackets__line.is-entry {
  border-top-style: dashed;
}
.manual-brackets__tag {
  position: absolute;
  right: 4px;
  top: -12px;
  font-size: 11px;
  line-height: 1;
  padding: 3px 8px;
  border-radius: 4px;
  color: #fff;
  background: rgba(18, 24, 38, 0.82);
  letter-spacing: 0.02em;
  white-space: nowrap;
  pointer-events: none;
  box-shadow: 0 2px 8px rgba(18, 24, 38, 0.18);
}
.manual-brackets__actions {
  position: absolute;
  right: 10px;
  display: inline-flex;
  align-items: center;
  pointer-events: auto;
  z-index: 2;
}
.manual-brackets__panel {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px 10px 14px;
  border-radius: 14px;
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.98) 0%, rgba(241, 245, 249, 0.96) 100%);
  border: 1px solid rgba(203, 213, 225, 0.85);
  box-shadow:
    0 14px 36px rgba(15, 23, 42, 0.14),
    0 4px 10px rgba(15, 23, 42, 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(12px);
  &.is-compact {
    padding: 7px 9px;
    gap: 6px;
  }
  button {
    border: 1px solid transparent;
    border-radius: 9px;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.03em;
    padding: 8px 16px;
    cursor: pointer;
    transition:
      background 0.15s ease,
      border-color 0.15s ease,
      box-shadow 0.15s ease,
      transform 0.12s ease;
    &:active:not(:disabled) {
      transform: translateY(1px);
    }
    &:disabled {
      opacity: 0.65;
      cursor: wait;
    }
  }
  .is-ok {
    min-width: 96px;
    background: linear-gradient(165deg, #34e0a8 0%, #0ecb81 48%, #0aa86c 100%);
    border-color: rgba(10, 168, 108, 0.4);
    color: #fff;
    text-shadow: 0 1px 0 rgba(0, 0, 0, 0.12);
    box-shadow:
      0 6px 16px rgba(14, 203, 129, 0.38),
      inset 0 1px 0 rgba(255, 255, 255, 0.28);
    &:hover:not(:disabled) {
      box-shadow:
        0 8px 20px rgba(14, 203, 129, 0.48),
        inset 0 1px 0 rgba(255, 255, 255, 0.32);
    }
  }
  .is-ghost {
    background: rgba(255, 255, 255, 0.92);
    border-color: #e2e8f0;
    color: #475569;
    &:hover:not(:disabled) {
      border-color: #cbd5e1;
      color: #0f172a;
      background: #fff;
    }
  }
  .is-close {
    background: linear-gradient(165deg, #ff6b7a 0%, #f6465d 55%, #e11d48 100%);
    border-color: rgba(225, 29, 72, 0.3);
    color: #fff;
    box-shadow: 0 4px 12px rgba(246, 70, 93, 0.32);
  }
}
.manual-brackets__panel-label {
  font-size: 11px;
  font-weight: 700;
  color: #64748b;
  margin-right: 4px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.manual-brackets__panel-sep {
  width: 1px;
  height: 26px;
  background: linear-gradient(180deg, transparent, #cbd5e1, transparent);
  flex-shrink: 0;
}
.manual-brackets__levers {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  button {
    min-width: 44px;
    padding: 7px 9px;
    font-size: 12px;
    font-weight: 700;
    color: #334155;
    background: linear-gradient(180deg, #fff 0%, #f1f5f9 100%);
    border: 1px solid #e2e8f0;
    border-radius: 9px;
    &.is-on {
      background: linear-gradient(165deg, #6bb6ff 0%, #409eff 50%, #1d7fe0 100%);
      border-color: rgba(29, 127, 224, 0.4);
      color: #fff;
      text-shadow: 0 1px 0 rgba(0, 0, 0, 0.1);
      box-shadow:
        0 4px 12px rgba(64, 158, 255, 0.4),
        inset 0 1px 0 rgba(255, 255, 255, 0.25);
    }
    &:hover:not(.is-on) {
      border-color: #94a3b8;
      background: #fff;
    }
  }
}
.manual-brackets__chart-veil {
  position: absolute;
  inset: 0;
  z-index: 8;
  pointer-events: auto;
  cursor: wait;
  background: linear-gradient(
    180deg,
    rgba(15, 23, 42, 0.08) 0%,
    rgba(15, 23, 42, 0.16) 100%
  );
  backdrop-filter: blur(1px);
  animation: bracket-veil-in 0.18s ease;
}
@keyframes bracket-veil-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>
