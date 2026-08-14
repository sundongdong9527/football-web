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

export type BracketDragKind = 'tp' | 'sl' | 'entry';

const props = defineProps<{
  orders: ManualBracketOrder[];
  priceToY: (price: number) => number | null;
  plotLeft: number;
  plotWidth: number;
}>();

defineEmits<{
  'drag-start': [
    payload: {
      id: string;
      kind: BracketDragKind;
      draft?: boolean;
      entry: number;
      side: 'LONG' | 'SHORT';
      tpPrice: number;
      slPrice: number;
    },
  ];
  confirm: [id: string];
  cancel: [id: string];
  close: [id: string];
  leverage: [payload: { id: string; leverage: number; draft?: boolean }];
}>();

const layoutTick = ref(0);
watch(
  () => [props.orders, props.plotLeft, props.plotWidth],
  () => {
    layoutTick.value += 1;
  },
  { deep: true },
);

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
      <div
        class="manual-brackets__band is-tp"
        :class="{ 'is-movable': v.movable }"
        :style="{ top: `${v.tpBandTop}px`, height: `${Math.max(2, v.tpBandH)}px` }"
        @pointerdown.stop.prevent="
          v.movable &&
            $emit('drag-start', {
              id: v.id,
              kind: 'entry',
              draft: v.draft,
              entry: v.entry,
              side: v.side,
              tpPrice: v.tp,
              slPrice: v.sl,
            })
        "
      />
      <div
        class="manual-brackets__band is-sl"
        :class="{ 'is-movable': v.movable }"
        :style="{ top: `${v.slBandTop}px`, height: `${Math.max(2, v.slBandH)}px` }"
        @pointerdown.stop.prevent="
          v.movable &&
            $emit('drag-start', {
              id: v.id,
              kind: 'entry',
              draft: v.draft,
              entry: v.entry,
              side: v.side,
              tpPrice: v.tp,
              slPrice: v.sl,
            })
        "
      />
      <div
        class="manual-brackets__line is-entry"
        :class="{ 'is-movable': v.movable }"
        :style="{ top: `${v.entryY}px` }"
        @pointerdown.stop.prevent="
          v.movable &&
            $emit('drag-start', {
              id: v.id,
              kind: 'entry',
              draft: v.draft,
              entry: v.entry,
              side: v.side,
              tpPrice: v.tp,
              slPrice: v.sl,
            })
        "
      >
        <span class="manual-brackets__tag">{{ entryLabel(v) }} {{ v.leverage }}x {{ fmt(v.entry) }}</span>
      </div>
      <div
        class="manual-brackets__line is-tp-line"
        :style="{ top: `${v.tpY}px` }"
        @pointerdown.stop.prevent="
          $emit('drag-start', {
            id: v.id,
            kind: 'tp',
            draft: v.draft,
            entry: v.entry,
            side: v.side,
            tpPrice: v.tp,
            slPrice: v.sl,
          })
        "
      >
        <span class="manual-brackets__tag">止盈 {{ fmt(v.tp) }}</span>
      </div>
      <div
        class="manual-brackets__line is-sl-line"
        :style="{ top: `${v.slY}px` }"
        @pointerdown.stop.prevent="
          $emit('drag-start', {
            id: v.id,
            kind: 'sl',
            draft: v.draft,
            entry: v.entry,
            side: v.side,
            tpPrice: v.tp,
            slPrice: v.sl,
          })
        "
      >
        <span class="manual-brackets__tag">止损 {{ fmt(v.sl) }}</span>
      </div>
      <div
        class="manual-brackets__actions"
        :style="{ top: `${Math.min(v.entryY, v.tpY, v.slY) - 30}px` }"
      >
        <template v-if="v.draft">
          <div class="manual-brackets__levers" @pointerdown.stop>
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
          <button type="button" class="is-ok" @click="$emit('confirm', v.id)">确认挂单</button>
          <button type="button" @click="$emit('cancel', v.id)">取消</button>
        </template>
        <template v-else-if="v.pending">
          <button type="button" @click="$emit('cancel', v.id)">取消挂单</button>
        </template>
        <button v-else type="button" class="is-close" @click="$emit('close', v.id)">平仓</button>
      </div>
    </div>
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
.manual-brackets__line {
  position: absolute;
  left: 0;
  right: 0;
  height: 10px;
  margin-top: -5px;
  border-top: 1.5px dashed transparent;
  background: transparent;
  pointer-events: auto;
  cursor: ns-resize;
  &.is-entry {
    border-top: 1.5px solid #409eff;
    cursor: default;
    pointer-events: none;
    &.is-movable {
      cursor: ns-resize;
      pointer-events: auto;
    }
  }
  &.is-tp-line {
    border-top-color: #0ecb81;
  }
  &.is-sl-line {
    border-top-color: #f6465d;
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
  padding: 2px 6px;
  border-radius: 3px;
  color: #fff;
  background: rgba(18, 18, 20, 0.72);
  white-space: nowrap;
  pointer-events: none;
}
.manual-brackets__actions {
  position: absolute;
  right: 8px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  pointer-events: auto;
  button {
    border: 1px solid #ebedf0;
    background: #fff;
    border-radius: 4px;
    font-size: 12px;
    padding: 2px 8px;
    cursor: pointer;
  }
  .is-ok {
    background: #0ecb81;
    border-color: #0ecb81;
    color: #fff;
  }
  .is-close {
    background: #f6465d;
    border-color: #f6465d;
    color: #fff;
  }
}
.manual-brackets__levers {
  display: inline-flex;
  gap: 2px;
  margin-right: 4px;
  button {
    min-width: 36px;
    padding: 2px 6px;
    font-size: 11px;
    color: #121214;
    &.is-on {
      background: #409eff;
      border-color: #409eff;
      color: #fff;
    }
  }
}
</style>
