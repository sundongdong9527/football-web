<template>
  <section class="kline-panel">
    <header class="kline-panel__head">
      <div class="kline-panel__head-main">
        <div class="kline-panel__head-titles">
          <h2 v-if="chartTitle" class="kline-panel__title">{{ chartTitle }}</h2>
          <p v-if="liveMode" class="kline-panel__hint kline-panel__hint--live">
            <span class="kline-panel__live-px" :class="liveToneClass">{{ livePriceText }}</span>
            <span class="kline-panel__live-chg" :class="liveToneClass">{{ liveChgText }}</span>
            <span class="kline-panel__live-status">{{ liveStatusText }}</span>
          </p>
          <p v-else-if="focusHint" class="kline-panel__hint">{{ focusHint }}</p>
        </div>
        <div v-if="!liveMode" class="kline-panel__legend">
          <button
            v-for="item in legendItems"
            :key="item.key"
            type="button"
            class="dot"
            :class="[item.cssClass, { 'is-off': isLegendOff(item.key) }]"
            :title="isLegendOff(item.key) ? `显示${item.label}` : `隐藏${item.label}`"
            @click="toggleLegend(item.key)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
      <div
        v-if="showBarTypeSwitcher || showAnalysisButton || (enableGestures && !hideGestureToolbar)"
        class="kline-panel__head-actions"
      >
        <el-radio-group
          v-if="showBarTypeSwitcher"
          :model-value="liveMode ? 'live' : barType"
          size="small"
          class="kline-panel__bar-switch"
          @update:model-value="onBarTypeChange"
        >
          <el-radio-button value="1d">1D</el-radio-button>
          <el-radio-button value="4h">4h</el-radio-button>
          <el-radio-button value="1h">1h</el-radio-button>
          <el-radio-button value="15m">15m</el-radio-button>
          <el-radio-button value="5m">5m</el-radio-button>
          <el-radio-button v-if="showRealtimeTab" value="live">实时</el-radio-button>
        </el-radio-group>
        <template v-if="enableGestures && !hideGestureToolbar">
          <el-button
            size="small"
            :type="drawSrMode === 'support' ? 'success' : 'default'"
            plain
            @click="setDrawSrMode(drawSrMode === 'support' ? 'off' : 'support')"
          >
            画支撑
          </el-button>
          <el-button
            size="small"
            :type="drawSrMode === 'resistance' ? 'danger' : 'default'"
            plain
            @click="setDrawSrMode(drawSrMode === 'resistance' ? 'off' : 'resistance')"
          >
            画阻力
          </el-button>
          <el-button
            size="small"
            plain
            :disabled="manualSrZones.length === 0"
            @click="clearManualSrZones"
          >
            清空手动画
          </el-button>
        </template>
        <el-button
          v-if="showAnalysisButton"
          type="primary"
          plain
          size="small"
          @click="emit('analyze')"
        >
          分析
        </el-button>
      </div>
    </header>
    <div class="kline-panel__body">
      <div ref="chartWrapRef" class="kline-panel__chart-wrap" @contextmenu="onChartAreaContextMenu">
        <div
          ref="chartRef"
          class="kline-panel__chart"
          :class="{
            'kline-panel__chart--with-vpr': showVolumePriceRatioChart,
            'kline-panel__chart--gestures': enableGestures,
            'kline-panel__chart--drawing': enableGestures && drawSrMode !== 'off',
            'kline-panel__chart--stop-drag': stopPriceDraggable || takeProfitEditable || entryPriceEditable,
            'kline-panel__chart--stop-armed': (stopPriceDraggable && stopMoveArmed) || (takeProfitEditable && tpMoveArmed) || (entryPriceEditable && entryMoveArmed),
          }"
        />
        <div
          v-for="z in positionZoneOverlays"
          :key="z.id"
          class="kline-panel__pos-zone"
          :class="z.kind === 'profit' ? 'is-profit' : 'is-loss'"
          :style="z.style"
        >
          <span v-if="z.label" class="kline-panel__pos-zone-label">{{ z.label }}</span>
        </div>
        <div
          v-if="stopLineOverlay"
          class="kline-panel__stop-line"
          :class="{
            'is-dragging': stopDragging,
            'is-hover': stopLineHover,
            'is-clamped': stopDragClamped,
            'is-armed': stopMoveArmed,
          }"
          :style="stopLineOverlay.style"
        >
          <span class="kline-panel__stop-line-rule" />
          <button
            type="button"
            class="kline-panel__stop-line-hit"
            :title="stopLineOverlay.title"
            @pointerdown.prevent.stop="onStopLinePointerDown"
            @pointerenter="stopLineHover = true"
            @pointerleave="onStopLinePointerLeave"
            @contextmenu.prevent.stop="onProtectiveContextMenu"
          />
          <span class="kline-panel__stop-line-label">{{ stopLineOverlay.label }}</span>
          <button
            v-if="stopMoveArmed"
            type="button"
            class="kline-panel__line-save"
            :class="{ 'is-flip': stopLineOverlay.flipSave }"
            :disabled="!stopDirty || stopSaving"
            :title="stopDirty ? '确认后才会写入账本和交易所保护单' : '止损价未改，无需保存'"
            @pointerdown.stop
            @pointerup.stop
            @click.stop="emitSaveStop"
          >
            {{ stopSaving ? '保存中…' : '保存止损' }}
          </button>
        </div>
        <div
          v-if="tpLineOverlay"
          class="kline-panel__stop-line kline-panel__tp-line"
          :class="{
            'is-dragging': tpDragging,
            'is-hover': tpLineHover,
            'is-clamped': tpDragClamped,
            'is-armed': tpMoveArmed,
          }"
          :style="tpLineOverlay.style"
        >
          <span class="kline-panel__stop-line-rule" />
          <button
            type="button"
            class="kline-panel__stop-line-hit"
            :title="tpLineOverlay.title"
            @pointerdown.prevent.stop="onTpLinePointerDown"
            @pointerenter="tpLineHover = true"
            @pointerleave="onTpLinePointerLeave"
            @contextmenu.prevent.stop="onProtectiveContextMenu"
          />
          <span class="kline-panel__stop-line-label">{{ tpLineOverlay.label }}</span>
          <button
            v-if="tpMoveArmed"
            type="button"
            class="kline-panel__line-save kline-panel__line-save--tp"
            :class="{ 'is-flip': tpLineOverlay.flipSave }"
            :disabled="!tpDirty || tpSaving"
            :title="tpDirty ? '确认后才会写入账本和交易所保护单' : '止盈价未改，无需保存'"
            @pointerdown.stop
            @pointerup.stop
            @click.stop="emitSaveTp"
          >
            {{ tpSaving ? '保存中…' : '保存止盈' }}
          </button>
        </div>
        <div
          v-if="entryHitOverlay"
          class="kline-panel__entry-hit"
          :class="{
            'is-dragging': entryDragging,
            'is-hover': entryLineHover,
            'is-clamped': entryDragClamped,
            'is-armed': entryMoveArmed,
          }"
          :style="entryHitOverlay.style"
        >
          <button
            type="button"
            class="kline-panel__entry-hit-bar"
            :title="entryHitOverlay.title"
            @pointerdown.prevent.stop="onEntryLinePointerDown"
            @pointerenter="entryLineHover = true"
            @pointerleave="onEntryLinePointerLeave"
            @contextmenu.prevent.stop="onProtectiveContextMenu"
          />
          <button
            v-if="entryMoveArmed"
            type="button"
            class="kline-panel__line-save"
            :class="{ 'is-flip': entryHitOverlay.flipSave }"
            :disabled="!entryDirty || entrySaving"
            :title="entryDirty ? '确认后才会改该笔交易所挂单限价' : '开仓价未改，无需保存'"
            @pointerdown.stop
            @pointerup.stop
            @click.stop="emitSaveEntry"
          >
            {{ entrySaving ? '保存中…' : '保存开仓价' }}
          </button>
        </div>
        <div
          v-if="stopMoveMenu"
          class="kline-panel__ctx kline-panel__ctx--stop"
          :style="{ left: `${stopMoveMenu.x}px`, top: `${stopMoveMenu.y}px` }"
          @pointerdown.stop
          @contextmenu.prevent.stop
        >
          <button v-if="stopPriceDraggable && hasStopLine" type="button" @click="armStopMoveFromMenu">
            移动止损线
          </button>
          <button v-if="takeProfitEditable" type="button" @click="armTpMoveFromMenu">
            {{ hasTpLine ? '移动止盈线' : '设置止盈线' }}
          </button>
          <button v-if="entryPriceEditable && hasEntryLine" type="button" @click="armEntryMoveFromMenu">
            移动开仓价
          </button>
          <button v-if="stopMoveArmed || tpMoveArmed || entryMoveArmed" type="button" @click="disarmAllMoves()">退出移动</button>
          <div v-if="closePositionEnabled" class="kline-panel__ctx-sep" />
          <button v-if="closePositionEnabled" type="button" class="is-danger" @click="emitClosePosition">
            平仓
          </button>
        </div>
        <div
          v-for="z in srOverlayRects"
          :key="z.id"
          class="kline-panel__draft-sr kline-panel__sr-overlay"
          :class="z.kind === 'support' ? 'is-support' : 'is-resistance'"
          :style="{
            left: `${z.x}px`,
            top: `${z.y}px`,
            width: `${z.width}px`,
            height: `${z.height}px`,
          }"
        >
          <span class="kline-panel__sr-overlay-label">{{ z.label }}</span>
        </div>
        <div
          v-if="draftSrRect"
          class="kline-panel__draft-sr"
          :class="draftSrRect.kind === 'support' ? 'is-support' : 'is-resistance'"
          :style="{
            left: `${draftSrRect.x}px`,
            top: `${draftSrRect.y}px`,
            width: `${draftSrRect.width}px`,
            height: `${draftSrRect.height}px`,
          }"
        />
        <ManualBracketOverlay
          v-if="enableManualTrade"
          :orders="bracketOrdersForOverlay"
          :price-to-y="priceToPixelY"
          :plot-left="plotRect.left"
          :plot-width="plotRect.width"
          :confirming="manualConfirming"
          @drag-start="onBracketDragStart"
          @confirm="(id) => emit('manual-confirm', id)"
          @cancel="(id) => emit('manual-cancel', id)"
          @close="(id) => emit('manual-close', id)"
          @leverage="(p) => emit('manual-leverage', p)"
        />
        <div
          v-if="ctxMenu"
          class="kline-panel__ctx"
          :style="{ left: `${ctxMenu.x}px`, top: `${ctxMenu.y}px` }"
          @pointerdown.stop
        >
          <button type="button" @click="onCtxMark('support')">标记支撑区域</button>
          <button type="button" @click="onCtxMark('resistance')">标记阻力区域</button>
          <button type="button" :disabled="manualSrZones.length === 0" @click="onCtxClearMarks">
            清空标记
          </button>
          <div class="kline-panel__ctx-sep" />
          <button type="button" @click="onCtxOrder('LONG')">做多下单</button>
          <button type="button" @click="onCtxOrder('SHORT')">做空下单</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import dayjs from 'dayjs';
import { ElMessage } from 'element-plus';
import { post } from '@/utils/http/axios';
import echarts from '@/common/echarts';
import type { ECharts } from 'echarts/core';
import type { TradeOrder } from '../mockData';
import ManualBracketOverlay, {
  type BracketDragKind,
  type ManualBracketOrder,
} from './ManualBracketOverlay.vue';

/** OKX 默认 K 线语义：绿涨 / 红跌（与 Web/App 常见默认一致） */
const OKX_RISE = '#3FBFAB';
const OKX_FALL = '#EE7C68';
const MARKER_YELLOW = '#F0C14B';
const MARKER_YELLOW_BORDER = '#C9A227';
/** 量价比 = |成交量 / ((高−低)/低)| / 该除数 */
const VOLUME_PRICE_RATIO_DIVISOR = 1000;
/** 默认信号窗口长度（15m 详情）；实际以详情 signalBarCount 为准 */
const DEFAULT_SIGNAL_WINDOW_BARS = 201;

type ChartBarType = '1d' | '4h' | '1h' | '15m' | '5m';
type DrawSrMode = 'off' | 'support' | 'resistance';

/** 模拟交易开/平仓叠层（HISTORY_MANUAL） */
export type OverlayTradeFill = {
  id: string;
  side: 'LONG' | 'SHORT';
  openTime?: string | number | null;
  openPrice?: number | string | null;
  closeTime?: string | number | null;
  closePrice?: number | string | null;
  status?: string;
};

type OverlayHit = {
  kind: 'open' | 'close';
  side: 'LONG' | 'SHORT';
  price: number;
};
/** 三格布局：K 线 60% / 成交量 20% / 量价比 20%（仅 showVolumePriceRatioChart 时） */
/** 两格布局（查看曲线等）：K 线与成交量高度 7:3，预留顶部标题与底部滑块 */
const CHART_GRID_LEFT = 88;
const CHART_GRID_RIGHT = 28;
const CHART_HEAD_TOP = 44;
/** 底部滑块 + 时间轴标签预留，避免 X 轴被 dataZoom 挡住 */
const CHART_SLIDER_BOTTOM = 56;
const CHART_PANE_GAP = 16;
const VPR_BAR_COLOR = '#B399E0';
/** 开仓点前成交量均值窗口（不含开仓棒，与 NC_V15 一致） */
const VOLUME_MA_PERIOD = 15;
const VOLUME_MA_COLOR = '#2EAE96';
const OPEN_CLOSE_LINK = '#3AAF9A';
const PEAK_HIGH_LINE_COLOR = '#EE7C68';
const PEAK_LOW_LINE_COLOR = '#3FBFAB';
/** 峰用高价、谷用低价的混合峰谷线 */
const PEAK_MIX_LINE_COLOR = '#A888C8';
const HIGH_SPREAD_PEAK_COLOR = '#e0a05a';
const GUIDE_PRICE_LINE_COLOR = '#C9A227';
const STOP_PRICE_LINE_COLOR = '#E05C4A';
const TAKE_PROFIT_LINE_COLOR = '#2EAE96';
/** 前端峰谷折线摆动窗口（左右各 N 根） */
const PEAK_ZIGZAG_SWING = 3;
/** 默认展示更宽区间，避免进入页面时K线过于放大 */
const DEFAULT_VISIBLE_RATIO = 1;

type LegendItem = {
  key: string;
  label: string;
  cssClass: string;
  /** 对应 ECharts series.name，任一隐藏则整组隐藏 */
  seriesNames: string[];
};

interface DetailKlineItem {
  dtime: string;
  open: number | string | null;
  high: number | string | null;
  low: number | string | null;
  close: number | string | null;
  /** 与后端 okx_history.vol 一致；缺省则柱高为 0 */
  vol?: number | string | null;
  volCcy?: number | string | null;
  /** OKX 报价币成交额，USDT 合约即为 USDT */
  volCcyQuote?: number | string | null;
}

interface DetailPeakItem {
  name?: string;
  dtime?: string;
  value?: number | string;
  /** 与 PeakInfo#getRatio 一致：峰价 / 参考谷 */
  ratio?: number | string;
  peakIndex?: number;
  peakTime?: string;
  peakValue?: number | string;
  valleyIndex?: number;
  valleyTime?: string;
  valleyValue?: number | string;
  peakSpread?: number | string;
  avgPeakSpread?: number | string;
  spreadMean?: number | string;
}

interface TradeDetail {
  openTime?: string | null;
  closeTime?: string | null;
  openPrice?: number | string | null;
  closePrice?: number | string | null;
  barType?: string | null;
  /** 开仓前信号窗口 K 根数（klineData 前段） */
  signalBarCount?: number | string | null;
  klineData?: DetailKlineItem[];
  allPeaks?: DetailPeakItem[];
  allValleys?: DetailPeakItem[];
  peakValleys?: DetailPeakItem[];
  peaksAndValleys?: DetailPeakItem[];
  allPeakValleys?: DetailPeakItem[];
  lastThreePeaks?: DetailPeakItem[];
  /** 大峰峰顶（交易记录详情） */
  largePeaks?: DetailPeakItem[];
  /** @deprecated 使用 largePeaks */
  highSpreadPeaks?: DetailPeakItem[];
  avgPeakSpread?: number | string;
}

const props = withDefaults(
  defineProps<{
    orders: TradeOrder[];
    /** 当前选中的订单 id，用于联动缩放与十字光标 */
    selectedOrderId: string | null;
    /** 当前选中订单的详情数据 */
    detail: TradeDetail | null;
    /** 面板主标题 */
    chartTitle?: string;
    /** 为 true 时不绘制开仓/平仓点、连线及时间竖线（历史曲线页），仍保留 K 线、峰谷与 dataZoom */
    hideOpenCloseMarkers?: boolean;
    /** 历史曲线页：展示「分析」按钮，点击向父组件抛出 analyze */
    showAnalysisButton?: boolean;
    /** 历史曲线：所选自然日 yyyy-MM-dd（与 K 线 detail 对齐） */
    historyQueryDate?: string;
    /** 是否在成交量下方展示量价比柱状图（前端按 vol 与 (高−低)/低 计算） */
    showVolumePriceRatioChart?: boolean;
    /** 交易记录：绘制大峰（峰谷差>均峰）折线 */
    showLargePeakLine?: boolean;
    /** 起止点标注文案：trade=开/平，rally=起/终 */
    markerLabelMode?: 'trade' | 'rally';
    /** 交易记录：展示 1d/4h/1h/15m/5m 切换 */
    showBarTypeSwitcher?: boolean;
    /** 实盘曲线弹窗：在 5m 旁增加「实时」K 线，用成交/行情 socket 持续更新 */
    showRealtimeTab?: boolean;
    /** 实时分时订阅的合约 */
    realtimeInstId?: string;
    /** 当前 K 线周期 */
    barType?: ChartBarType;
    /** 图上点选的 K 线时间（用于分析默认断面） */
    selectedChartTime?: string | null;
    /**
     * 历史曲线手势：空白拖拽平移（越界发 extend-nulls）；
     * 以及「画支撑/画阻力」拖选区域。
     */
    enableGestures?: boolean;
    /** 为 true 时不在面板内画撑压工具条（由父页工具栏托管） */
    hideGestureToolbar?: boolean;
    /** 画支撑/阻力模式（可与父页 v-model 同步） */
    drawSrMode?: DrawSrMode;
    /** 历史曲线：右键菜单标记区域 + 手动括号单 */
    enableManualTrade?: boolean;
    /** 已确认的手动开仓单（含 tp/sl 绝对价） */
    manualOrders?: ManualBracketOrder[];
    /** 草稿括号单（确认前） */
    manualDraftOrders?: ManualBracketOrder[];
    /** 确认挂单请求进行中（图表遮罩） */
    manualConfirming?: boolean;
    /** 全量重载时递增，用于复位手势/手动画 */
    gestureSession?: number;
    /**
     * 模拟交易：在当前这段 K 线上标出开/平仓点。
     * 仅当订单时刻落在已加载真 K 的周期内才绘制。
     */
    overlayTradeFills?: OverlayTradeFill[];
    /**
     * atr-compare 等：打开时默认最小缩放（铺满已加载 K，看更广历史）。
     */
    fitTradeWindowZoom?: boolean;
    /** 在 K 线上画一条水平价位线（如挂单开仓限价） */
    guidePrice?: number | string | null;
    guidePriceLabel?: string;
    /** 在 K 线上再画一条水平止损价位线（如持仓订单止损） */
    stopPrice?: number | string | null;
    stopPriceLabel?: string;
    /** 仅持仓已有止损线时开启：可上下拖动该线；默认关，官方对照页不受影响 */
    stopPriceDraggable?: boolean;
    /** 由父页控制是否处于「移动止损」模式（右键进入） */
    stopMoveArmed?: boolean;
    /** 在 K 线上画一条水平止盈价位线 */
    takeProfitPrice?: number | string | null;
    takeProfitPriceLabel?: string;
    /** 持仓曲线允许右键设置/移动止盈（默认可关，对照页不开启） */
    takeProfitEditable?: boolean;
    /** 由父页控制是否处于「设置/移动止盈」模式 */
    tpMoveArmed?: boolean;
    /** 持仓入场价（开仓均价）；对照页不传 */
    entryPrice?: number | string | null;
    /** 以入场价画红绿区与入场线；默认关，官方对照页不受影响 */
    showPositionZones?: boolean;
    /** 止损草稿相对已保存价有改动（线旁保存按钮） */
    stopDirty?: boolean;
    stopSaving?: boolean;
    /** 止盈草稿相对已保存价有改动（线旁保存按钮） */
    tpDirty?: boolean;
    tpSaving?: boolean;
    /** 仅「挂单中」开启：右键后可移动开仓限价；默认关，对照页和持仓中都不开启 */
    entryPriceEditable?: boolean;
    entryMoveArmed?: boolean;
    entryDirty?: boolean;
    entrySaving?: boolean;
    /** 仅「持仓中」开启：右键菜单可平仓；默认关，对照页和挂单/本地监控都不开启 */
    closePositionEnabled?: boolean;
    /** 多/空，拖动时避免越过现价立即触发 */
    stopDragSide?: string | null;
    /** 当前价或有效触发价 */
    stopDragLimitPrice?: number | string | null;
  }>(),
  {
    chartTitle: '',
    hideOpenCloseMarkers: false,
    showAnalysisButton: false,
    historyQueryDate: '',
    showVolumePriceRatioChart: true,
    showLargePeakLine: false,
    markerLabelMode: 'trade',
    showBarTypeSwitcher: false,
    showRealtimeTab: false,
    realtimeInstId: '',
    barType: '15m',
    selectedChartTime: null,
    enableGestures: false,
    hideGestureToolbar: false,
    drawSrMode: 'off',
    enableManualTrade: false,
    manualOrders: () => [],
    manualDraftOrders: () => [],
    manualConfirming: false,
    gestureSession: 0,
    overlayTradeFills: () => [],
    fitTradeWindowZoom: false,
    guidePrice: null,
    guidePriceLabel: '开仓价',
    stopPrice: null,
    stopPriceLabel: '止损',
    stopPriceDraggable: false,
    stopMoveArmed: false,
    takeProfitPrice: null,
    takeProfitPriceLabel: '止盈',
    takeProfitEditable: false,
    tpMoveArmed: false,
    entryPrice: null,
    showPositionZones: false,
    stopDirty: false,
    stopSaving: false,
    tpDirty: false,
    tpSaving: false,
    entryPriceEditable: false,
    entryMoveArmed: false,
    entryDirty: false,
    entrySaving: false,
    closePositionEnabled: false,
    stopDragSide: null,
    stopDragLimitPrice: null,
  },
);

const markerOpenLegend = computed(() => (props.markerLabelMode === 'rally' ? '起点' : '开仓'));
const markerCloseLegend = computed(() => (props.markerLabelMode === 'rally' ? '终点' : '平仓'));

const legendItems = computed<LegendItem[]>(() => {
  const openName = props.markerLabelMode === 'rally' ? '起点' : '开仓';
  const closeName = props.markerLabelMode === 'rally' ? '终点' : '平仓';
  const linkName = props.markerLabelMode === 'rally' ? '起止连线' : '开平仓连线';
  const items: LegendItem[] = [
    { key: 'kline', label: 'K线', cssClass: 'kline', seriesNames: ['K线'] },
    {
      key: 'peak-high',
      label: '高峰谷线',
      cssClass: 'peak-high',
      seriesNames: ['高峰谷线'],
    },
    {
      key: 'peak-low',
      label: '低峰谷线',
      cssClass: 'peak-low',
      seriesNames: ['低峰谷线'],
    },
    {
      key: 'peak-mix',
      label: '高低峰谷线',
      cssClass: 'peak-mix',
      seriesNames: ['高低峰谷线'],
    },
    {
      key: 'support',
      label: '支撑',
      cssClass: 'sr-support',
      seriesNames: ['支撑'],
    },
    {
      key: 'resistance',
      label: '阻力',
      cssClass: 'sr-resistance',
      seriesNames: ['阻力'],
    },
  ];
  if (props.showLargePeakLine) {
    items.push({
      key: 'large-peak',
      label: '大峰连线',
      cssClass: 'large-peak',
      seriesNames: ['大峰连线'],
    });
  }
  items.push(
    { key: 'vol-up', label: '量涨', cssClass: 'vol-up', seriesNames: ['成交量'] },
    { key: 'vol-down', label: '量跌', cssClass: 'vol-down', seriesNames: ['成交量'] },
    { key: 'rise-up', label: '涨', cssClass: 'rise-up', seriesNames: ['K线'] },
    { key: 'rise-down', label: '跌', cssClass: 'rise-down', seriesNames: ['K线'] },
  );
  if (props.showVolumePriceRatioChart) {
    items.push(
      { key: 'vpr', label: '量价比', cssClass: 'vpr', seriesNames: ['量价比'] },
      { key: 'vpr-mean', label: '量价比均值', cssClass: 'vpr-mean', seriesNames: ['量价比均值'] },
    );
  }
  if (!props.hideOpenCloseMarkers || (props.overlayTradeFills?.length ?? 0) > 0) {
    items.push(
      {
        key: 'open',
        label: markerOpenLegend.value,
        cssClass: 'open',
        seriesNames: [openName, linkName],
      },
      {
        key: 'close',
        label: markerCloseLegend.value,
        cssClass: 'close',
        seriesNames: [closeName, linkName],
      },
    );
  }
  return items;
});

/** 图例 key → 隐藏（默认：高/低峰谷、大峰连线、支撑/阻力关闭） */
const legendHidden = ref<Record<string, boolean>>({
  'peak-high': true,
  'peak-low': true,
  'large-peak': true,
  support: true,
  resistance: true,
});

function isLegendOff(key: string): boolean {
  return Boolean(legendHidden.value[key]);
}

function isSeriesHidden(seriesName: string): boolean {
  for (const item of legendItems.value) {
    if (!item.seriesNames.includes(seriesName)) continue;
    // 同一 series 被多个图例控制时：任一相关图例开启则显示（量涨/量跌、涨/跌）
    const related = legendItems.value.filter((x) => x.seriesNames.includes(seriesName));
    if (related.some((x) => !legendHidden.value[x.key])) return false;
    return true;
  }
  return false;
}

function toggleLegend(key: string) {
  const item = legendItems.value.find((x) => x.key === key);
  if (!item) return;
  const nextHidden = !legendHidden.value[key];
  const next = { ...legendHidden.value };
  const sig = [...item.seriesNames].sort().join('\0');
  // 同一 series 组（如 量涨/量跌、K线/涨/跌）一并切换，避免点一个却看不见变化
  for (const related of legendItems.value) {
    const relatedSig = [...related.seriesNames].sort().join('\0');
    if (related.key === key || relatedSig === sig) {
      next[related.key] = nextHidden;
    }
  }
  legendHidden.value = next;
  scheduleRender();
}

function buildLegendSelected(): Record<string, boolean> {
  const selected: Record<string, boolean> = {};
  for (const item of legendItems.value) {
    for (const name of item.seriesNames) {
      selected[name] = !isSeriesHidden(name);
    }
  }
  return selected;
}

const emit = defineEmits<{
  analyze: [];
  'stop-price-preview': [payload: { price: number; clamped: boolean }];
  'update:stopMoveArmed': [value: boolean];
  'take-profit-preview': [payload: { price: number; clamped: boolean }];
  'update:tpMoveArmed': [value: boolean];
  'save-stop': [];
  'save-take-profit': [];
  'entry-price-preview': [payload: { price: number; clamped: boolean }];
  'update:entryMoveArmed': [value: boolean];
  'save-entry': [];
  'close-position': [];
  'update:barType': [value: ChartBarType];
  'update:selectedChartTime': [value: string | null];
  'update:drawSrMode': [value: DrawSrMode];
  'update:manualSrCount': [value: number];
  /** 空白拖拽越界：左右对调占位；restore=拖回后还原左侧占位 */
  'extend-nulls': [
    payload: {
      side: 'left' | 'right' | 'restore';
      count?: number;
      viewStartIdx?: number;
      result?: {
        prepended: number;
        appended: number;
        restored?: number;
        axisLength?: number;
      };
    },
  ];
  /** 右键做多/做空：在点击价位创建草稿括号 */
  'manual-draft': [
    payload: {
      side: 'LONG' | 'SHORT';
      entryPrice: number;
      tpPrice?: number;
      slPrice?: number;
      time: string;
    },
  ];
  'manual-confirm': [id: string];
  'manual-cancel': [id: string];
  'manual-close': [id: string];
  'manual-leverage': [payload: { id: string; leverage: number; draft?: boolean }];
  'manual-bracket-change': [
    payload: {
      id: string;
      openPrice: number;
      tpPrice: number;
      slPrice: number;
      draft?: boolean;
    },
  ];
}>();

interface ManualSrZone {
  id: string;
  kind: 'support' | 'resistance';
  /** 轴上的起止下标（追加填占位时长度不变，索引比时间戳更稳） */
  i0: number;
  i1: number;
  /** 绘制时的时间，仅用于左侧滑动裁剪后的重锚定 */
  t0: string;
  t1: string;
  y0: number;
  y1: number;
}

const drawSrModeLocal = ref<DrawSrMode>(props.drawSrMode ?? 'off');
watch(
  () => props.drawSrMode,
  (v) => {
    if (v !== undefined) drawSrModeLocal.value = v;
  },
);
const drawSrMode = computed({
  get: () => drawSrModeLocal.value,
  set: (v: DrawSrMode) => {
    drawSrModeLocal.value = v;
    emit('update:drawSrMode', v);
  },
});
const manualSrZones = ref<ManualSrZone[]>([]);
/** 上一帧类目轴，用于追加/滑动时重映射手动画区 */
let prevAxisDates: string[] = [];
/** 拖选过程中的 DOM 预览框（避免依赖未注册的 GraphicComponent） */
const draftSrRect = ref<{
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'support' | 'resistance';
} | null>(null);

type SrOverlayRect = {
  id: string;
  kind: 'support' | 'resistance';
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
};
const srOverlayRects = ref<SrOverlayRect[]>([]);
let srOverlayRaf = 0;
type ZoomLock = {
  start: number;
  end: number;
  startTime?: string;
  endTime?: string;
  /** 仅追加等需要按时间钉窗 */
  lockByTime?: boolean;
  /**
   * 相对第一根真 K 的窗口起点偏移（可为负=落在左占位）。
   * 左补位后真 K 下标整体右移，偏移不变，避免百分比按新轴长重算把窗口拉大、K 线挤成一团。
   */
  anchorOffset?: number;
  /** 窗口内可见根数（缩放比例） */
  visibleBars?: number;
  lockByAnchor?: boolean;
};
/** 用户拖拽/缩放后，避免每次 render 强制复位 */
const preserveDataZoom = ref(false);
let pendingDataZoom: ZoomLock | null = null;

function onBarTypeChange(v: string | number | boolean | undefined) {
  const next = String(v ?? '');
  if (next === 'live') {
    if (!props.showRealtimeTab) return;
    void startLive();
    return;
  }
  const wasLive = liveMode.value;
  stopLive();
  if (next === '1d' || next === '4h' || next === '1h' || next === '15m' || next === '5m') {
    emit('update:barType', next);
  }
  // 从实时切回时 barType 可能没变（例如本来就是 5m），父组件不会重新拉数，
  // 必须立刻清掉实时图并画出原来的周期 K，避免图表停在最后一帧像卡死。
  if (wasLive) {
    resetChartAfterLive();
    scheduleRender();
  }
}

const OKX_PUBLIC_WS = 'wss://ws.okx.com:8443/ws/v5/public';
const LIVE_BAR_MS = 1000;
const LIVE_MAX_BARS = 900;
const LIVE_MAX_POINTS = 1800;

type LiveBar = { t: number; o: number; h: number; l: number; c: number; vol: number };

const liveMode = ref(false);
const liveStatus = ref<'idle' | 'connecting' | 'live' | 'polling' | 'error'>('idle');
const liveError = ref('');
const livePoints = ref<{ t: number; p: number }[]>([]);
const liveBars = ref<LiveBar[]>([]);
const liveOpenPx = ref<number | null>(null);
let liveWs: WebSocket | null = null;
let livePingTimer: ReturnType<typeof setInterval> | null = null;
let livePollTimer: ReturnType<typeof setInterval> | null = null;
let liveRenderRaf = 0;
let liveInst = '';
let liveSession = 0;

const liveLastPx = computed(() => {
  return liveBars.value[liveBars.value.length - 1]?.c ?? livePoints.value[livePoints.value.length - 1]?.p;
});
const livePriceText = computed(() => {
  const last = liveLastPx.value;
  return last != null ? formatLivePx(last) : '—';
});
const liveChgText = computed(() => {
  const last = liveLastPx.value;
  const open = liveOpenPx.value;
  if (last == null || open == null || !(open > 0)) return '';
  const pct = ((last - open) / open) * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
});
const liveToneClass = computed(() => {
  const last = liveLastPx.value;
  const open = liveOpenPx.value;
  if (last == null || open == null) return '';
  if (last > open) return 'is-up';
  if (last < open) return 'is-down';
  return '';
});
const liveStatusText = computed(() => {
  if (liveStatus.value === 'connecting') return '连接中…';
  if (liveStatus.value === 'live') return '实时推送';
  if (liveStatus.value === 'polling') return '轮询更新';
  if (liveStatus.value === 'error') return liveError.value || '连接失败';
  return '';
});

function formatLivePx(n: number) {
  const abs = Math.abs(n);
  if (abs >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (abs >= 1) return n.toFixed(4);
  if (abs >= 0.01) return n.toFixed(6);
  return n.toPrecision(4);
}

function resolveLiveInstId() {
  return String(props.realtimeInstId || props.chartTitle || '').trim();
}

function noteLiveOpen(fromOpen?: number | null, fallback?: number | null) {
  if (liveOpenPx.value == null && fromOpen != null && fromOpen > 0) {
    liveOpenPx.value = fromOpen;
  } else if (liveOpenPx.value == null && fallback != null && fallback > 0) {
    liveOpenPx.value = fallback;
  }
}

function syncLiveLast(ts: number, px: number) {
  const pts = livePoints.value;
  const last = pts[pts.length - 1];
  if (!last) livePoints.value = [{ t: ts, p: px }];
  else livePoints.value = [{ t: Math.max(last.t, ts), p: px }];
  if (livePoints.value.length > LIVE_MAX_POINTS) {
    livePoints.value = livePoints.value.slice(-LIVE_MAX_POINTS);
  }
}

function upsertLiveBar(bar: LiveBar) {
  if (!(bar.t > 0) || !(bar.c > 0)) return;
  const bars = liveBars.value;
  const last = bars[bars.length - 1];
  let next: LiveBar[];
  if (last && last.t === bar.t) {
    next = [...bars.slice(0, -1), bar];
  } else if (last && bar.t < last.t) {
    const i = bars.findIndex((x) => x.t === bar.t);
    if (i < 0) return;
    next = bars.slice();
    next[i] = bar;
  } else {
    next = bars.concat(bar);
    if (next.length > LIVE_MAX_BARS) next = next.slice(next.length - LIVE_MAX_BARS);
  }
  liveBars.value = next;
  syncLiveLast(bar.t, bar.c);
  if (liveOpenPx.value == null) liveOpenPx.value = next[0]?.o ?? bar.o;
  scheduleLiveRender();
}

function parseCandleRow(row: unknown): LiveBar | null {
  if (Array.isArray(row) && row.length >= 5) {
    const t = Number(row[0]);
    const o = Number(row[1]);
    const h = Number(row[2]);
    const l = Number(row[3]);
    const c = Number(row[4]);
    const vol = Number(row[5]) || 0;
    if (t > 0 && o > 0 && h > 0 && l > 0 && c > 0) return { t, o, h, l, c, vol };
    return null;
  }
  if (row && typeof row === 'object') {
    const rec = row as Record<string, unknown>;
    const t = Number(rec.ts ?? rec.t);
    const o = Number(rec.o ?? rec.open);
    const h = Number(rec.h ?? rec.high);
    const l = Number(rec.l ?? rec.low);
    const c = Number(rec.c ?? rec.close);
    const vol = Number(rec.vol ?? rec.volume) || 0;
    if (t > 0 && o > 0 && h > 0 && l > 0 && c > 0) return { t, o, h, l, c, vol };
  }
  return null;
}

function bucketPointsToBars(pts: { t: number; p: number }[]): LiveBar[] {
  const bars: LiveBar[] = [];
  for (const pt of pts) {
    if (!(pt.t > 0) || !(pt.p > 0)) continue;
    const t0 = Math.floor(pt.t / LIVE_BAR_MS) * LIVE_BAR_MS;
    const last = bars[bars.length - 1];
    if (!last || last.t !== t0) bars.push({ t: t0, o: pt.p, h: pt.p, l: pt.p, c: pt.p, vol: 0 });
    else {
      last.h = Math.max(last.h, pt.p);
      last.l = Math.min(last.l, pt.p);
      last.c = pt.p;
    }
  }
  return bars.slice(-LIVE_MAX_BARS);
}

function appendLivePoint(ts: number, px: number, fromOpen?: number | null) {
  if (!liveMode.value) return;
  if (!(ts > 0) || !(px > 0)) return;
  noteLiveOpen(fromOpen);
  const t0 = Math.floor(ts / LIVE_BAR_MS) * LIVE_BAR_MS;
  const last = liveBars.value[liveBars.value.length - 1];
  if (last && last.t === t0) {
    if (px === last.c && px <= last.h && px >= last.l) {
      syncLiveLast(ts, px);
      return;
    }
    upsertLiveBar({
      t: t0,
      o: last.o,
      h: Math.max(last.h, px),
      l: Math.min(last.l, px),
      c: px,
      vol: last.vol,
    });
    return;
  }
  if (!last || t0 > last.t) {
    upsertLiveBar({ t: t0, o: px, h: px, l: px, c: px, vol: 0 });
  }
}

function scheduleLiveRender() {
  if (!liveMode.value) return;
  if (liveRenderRaf) return;
  liveRenderRaf = requestAnimationFrame(() => {
    liveRenderRaf = 0;
    renderLiveChart();
  });
}

function buildLiveOption() {
  const bars = liveBars.value;
  const cats = bars.map((b) => dayjs(b.t).format('HH:mm:ss'));
  const data = bars.map((b) => [b.o, b.c, b.l, b.h]);
  let yMin = 0;
  let yMax = 1;
  if (bars.length) {
    yMin = Math.min(...bars.map((b) => b.l));
    yMax = Math.max(...bars.map((b) => b.h));
    const pad = yMax === yMin ? Math.max(Math.abs(yMax) * 0.002, 1e-8) : (yMax - yMin) * 0.12;
    yMin -= pad;
    yMax += pad;
  }
  return {
    animation: false,
    grid: { left: CHART_GRID_LEFT, right: 24, top: 24, bottom: 36 },
    tooltip: {
      trigger: 'axis',
      borderWidth: 0,
      backgroundColor: 'rgba(255,255,255,0.92)',
      textStyle: { color: '#3A2C24' },
      formatter: (params: unknown) => {
        const row = Array.isArray(params) ? params[0] : params;
        const rec = row as { dataIndex?: number };
        const b = bars[Number(rec?.dataIndex)];
        if (!b) return '';
        const chg = b.o > 0 ? ((b.c - b.o) / b.o) * 100 : 0;
        const sign = chg > 0 ? '+' : '';
        return `${dayjs(b.t).format('HH:mm:ss')}<br/>开 ${formatLivePx(b.o)} 收 ${formatLivePx(b.c)}<br/>低 ${formatLivePx(b.l)} 高 ${formatLivePx(b.h)}<br/>${sign}${chg.toFixed(2)}%`;
      },
    },
    xAxis: {
      type: 'category',
      data: cats,
      axisLabel: { color: '#8a7a70', hideOverlap: true },
      axisLine: { lineStyle: { color: 'rgba(90,58,36,0.18)' } },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      min: yMin,
      max: yMax,
      scale: true,
      axisLabel: {
        color: '#8a7a70',
        formatter: (v: number) => formatPrice(v),
      },
      splitLine: { lineStyle: { color: 'rgba(90,58,36,0.08)' } },
    },
    series: [
      {
        type: 'candlestick',
        name: 'K线',
        data,
        itemStyle: {
          color: OKX_RISE,
          color0: OKX_FALL,
          borderColor: OKX_RISE,
          borderColor0: OKX_FALL,
        },
      },
    ],
  };
}

function renderLiveChart() {
  const c = chart.value;
  if (!c || !liveMode.value) return;
  c.setOption(buildLiveOption() as Record<string, unknown>, { notMerge: true, lazyUpdate: true, silent: true });
}

async function loadLiveSeed(instId: string, session: number) {
  const res = await post<{
    result?: boolean;
    msg?: string;
    data?: { candles?: unknown[]; points?: { ts?: number; px?: number }[]; last?: number; ts?: number };
  }>({
    url: '/okx/okxRealtimeSeed',
    data: { instId },
  });
  if ((res as any)?.result === false) {
    throw new Error(String((res as any)?.msg || '拉取实时K线失败'));
  }
  if (session !== liveSession || !liveMode.value || liveInst !== instId) return;
  const data = (res as any)?.data || {};
  const parsed = (Array.isArray(data.candles) ? data.candles : [])
    .map((row: unknown) => parseCandleRow(row))
    .filter((row: LiveBar | null): row is LiveBar => !!row);
  const pts = Array.isArray(data.points) ? data.points : [];
  const seeded: { t: number; p: number }[] = [];
  for (const row of pts) {
    const t = Number(row?.ts);
    const p = Number(row?.px);
    if (t > 0 && p > 0) seeded.push({ t, p });
  }
  if (parsed.length) {
    liveBars.value = parsed.slice(-LIVE_MAX_BARS);
    livePoints.value = liveBars.value.map((b) => ({ t: b.t, p: b.c }));
    liveOpenPx.value = liveBars.value[0]?.o ?? (Number(data.last) > 0 ? Number(data.last) : null);
  } else {
    livePoints.value = seeded;
    liveBars.value = bucketPointsToBars(seeded);
    liveOpenPx.value = liveBars.value[0]?.o ?? seeded[0]?.p ?? (Number(data.last) > 0 ? Number(data.last) : null);
  }
  if (!liveBars.value.length && Number(data.last) > 0) {
    appendLivePoint(Number(data.ts) || Date.now(), Number(data.last));
  }
  scheduleLiveRender();
}

function clearLiveTimers() {
  if (livePingTimer) {
    clearInterval(livePingTimer);
    livePingTimer = null;
  }
  if (livePollTimer) {
    clearInterval(livePollTimer);
    livePollTimer = null;
  }
  if (liveRenderRaf) {
    cancelAnimationFrame(liveRenderRaf);
    liveRenderRaf = 0;
  }
}

function closeLiveWs() {
  if (livePingTimer) {
    clearInterval(livePingTimer);
    livePingTimer = null;
  }
  if (liveWs) {
    const ws = liveWs;
    liveWs = null;
    try {
      ws.onopen = null;
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;
      ws.close();
    } catch {
      /* ignore */
    }
  }
}

function startLivePolling(instId: string) {
  if (livePollTimer) return;
  liveStatus.value = 'polling';
  const tick = async () => {
    if (!liveMode.value || liveInst !== instId) return;
    try {
      const res = await post<{ result?: boolean; data?: { last?: number; ts?: number; sodUtc8?: number } }>({
        url: '/okx/okxRealtimeTick',
        data: { instId },
      });
      const data = (res as any)?.data;
      const px = Number(data?.last);
      const ts = Number(data?.ts) || Date.now();
      if (px > 0) appendLivePoint(ts, px, Number(data?.sodUtc8) || null);
    } catch {
      /* keep trying */
    }
  };
  void tick();
  livePollTimer = setInterval(() => void tick(), 1000);
}

function openLiveWs(instId: string) {
  closeLiveWs();
  liveStatus.value = 'connecting';
  liveError.value = '';
  let opened = false;
  let ws: WebSocket;
  try {
    ws = new WebSocket(OKX_PUBLIC_WS);
  } catch (e: any) {
    liveError.value = e?.message || '无法打开行情连接';
    startLivePolling(instId);
    return;
  }
  liveWs = ws;
  ws.onopen = () => {
    if (liveWs !== ws || liveInst !== instId) return;
    opened = true;
    liveStatus.value = 'live';
    try {
      ws.send(
        JSON.stringify({
          op: 'subscribe',
          args: [
            { channel: 'trades', instId },
            { channel: 'tickers', instId },
          ],
        }),
      );
    } catch {
      startLivePolling(instId);
      return;
    }
    livePingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send('ping');
        } catch {
          /* ignore */
        }
      }
    }, 15000);
  };
  ws.onmessage = (ev) => {
    if (!liveMode.value || liveWs !== ws || liveInst !== instId) return;
    const raw = String(ev.data || '');
    if (!raw || raw === 'pong') return;
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const channel = String(msg?.arg?.channel || '');
    const rows = Array.isArray(msg?.data) ? msg.data : [];
    for (const row of rows) {
      if (channel === 'trades') {
        appendLivePoint(Number(row?.ts), Number(row?.px));
      } else if (channel === 'tickers') {
        appendLivePoint(Number(row?.ts), Number(row?.last), Number(row?.sodUtc8) || Number(row?.open24h) || null);
      }
    }
  };
  ws.onerror = () => {
    /* onclose will fallback */
  };
  ws.onclose = () => {
    if (liveWs !== ws) return;
    liveWs = null;
    if (!liveMode.value || liveInst !== instId) return;
    if (!opened) liveError.value = '行情连接失败，已改用轮询';
    startLivePolling(instId);
  };
}

async function startLive() {
  const instId = resolveLiveInstId();
  if (!instId) {
    ElMessage.info('缺少合约编码，无法看实时行情');
    return;
  }
  const session = ++liveSession;
  liveMode.value = true;
  liveInst = instId;
  liveStatus.value = 'connecting';
  liveError.value = '';
  clearLiveTimers();
  closeLiveWs();
  try {
    await loadLiveSeed(instId, session);
  } catch (e: any) {
    if (session === liveSession) liveError.value = e?.message || '起步数据失败';
  }
  if (session !== liveSession || !liveMode.value || liveInst !== instId) return;
  openLiveWs(instId);
}

function stopLive() {
  liveSession += 1;
  liveMode.value = false;
  liveInst = '';
  liveStatus.value = 'idle';
  liveError.value = '';
  livePoints.value = [];
  liveBars.value = [];
  liveOpenPx.value = null;
  clearLiveTimers();
  closeLiveWs();
}

function resetChartAfterLive() {
  const c = chart.value;
  if (!c) return;
  try {
    c.clear();
  } catch {
    /* ignore */
  }
  klineEntered = false;
  pendingLoadAnimation = true;
}

function setDrawSrMode(mode: DrawSrMode) {
  drawSrMode.value = mode;
  clearDraftGraphic();
  // 画区时关掉 inside 拖移，改用手势；平移模式交给 blank pan
  scheduleRender();
}

function clearManualSrZones() {
  manualSrZones.value = [];
  prevAxisDates = [];
  emit('update:manualSrCount', 0);
  clearDraftGraphic();
  scheduleRender();
}

function undoLastManualSrZone() {
  if (!manualSrZones.value.length) return;
  manualSrZones.value = manualSrZones.value.slice(0, -1);
  emit('update:manualSrCount', manualSrZones.value.length);
  scheduleRender();
}

defineExpose({
  clearManualSrZones,
  lockZoomForNextRender,
  playAppendLoadAnimation,
});

/** 实例首次绘制、切周期、从实时切回时走一轮 520ms 入场动画；追加/止损等重绘不再播。 */
let pendingLoadAnimation = true;
let klineEntered = false;
let loadAnimPinTimer: ReturnType<typeof setTimeout> | 0 = 0;

function clearLoadAnimPinTimer() {
  if (loadAnimPinTimer) {
    clearTimeout(loadAnimPinTimer);
    loadAnimPinTimer = 0;
  }
}

function unwrapZoomPercent(raw: unknown, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (Array.isArray(raw) && raw.length > 0) {
    const n = Number(raw[0]);
    if (Number.isFinite(n)) return n;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function findFirstRealBarIndex(bars: { empty?: boolean }[]): number {
  for (let i = 0; i < bars.length; i++) {
    if (!bars[i]?.empty) return i;
  }
  return 0;
}

function barsFromDetail(): { empty?: boolean }[] {
  const rows = props.detail?.klineData;
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    const open = normalizeNumber(row.open);
    const high = normalizeNumber(row.high);
    const low = normalizeNumber(row.low);
    const close = normalizeNumber(row.close);
    return { empty: open == null && high == null && low == null && close == null };
  });
}

/** 用当前百分比 + 轴/真 K，生成带锚点的锁窗（轴变长后仍能还原同一批 K） */
function zoomLockFromPercent(start: number, end: number, datesLen: number, bars: { empty?: boolean }[]): ZoomLock {
  const n = Math.max(1, datesLen);
  const i0 = Math.max(0, Math.min(n - 1, Math.floor((start / 100) * n)));
  const i1 = Math.max(i0, Math.min(n - 1, Math.ceil((end / 100) * n) - 1));
  const firstReal = findFirstRealBarIndex(bars);
  const visibleBars = Math.max(1, i1 - i0 + 1);
  return {
    start,
    end,
    anchorOffset: i0 - firstReal,
    visibleBars,
    lockByAnchor: true,
  };
}

function resolveAnchorZoom(
  dates: string[],
  bars: { empty?: boolean }[],
  z: ZoomLock,
): { start: number; end: number } | null {
  if (!z.lockByAnchor || z.anchorOffset == null || z.visibleBars == null) return null;
  const n = dates.length;
  if (n < 1) return null;
  const firstReal = findFirstRealBarIndex(bars);
  let i0 = Math.round(firstReal + z.anchorOffset);
  let i1 = i0 + Math.max(1, Math.round(z.visibleBars)) - 1;
  if (i0 < 0) {
    i1 -= i0;
    i0 = 0;
  }
  if (i1 >= n) {
    const over = i1 - (n - 1);
    i1 = n - 1;
    i0 = Math.max(0, i0 - over);
  }
  if (i1 < i0) i1 = i0;
  const start = (i0 / n) * 100;
  const end = ((i1 + 1) / n) * 100;
  return {
    start: Math.max(0, Math.min(100, start)),
    end: Math.max(0, Math.min(100, Math.max(end, start + 0.05))),
  };
}

/** 追加前先锁窗口，避免 detail 更新抢先重绘把缩放打回默认 */
function lockZoomForNextRender() {
  const cur = captureDataZoom();
  if (cur) {
    // 轴长固定：只用锚点锁可见根数。
    // 勿用 lockByTime——追加会吃掉右侧占位并改写末尾时间，时间钉窗常失败，
    // 回退成「真 K 铺满」后最大缩放会被冲掉。
    pendingDataZoom = {
      ...cur,
      lockByTime: false,
      lockByAnchor: true,
      visibleBars: Math.max(1, Math.round(cur.visibleBars ?? 1)),
    };
  }
  preserveDataZoom.value = true;
  // 挡住紧随其后的 detail watch，交给 playAppendLoadAnimation 统一重绘
  pendingLoadAnimation = true;
}

function playAppendLoadAnimation() {
  // 追加前已 lock；这里不再重采（此时 option 仍是旧轴，但二次覆盖易丢锚点）
  if (!pendingDataZoom) lockZoomForNextRender();
  else {
    pendingDataZoom = {
      ...pendingDataZoom,
      lockByTime: false,
      lockByAnchor: true,
    };
    preserveDataZoom.value = true;
  }
  pendingLoadAnimation = true;
  // 拦住 detail watch 的无动画重绘，下一帧再走入场动画并保持缩放
  void nextTick(() => {
    pendingLoadAnimation = true;
    scheduleRender();
  });
}

const chartWrapRef = ref<HTMLElement | null>(null);
const ctxMenu = ref<{ x: number; y: number; price: number; time: string } | null>(null);
const plotRect = ref({ left: 0, top: 0, width: 0, height: 0 });
const plotLayoutTick = ref(0);

const bracketOrdersForOverlay = computed<ManualBracketOrder[]>(() => [
  ...(props.manualDraftOrders ?? []),
  ...(props.manualOrders ?? []),
]);

function refreshPlotRect() {
  const c = chart.value;
  if (!c) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const model = (c as any).getModel?.();
    const grid = model?.getComponent?.('grid', 0);
    const rect = grid?.coordinateSystem?.getRect?.();
    if (rect) {
      plotRect.value = {
        left: Number(rect.x) || 0,
        top: Number(rect.y) || 0,
        width: Number(rect.width) || 0,
        height: Number(rect.height) || 0,
      };
      plotLayoutTick.value += 1;
    }
  } catch {
    /* ignore */
  }
  scheduleSrOverlayRefresh();
}

function priceToPixelY(price: number): number | null {
  plotLayoutTick.value;
  const c = chart.value;
  const dates = axisDatesRef.value;
  if (!c || !dates.length || !Number.isFinite(price)) return null;
  const mid = dates[Math.floor(dates.length / 2)] ?? dates[0];
  try {
    const pt = c.convertToPixel({ xAxisIndex: 0, yAxisIndex: 0 }, [mid, price]);
    if (!Array.isArray(pt) || pt.length < 2) return null;
    const y = Number(pt[1]);
    return Number.isFinite(y) ? y : null;
  } catch {
    return null;
  }
}

function pixelToPrice(offsetY: number): number | null {
  const c = chart.value;
  const dates = axisDatesRef.value;
  if (!c || !dates.length) return null;
  const x =
    plotRect.value.left + Math.max(1, plotRect.value.width) / 2;
  try {
    const raw = c.convertFromPixel({ xAxisIndex: 0, yAxisIndex: 0 }, [x, offsetY]);
    if (!Array.isArray(raw) || raw.length < 2) return null;
    const p = Number(raw[1]);
    return Number.isFinite(p) && p > 0 ? p : null;
  } catch {
    return null;
  }
}

const draftStopPx = ref<number | null>(null);
const stopDragging = ref(false);
const stopLineHover = ref(false);
const stopDragClamped = ref(false);
const stopMoveArmedLocal = ref(false);
const stopMoveArmed = computed({
  get: () => (props.stopPriceDraggable ? stopMoveArmedLocal.value : false),
  set: (v: boolean) => {
    const next = !!v && !!props.stopPriceDraggable;
    if (stopMoveArmedLocal.value === next) return;
    stopMoveArmedLocal.value = next;
    emit('update:stopMoveArmed', next);
  },
});
const stopMoveMenu = ref<{ x: number; y: number } | null>(null);
const draftTpPx = ref<number | null>(null);
const tpDragging = ref(false);
const tpLineHover = ref(false);
const tpDragClamped = ref(false);
const tpMoveArmedLocal = ref(false);
const tpMoveArmed = computed({
  get: () => (props.takeProfitEditable ? tpMoveArmedLocal.value : false),
  set: (v: boolean) => {
    const next = !!v && !!props.takeProfitEditable;
    if (tpMoveArmedLocal.value === next) return;
    tpMoveArmedLocal.value = next;
    emit('update:tpMoveArmed', next);
  },
});
let tpDragPointerId: number | null = null;
let tpDragMoveRaf = 0;
let tpDragLastY = 0;
let lastContextPrice: number | null = null;
let lastContextOffset = { x: 0, y: 0 };

const hasStopLine = computed(() => displayedStopPx() != null);
const hasTpLine = computed(() => displayedTpPx() != null);
const protectiveEditEnabled = computed(
  () =>
    !!(
      props.stopPriceDraggable ||
      props.takeProfitEditable ||
      props.entryPriceEditable ||
      props.closePositionEnabled
    ),
);
let stopDragPointerId: number | null = null;
let stopDragMoveRaf = 0;
let stopDragLastY = 0;

function displayedStopPx(): number | null {
  const draft = draftStopPx.value;
  if (draft != null && Number.isFinite(draft)) return draft;
  return normalizeNumber(props.stopPrice);
}

function clampDragStopPrice(raw: number): { price: number; clamped: boolean } {
  if (!Number.isFinite(raw) || raw <= 0) return { price: raw, clamped: true };
  const limit = normalizeNumber(props.stopDragLimitPrice);
  const side = String(props.stopDragSide || '').trim().toUpperCase();
  if (limit == null || !(limit > 0)) return { price: raw, clamped: false };
  const isShort = side === 'SHORT' || side === 'SELL';
  const tick = Math.max(Math.abs(limit) * 1e-6, 1e-8);
  if (isShort) {
    if (raw <= limit) return { price: limit + tick, clamped: true };
    return { price: raw, clamped: false };
  }
  if (raw >= limit) return { price: limit - tick, clamped: true };
  return { price: raw, clamped: false };
}

function syncDraftStopFromProp() {
  if (stopDragging.value) return;
  draftStopPx.value = normalizeNumber(props.stopPrice);
  stopDragClamped.value = false;
}

function displayedTpPx(): number | null {
  const draft = draftTpPx.value;
  if (draft != null && Number.isFinite(draft)) return draft;
  return normalizeNumber(props.takeProfitPrice);
}

function clampDragTpPrice(raw: number): { price: number; clamped: boolean } {
  if (!Number.isFinite(raw) || raw <= 0) return { price: raw, clamped: true };
  const limit = normalizeNumber(props.stopDragLimitPrice);
  const side = String(props.stopDragSide || '').trim().toUpperCase();
  if (limit == null || !(limit > 0)) return { price: raw, clamped: false };
  const isShort = side === 'SHORT' || side === 'SELL';
  const tick = Math.max(Math.abs(limit) * 1e-6, 1e-8);
  if (isShort) {
    if (raw >= limit) return { price: limit - tick, clamped: true };
    return { price: raw, clamped: false };
  }
  if (raw <= limit) return { price: limit + tick, clamped: true };
  return { price: raw, clamped: false };
}

function defaultTpPrice(): number | null {
  if (lastContextPrice != null && lastContextPrice > 0) {
    return clampDragTpPrice(lastContextPrice).price;
  }
  const limit = normalizeNumber(props.stopDragLimitPrice);
  const side = String(props.stopDragSide || '').trim().toUpperCase();
  if (limit == null || !(limit > 0)) return null;
  const isShort = side === 'SHORT' || side === 'SELL';
  return clampDragTpPrice(isShort ? limit * 0.99 : limit * 1.01).price;
}

function syncDraftTpFromProp() {
  if (tpDragging.value) return;
  draftTpPx.value = normalizeNumber(props.takeProfitPrice);
  tpDragClamped.value = false;
}

const stopLineOverlay = computed(() => {
  if (!props.stopPriceDraggable) return null;
  const px = displayedStopPx();
  if (px == null) return null;
  const y = priceToPixelY(px);
  if (y == null || !plotRect.value?.width) return null;
  const labelName = String(props.stopPriceLabel || '止损').trim() || '止损';
  return {
    style: {
      left: `${plotRect.value.left}px`,
      width: `${plotRect.value.width}px`,
      top: `${y}px`,
    },
    label: `${labelName} ${formatPrice(px)}`,
    title: stopMoveArmed.value
      ? '按住上下拖动调整止损，松开后需点保存才会改账本和交易所'
      : '右键打开菜单可移动止损，点保存后才会改账本和交易所',
    flipSave: shouldFlipLineSave(y),
  };
});

const tpLineOverlay = computed(() => {
  if (!props.takeProfitEditable && normalizeNumber(props.takeProfitPrice) == null && draftTpPx.value == null) {
    return null;
  }
  const px = displayedTpPx();
  if (px == null) return null;
  const y = priceToPixelY(px);
  if (y == null || !plotRect.value?.width) return null;
  const labelName = String(props.takeProfitPriceLabel || '止盈').trim() || '止盈';
  return {
    style: {
      left: `${plotRect.value.left}px`,
      width: `${plotRect.value.width}px`,
      top: `${y}px`,
    },
    label: `${labelName} ${formatPrice(px)}`,
    title: tpMoveArmed.value
      ? '按住上下拖动调整止盈，松开后需点保存才会改账本和交易所'
      : '右键打开菜单可设置或移动止盈，点保存后才会改账本和交易所',
    flipSave: shouldFlipLineSave(y),
  };
});

function isShortProtectiveSide(): boolean {
  const side = String(props.stopDragSide || '').trim().toUpperCase();
  return side === 'SHORT' || side === 'SELL';
}

function resolvedEntryPx(): number | null {
  if (!props.showPositionZones) return null;
  const fromProp = normalizeNumber(props.entryPrice);
  if (fromProp != null && fromProp > 0) return fromProp;
  const fromDetail = normalizeNumber(props.detail?.openPrice);
  return fromDetail != null && fromDetail > 0 ? fromDetail : null;
}

function shouldFlipLineSave(y: number): boolean {
  const rect = plotRect.value;
  if (!rect?.height) return false;
  return y + 44 > rect.top + rect.height;
}

function zoneStyleBetween(y0: number, y1: number): Record<string, string> | null {
  const rect = plotRect.value;
  if (!rect?.width || !rect.height) return null;
  const topBound = rect.top;
  const botBound = rect.top + rect.height;
  const top = Math.max(topBound, Math.min(y0, y1));
  const bot = Math.min(botBound, Math.max(y0, y1));
  if (!(bot - top > 1)) return null;
  return {
    left: `${rect.left}px`,
    width: `${rect.width}px`,
    top: `${top}px`,
    height: `${bot - top}px`,
  };
}

function isProfitSideOfEntry(price: number, entry: number): boolean {
  if (!Number.isFinite(price) || !Number.isFinite(entry)) return false;
  return isShortProtectiveSide() ? price < entry : price > entry;
}

function moreFavorablePrice(a: number, b: number): number {
  return isShortProtectiveSide() ? Math.min(a, b) : Math.max(a, b);
}

const positionZoneOverlays = computed(() => {
  if (!props.showPositionZones) return [] as Array<{ id: string; kind: 'profit' | 'loss'; style: Record<string, string>; label: string }>;
  const entry = resolvedEntryPx();
  if (entry == null) return [];
  const yEntry = priceToPixelY(entry);
  if (yEntry == null) return [];
  const zones: Array<{ id: string; kind: 'profit' | 'loss'; style: Record<string, string>; label: string }> = [];
  const sl = displayedStopPx();
  if (sl != null && sl !== entry) {
    const ySl = priceToPixelY(sl);
    if (ySl != null) {
      const style = zoneStyleBetween(yEntry, ySl);
      if (style) zones.push({ id: 'loss', kind: 'loss', style, label: '止损区' });
    }
  }
  const tp = displayedTpPx();
  const last = normalizeNumber(props.stopDragLimitPrice);
  let profitEnd: number | null = null;
  if (tp != null && tp !== entry) profitEnd = tp;
  if (last != null && last > 0 && isProfitSideOfEntry(last, entry)) {
    profitEnd = profitEnd == null ? last : moreFavorablePrice(profitEnd, last);
  }
  if (profitEnd != null && profitEnd !== entry) {
    const yProf = priceToPixelY(profitEnd);
    if (yProf != null) {
      const style = zoneStyleBetween(yEntry, yProf);
      if (style) zones.push({ id: 'profit', kind: 'profit', style, label: '盈利区' });
    }
  }
  return zones;
});

function emitSaveStop() {
  if (!props.stopDirty || props.stopSaving) return;
  emit('save-stop');
}

function emitSaveTp() {
  if (!props.tpDirty || props.tpSaving) return;
  emit('save-take-profit');
}

function emitSaveEntry() {
  if (!props.entryDirty || props.entrySaving) return;
  emit('save-entry');
}

const draftEntryPx = ref<number | null>(null);
const entryDragging = ref(false);
const entryLineHover = ref(false);
const entryDragClamped = ref(false);
const entryMoveArmedLocal = ref(false);
const entryMoveArmed = computed({
  get: () => (props.entryPriceEditable ? entryMoveArmedLocal.value : false),
  set: (v: boolean) => {
    const next = !!v && !!props.entryPriceEditable;
    if (entryMoveArmedLocal.value === next) return;
    entryMoveArmedLocal.value = next;
    emit('update:entryMoveArmed', next);
  },
});
let entryDragPointerId: number | null = null;
let entryDragMoveRaf = 0;
let entryDragLastY = 0;

function displayedEntryPx(): number | null {
  const draft = draftEntryPx.value;
  if (draft != null && Number.isFinite(draft)) return draft;
  return normalizeNumber(props.guidePrice);
}

const hasEntryLine = computed(() => displayedEntryPx() != null);

function clampDragEntryPrice(raw: number): { price: number; clamped: boolean } {
  if (!Number.isFinite(raw) || raw <= 0) return { price: raw, clamped: true };
  const limit = normalizeNumber(props.stopDragLimitPrice);
  const side = String(props.stopDragSide || '').trim().toUpperCase();
  if (limit == null || !(limit > 0)) return { price: raw, clamped: false };
  const isShort = side === 'SHORT' || side === 'SELL';
  const tick = Math.max(Math.abs(limit) * 1e-6, 1e-8);
  if (isShort) {
    if (raw <= limit) return { price: limit + tick, clamped: true };
    return { price: raw, clamped: false };
  }
  if (raw >= limit) return { price: limit - tick, clamped: true };
  return { price: raw, clamped: false };
}

function syncDraftEntryFromProp() {
  if (entryDragging.value) return;
  draftEntryPx.value = normalizeNumber(props.guidePrice);
  entryDragClamped.value = false;
}

const entryHitOverlay = computed(() => {
  if (!props.entryPriceEditable) return null;
  const px = displayedEntryPx();
  if (px == null) return null;
  const y = priceToPixelY(px);
  if (y == null || !plotRect.value?.width) return null;
  return {
    style: {
      left: `${plotRect.value.left}px`,
      width: `${plotRect.value.width}px`,
      top: `${y}px`,
    },
    title: entryMoveArmed.value
      ? '按住上下拖动调整开仓限价，松开后需点保存才会改该笔交易所挂单'
      : '右键打开菜单可移动开仓价，点保存后才会改该笔交易所挂单限价',
    flipSave: shouldFlipLineSave(y),
  };
});

function patchGuideLineSeries(price: number) {
  const c = chart.value;
  const dates = axisDatesRef.value;
  if (!c || !dates.length || !Number.isFinite(price)) return;
  const labelName = String(props.guidePriceLabel || '开仓价').trim() || '开仓价';
  try {
    c.setOption(
      {
        series: [
          {
            id: 'guide-price-line',
            data: dates.map(() => price),
            endLabel: { show: true, formatter: `${labelName} ${formatPrice(price)}` },
          },
        ],
      },
      { lazyUpdate: true },
    );
  } catch {
    /* ignore */
  }
}

function applyDragEntryAtY(offsetY: number) {
  const raw = pixelToPrice(offsetY);
  if (raw == null) return;
  const next = clampDragEntryPrice(raw);
  draftEntryPx.value = next.price;
  entryDragClamped.value = next.clamped;
  patchGuideLineSeries(next.price);
  emit('entry-price-preview', { price: next.price, clamped: next.clamped });
}

function armEntryMove() {
  if (!props.entryPriceEditable || displayedEntryPx() == null) return;
  closeStopMoveMenu();
  if (stopMoveArmed.value) disarmStopMove();
  if (tpMoveArmed.value) disarmTpMove();
  entryMoveArmed.value = true;
}

function armEntryMoveFromMenu() {
  armEntryMove();
}

function disarmEntryMove() {
  closeStopMoveMenu();
  if (entryDragging.value) {
    onEntryLinePointerUp({ pointerId: entryDragPointerId ?? 0 } as PointerEvent);
  }
  entryMoveArmed.value = false;
}

function onEntryLinePointerDown(e: PointerEvent) {
  if (!props.entryPriceEditable || !entryMoveArmed.value || e.button !== 0) return;
  const wrap = chartWrapRef.value;
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  entryDragging.value = true;
  entryLineHover.value = true;
  entryDragPointerId = e.pointerId;
  entryDragLastY = e.clientY - rect.top;
  setInsideMoveOnMouseMove(false);
  applyDragEntryAtY(entryDragLastY);
  window.addEventListener('pointermove', onEntryLinePointerMove);
  window.addEventListener('pointerup', onEntryLinePointerUp);
  window.addEventListener('pointercancel', onEntryLinePointerUp);
}

function onEntryLinePointerMove(e: PointerEvent) {
  if (!entryDragging.value) return;
  const wrap = chartWrapRef.value;
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  entryDragLastY = e.clientY - rect.top;
  if (entryDragMoveRaf) return;
  entryDragMoveRaf = requestAnimationFrame(() => {
    entryDragMoveRaf = 0;
    applyDragEntryAtY(entryDragLastY);
  });
}

function onEntryLinePointerUp(e: PointerEvent) {
  if (entryDragPointerId != null && e.pointerId !== entryDragPointerId && e.pointerId !== 0) return;
  if (entryDragMoveRaf) {
    cancelAnimationFrame(entryDragMoveRaf);
    entryDragMoveRaf = 0;
    applyDragEntryAtY(entryDragLastY);
  }
  entryDragging.value = false;
  entryDragPointerId = null;
  setInsideMoveOnMouseMove(true);
  window.removeEventListener('pointermove', onEntryLinePointerMove);
  window.removeEventListener('pointerup', onEntryLinePointerUp);
  window.removeEventListener('pointercancel', onEntryLinePointerUp);
}

function onEntryLinePointerLeave() {
  if (!entryDragging.value) entryLineHover.value = false;
}

function setInsideMoveOnMouseMove(enabled: boolean) {
  const c = chart.value;
  if (!c) return;
  try {
    c.setOption(
      {
        dataZoom: [
          {
            type: 'inside',
            moveOnMouseMove: enabled && !props.enableGestures && !stopDragging.value && !tpDragging.value && !entryDragging.value,
          },
        ],
      },
      { lazyUpdate: true },
    );
  } catch {
    /* ignore */
  }
}

function patchStopLineSeries(price: number) {
  const c = chart.value;
  const dates = axisDatesRef.value;
  if (!c || !dates.length || !Number.isFinite(price)) return;
  const labelName = String(props.stopPriceLabel || '止损').trim() || '止损';
  try {
    c.setOption(
      {
        series: [
          {
            id: 'stop-price-line',
            data: dates.map(() => price),
            endLabel: { show: false, formatter: `${labelName} ${formatPrice(price)}` },
          },
        ],
      },
      { lazyUpdate: true },
    );
  } catch {
    /* ignore */
  }
}

function applyDragStopAtY(offsetY: number) {
  const raw = pixelToPrice(offsetY);
  if (raw == null) return;
  const next = clampDragStopPrice(raw);
  draftStopPx.value = next.price;
  stopDragClamped.value = next.clamped;
  patchStopLineSeries(next.price);
  emit('stop-price-preview', { price: next.price, clamped: next.clamped });
}

function closeStopMoveMenu() {
  stopMoveMenu.value = null;
}

function armStopMove() {
  if (!props.stopPriceDraggable) return;
  closeStopMoveMenu();
  if (tpMoveArmed.value) disarmTpMove();
  if (entryMoveArmed.value) disarmEntryMove();
  stopMoveArmed.value = true;
}

function armStopMoveFromMenu() {
  armStopMove();
}

function disarmStopMove() {
  closeStopMoveMenu();
  if (stopDragging.value) {
    onStopLinePointerUp({ pointerId: stopDragPointerId ?? 0 } as PointerEvent);
  }
  stopMoveArmed.value = false;
}

function isNearStopLine(offsetY: number, slop = 14): boolean {
  const px = displayedStopPx();
  if (px == null) return false;
  const y = priceToPixelY(px);
  return y != null && Math.abs(offsetY - y) <= slop;
}

function placeStopMoveMenu(offsetX: number, offsetY: number) {
  const wrap = chartWrapRef.value;
  const w = wrap?.clientWidth ?? 320;
  const h = wrap?.clientHeight ?? 240;
  stopMoveMenu.value = {
    x: Math.min(Math.max(8, offsetX), w - 160),
    y: Math.min(Math.max(8, offsetY), h - 160),
  };
}

function emitClosePosition() {
  closeStopMoveMenu();
  emit('close-position');
}

function onChartAreaContextMenu(e: MouseEvent) {
  if (!protectiveEditEnabled.value) return;
  e.preventDefault();
  e.stopPropagation();
  const wrap = chartWrapRef.value;
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  lastContextOffset = { x, y };
  const raw = pixelToPrice(y);
  lastContextPrice = raw != null && raw > 0 ? raw : null;
  placeStopMoveMenu(x, y);
}

function onProtectiveContextMenu(e: MouseEvent) {
  if (!protectiveEditEnabled.value) return;
  e.preventDefault();
  e.stopPropagation();
  const wrap = chartWrapRef.value;
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  lastContextOffset = { x, y };
  const raw = pixelToPrice(y);
  lastContextPrice = raw != null && raw > 0 ? raw : lastContextPrice;
  placeStopMoveMenu(x, y);
}

function armTpMove() {
  if (!props.takeProfitEditable) return;
  closeStopMoveMenu();
  if (stopMoveArmed.value) disarmStopMove();
  if (entryMoveArmed.value) disarmEntryMove();
  if (displayedTpPx() == null) {
    const init = defaultTpPrice();
    if (init == null) return;
    draftTpPx.value = init;
    tpDragClamped.value = clampDragTpPrice(init).clamped;
    patchTpLineSeries(init);
    emit('take-profit-preview', { price: init, clamped: tpDragClamped.value });
  }
  tpMoveArmed.value = true;
}

function armTpMoveFromMenu() {
  armTpMove();
}

function disarmTpMove() {
  closeStopMoveMenu();
  if (tpDragging.value) {
    onTpLinePointerUp({ pointerId: tpDragPointerId ?? 0 } as PointerEvent);
  }
  tpMoveArmed.value = false;
}

function disarmAllMoves() {
  disarmStopMove();
  disarmTpMove();
  disarmEntryMove();
}

function patchTpLineSeries(price: number) {
  const c = chart.value;
  const dates = axisDatesRef.value;
  if (!c || !dates.length || !Number.isFinite(price)) return;
  const labelName = String(props.takeProfitPriceLabel || '止盈').trim() || '止盈';
  try {
    c.setOption(
      {
        series: [
          {
            id: 'take-profit-line',
            data: dates.map(() => price),
            endLabel: { show: false, formatter: `${labelName} ${formatPrice(price)}` },
          },
        ],
      },
      { lazyUpdate: true },
    );
  } catch {
    /* ignore */
  }
}

function applyDragTpAtY(offsetY: number) {
  const raw = pixelToPrice(offsetY);
  if (raw == null) return;
  const next = clampDragTpPrice(raw);
  draftTpPx.value = next.price;
  tpDragClamped.value = next.clamped;
  patchTpLineSeries(next.price);
  emit('take-profit-preview', { price: next.price, clamped: next.clamped });
}

function onTpLinePointerDown(e: PointerEvent) {
  if (!props.takeProfitEditable || !tpMoveArmed.value || e.button !== 0) return;
  const wrap = chartWrapRef.value;
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  tpDragging.value = true;
  tpLineHover.value = true;
  tpDragPointerId = e.pointerId;
  tpDragLastY = e.clientY - rect.top;
  setInsideMoveOnMouseMove(false);
  applyDragTpAtY(tpDragLastY);
  window.addEventListener('pointermove', onTpLinePointerMove);
  window.addEventListener('pointerup', onTpLinePointerUp);
  window.addEventListener('pointercancel', onTpLinePointerUp);
}

function onTpLinePointerMove(e: PointerEvent) {
  if (!tpDragging.value) return;
  if (tpDragPointerId != null && e.pointerId !== tpDragPointerId) return;
  const wrap = chartWrapRef.value;
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  tpDragLastY = e.clientY - rect.top;
  if (tpDragMoveRaf) return;
  tpDragMoveRaf = requestAnimationFrame(() => {
    tpDragMoveRaf = 0;
    if (tpDragging.value) applyDragTpAtY(tpDragLastY);
  });
}

function onTpLinePointerUp(e: PointerEvent) {
  if (tpDragPointerId != null && e.pointerId !== tpDragPointerId) return;
  if (tpDragMoveRaf) {
    cancelAnimationFrame(tpDragMoveRaf);
    tpDragMoveRaf = 0;
    applyDragTpAtY(tpDragLastY);
  }
  tpDragging.value = false;
  tpDragPointerId = null;
  tpLineHover.value = false;
  setInsideMoveOnMouseMove(true);
  window.removeEventListener('pointermove', onTpLinePointerMove);
  window.removeEventListener('pointerup', onTpLinePointerUp);
  window.removeEventListener('pointercancel', onTpLinePointerUp);
}

function onTpLinePointerLeave() {
  if (!tpDragging.value) tpLineHover.value = false;
}

function onStopMoveKeyDown(e: KeyboardEvent) {
  if (!protectiveEditEnabled.value) return;
  if (e.key !== 'Escape') return;
  const el = e.target as HTMLElement | null;
  const tag = el?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;
  if (stopMoveMenu.value) {
    closeStopMoveMenu();
    e.preventDefault();
    return;
  }
  if (stopMoveArmed.value || stopDragging.value || tpMoveArmed.value || tpDragging.value || entryMoveArmed.value || entryDragging.value) {
    e.preventDefault();
    disarmAllMoves();
  }
}

function onStopLinePointerDown(e: PointerEvent) {
  if (!props.stopPriceDraggable || !stopMoveArmed.value || e.button !== 0) return;
  const wrap = chartWrapRef.value;
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  stopDragging.value = true;
  stopLineHover.value = true;
  stopDragPointerId = e.pointerId;
  stopDragLastY = e.clientY - rect.top;
  setInsideMoveOnMouseMove(false);
  applyDragStopAtY(stopDragLastY);
  window.addEventListener('pointermove', onStopLinePointerMove);
  window.addEventListener('pointerup', onStopLinePointerUp);
  window.addEventListener('pointercancel', onStopLinePointerUp);
}

function onStopLinePointerMove(e: PointerEvent) {
  if (!stopDragging.value) return;
  if (stopDragPointerId != null && e.pointerId !== stopDragPointerId) return;
  const wrap = chartWrapRef.value;
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  stopDragLastY = e.clientY - rect.top;
  if (stopDragMoveRaf) return;
  stopDragMoveRaf = requestAnimationFrame(() => {
    stopDragMoveRaf = 0;
    if (stopDragging.value) applyDragStopAtY(stopDragLastY);
  });
}

function onStopLinePointerUp(e: PointerEvent) {
  if (stopDragPointerId != null && e.pointerId !== stopDragPointerId) return;
  if (stopDragMoveRaf) {
    cancelAnimationFrame(stopDragMoveRaf);
    stopDragMoveRaf = 0;
    applyDragStopAtY(stopDragLastY);
  }
  stopDragging.value = false;
  stopDragPointerId = null;
  stopLineHover.value = false;
  setInsideMoveOnMouseMove(true);
  window.removeEventListener('pointermove', onStopLinePointerMove);
  window.removeEventListener('pointerup', onStopLinePointerUp);
  window.removeEventListener('pointercancel', onStopLinePointerUp);
}

function onStopLinePointerLeave() {
  if (!stopDragging.value) stopLineHover.value = false;
}

function closeCtxMenu() {
  ctxMenu.value = null;
}

function onCtxMark(kind: 'support' | 'resistance') {
  closeCtxMenu();
  setDrawSrMode(kind);
}

function onCtxClearMarks() {
  closeCtxMenu();
  clearManualSrZones();
}

/** 初始止损/止盈屏幕高度（像素）；盈亏默认 2:1，避免大波动币上区域缩成一条线 */
const BRACKET_SL_PX = 40;
const BRACKET_TP_PX = BRACKET_SL_PX * 2;

function onCtxOrder(side: 'LONG' | 'SHORT') {
  const menu = ctxMenu.value;
  closeCtxMenu();
  if (!menu || !(menu.price > 0)) return;
  const entry = menu.price;
  let tpPrice: number | undefined;
  let slPrice: number | undefined;
  const entryY = priceToPixelY(entry);
  if (entryY != null) {
    const tpY = side === 'LONG' ? entryY - BRACKET_TP_PX : entryY + BRACKET_TP_PX;
    const slY = side === 'LONG' ? entryY + BRACKET_SL_PX : entryY - BRACKET_SL_PX;
    const tp = pixelToPrice(tpY);
    const sl = pixelToPrice(slY);
    if (tp != null && sl != null && tp > 0 && sl > 0) {
      if (side === 'LONG') {
        tpPrice = Math.max(tp, entry * 1.001);
        slPrice = Math.min(sl, entry * 0.999);
      } else {
        tpPrice = Math.min(tp, entry * 0.999);
        slPrice = Math.max(sl, entry * 1.001);
      }
    }
  }
  emit('manual-draft', {
    side,
    entryPrice: entry,
    tpPrice,
    slPrice,
    time: menu.time,
  });
}

type BracketDrag = {
  id: string;
  kind: BracketDragKind;
  draft?: boolean;
  entry: number;
  side: 'LONG' | 'SHORT';
  tpPrice: number;
  slPrice: number;
  tpOff: number;
  slOff: number;
  /** 按下时：光标价 − 被拖线/区锚定价，避免点在色带上整区跳到光标 */
  grabOff: number;
};
let bracketDrag: BracketDrag | null = null;
let bracketMoveRaf = 0;
let bracketMoveEvent: PointerEvent | null = null;

function clampBracketPrice(
  side: 'LONG' | 'SHORT',
  entry: number,
  kind: 'tp' | 'sl',
  price: number,
): number {
  if (side === 'LONG') {
    if (kind === 'tp') return Math.max(entry * 1.0001, price);
    return Math.min(entry * 0.9999, price);
  }
  if (kind === 'tp') return Math.min(entry * 0.9999, price);
  return Math.max(entry * 1.0001, price);
}

/** 单独拖入场线：夹在止盈/止损之间 */
function clampEntryOnly(
  side: 'LONG' | 'SHORT',
  price: number,
  tp: number,
  sl: number,
): number {
  if (side === 'LONG') {
    const lo = sl * 1.0001;
    const hi = tp * 0.9999;
    if (!(hi > lo)) return price;
    return Math.min(hi, Math.max(lo, price));
  }
  const lo = tp * 1.0001;
  const hi = sl * 0.9999;
  if (!(hi > lo)) return price;
  return Math.min(hi, Math.max(lo, price));
}

function onBracketDragStart(payload: {
  id: string;
  kind: BracketDragKind;
  draft?: boolean;
  entry: number;
  side: 'LONG' | 'SHORT';
  tpPrice: number;
  slPrice: number;
  clientY: number;
}) {
  let grabOff = 0;
  const wrap = chartWrapRef.value;
  if (wrap) {
    const offsetY = payload.clientY - wrap.getBoundingClientRect().top;
    const cursorPrice = pixelToPrice(offsetY);
    const anchor =
      payload.kind === 'entry' || payload.kind === 'body'
        ? payload.entry
        : payload.kind === 'tp'
          ? payload.tpPrice
          : payload.slPrice;
    if (cursorPrice != null && cursorPrice > 0 && anchor > 0) {
      grabOff = cursorPrice - anchor;
    }
  }
  bracketDrag = {
    id: payload.id,
    kind: payload.kind,
    draft: payload.draft,
    entry: payload.entry,
    side: payload.side,
    tpPrice: payload.tpPrice,
    slPrice: payload.slPrice,
    tpOff: payload.tpPrice - payload.entry,
    slOff: payload.slPrice - payload.entry,
    grabOff,
  };
  window.addEventListener('pointermove', onBracketDragMove);
  window.addEventListener('pointerup', onBracketDragEnd);
}

function applyBracketDragPrice(rawPrice: number) {
  if (!bracketDrag) return;
  const price = rawPrice - bracketDrag.grabOff;
  if (!(price > 0)) return;
  let entry = bracketDrag.entry;
  let tp = bracketDrag.tpPrice;
  let sl = bracketDrag.slPrice;
  if (bracketDrag.kind === 'body') {
    // 拖色带：整体平移，保持止盈/止损相对距离
    entry = price;
    tp = price + bracketDrag.tpOff;
    sl = price + bracketDrag.slOff;
    if (!(entry > 0) || !(tp > 0) || !(sl > 0)) return;
  } else if (bracketDrag.kind === 'entry') {
    // 拖中间入场线：只改入场价，止盈/止损不动
    entry = clampEntryOnly(bracketDrag.side, price, tp, sl);
    if (!(entry > 0)) return;
  } else {
    const next = clampBracketPrice(bracketDrag.side, bracketDrag.entry, bracketDrag.kind, price);
    if (bracketDrag.kind === 'tp') tp = next;
    else sl = next;
  }
  bracketDrag.entry = entry;
  bracketDrag.tpPrice = tp;
  bracketDrag.slPrice = sl;
  if (bracketDrag.kind !== 'body') {
    bracketDrag.tpOff = tp - entry;
    bracketDrag.slOff = sl - entry;
  }
  emit('manual-bracket-change', {
    id: bracketDrag.id,
    openPrice: entry,
    tpPrice: tp,
    slPrice: sl,
    draft: bracketDrag.draft,
  });
}

function onBracketDragMove(e: PointerEvent) {
  bracketMoveEvent = e;
  if (bracketMoveRaf) return;
  bracketMoveRaf = requestAnimationFrame(() => {
    bracketMoveRaf = 0;
    const ev = bracketMoveEvent;
    bracketMoveEvent = null;
    if (!ev || !bracketDrag || !chartWrapRef.value) return;
    const rect = chartWrapRef.value.getBoundingClientRect();
    const offsetY = ev.clientY - rect.top;
    const raw = pixelToPrice(offsetY);
    if (!(raw != null && raw > 0)) return;
    applyBracketDragPrice(raw);
  });
}

function onBracketDragEnd() {
  if (bracketMoveRaf) {
    cancelAnimationFrame(bracketMoveRaf);
    bracketMoveRaf = 0;
  }
  bracketMoveEvent = null;
  bracketDrag = null;
  window.removeEventListener('pointermove', onBracketDragMove);
  window.removeEventListener('pointerup', onBracketDragEnd);
}

function onZrContextMenu(e: {
  offsetX: number;
  offsetY: number;
  event?: { preventDefault?: () => void; clientX?: number; clientY?: number };
}) {
  if (!props.enableManualTrade) return;
  e.event?.preventDefault?.();
  const g = readGridPoint(e.offsetX, e.offsetY);
  if (!g) return;
  const dates = axisDatesRef.value;
  const time = dates[g.idx] ?? '';
  const wrap = chartWrapRef.value?.getBoundingClientRect();
  const x = Math.min(
    Math.max(8, e.offsetX),
    (chartWrapRef.value?.clientWidth ?? 320) - 160,
  );
  const y = Math.min(
    Math.max(8, e.offsetY),
    (chartWrapRef.value?.clientHeight ?? 240) - 180,
  );
  void wrap;
  ctxMenu.value = { x, y, price: g.price, time };
}

function onDocPointerDownCloseCtx(e: PointerEvent) {
  const t = e.target as HTMLElement | null;
  if (stopMoveMenu.value && !t?.closest?.('.kline-panel__ctx--stop')) {
    closeStopMoveMenu();
  }
  if (!ctxMenu.value) return;
  if (t?.closest?.('.kline-panel__ctx')) return;
  closeCtxMenu();
}

function clearDraftGraphic() {
  draftSrRect.value = null;
}

function onGestureKeyDown(e: KeyboardEvent) {
  if (!props.enableGestures) return;
  const isUndo = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z';
  if (!isUndo) return;
  const el = e.target as HTMLElement | null;
  const tag = el?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;
  e.preventDefault();
  undoLastManualSrZone();
}

function ensureSrLegendVisible(kind: 'support' | 'resistance') {
  if (!legendHidden.value[kind]) return;
  legendHidden.value = { ...legendHidden.value, [kind]: false };
}

function axisIndexShift(prev: string[], next: string[]): number {
  if (!prev.length || !next.length || prev[0] === next[0]) return 0;
  const prevIdx = prev.indexOf(next[0]);
  if (prevIdx >= 0) return -prevIdx;
  const nextIdx = next.indexOf(prev[0]);
  if (nextIdx >= 0) return nextIdx;
  const prevMap = new Map(prev.map((d, i) => [d, i]));
  for (let i = 0; i < next.length; i++) {
    const j = prevMap.get(next[i]);
    if (j != null) return i - j;
  }
  return 0;
}

/**
 * 追加/左右占位对调时重锚定手动画区。
 * 不因一端暂时越界而丢弃区域——平移出屏后拖回来还应在。
 */
function remapManualSrZonesForAxis(nextDates: string[]) {
  if (!manualSrZones.value.length) {
    prevAxisDates = nextDates.slice();
    return;
  }
  const prev = prevAxisDates;
  if (!prev.length) {
    prevAxisDates = nextDates.slice();
    return;
  }

  const shift = axisIndexShift(prev, nextDates);
  const remapped = manualSrZones.value.map((z) => {
    let ni0 = nextDates.indexOf(z.t0);
    let ni1 = nextDates.indexOf(z.t1);
    if (ni0 < 0) ni0 = z.i0 + shift;
    if (ni1 < 0) ni1 = z.i1 + shift;
    if (ni1 < ni0) {
      const t = ni0;
      ni0 = ni1;
      ni1 = t;
    }
    return {
      ...z,
      i0: ni0,
      i1: ni1,
      t0: ni0 >= 0 && ni0 < nextDates.length ? nextDates[ni0] : z.t0,
      t1: ni1 >= 0 && ni1 < nextDates.length ? nextDates[ni1] : z.t1,
    };
  });

  const changed = remapped.some((z, i) => {
    const o = manualSrZones.value[i];
    return !o || z.i0 !== o.i0 || z.i1 !== o.i1 || z.t0 !== o.t0 || z.t1 !== o.t1;
  });
  if (changed) {
    manualSrZones.value = remapped;
    emit('update:manualSrCount', remapped.length);
  }
  prevAxisDates = nextDates.slice();
}

function convertAxisPoint(idx: number, price: number): { x: number; y: number } | null {
  const c = chart.value;
  const dates = axisDatesRef.value;
  if (!c || !Number.isFinite(idx) || !Number.isFinite(price)) return null;
  const nearest = Math.round(idx);
  const xCandidates: unknown[] = [idx];
  if (nearest >= 0 && nearest < dates.length) xCandidates.push(dates[nearest]);
  for (const xVal of xCandidates) {
    try {
      const pt = c.convertToPixel({ xAxisIndex: 0, yAxisIndex: 0 }, [xVal, price]);
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const x = Number(pt[0]);
      const y = Number(pt[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      return { x, y };
    } catch {
      /* try next */
    }
  }
  return null;
}

/** 撑压区域用 DOM 叠层：按当前视口裁剪，避免 markArea 一端出屏整块消失 */
function refreshSrOverlays() {
  const c = chart.value;
  const r = plotRect.value;
  if (!c || !(r.width > 2) || !(r.height > 2) || !manualSrZones.value.length) {
    if (srOverlayRects.value.length) srOverlayRects.value = [];
    return;
  }
  const clipL = r.left;
  const clipR = r.left + r.width;
  const clipT = r.top;
  const clipB = r.top + r.height;
  const out: SrOverlayRect[] = [];
  for (const z of manualSrZones.value) {
    if (legendHidden.value[z.kind]) continue;
    const i0 = Math.min(z.i0, z.i1);
    const i1 = Math.max(z.i0, z.i1);
    const p0 = convertAxisPoint(i0 - 0.5, z.y1);
    const p1 = convertAxisPoint(i1 + 0.5, z.y0);
    if (!p0 || !p1) continue;
    const left = Math.max(clipL, Math.min(p0.x, p1.x));
    const right = Math.min(clipR, Math.max(p0.x, p1.x));
    const top = Math.max(clipT, Math.min(p0.y, p1.y));
    const bottom = Math.min(clipB, Math.max(p0.y, p1.y));
    if (right - left < 1 || bottom - top < 1) continue;
    out.push({
      id: z.id,
      kind: z.kind,
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
      label: z.kind === 'support' ? '手动画支撑' : '手动画阻力',
    });
  }
  srOverlayRects.value = out;
}

function scheduleSrOverlayRefresh() {
  if (srOverlayRaf) return;
  srOverlayRaf = requestAnimationFrame(() => {
    srOverlayRaf = 0;
    refreshSrOverlays();
  });
}

function resolveCategoryIndex(x: unknown): number {
  const dates = axisDatesRef.value;
  if (!dates.length) return -1;
  if (typeof x === 'number' && Number.isFinite(x)) {
    return Math.max(0, Math.min(dates.length - 1, Math.round(x)));
  }
  const key = toAxisTime(String(x));
  let idx = dates.findIndex((d) => d === key || d === String(x));
  if (idx < 0) {
    const snapped = snapToNearestAxisTime(key || String(x), buildAxisTimeIndex(dates));
    if (snapped) idx = dates.indexOf(snapped);
  }
  return idx;
}

/** 把指针钳回 K 线网格内。拖到最右空白/边距时仍能读到最后一根类目。 */
function clampToPlotRect(offsetX: number, offsetY: number): { offsetX: number; offsetY: number } {
  const r = plotRect.value;
  if (!(r.width > 2) || !(r.height > 2)) return { offsetX, offsetY };
  const inset = 0.5;
  return {
    offsetX: Math.min(r.left + r.width - inset, Math.max(r.left + inset, offsetX)),
    offsetY: Math.min(r.top + r.height - inset, Math.max(r.top + inset, offsetY)),
  };
}

function readGridPoint(
  offsetX: number,
  offsetY: number,
  opts?: { clamp?: boolean },
): { idx: number; price: number } | null {
  const c = chart.value;
  if (!c) return null;
  let x = offsetX;
  let y = offsetY;
  if (opts?.clamp) {
    const p = clampToPlotRect(offsetX, offsetY);
    x = p.offsetX;
    y = p.offsetY;
  } else {
    try {
      if (!c.containPixel({ gridIndex: 0 }, [x, y])) return null;
    } catch {
      return null;
    }
  }
  let raw: unknown;
  try {
    raw = c.convertFromPixel({ gridIndex: 0 }, [x, y]);
  } catch {
    return null;
  }
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const idx = resolveCategoryIndex(raw[0]);
  const price = Number(raw[1]);
  if (idx < 0 || !Number.isFinite(price)) return null;
  return { idx, price };
}

function getInsideZoomPercent(): { start: number; end: number } {
  const c = chart.value;
  if (!c) return { start: 0, end: 100 };
  try {
    const opt = c.getOption() as {
      dataZoom?: Array<{ start?: unknown; end?: unknown; type?: string }>;
    };
    const list = opt.dataZoom ?? [];
    const dz = list.find((z) => z.type === 'inside') ?? list[0];
    return {
      start: unwrapZoomPercent(dz?.start, 0),
      end: unwrapZoomPercent(dz?.end, 100),
    };
  } catch {
    return { start: 0, end: 100 };
  }
}

type GestureDrag =
  | {
      kind: 'draw';
      startX: number;
      startY: number;
      idx0: number;
      price0: number;
    }
  | {
      kind: 'pan';
      lastX: number;
      moved: number;
    };

let gestureDrag: GestureDrag | null = null;
let docDrawListening = false;
/** 越界补位后等轴更新，避免每帧连发 extend */
let panExtendInFlight = false;
/** 刚发生过平移时，忽略紧随的 click，避免选中占位时间触发重绘异常 */
let suppressNextZrClick = false;
/**
 * 一次拖动手势内锁定窗口宽度（缩放比例）。
 * 轴长固定为 MAX_BARS，拖动只平移，不改 span、不改轴长。
 */
let panZoomLock: { visibleBars: number; spanPercent: number } | null = null;

function capturePanZoomLock() {
  const dates = axisDatesRef.value;
  const { start, end } = getInsideZoomPercent();
  const spanPercent = Math.max(0.05, end - start);
  const len = Math.max(1, dates.length);
  panZoomLock = {
    spanPercent,
    visibleBars: Math.max(1, (spanPercent / 100) * len),
  };
}

function clearPanZoomLock() {
  panZoomLock = null;
}

function getGridWidthPx(): number {
  const c = chart.value;
  if (!c) return 600;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rect = (c as any).getModel?.().getComponent?.('grid', 0)?.coordinateSystem?.getRect?.();
    if (rect?.width) return Number(rect.width);
  } catch {
    /* ignore */
  }
  return chartRef.value?.clientWidth ? Math.max(200, chartRef.value.clientWidth - 80) : 600;
}

function getOffsetInChart(clientX: number, clientY: number): { offsetX: number; offsetY: number } | null {
  const el = chartRef.value;
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return {
    offsetX: clientX - rect.left,
    offsetY: clientY - rect.top,
  };
}

function updateDraftFromOffsets(offsetX: number, offsetY: number) {
  if (!gestureDrag || gestureDrag.kind !== 'draw') return;
  const p = clampToPlotRect(offsetX, offsetY);
  const x = Math.min(gestureDrag.startX, p.offsetX);
  const y = Math.min(gestureDrag.startY, p.offsetY);
  const width = Math.abs(p.offsetX - gestureDrag.startX);
  const height = Math.abs(p.offsetY - gestureDrag.startY);
  const kind = drawSrMode.value === 'support' ? 'support' : 'resistance';
  draftSrRect.value = { x, y, width: Math.max(width, 1), height: Math.max(height, 1), kind };
}

function finishDrawAt(offsetX: number, offsetY: number) {
  const drag = gestureDrag;
  gestureDrag = null;
  detachDocDrawListeners();
  if (!drag || drag.kind !== 'draw' || drawSrMode.value === 'off') {
    clearDraftGraphic();
    return;
  }

  // 松手点常落在右缘空白/网格外：钳回 K 线区再取点，避免预览有、落区丢
  const g = readGridPoint(offsetX, offsetY, { clamp: true });
  clearDraftGraphic();
  if (!g) return;

  const dates = axisDatesRef.value;
  const i0 = Math.min(drag.idx0, g.idx);
  const i1 = Math.max(drag.idx0, g.idx);
  if (i0 < 0 || i1 < 0 || i0 >= dates.length || i1 >= dates.length) return;
  if (Math.abs(offsetX - drag.startX) < 4 && Math.abs(offsetY - drag.startY) < 4) return;

  const y0 = Math.min(drag.price0, g.price);
  const y1 = Math.max(drag.price0, g.price);
  if (!(y1 > y0)) return;

  const kind = drawSrMode.value === 'support' ? 'support' : 'resistance';
  manualSrZones.value = [
    ...manualSrZones.value,
    {
      id: `m-${Date.now()}-${manualSrZones.value.length}`,
      kind,
      i0,
      i1,
      t0: dates[i0],
      t1: dates[i1],
      y0,
      y1,
    },
  ];
  emit('update:manualSrCount', manualSrZones.value.length);
  ensureSrLegendVisible(kind);
  if (props.enableManualTrade) {
    setDrawSrMode('off');
  }
  scheduleRender();
  scheduleSrOverlayRefresh();
}

function onDocDrawPointerMove(e: PointerEvent) {
  if (!gestureDrag || gestureDrag.kind !== 'draw') return;
  const p = getOffsetInChart(e.clientX, e.clientY);
  if (!p) return;
  updateDraftFromOffsets(p.offsetX, p.offsetY);
}

function onDocDrawPointerUp(e: PointerEvent) {
  if (!gestureDrag || gestureDrag.kind !== 'draw') return;
  const p = getOffsetInChart(e.clientX, e.clientY);
  finishDrawAt(p?.offsetX ?? gestureDrag.startX, p?.offsetY ?? gestureDrag.startY);
}

function attachDocDrawListeners() {
  if (docDrawListening) return;
  docDrawListening = true;
  document.addEventListener('pointermove', onDocDrawPointerMove, true);
  document.addEventListener('pointerup', onDocDrawPointerUp, true);
  document.addEventListener('pointercancel', onDocDrawPointerUp, true);
}

function detachDocDrawListeners() {
  if (!docDrawListening) return;
  docDrawListening = false;
  document.removeEventListener('pointermove', onDocDrawPointerMove, true);
  document.removeEventListener('pointerup', onDocDrawPointerUp, true);
  document.removeEventListener('pointercancel', onDocDrawPointerUp, true);
}

function onZrGestureMouseDown(e: {
  offsetX: number;
  offsetY: number;
  target?: unknown;
  cancelBubble?: boolean;
}) {
  if (!props.enableGestures) return;
  const c = chart.value;
  if (!c) return;
  const inGrid = (() => {
    try {
      return c.containPixel({ gridIndex: 0 }, [e.offsetX, e.offsetY]);
    } catch {
      return false;
    }
  })();
  if (!inGrid) return;

  if (drawSrMode.value !== 'off') {
    refreshPlotRect();
    const g = readGridPoint(e.offsetX, e.offsetY);
    if (!g) return;
    gestureDrag = {
      kind: 'draw',
      startX: e.offsetX,
      startY: e.offsetY,
      idx0: g.idx,
      price0: g.price,
    };
    updateDraftFromOffsets(e.offsetX, e.offsetY);
    attachDocDrawListeners();
    e.cancelBubble = true;
    return;
  }

  // 自定义平移（手势开启时关掉 inside.moveOnMouseMove，避免抢事件）
  gestureDrag = { kind: 'pan', lastX: e.offsetX, moved: 0 };
  capturePanZoomLock();
  preserveDataZoom.value = true;
  e.cancelBubble = true;
}

function onZrGestureMouseMove(e: { offsetX: number; offsetY: number; cancelBubble?: boolean }) {
  if (!gestureDrag || !props.enableGestures) return;
  const c = chart.value;
  if (!c) return;

  // 画区由 document pointermove 负责预览
  if (gestureDrag.kind === 'draw') {
    e.cancelBubble = true;
    return;
  }

  const dx = e.offsetX - gestureDrag.lastX;
  gestureDrag.lastX = e.offsetX;
  gestureDrag.moved += Math.abs(dx);
  if (Math.abs(dx) < 1) return;
  panChartByPixelDelta(dx);
  e.cancelBubble = true;
}

/**
 * 平移只改窗口位置，不改变缩放（span 锁定）。
 * 向左越界：右侧占位挪到左侧（可拖出界面）；拖回视口离开左占位后自动还原布局。
 */
function panChartByPixelDelta(dx: number) {
  const c = chart.value;
  const dates = axisDatesRef.value;
  if (!c || dates.length < 2) return;

  const { start } = getInsideZoomPercent();
  if (!panZoomLock) capturePanZoomLock();
  const lock = panZoomLock!;
  const span = lock.spanPercent;
  const len = dates.length;
  const gridW = Math.max(1, getGridWidthPx());
  const dPercent = (-dx * span) / gridW;
  let newStart = start + dPercent;

  const applyFixedSpan = (s: number) => {
    let lo = s;
    if (lo < 0) lo = 0;
    if (lo + span > 100) lo = Math.max(0, 100 - span);
    const hi = Math.min(100, lo + span);
    lo = Math.max(0, hi - span);
    preserveDataZoom.value = true;
    pendingDataZoom = { start: lo, end: hi };
    c.dispatchAction({ type: 'dataZoom', start: lo, end: hi });
    return lo;
  };

  /** 视口已完全离开左侧占位 → 占位还回右侧，缩放不变、真 K 不变 */
  const tryRestoreLeftPads = (lo: number) => {
    if (panExtendInFlight) return lo;
    const viewStartIdx = (lo / 100) * len;
    const result = { prepended: 0, appended: 0, restored: 0, axisLength: len };
    emit('extend-nulls', { side: 'restore', viewStartIdx, result });
    const restored = Math.max(0, result.restored ?? 0);
    if (restored <= 0) return lo;
    panExtendInFlight = true;
    const shift = (restored / len) * 100;
    return applyFixedSpan(lo - shift);
  };

  if (panExtendInFlight) return;

  // 左越界：可拖出界面（右占位→左占位），轴长不变；窗口跟上，不改 span
  if (newStart < 0) {
    const need = Math.max(1, Math.ceil((-newStart / 100) * len));
    const count = Math.min(32, need);
    const result = { prepended: 0, appended: 0, restored: 0, axisLength: len };
    panExtendInFlight = true;
    emit('extend-nulls', { side: 'left', count, result });
    const prepended = Math.max(0, result.prepended);
    if (prepended > 0) {
      const shift = (prepended / len) * 100;
      // 继续落在越界后的位置（进入左侧空白），而不是钉回原蜡烛
      applyFixedSpan(newStart + shift);
      return;
    }
    panExtendInFlight = false;
    applyFixedSpan(0);
    return;
  }

  // 右越界：左占位→右占位
  if (newStart + span > 100) {
    const need = Math.max(1, Math.ceil(((newStart + span - 100) / 100) * len));
    const count = Math.min(32, need);
    const result = { prepended: 0, appended: 0, restored: 0, axisLength: len };
    panExtendInFlight = true;
    emit('extend-nulls', { side: 'right', count, result });
    const appended = Math.max(0, result.appended);
    if (appended > 0) {
      const shift = (appended / len) * 100;
      applyFixedSpan(newStart - shift);
      return;
    }
    panExtendInFlight = false;
    applyFixedSpan(100 - span);
    return;
  }

  const lo = applyFixedSpan(newStart);
  // 往回拖：离开左侧空白后还原占位布局
  if (dPercent > 0) {
    tryRestoreLeftPads(lo);
  }
}

function onZrGestureMouseUp(_e: { offsetX: number; offsetY: number }) {
  if (!gestureDrag) return;
  if (gestureDrag.kind === 'draw') {
    // 画区结束由 document pointerup 处理，避免重复提交
    return;
  }
  if (gestureDrag.moved > 4) suppressNextZrClick = true;
  // 松手时：若已拖回真 K 区域，还原左侧占位，数据与缩放保持不变
  if (!panExtendInFlight && panZoomLock) {
    const { start } = getInsideZoomPercent();
    const len = Math.max(1, axisDatesRef.value.length);
    const viewStartIdx = (start / 100) * len;
    const result = { prepended: 0, appended: 0, restored: 0, axisLength: len };
    emit('extend-nulls', { side: 'restore', viewStartIdx, result });
    const restored = Math.max(0, result.restored ?? 0);
    if (restored > 0) {
      const span = panZoomLock.spanPercent;
      const lo = Math.max(0, start - (restored / len) * 100);
      const hi = Math.min(100, lo + span);
      preserveDataZoom.value = true;
      pendingDataZoom = { start: lo, end: Math.max(lo + 0.05, hi) };
      chart.value?.dispatchAction({
        type: 'dataZoom',
        start: pendingDataZoom.start,
        end: pendingDataZoom.end,
      });
    }
  }
  gestureDrag = null;
  panExtendInFlight = false;
  clearPanZoomLock();
  clearDraftGraphic();
}

const signalWindowBars = computed(() => {
  const raw = props.detail?.signalBarCount;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (Number.isFinite(n) && n > 0) return Math.floor(n);
  return DEFAULT_SIGNAL_WINDOW_BARS;
});

const chartRef = ref<HTMLElement | null>(null);
const chart = shallowRef<ECharts | null>(null);
/** 最近一次渲染的横轴时间，供点击选中 */
const axisDatesRef = ref<string[]>([]);
let ro: ResizeObserver | null = null;
let zrClickHandler: ((e: { offsetX: number; offsetY: number }) => void) | null = null;

function pickChartTimeByIndex(dataIndex: number) {
  const dates = axisDatesRef.value;
  if (dataIndex < 0 || dataIndex >= dates.length) return;
  const t = dates[dataIndex];
  if (!t) return;
  const rows = props.detail?.klineData;
  if (Array.isArray(rows) && rows[dataIndex]) {
    const row = rows[dataIndex];
    const open = normalizeNumber(row.open);
    const high = normalizeNumber(row.high);
    const low = normalizeNumber(row.low);
    const close = normalizeNumber(row.close);
    // 占位空 K 不作为选中，避免点一下像「整图空白」
    if (open == null && high == null && low == null && close == null) return;
  }
  emit('update:selectedChartTime', t);
}

function onChartSeriesClick(params: unknown) {
  if (suppressNextZrClick) {
    suppressNextZrClick = false;
    return;
  }
  const p = params as { componentType?: string; dataIndex?: number };
  if (p.componentType !== 'series' || typeof p.dataIndex !== 'number') return;
  pickChartTimeByIndex(p.dataIndex);
}

function onChartZrClick(e: { offsetX: number; offsetY: number; target?: unknown }) {
  if (suppressNextZrClick) {
    suppressNextZrClick = false;
    return;
  }
  // 点到 K 线图形时由 series click 处理，避免重复
  if (e.target) return;
  const c = chart.value;
  if (!c) return;
  const point: [number, number] = [e.offsetX, e.offsetY];
  try {
    if (!c.containPixel({ gridIndex: 0 }, point)) return;
  } catch {
    return;
  }
  let raw: unknown;
  try {
    raw = c.convertFromPixel({ gridIndex: 0 }, point);
  } catch {
    return;
  }
  if (!Array.isArray(raw) || raw.length < 1) return;
  const x = raw[0];
  const dates = axisDatesRef.value;
  if (!dates.length) return;
  let idx = -1;
  if (typeof x === 'number' && Number.isFinite(x)) {
    idx = Math.round(x);
  } else {
    const key = toAxisTime(String(x));
    idx = dates.findIndex((d) => d === key || d === String(x));
    if (idx < 0) {
      const axis = buildAxisTimeIndex(dates);
      const snapped = snapToNearestAxisTime(key || String(x), axis);
      if (snapped) idx = dates.indexOf(snapped);
    }
  }
  pickChartTimeByIndex(idx);
}

function bindChartSelectHandlers() {
  const c = chart.value;
  if (!c) return;
  c.off('click', onChartSeriesClick);
  c.on('click', onChartSeriesClick);
  c.off('datazoom', onChartDataZoom);
  c.on('datazoom', onChartDataZoom);
  const zr = c.getZr();
  if (zrClickHandler) {
    zr.off('click', zrClickHandler);
  }
  zrClickHandler = onChartZrClick;
  zr.on('click', zrClickHandler);
  bindChartGestureHandlers();
}

function unbindChartSelectHandlers() {
  const c = chart.value;
  if (c) {
    c.off('click', onChartSeriesClick);
    c.off('datazoom', onChartDataZoom);
  }
  if (c && zrClickHandler) {
    c.getZr().off('click', zrClickHandler);
  }
  zrClickHandler = null;
  unbindChartGestureHandlers();
}

function bindChartGestureHandlers() {
  const c = chart.value;
  if (!c || !props.enableGestures) return;
  const zr = c.getZr();
  unbindChartGestureHandlers();
  zr.on('mousedown', onZrGestureMouseDown);
  zr.on('mousemove', onZrGestureMouseMove);
  zr.on('mouseup', onZrGestureMouseUp);
  zr.on('globalout', onZrGestureMouseUp);
  zr.on('contextmenu', onZrContextMenu);
}

function unbindChartGestureHandlers() {
  const c = chart.value;
  if (!c) return;
  const zr = c.getZr();
  zr.off('mousedown', onZrGestureMouseDown);
  zr.off('mousemove', onZrGestureMouseMove);
  zr.off('mouseup', onZrGestureMouseUp);
  zr.off('globalout', onZrGestureMouseUp);
  zr.off('contextmenu', onZrContextMenu);
  detachDocDrawListeners();
  clearDraftGraphic();
  gestureDrag = null;
  panExtendInFlight = false;
  clearPanZoomLock();
  closeCtxMenu();
}

function captureDataZoom(): ZoomLock | null {
  const c = chart.value;
  if (!c) return null;
  try {
    const opt = c.getOption() as {
      dataZoom?: Array<{ start?: unknown; end?: unknown; type?: string }>;
    };
    const list = opt.dataZoom ?? [];
    const dz = list.find((z) => z.type === 'inside') ?? list[0];
    if (!dz) return null;
    const start = unwrapZoomPercent(dz.start, NaN);
    const end = unwrapZoomPercent(dz.end, NaN);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    const dates = axisDatesRef.value;
    const bars = barsFromDetail();
    const lock = zoomLockFromPercent(start, end, dates.length || bars.length, bars);
    if (dates.length > 1) {
      const i0 = Math.max(0, Math.min(dates.length - 1, Math.floor((start / 100) * dates.length)));
      const i1 = Math.max(
        0,
        Math.min(dates.length - 1, Math.ceil((end / 100) * dates.length) - 1),
      );
      lock.startTime = dates[Math.min(i0, i1)];
      lock.endTime = dates[Math.max(i0, i1)];
    }
    return lock;
  } catch {
    return null;
  }
}

function resolveLockedZoom(
  dates: string[],
  bars: { empty?: boolean }[],
): { start: number; end: number } | null {
  const z = pendingDataZoom;
  // 固定轴长场景优先锚点（追加/平移），避免占位时间被替换后时间钉窗失败
  if (z?.lockByAnchor) {
    const anchored = resolveAnchorZoom(dates, bars, z);
    if (anchored) return anchored;
  }
  // 追加：按时间钉窗（兼容旧路径；最小跨度按 1 根，勿强制 0.5%）
  if (z?.lockByTime && z.startTime && z.endTime && dates.length > 1) {
    let i0 = dates.indexOf(z.startTime);
    let i1 = dates.indexOf(z.endTime);
    if (i0 >= 0 && i1 >= 0) {
      if (i1 < i0) {
        const t = i0;
        i0 = i1;
        i1 = t;
      }
      const start = (i0 / dates.length) * 100;
      const end = ((i1 + 1) / dates.length) * 100;
      const minEnd = start + 100 / dates.length;
      return {
        start: Math.max(0, Math.min(100, start)),
        end: Math.max(0, Math.min(100, Math.max(end, minEnd))),
      };
    }
  }
  if (z && Number.isFinite(z.start) && Number.isFinite(z.end)) {
    // 保可见跨度，防止 start≈end 被撑开
    const span = Math.max(z.end - z.start, z.visibleBars != null ? (z.visibleBars / Math.max(1, dates.length)) * 100 : 0);
    const start = Math.max(0, Math.min(100, z.start));
    let end = Math.max(0, Math.min(100, z.end));
    if (span > 0 && end - start < span - 1e-6) {
      end = Math.min(100, start + span);
    }
    return { start, end: Math.max(end, start + 100 / Math.max(1, dates.length)) };
  }
  if (props.hideOpenCloseMarkers) {
    if (preserveDataZoom.value) {
      const cur = captureDataZoom();
      if (cur?.lockByAnchor) {
        const anchored = resolveAnchorZoom(dates, bars, cur);
        if (anchored) return anchored;
      }
      if (cur) return { start: cur.start, end: cur.end };
    }
    // 默认只展示真 K 铺满；滚轮仍可缩到 0~100 看占位
    return zoomRangeForRealBars(bars);
  }
  return null;
}

/** 真 K 在轴上的百分比窗口（忽略左右 null 占位） */
function zoomRangeForRealBars(bars: { empty?: boolean }[]): { start: number; end: number } {
  const n = bars.length;
  if (n < 1) return { start: 0, end: 100 };
  let i0 = -1;
  let i1 = -1;
  for (let i = 0; i < n; i++) {
    if (bars[i]?.empty) continue;
    if (i0 < 0) i0 = i;
    i1 = i;
  }
  if (i0 < 0 || i1 < 0) return { start: 0, end: 100 };
  const start = (i0 / n) * 100;
  const end = ((i1 + 1) / n) * 100;
  return {
    start: Math.max(0, Math.min(100, start)),
    end: Math.max(0, Math.min(100, Math.max(end, start + 0.5))),
  };
}

function onChartDataZoom() {
  preserveDataZoom.value = true;
  const cur = captureDataZoom();
  // 必须保留锚点/可见根数，否则追加 K 线后只能靠百分比，容易把最大缩放冲掉
  if (cur) pendingDataZoom = { ...cur, lockByTime: false, lockByAnchor: true };
  refreshSrOverlays();
  refreshPlotRect();
}

function normalizeNumber(value: number | string | null | undefined): number | null {
  // Number(null) === 0，占位 K 的 null 必须先拦截，否则峰谷线会连到 0、Y 轴被撑扁
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function trimDecimalZeros(s: string): string {
  return s.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
}

/** 去掉二进制浮点尾巴（如 0.32080000000001 / 0.40919999999998） */
function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const snapped = Number(value.toPrecision(12));
  if (snapped === 0) return '0';
  if (Number.isInteger(snapped)) return `${snapped}`;
  const abs = Math.abs(snapped);
  if (abs >= 1000) return snapped.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const digits = abs >= 1 ? 4 : abs >= 0.01 ? 6 : abs >= 1e-4 ? 8 : 10;
  return trimDecimalZeros(snapped.toFixed(digits));
}


function formatSignedRisePct(risePct: number): string {
  const pct = risePct * 100;
  if (Math.abs(pct) < 1e-12) return '0.00%';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

function risePctCssClass(risePct: number): string {
  if (Math.abs(risePct) < 1e-12) return 'kline-tip__rise-flat';
  return risePct > 0 ? 'kline-tip__rise-up' : 'kline-tip__rise-down';
}

function closePriceCssClass(open: number, close: number): string {
  if (Math.abs(close - open) < 1e-12) return 'kline-tip__val';
  return close > open ? 'kline-tip__rise-up' : 'kline-tip__rise-down';
}

/** (高−低)/低；低≤0 或振幅≈0 时无法计算量价比 */
function computeHlAmplitudeRatio(low: number, high: number): number | null {
  if (!Number.isFinite(low) || !Number.isFinite(high) || low <= 0) {
    return null;
  }
  const amp = (high - low) / low;
  if (!Number.isFinite(amp) || Math.abs(amp) < 1e-12) {
    return null;
  }
  return amp;
}

function computeVolumePriceRatio(vol: number, low: number, high: number): number | null {
  const amp = computeHlAmplitudeRatio(low, high);
  if (amp == null || !Number.isFinite(vol)) {
    return null;
  }
  return Math.abs(vol / amp) / VOLUME_PRICE_RATIO_DIVISOR;
}

function formatVolumePriceRatio(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return formatVolumeCompact(value);
}


/** 开仓棒之前 period 根有效成交量的算术平均（不含开仓棒；与 NC_V15 一致）。 */
function computePriorVolMeanBeforeOpen(
  bars: { date: string; volume: number; empty?: boolean }[],
  openTime: string | null | undefined,
  period: number = VOLUME_MA_PERIOD,
): number | null {
  if (!openTime) return null;
  const openIdx = bars.findIndex((b) => b.date === openTime);
  if (openIdx < period) return null;
  let sum = 0;
  for (let k = 1; k <= period; k++) {
    const b = bars[openIdx - k];
    if (!b || b.empty || !(b.volume > 0) || !Number.isFinite(b.volume)) {
      return null;
    }
    sum += b.volume;
  }
  return sum / period;
}

/** K 线 / 成交量共用的 HTML tooltip（须配合 tooltip.renderMode=html） */
function buildKlineTooltipHtml(
  bars: {
    date: string;
    open: number;
    close: number;
    low: number;
    high: number;
    volume: number;
    quoteVolume?: number;
    empty?: boolean;
  }[],
  dataIndex: number,
  vprMean?: number | null,
  overlayHits?: OverlayHit[],
  openPriorVolMean?: number | null,
  openAxisTime?: string | null,
): string {
  if (dataIndex < 0 || dataIndex >= bars.length) return '';
  const bar = bars[dataIndex];
  if (bar.empty) {
    return `<div class="kline-tip"><p class="kline-tip__time">${bar.date}</p><p class="kline-tip__row">待追加</p></div>`;
  }
  const { date, open: op, close: cl, low: lo, high: hi, volume: vol, quoteVolume } = bar;
  const parts: string[] = [`<div class="kline-tip"><p class="kline-tip__time">${date}</p>`];
  parts.push(
    `<p class="kline-tip__ohlc">开 ${formatPrice(op)} 收 <span class="${closePriceCssClass(op, cl)}">${formatPrice(cl)}</span> · 低 ${formatPrice(lo)} 高 ${formatPrice(hi)}</p>`,
  );
  parts.push(
    `<p class="kline-tip__row"><span class="kline-tip__label">成交量</span><span class="kline-tip__val">${formatVolumeCompact(vol)}</span></p>`,
  );
  const turnover = quoteVolume != null && Number.isFinite(quoteVolume) && quoteVolume > 0 ? quoteVolume : 0;
  parts.push(
    `<p class="kline-tip__row"><span class="kline-tip__label">成交额</span><span class="kline-tip__val">${formatTurnoverWanYi(turnover)}</span><span class="kline-tip__hint">USDT</span></p>`,
  );
  // 仅在开仓棒 tip 上展示「开仓前近15根」均量（不含开仓棒）
  if (
    openPriorVolMean != null &&
    Number.isFinite(openPriorVolMean) &&
    openAxisTime &&
    bar.date === openAxisTime
  ) {
    parts.push(
      `<p class="kline-tip__row"><span class="kline-tip__label">开前量均${VOLUME_MA_PERIOD}</span><span class="kline-tip__val">${formatVolumeCompact(openPriorVolMean)}</span><span class="kline-tip__hint">开仓棒之前${VOLUME_MA_PERIOD}根（不含开仓棒）</span></p>`,
    );
  }

  if (op !== 0 && Number.isFinite(op) && Number.isFinite(cl)) {
    const risePct = (cl - op) / op;
    parts.push(
      `<p class="kline-tip__row"><span class="kline-tip__label">涨幅</span><span class="${risePctCssClass(risePct)}">${formatSignedRisePct(risePct)}</span><span class="kline-tip__hint">（收−开）/开</span></p>`,
    );
  }

  const amp = computeHlAmplitudeRatio(lo, hi);
  if (amp != null) {
    parts.push(
      `<p class="kline-tip__row"><span class="kline-tip__label">振幅</span><span class="kline-tip__val">${formatSignedRisePct(amp)}</span><span class="kline-tip__hint">（高−低）/低</span></p>`,
    );
    const volumePriceRatio = computeVolumePriceRatio(vol, lo, hi);
    if (volumePriceRatio != null) {
      parts.push(
        `<p class="kline-tip__row"><span class="kline-tip__label">量价比</span><span class="kline-tip__vpr">${formatVolumePriceRatio(volumePriceRatio)}</span><span class="kline-tip__hint">|量/振幅|÷${VOLUME_PRICE_RATIO_DIVISOR}</span></p>`,
      );
    }
  } else {
    parts.push(
      `<p class="kline-tip__row"><span class="kline-tip__label">量价比</span><span class="kline-tip__hint">—（低≤0 或高=低，无法计算）</span></p>`,
    );
  }

  if (vprMean != null && Number.isFinite(vprMean)) {
    parts.push(
      `<p class="kline-tip__row"><span class="kline-tip__label">量价比均值</span><span class="kline-tip__vpr">${formatVolumePriceRatio(vprMean)}</span><span class="kline-tip__hint">（前 ${signalWindowBars.value} 根信号 K，不含开仓后 K）</span></p>`,
    );
  }

  if (overlayHits?.length) {
    for (const hit of overlayHits) {
      const sideText = hit.side === 'SHORT' ? '空' : '多';
      const kindText = hit.kind === 'close' ? '平' : '开';
      const css = hit.kind === 'close' ? 'kline-tip__rise-down' : 'kline-tip__rise-up';
      parts.push(
        `<p class="kline-tip__row"><span class="kline-tip__label">${sideText}${kindText}</span><span class="${css}">${formatPrice(hit.price)}</span></p>`,
      );
    }
  }

  parts.push('</div>');
  return parts.join('');
}

function barStepMs(bt: ChartBarType): number {
  if (bt === '5m') return 5 * 60 * 1000;
  if (bt === '1h') return 60 * 60 * 1000;
  if (bt === '4h') return 4 * 60 * 60 * 1000;
  if (bt === '1d') return 24 * 60 * 60 * 1000;
  return 15 * 60 * 1000;
}

function toAxisTime(value?: string | number | null): string {
  if (value == null || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    const d = dayjs(value);
    return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : '';
  }
  const raw = String(value).trim();
  if (/^\d{13,}$/.test(raw)) {
    const d = dayjs(Number(raw));
    return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : '';
  }
  const d = dayjs(raw);
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : raw;
}

const focusHint = computed(() => {
  if (!props.selectedOrderId) return '';
  const o = props.orders.find((x) => x.id === props.selectedOrderId);
  if (!o) return '';
  if (props.hideOpenCloseMarkers) {
    const s = props.detail?.openTime ? toAxisTime(props.detail.openTime) : '';
    const e = props.detail?.closeTime ? toAxisTime(props.detail.closeTime) : '';
    if (s && e) return `时间范围：${s} ～ ${e}`;
    return o.timeLabel ? `已选：${o.name} · ${o.timeLabel}` : `已选：${o.name}`;
  }
  const openPrefix = props.markerLabelMode === 'rally' ? '起点' : '开仓';
  const closePrefix = props.markerLabelMode === 'rally' ? '终点' : '平仓';
  const openTime = props.detail?.openTime ? toAxisTime(props.detail.openTime) : '';
  const closeTime = props.detail?.closeTime ? toAxisTime(props.detail.closeTime) : '';
  const openText = openTime ? `${openPrefix}：${openTime}` : `下单：${o.timeLabel}`;
  const closeText = closeTime ? ` ｜ ${closePrefix}：${closeTime}` : ' ｜ 未平仓';
  const picked = (props.selectedChartTime ?? '').trim();
  const pickText = picked ? ` ｜ 选中：${toAxisTime(picked) || picked}` : '';
  return `${openText}${closeText}${pickText}`;
});

/** 初始 dataZoom 锚点：交易记录对齐开仓时刻；历史曲线对齐区间末端（通常为当日收盘附近） */
const focusAnchorTime = computed(() => {
  if (props.hideOpenCloseMarkers) {
    return props.detail?.closeTime ?? props.detail?.openTime ?? null;
  }
  return props.detail?.openTime ?? null;
});

interface AxisTimeIndex {
  dates: string[];
  /** 与 dates 同序，用于二分定位最近 K */
  ms: number[];
}

function buildAxisTimeIndex(dates: string[]): AxisTimeIndex {
  const ms = new Array<number>(dates.length);
  for (let i = 0; i < dates.length; i++) {
    ms[i] = dayjs(dates[i]).valueOf();
  }
  return { dates, ms };
}

/** O(log n) 找最近刻度，避免峰谷点多时反复全表扫描 */
function snapToNearestAxisTime(targetTime: string, axis: AxisTimeIndex): string {
  const { dates, ms } = axis;
  if (!targetTime || !dates.length) return '';
  const target = dayjs(targetTime).valueOf();
  if (!Number.isFinite(target)) return '';

  let lo = 0;
  let hi = ms.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ms[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  let best = lo;
  let minDiff = Math.abs(ms[lo] - target);
  if (lo > 0) {
    const d = Math.abs(ms[lo - 1] - target);
    if (d < minDiff) {
      minDiff = d;
      best = lo - 1;
    }
  }
  if (lo + 1 < ms.length) {
    const d = Math.abs(ms[lo + 1] - target);
    if (d < minDiff) best = lo + 1;
  }
  return dates[best];
}

/** 订单时刻落在哪根 K：开盘 <= t < 开盘+周期；超出这段 K 线则不标 */
function indexOfContainingBar(targetMs: number, axis: AxisTimeIndex, stepMs: number): number {
  const { ms } = axis;
  if (!ms.length || !(stepMs > 0) || !Number.isFinite(targetMs)) return -1;
  let lo = 0;
  let hi = ms.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ms[mid] <= targetMs) lo = mid;
    else hi = mid - 1;
  }
  if (ms[lo] > targetMs) return -1;
  if (targetMs >= ms[lo] + stepMs) return -1;
  return lo;
}

/** 开/平仓标记落在包含该时刻的那根 K（开盘 <= t < 开盘+周期），避免 4h 用“最近开盘”把收盘附近的平仓吸到下一根。 */
function snapToContainingBarTime(
  targetTime: string,
  axis: AxisTimeIndex,
  stepMs: number,
  bars?: { empty?: boolean }[],
): string {
  if (!targetTime || !axis.dates.length || !(stepMs > 0)) return '';
  const target = dayjs(targetTime).valueOf();
  if (!Number.isFinite(target)) return '';
  const idx = indexOfContainingBar(target, axis, stepMs);
  if (idx < 0 || bars?.[idx]?.empty) return '';
  return axis.dates[idx];
}

type OverlayMarkPoint = {
  value: [string, number];
  label: {
    show: boolean;
    position: 'top' | 'bottom';
    color: string;
    fontSize: number;
    fontWeight: number;
    formatter: string;
  };
};

function collectOverlayMarks(
  fills: OverlayTradeFill[],
  axis: AxisTimeIndex,
  bars: { empty?: boolean; date: string }[],
  stepMs: number,
): { openMark: OverlayMarkPoint[]; closeMark: OverlayMarkPoint[]; hitsByDate: Map<string, OverlayHit[]> } {
  const openMark: OverlayMarkPoint[] = [];
  const closeMark: OverlayMarkPoint[] = [];
  const hitsByDate = new Map<string, OverlayHit[]>();

  const pushHit = (date: string, hit: OverlayHit) => {
    const list = hitsByDate.get(date);
    if (list) list.push(hit);
    else hitsByDate.set(date, [hit]);
  };

  const snap = (raw: string | number | null | undefined): number => {
    const t = toAxisTime(raw ?? '');
    if (!t) return -1;
    const ms = dayjs(t).valueOf();
    if (!Number.isFinite(ms)) return -1;
    const idx = indexOfContainingBar(ms, axis, stepMs);
    if (idx < 0 || bars[idx]?.empty) return -1;
    return idx;
  };

  for (const fill of fills) {
    const status = String(fill.status ?? '').toUpperCase();
    if (status !== 'OPEN' && status !== 'CLOSED') continue;
    const side = fill.side === 'SHORT' ? 'SHORT' : 'LONG';

    const openPrice = normalizeNumber(fill.openPrice);
    const openIdx = snap(fill.openTime);
    if (openIdx >= 0 && openPrice != null) {
      const date = bars[openIdx].date;
      openMark.push({
        value: [date, openPrice],
        label: {
          show: true,
          position: 'top',
          color: '#1F7A6A',
          fontSize: 12,
          fontWeight: 800,
          formatter: '开',
        },
      });
      pushHit(date, { kind: 'open', side, price: openPrice });
    }

    if (status !== 'CLOSED') continue;
    const closePrice = normalizeNumber(fill.closePrice);
    const closeIdx = snap(fill.closeTime);
    if (closeIdx >= 0 && closePrice != null) {
      const date = bars[closeIdx].date;
      closeMark.push({
        value: [date, closePrice],
        label: {
          show: true,
          position: 'bottom',
          color: '#C45A4A',
          fontSize: 12,
          fontWeight: 800,
          formatter: '平',
        },
      });
      pushHit(date, { kind: 'close', side, price: closePrice });
    }
  }

  return { openMark, closeMark, hitsByDate };
}

interface PeakLinePoint {
  time: string;
  value: number;
  name?: string;
  ratio?: number | null;
  peakSpread?: number | null;
  spreadMean?: number | null;
  avgPeakSpread?: number | null;
}

const AVG_PEAK_SPREAD_POOL = 10;

interface ParsedPeakValleyPair {
  marker: string;
  peakTime: string;
  valleyTime: string;
  peakValue: number;
  valleyValue: number;
  spread: number;
}

/** 从 allPeaks（A峰/A谷…）解析峰谷对，用于接口未返回 largePeaks 时的前端兜底。 */
function parsePeakValleyPairsFromAllPeaks(allPeaks: DetailPeakItem[]): ParsedPeakValleyPair[] {
  const map = new Map<
    string,
    { marker: string; peakTime?: string; valleyTime?: string; peakValue?: number; valleyValue?: number }
  >();
  for (const row of allPeaks) {
    const name = String(row.name ?? '').trim();
    const m = name.match(/^(.+)(峰|谷)$/);
    if (!m) continue;
    const marker = m[1];
    const kind = m[2];
    const val = normalizeNumber(row.value ?? row.peakValue ?? row.valleyValue);
    if (val === null) continue;
    const entry = map.get(marker) ?? { marker };
    if (kind === '峰') {
      entry.peakValue = val;
      entry.peakTime = toAxisTime(row.dtime ?? row.peakTime ?? '');
    } else {
      entry.valleyValue = val;
      entry.valleyTime = toAxisTime(row.dtime ?? row.valleyTime ?? '');
    }
    map.set(marker, entry);
  }
  const pairs: ParsedPeakValleyPair[] = [];
  for (const entry of map.values()) {
    if (entry.peakValue == null || entry.valleyValue == null || !entry.peakTime) continue;
    const valleyTime = entry.valleyTime || entry.peakTime;
    pairs.push({
      marker: entry.marker,
      peakTime: entry.peakTime,
      valleyTime,
      peakValue: entry.peakValue,
      valleyValue: entry.valleyValue,
      spread: entry.peakValue - entry.valleyValue,
    });
  }
  pairs.sort((a, b) => dayjs(a.peakTime).valueOf() - dayjs(b.peakTime).valueOf());
  return pairs;
}

type ZigZagPivot = PeakLinePoint & { idx: number; kind: 'peak' | 'valley' };

/**
 * 在给定价格序列上算峰谷折线（局部高低点交替连接）。
 * 高峰谷线传入 high[]，低峰谷线传入 low[]。
 */
function buildZigZagPeakValley(
  dates: string[],
  prices: number[],
  swing = PEAK_ZIGZAG_SWING,
): ZigZagPivot[] {
  const n = prices.length;
  if (n < swing * 2 + 1 || dates.length !== n) return [];

  type Pivot = { idx: number; value: number; kind: 'peak' | 'valley' };
  const raw: Pivot[] = [];
  for (let i = swing; i < n - swing; i++) {
    const v = prices[i];
    if (!Number.isFinite(v)) continue;
    let isPeak = true;
    let isValley = true;
    for (let k = 1; k <= swing; k++) {
      if (!(v > prices[i - k] && v >= prices[i + k])) isPeak = false;
      if (!(v < prices[i - k] && v <= prices[i + k])) isValley = false;
      if (!isPeak && !isValley) break;
    }
    if (isPeak) raw.push({ idx: i, value: v, kind: 'peak' });
    else if (isValley) raw.push({ idx: i, value: v, kind: 'valley' });
  }

  const alt: Pivot[] = [];
  for (const p of raw) {
    if (!alt.length) {
      alt.push(p);
      continue;
    }
    const last = alt[alt.length - 1];
    if (last.kind === p.kind) {
      if (p.kind === 'peak' && p.value >= last.value) alt[alt.length - 1] = p;
      else if (p.kind === 'valley' && p.value <= last.value) alt[alt.length - 1] = p;
    } else {
      alt.push(p);
    }
  }

  return alt.map((p) => ({
    time: dates[p.idx],
    value: p.value,
    idx: p.idx,
    kind: p.kind,
    name: p.kind === 'peak' ? '峰' : '谷',
  }));
}

/**
 * 混合峰谷线：峰用最高价找局部高点，谷用最低价找局部低点，再交替连成一条曲线。
 */
function buildZigZagHighPeakLowValley(
  dates: string[],
  highs: number[],
  lows: number[],
  swing = PEAK_ZIGZAG_SWING,
): ZigZagPivot[] {
  const n = highs.length;
  if (n < swing * 2 + 1 || dates.length !== n || lows.length !== n) return [];

  type Pivot = { idx: number; value: number; kind: 'peak' | 'valley' };
  const raw: Pivot[] = [];
  for (let i = swing; i < n - swing; i++) {
    const h = highs[i];
    const l = lows[i];
    let isPeak = Number.isFinite(h);
    let isValley = Number.isFinite(l);
    for (let k = 1; k <= swing; k++) {
      if (!(h > highs[i - k] && h >= highs[i + k])) isPeak = false;
      if (!(l < lows[i - k] && l <= lows[i + k])) isValley = false;
      if (!isPeak && !isValley) break;
    }
    if (isPeak) raw.push({ idx: i, value: h, kind: 'peak' });
    else if (isValley) raw.push({ idx: i, value: l, kind: 'valley' });
  }

  const alt: Pivot[] = [];
  for (const p of raw) {
    if (!alt.length) {
      alt.push(p);
      continue;
    }
    const last = alt[alt.length - 1];
    if (last.kind === p.kind) {
      if (p.kind === 'peak' && p.value >= last.value) alt[alt.length - 1] = p;
      else if (p.kind === 'valley' && p.value <= last.value) alt[alt.length - 1] = p;
    } else {
      alt.push(p);
    }
  }

  return alt.map((p) => ({
    time: dates[p.idx],
    value: p.value,
    idx: p.idx,
    kind: p.kind,
    name: p.kind === 'peak' ? '峰' : '谷',
  }));
}

function computeLargePeakRowsFromAllPeaks(allPeaks: DetailPeakItem[]): DetailPeakItem[] {
  const pairs = parsePeakValleyPairsFromAllPeaks(allPeaks);
  if (pairs.length === 0) return [];
  const k = Math.min(AVG_PEAK_SPREAD_POOL, pairs.length);
  const avg = pairs.slice(-k).reduce((s, p) => s + p.spread, 0) / k;
  return pairs
    .filter((p) => p.spread > avg + 1e-12)
    .map((p) => ({
      name: `${p.marker}大峰`,
      dtime: p.peakTime,
      value: p.peakValue,
      peakSpread: p.spread,
      avgPeakSpread: avg,
    }));
}

function resolveLargePeakSourceRows(detail: TradeDetail | null): DetailPeakItem[] {
  const fromApi = detail?.largePeaks ?? detail?.highSpreadPeaks;
  if (Array.isArray(fromApi) && fromApi.length > 0) return fromApi;
  if (Array.isArray(detail?.allPeaks) && detail.allPeaks.length > 0) {
    return computeLargePeakRowsFromAllPeaks(detail.allPeaks);
  }
  return [];
}

function buildLargePeakLineData(detail: TradeDetail | null, axis: AxisTimeIndex): PeakLinePoint[] {
  const source = resolveLargePeakSourceRows(detail);
  if (source.length === 0) return [];
  const points: PeakLinePoint[] = [];
  for (const row of source) {
    const rawTime = toAxisTime(row.dtime ?? row.peakTime ?? '');
    const t = rawTime ? snapToNearestAxisTime(rawTime, axis) : '';
    const v = normalizeNumber(row.value ?? row.peakValue);
    if (!t || v === null) continue;
    points.push({
      time: t,
      value: v,
      name: row.name,
      ratio: normalizeNumber(row.ratio),
      peakSpread: normalizeNumber(row.peakSpread),
      spreadMean: normalizeNumber(row.avgPeakSpread ?? row.spreadMean ?? detail?.avgPeakSpread),
      avgPeakSpread: normalizeNumber(row.avgPeakSpread ?? row.spreadMean ?? detail?.avgPeakSpread),
    });
  }
  points.sort((a, b) => dayjs(a.time).valueOf() - dayjs(b.time).valueOf());
  return points;
}

function formatLargePeakTip(pt: PeakLinePoint | undefined): string {
  if (!pt) return '';
  const parts: string[] = [];
  if (pt.peakSpread != null && Number.isFinite(pt.peakSpread)) {
    parts.push(`峰谷差 ${formatPrice(pt.peakSpread)}`);
  }
  const avg = pt.avgPeakSpread ?? pt.spreadMean;
  if (avg != null && Number.isFinite(avg)) {
    parts.push(`均峰 ${formatPrice(avg)}`);
  }
  return parts.length ? `<br/><span style="color:#8B6A55">${parts.join(' · ')}</span>` : '';
}

function pickVolume(row: DetailKlineItem): number {
  const v = normalizeNumber(row.vol ?? row.volCcy);
  return v !== null && v >= 0 ? v : 0;
}

function pickQuoteVolume(row: DetailKlineItem, close: number): number {
  const quoted = normalizeNumber(row.volCcyQuote);
  if (quoted !== null && quoted > 0) return quoted;
  const base = normalizeNumber(row.volCcy);
  if (base !== null && base > 0 && Number.isFinite(close) && close > 0) {
    return base * close;
  }
  return 0;
}

function formatVolumeCompact(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '0';
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(2)}K`;
  if (v >= 1) return v.toFixed(2);
  return v.toFixed(4);
}

/** USDT 成交额：满万用万，满亿用亿 */
function formatTurnoverWanYi(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '—';
  const trim = (n: number) => n.toFixed(2).replace(/\.0+$/, '').replace(/(\.[1-9])0$/, '$1');
  if (v >= 1e8) return `${trim(v / 1e8)}亿`;
  if (v >= 1e4) return `${trim(v / 1e4)}万`;
  return trim(v);
}

type KlineBarRow = {
  date: string;
  open: number;
  close: number;
  low: number;
  high: number;
  volume: number;
  quoteVolume?: number;
  empty?: boolean;
};

function buildVolumePriceRatioBarData(bars: KlineBarRow[]) {
  return bars.map((b) => {
    if (b.empty) return null;
    const vpr = computeVolumePriceRatio(b.volume, b.low, b.high);
    if (vpr == null) return null;
    return {
      value: vpr,
      itemStyle: {
        color: VPR_BAR_COLOR,
        borderRadius: [1, 1, 0, 0],
      },
    };
  });
}

function extractVprValue(item: { value: number } | null | undefined): number | null {
  if (item == null) return null;
  const v = Number(item.value);
  return Number.isFinite(v) ? v : null;
}

/** 信号窗口（klineData 前 signalBarCount 根）内有效量价比算术平均，不含开仓后追加 K */
function computeVprMeanFromSignalWindow(bars: KlineBarRow[]): number | null {
  const head = bars.slice(0, Math.min(signalWindowBars.value, bars.length));
  return computeVprMean(buildVolumePriceRatioBarData(head));
}

/** 有效量价比的算术平均（无有效值时返回 null） */
function computeVprMean(vprBarData: Array<{ value: number } | null>): number | null {
  let sum = 0;
  let count = 0;
  for (const item of vprBarData) {
    const v = extractVprValue(item);
    if (v == null) continue;
    sum += v;
    count += 1;
  }
  return count > 0 ? sum / count : null;
}

/** 查看曲线两格：K 线 70%、成交量 30%（按容器可用高度计算，随窗口变化）。 */
function buildKlineVolumeGrids() {
  const elH = Math.max(0, Math.round(chartRef.value?.clientHeight || 0));
  const head = CHART_HEAD_TOP;
  const slider = CHART_SLIDER_BOTTOM;
  const gap = CHART_PANE_GAP;
  const usable = elH > 0 ? Math.max(240, elH - head - slider - gap) : 0;
  if (usable > 0) {
    const volH = Math.round(usable * 0.3);
    return [
      { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, top: head, bottom: slider + volH + gap },
      { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, height: volH, bottom: slider },
    ];
  }
  return [
    { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, top: head, bottom: '34%' },
    { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, height: '27%', bottom: slider },
  ];
}

function buildOption(detail: TradeDetail | null) {
  const showVpr = props.showVolumePriceRatioChart;
  const source = Array.isArray(detail?.klineData) ? detail!.klineData : [];
  const bars: KlineBarRow[] = source.map((row) => {
    const open = normalizeNumber(row.open);
    const high = normalizeNumber(row.high);
    const low = normalizeNumber(row.low);
    const close = normalizeNumber(row.close);
    const empty = open == null && high == null && low == null && close == null;
    return {
      date: toAxisTime(row.dtime),
      open: open ?? 0,
      high: high ?? 0,
      low: low ?? 0,
      close: close ?? 0,
      volume: empty ? 0 : pickVolume(row),
      quoteVolume: empty ? 0 : pickQuoteVolume(row, close ?? 0),
      empty,
    };
  });
  const realBars = bars.filter((b) => !b.empty);

  const dates = bars.map((b) => b.date);
  const dataZoomRange = resolveLockedZoom(dates, bars);
  remapManualSrZonesForAxis(dates);
  axisDatesRef.value = dates;
  const axis = buildAxisTimeIndex(dates);
  const ohlc = bars.map((b) => (b.empty ? '-' : [b.open, b.close, b.low, b.high]));
  const volumeBarData = bars.map((b) => {
    if (b.empty) return null;
    const up = b.close >= b.open;
    return {
      value: b.volume,
      itemStyle: {
        color: up ? OKX_RISE : OKX_FALL,
        borderRadius: [1, 1, 0, 0],
      },
    };
  });
  const vprBarData = showVpr ? buildVolumePriceRatioBarData(bars) : [];
  const vprMean = showVpr ? computeVprMeanFromSignalWindow(realBars) : null;

  // 高峰谷线 / 撑压：只用真实 K，忽略右侧占位
  const peakHighPoints = buildZigZagPeakValley(
    realBars.map((b) => b.date),
    realBars.map((b) => b.high),
  );
  const peakLowPoints = buildZigZagPeakValley(
    realBars.map((b) => b.date),
    realBars.map((b) => b.low),
  );
  const peakMixPoints = buildZigZagHighPeakLowValley(
    realBars.map((b) => b.date),
    realBars.map((b) => b.high),
    realBars.map((b) => b.low),
  );

  /** 类目轴密铺：非拐点 / 占位用 null，禁止落到 0 把 Y 轴撑扁 */
  const toDensePeakSeries = (
    points: { time: string; value: number; name?: string; kind?: 'peak' | 'valley' }[],
    labelColor: string,
    labelPos: 'top' | 'bottom' | 'auto',
  ) => {
    const byTime = new Map(points.map((p) => [p.time, p]));
    return dates.map((d) => {
      const p = byTime.get(d);
      if (!p || !Number.isFinite(p.value)) return null;
      const pos =
        labelPos === 'auto' ? (p.kind === 'peak' ? 'top' : 'bottom') : labelPos;
      return {
        value: p.value,
        label: {
          show: Boolean(p.name),
          position: pos as 'top' | 'bottom',
          color: labelColor,
          fontSize: 10,
          formatter: p.name ?? '',
        },
      };
    });
  };

  const peakHighSeriesData = toDensePeakSeries(peakHighPoints, PEAK_HIGH_LINE_COLOR, 'top');
  const peakLowSeriesData = toDensePeakSeries(peakLowPoints, PEAK_LOW_LINE_COLOR, 'bottom');
  const peakMixSeriesData = toDensePeakSeries(peakMixPoints, PEAK_MIX_LINE_COLOR, 'auto');
  if (manualSrZones.value.some((z) => z.kind === 'support')) ensureSrLegendVisible('support');
  if (manualSrZones.value.some((z) => z.kind === 'resistance')) ensureSrLegendVisible('resistance');
  // 手动画区改走 DOM 叠层：ECharts markArea 一端出视口会整块不画

  const showLargePeak = props.showLargePeakLine;
  const largePeakLine = showLargePeak ? buildLargePeakLineData(detail, axis) : [];
  const largePeakLineSeriesData = largePeakLine.map((item) => ({
    value: [item.time, item.value],
    label: {
      show: Boolean(item.name),
      position: 'top',
      color: HIGH_SPREAD_PEAK_COLOR,
      fontSize: 10,
      fontWeight: 600,
      formatter: item.name ?? '',
    },
  }));

  const showOrderMarks = !props.hideOpenCloseMarkers;
  const isRallyMarkers = props.markerLabelMode === 'rally';
  const openTag = isRallyMarkers ? '起' : '开';
  const closeTag = isRallyMarkers ? '终' : '平';
  const markStepMs = barStepMs(props.barType);
  const openTime = snapToContainingBarTime(toAxisTime(detail?.openTime ?? ''), axis, markStepMs, bars);
  const closeTime = snapToContainingBarTime(toAxisTime(detail?.closeTime ?? ''), axis, markStepMs, bars);
  const openPrice = normalizeNumber(detail?.openPrice);
  const closePrice = normalizeNumber(detail?.closePrice);
  // 仅开仓点：开仓棒之前 15 根成交量均值（不含开仓棒）
  const openPriorVolMean = computePriorVolMeanBeforeOpen(bars, openTime, VOLUME_MA_PERIOD);

  const overlayPack = !showOrderMarks
    ? collectOverlayMarks(props.overlayTradeFills ?? [], axis, bars, barStepMs(props.barType))
    : { openMark: [] as OverlayMarkPoint[], closeMark: [] as OverlayMarkPoint[], hitsByDate: new Map<string, OverlayHit[]>() };
  const overlayMode = !showOrderMarks && (overlayPack.openMark.length > 0 || overlayPack.closeMark.length > 0);

  const openMark = showOrderMarks
    ? openTime && openPrice !== null
      ? [
          {
            value: [openTime, openPrice],
            label: {
              show: true,
              position: 'top' as const,
              color: '#3A2C24',
              fontSize: 40,
              fontWeight: 800,
              formatter: `${openTag} ${formatPrice(openPrice)}`,
            },
          },
        ]
      : []
    : overlayPack.openMark;
  const closeMark = showOrderMarks
    ? closeTime && closePrice !== null
      ? [
          {
            value: [closeTime, closePrice],
            label: {
              show: true,
              position: 'bottom' as const,
              color: '#3A2C24',
              fontSize: 40,
              fontWeight: 800,
              formatter: `${closeTag} ${formatPrice(closePrice)}`,
            },
          },
        ]
      : []
    : overlayPack.closeMark;
  const openCloseLinkData =
    showOrderMarks && openTime && closeTime && openPrice !== null && closePrice !== null
      ? [
          [openTime, openPrice],
          [closeTime, closePrice],
        ]
      : [];
  const xZoomIndices = showVpr ? [0, 1, 2] : [0, 1];
  /** 三格仍为 60/20/20；两格（查看曲线）按 7:3 分配 K 线与成交量高度。 */
  const chartGrids = showVpr
    ? [
        { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, top: CHART_HEAD_TOP, bottom: '40%' },
        { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, bottom: '20%', height: '20%' },
        { left: CHART_GRID_LEFT, right: CHART_GRID_RIGHT, bottom: CHART_SLIDER_BOTTOM, height: '20%' },
      ]
    : buildKlineVolumeGrids();
  const chartXAxis = [
    {
      type: 'category' as const,
      gridIndex: 0,
      data: dates,
      boundaryGap: true,
      axisLine: { lineStyle: { color: 'rgba(200, 150, 110, 0.18)' } },
      axisLabel: { show: false },
      splitLine: { show: false },
    },
    {
      type: 'category' as const,
      gridIndex: 1,
      data: dates,
      boundaryGap: true,
      axisLine: { lineStyle: { color: 'rgba(200, 150, 110, 0.18)' } },
      axisLabel: showVpr ? { show: false } : { color: '#8B6A55', fontSize: 11, margin: 10 },
      splitLine: { show: false },
    },
  ];
  if (showVpr) {
    chartXAxis.push({
      type: 'category' as const,
      gridIndex: 2,
      data: dates,
      boundaryGap: true,
      axisLine: { lineStyle: { color: 'rgba(200, 150, 110, 0.18)' } },
      axisLabel: { color: '#8B6A55', fontSize: 11, margin: 10 },
      splitLine: { show: false },
    });
  }
  const chartYAxis = [
    {
      gridIndex: 0,
      scale: true,
      // 用全部真 K 定 Y 轴，避免窗口落在 null 占位时坐标塌缩成空白
      ...(realBars.length
        ? (() => {
            const lows = realBars.map((b) => b.low);
            const highs = realBars.map((b) => b.high);
            const extras = [normalizeNumber(props.guidePrice), displayedEntryPx(), displayedStopPx(), displayedTpPx(), resolvedEntryPx()].filter(
              (v): v is number => v != null && Number.isFinite(v),
            );
            let lo = Math.min(...lows);
            let hi = Math.max(...highs);
            for (const px of extras) {
              lo = Math.min(lo, px);
              hi = Math.max(hi, px);
            }
            if (!(hi > lo)) {
              const mid = Number.isFinite(hi) ? hi : (extras[0] ?? 0);
              const padOnly = Math.abs(mid) * 0.002 || 1;
              return { min: mid - padOnly, max: mid + padOnly };
            }
            const span = hi - lo;
            let padLo = span * 0.06 || hi * 0.002 || 1;
            let padHi = padLo;
            const edge = span * 0.1;
            for (const px of extras) {
              if (px - lo < edge) padLo = Math.max(padLo, edge);
              if (hi - px < edge) padHi = Math.max(padHi, edge);
            }
            return { min: lo - padLo, max: hi + padHi };
          })()
        : {}),
      axisLine: { show: false },
      splitLine: { lineStyle: { color: 'rgba(200, 150, 110, 0.18)', type: 'dashed' } },
      axisLabel: {
        color: '#8B6A55',
        fontSize: 11,
        formatter: (v: string | number) => formatPrice(Number(v)),
      },
    },
    {
      gridIndex: 1,
      scale: true,
      splitNumber: 2,
      axisLine: { show: false },
      splitLine: { lineStyle: { color: 'rgba(200, 150, 110, 0.18)', type: 'dashed' } },
      axisLabel: {
        color: '#8B6A55',
        fontSize: 10,
        formatter: (v: string | number) => formatVolumeCompact(Number(v)),
      },
    },
  ];
  if (showVpr) {
    chartYAxis.push({
      gridIndex: 2,
      scale: true,
      splitNumber: 2,
      axisLine: { show: false },
      splitLine: { lineStyle: { color: 'rgba(200, 150, 110, 0.18)', type: 'dashed' } },
      axisLabel: {
        color: VPR_BAR_COLOR,
        fontSize: 10,
        formatter: (v: string | number) => formatVolumePriceRatio(Number(v)),
      },
    });
  }

  const selectedAxisTime = snapToNearestAxisTime(
    toAxisTime(props.selectedChartTime ?? '') || String(props.selectedChartTime ?? '').trim(),
    axis,
  );
  const selectMarkLine =
    selectedAxisTime && dates.includes(selectedAxisTime)
      ? {
          symbol: 'none' as const,
          silent: true,
          animation: false,
          label: {
            show: true,
            formatter: '选中',
            color: '#2EAE96',
            fontSize: 11,
            position: 'insideEndTop' as const,
          },
          lineStyle: { color: '#2EAE96', width: 1.5, type: 'dashed' as const },
          data: [{ xAxis: selectedAxisTime }],
        }
      : undefined;
  const guidePx = displayedEntryPx() ?? normalizeNumber(props.guidePrice);
  const guideLabel = String(props.guidePriceLabel || '开仓价').trim() || '开仓价';
  const stopPx = displayedStopPx();
  const stopLabel = String(props.stopPriceLabel || '止损').trim() || '止损';

  const chartSeries: Record<string, unknown>[] = [
    {
      name: 'K线',
      type: 'candlestick',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: ohlc,
      animation: false,
      itemStyle: {
        color: OKX_RISE,
        color0: OKX_FALL,
        borderColor: OKX_RISE,
        borderColor0: OKX_FALL,
      },
      ...(selectMarkLine ? { markLine: selectMarkLine } : {}),
    },
    ...(guidePx != null && Number.isFinite(guidePx)
      ? [
          {
            id: 'guide-price-line',
            name: '开仓价',
            type: 'line',
            xAxisIndex: 0,
            yAxisIndex: 0,
            data: dates.map(() => guidePx),
            connectNulls: true,
            showSymbol: false,
            silent: true,
            clip: false,
            animation: false,
            lineStyle: { color: GUIDE_PRICE_LINE_COLOR, width: 1.75, type: 'solid' },
            endLabel: {
              show: true,
              formatter: `${guideLabel} ${formatPrice(guidePx)}`,
              color: GUIDE_PRICE_LINE_COLOR,
              fontSize: 11,
              fontWeight: 600,
            },
            z: 8,
            tooltip: { show: false },
          },
        ]
      : []),
    ...(stopPx != null && Number.isFinite(stopPx)
      ? [
          {
            id: 'stop-price-line',
            name: '止损',
            type: 'line',
            xAxisIndex: 0,
            yAxisIndex: 0,
            data: dates.map(() => stopPx),
            connectNulls: true,
            showSymbol: false,
            silent: true,
            clip: false,
            animation: false,
            lineStyle: { color: STOP_PRICE_LINE_COLOR, width: 1.75, type: 'dashed' },
            endLabel: {
              show: !props.stopPriceDraggable,
              formatter: `${stopLabel} ${formatPrice(stopPx)}`,
              color: STOP_PRICE_LINE_COLOR,
              fontSize: 11,
              fontWeight: 600,
            },
            z: 8,
            tooltip: { show: false },
          },
        ]
      : []),
    ...(displayedTpPx() != null && Number.isFinite(displayedTpPx() as number)
      ? [
          {
            id: 'take-profit-line',
            name: '止盈',
            type: 'line',
            xAxisIndex: 0,
            yAxisIndex: 0,
            data: dates.map(() => displayedTpPx()),
            connectNulls: true,
            showSymbol: false,
            silent: true,
            clip: false,
            animation: false,
            lineStyle: { color: TAKE_PROFIT_LINE_COLOR, width: 1.75, type: 'dashed' },
            endLabel: {
              show: !props.takeProfitEditable,
              formatter: `${String(props.takeProfitPriceLabel || '止盈').trim() || '止盈'} ${formatPrice(displayedTpPx() as number)}`,
              color: TAKE_PROFIT_LINE_COLOR,
              fontSize: 11,
              fontWeight: 600,
            },
            z: 8,
            tooltip: { show: false },
          },
        ]
      : []),
    {
      name: '支撑',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: dates.map(() => null),
      symbol: 'none',
      silent: true,
      lineStyle: { opacity: 0, width: 0 },
      z: 1,
      tooltip: { show: false },
    },
    {
      name: '阻力',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: dates.map(() => null),
      symbol: 'none',
      silent: true,
      lineStyle: { opacity: 0, width: 0 },
      z: 1,
      tooltip: { show: false },
    },
    {
      name: '高峰谷线',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: peakHighSeriesData,
      connectNulls: true,
      showSymbol: true,
      symbol: 'circle',
      symbolSize: 7,
      lineStyle: { width: 1.75, color: PEAK_HIGH_LINE_COLOR, type: 'solid' },
      itemStyle: { color: PEAK_HIGH_LINE_COLOR },
      z: 5,
      tooltip: { show: true, trigger: 'item' },
    },
    {
      name: '低峰谷线',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: peakLowSeriesData,
      connectNulls: true,
      showSymbol: true,
      symbol: 'circle',
      symbolSize: 7,
      lineStyle: { width: 1.75, color: PEAK_LOW_LINE_COLOR, type: 'solid' },
      itemStyle: { color: PEAK_LOW_LINE_COLOR },
      z: 5,
      tooltip: { show: true, trigger: 'item' },
    },
    {
      name: '高低峰谷线',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: peakMixSeriesData,
      connectNulls: true,
      showSymbol: true,
      symbol: 'circle',
      symbolSize: 7,
      lineStyle: { width: 2, color: PEAK_MIX_LINE_COLOR, type: 'solid' },
      itemStyle: { color: PEAK_MIX_LINE_COLOR },
      z: 6,
      tooltip: { show: true, trigger: 'item' },
    },
    ...(showLargePeak && largePeakLine.length > 0
      ? [
          {
            name: '大峰连线',
            type: 'line',
            xAxisIndex: 0,
            yAxisIndex: 0,
            data: largePeakLineSeriesData,
            connectNulls: false,
            showSymbol: true,
            symbol: 'diamond',
            symbolSize: 9,
            lineStyle: { width: 2.5, color: HIGH_SPREAD_PEAK_COLOR, type: 'solid' },
            itemStyle: { color: HIGH_SPREAD_PEAK_COLOR, borderColor: '#fff', borderWidth: 1 },
            z: 6,
            tooltip: {
              show: true,
              trigger: 'item',
              backgroundColor: 'rgba(255, 253, 250, 0.97)',
              borderColor: '#ebedf0',
              textStyle: { color: '#3A2C24', fontSize: 12 },
              extraCssText: 'box-shadow:0 4px 16px rgba(18,18,20,0.08);',
              formatter(params: { dataIndex?: number; value?: unknown }) {
                let idx =
                  typeof params.dataIndex === 'number' &&
                  params.dataIndex >= 0 &&
                  params.dataIndex < largePeakLine.length
                    ? params.dataIndex
                    : -1;
                if (idx < 0 && Array.isArray(params.value) && params.value.length >= 2) {
                  const t = String(params.value[0]);
                  const y = Number(params.value[1]);
                  idx = largePeakLine.findIndex((p) => p.time === t && p.value === y);
                }
                if (idx < 0 || idx >= largePeakLine.length) return '';
                const pt = largePeakLine[idx];
                const nm = pt.name ?? '';
                const title = nm ? `<div style="font-weight:600;margin-bottom:4px">${nm}</div>` : '';
                return `${title}<div style="margin-bottom:2px">${pt.time}</div>峰顶 ${formatPrice(pt.value)}${formatLargePeakTip(pt)}`;
              },
            },
          },
        ]
      : []),
    {
      name: isRallyMarkers ? '起止连线' : '开平仓连线',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: openCloseLinkData,
      connectNulls: false,
      showSymbol: false,
      lineStyle: { width: 3, color: OPEN_CLOSE_LINK, type: 'solid' },
      z: 9,
    },
    {
      name: isRallyMarkers ? '起点' : '开仓',
      type: 'scatter',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: openMark,
      symbol: 'triangle',
      symbolSize: overlayMode ? 16 : 26,
      label: {
        show: true,
        position: 'top',
        color: overlayMode ? '#1F7A6A' : '#3A2C24',
        fontSize: overlayMode ? 12 : 40,
        fontWeight: 800,
      },
      itemStyle: { color: MARKER_YELLOW, borderColor: MARKER_YELLOW_BORDER, borderWidth: 1 },
      z: 10,
    },
    {
      name: isRallyMarkers ? '终点' : '平仓',
      type: 'scatter',
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: closeMark,
      symbol: 'triangle',
      symbolRotate: 180,
      symbolSize: overlayMode ? 16 : 26,
      label: {
        show: true,
        position: 'bottom',
        color: overlayMode ? '#C45A4A' : '#3A2C24',
        fontSize: overlayMode ? 12 : 40,
        fontWeight: 800,
      },
      itemStyle: { color: MARKER_YELLOW, borderColor: MARKER_YELLOW_BORDER, borderWidth: 1 },
      z: 10,
    },
    {
      name: '成交量',
      type: 'bar',
      xAxisIndex: 1,
      yAxisIndex: 1,
      data: volumeBarData,
      barMaxWidth: 14,
      emphasis: { focus: 'series' },
      tooltip: { show: false },
      markLine:
        openPriorVolMean != null && Number.isFinite(openPriorVolMean)
          ? {
              symbol: 'none',
              animation: false,
              label: {
                show: true,
                position: 'insideEndTop',
                formatter: `开前量均${VOLUME_MA_PERIOD} ${formatVolumeCompact(openPriorVolMean)}`,
                color: VOLUME_MA_COLOR,
                fontSize: 11,
                fontWeight: 600,
              },
              lineStyle: {
                color: VOLUME_MA_COLOR,
                type: 'dashed',
                width: 1.5,
                opacity: 0.95,
              },
              data: [{ yAxis: openPriorVolMean, name: '开前量均' }],
            }
          : undefined,
    },
  ];
  if (showVpr) {
    chartSeries.push({
      name: '量价比',
      type: 'bar',
      xAxisIndex: 2,
      yAxisIndex: 2,
      data: vprBarData,
      barMaxWidth: 14,
      emphasis: { focus: 'series' },
      tooltip: { show: false },
      z: 2,
    });
    if (vprMean != null && Number.isFinite(vprMean)) {
      chartSeries.push({
        name: '量价比均值',
        type: 'line',
        xAxisIndex: 2,
        yAxisIndex: 2,
        data: dates.map(() => vprMean),
        connectNulls: true,
        showSymbol: false,
        smooth: false,
        silent: true,
        lineStyle: {
          color: VPR_BAR_COLOR,
          type: 'dashed',
          width: 1.5,
          opacity: 0.9,
        },
        endLabel: {
          show: true,
          formatter: `均值 ${formatVolumePriceRatio(vprMean)}`,
          color: VPR_BAR_COLOR,
          fontSize: 10,
          fontWeight: 600,
        },
        z: 3,
        tooltip: { show: false },
      });
    }
  }

  return {
    backgroundColor: 'transparent',
    // 关闭更新动画，避免 dataZoom 平移时折线先动、K 线滞后
    animation: false,
    animationDurationUpdate: 0,
    textStyle: { fontFamily: 'inherit' },
    axisPointer: {
      link: [{ xAxisIndex: 'all' }],
      type: 'cross',
      lineStyle: { color: 'rgba(200, 150, 110, 0.25)', width: 1, type: 'dashed' },
      crossStyle: { color: 'rgba(200, 150, 110, 0.35)' },
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      renderMode: 'html',
      className: 'kline-chart-tooltip',
      backgroundColor: 'rgba(255, 253, 250, 0.98)',
      borderColor: '#ebedf0',
      textStyle: { fontSize: 12 },
      extraCssText: 'box-shadow:0 4px 16px rgba(18,18,20,0.08);padding:10px 12px;',
      formatter(params: unknown) {
        const list = Array.isArray(params) ? params : [params];
        const kParam = list.find((p) => (p as { seriesName?: string }).seriesName === 'K线') as
          | { dataIndex?: number }
          | undefined;
        const volParam = list.find((p) => (p as { seriesName?: string }).seriesName === '成交量') as
          | { dataIndex?: number }
          | undefined;
        const dataIndex =
          typeof kParam?.dataIndex === 'number' && kParam.dataIndex >= 0
            ? kParam.dataIndex
            : typeof volParam?.dataIndex === 'number' && volParam.dataIndex >= 0
              ? volParam.dataIndex
              : -1;
        return buildKlineTooltipHtml(bars, dataIndex, vprMean, overlayPack.hitsByDate.get(bars[dataIndex]?.date), openPriorVolMean, openTime);
      },
    },
    legend: {
      show: false,
      selected: buildLegendSelected(),
    },
    grid: chartGrids,
    dataZoom: [
      {
        type: 'inside',
        xAxisIndex: xZoomIndices,
        // none：只改窗口不重过滤数据，平移时 K 线与折线同步更跟手
        filterMode: 'none',
        animation: false,
        zoomOnMouseWheel: true,
        // 手势模式自己管平移；画区时也关掉，避免拖选被抢走
        moveOnMouseMove: !props.enableGestures && !stopDragging.value && !tpDragging.value,
        moveOnMouseWheel: false,
        ...(dataZoomRange
          ? { start: dataZoomRange.start, end: dataZoomRange.end }
          : {}),
      },
      {
        type: 'slider',
        xAxisIndex: xZoomIndices,
        filterMode: 'none',
        animation: false,
        bottom: 8,
        height: 18,
        borderColor: '#ebedf0',
        backgroundColor: 'rgba(255, 244, 234, 0.85)',
        fillerColor: 'rgba(14, 203, 129, 0.22)',
        handleStyle: { color: '#fff', borderColor: 'rgba(224, 200, 176, 0.7)' },
        textStyle: { color: '#8B6A55', fontSize: 10 },
        showDetail: false,
        ...(dataZoomRange
          ? { start: dataZoomRange.start, end: dataZoomRange.end }
          : {}),
      },
    ],
    xAxis: chartXAxis,
    yAxis: chartYAxis,
    series: chartSeries.filter((s) => {
      const name = String((s as { name?: string }).name ?? '');
      return !isSeriesHidden(name);
    }),
  };
}

function focusBarByTime(targetTime?: string | null) {
  const c = chart.value;
  if (!c) return;

  // 历史曲线：默认只展示真 K；用户拖拽/平移后不再强制复位
  if (props.hideOpenCloseMarkers) {
    if (preserveDataZoom.value || pendingDataZoom) return;
    const source = Array.isArray(props.detail?.klineData) ? props.detail!.klineData : [];
    const bars = source.map((row) => {
      const open = normalizeNumber(row.open);
      const high = normalizeNumber(row.high);
      const low = normalizeNumber(row.low);
      const close = normalizeNumber(row.close);
      return {
        empty: open == null && high == null && low == null && close == null,
      };
    });
    const range = zoomRangeForRealBars(bars);
    c.dispatchAction({ type: 'dataZoom', start: range.start, end: range.end });
    return;
  }

  const source = Array.isArray(props.detail?.klineData) ? props.detail!.klineData : [];
  const dates = source.map((row) => toAxisTime(row.dtime));
  if (!dates.length) return;
  const axis = buildAxisTimeIndex(dates);

  if (props.fitTradeWindowZoom) {
    // 最小缩放：整段已加载 K 铺满视口，开仓附近仅 tip 提示
    const openRaw = toAxisTime(props.detail?.openTime ?? targetTime ?? '');
    const openSnap = openRaw ? snapToNearestAxisTime(openRaw, axis) : '';
    const tipIdx = openSnap ? Math.max(0, dates.indexOf(openSnap)) : 0;
    c.dispatchAction({
      type: 'dataZoom',
      startValue: dates[0],
      endValue: dates[dates.length - 1],
    });
    c.dispatchAction({
      type: 'showTip',
      seriesIndex: 0,
      dataIndex: tipIdx >= 0 ? tipIdx : 0,
    });
    return;
  }

  if (!targetTime) return;

  const target = toAxisTime(targetTime);
  const snapped = snapToNearestAxisTime(target, axis) || target;
  const barIndex = dates.findIndex((d) => d === snapped);
  if (barIndex < 0) return;
  const span = Math.max(24, Math.floor(dates.length * DEFAULT_VISIBLE_RATIO));
  const startIdx = Math.max(0, barIndex - Math.floor(span / 2));
  const endIdx = Math.min(dates.length - 1, startIdx + span - 1);
  const startValue = dates[startIdx];
  const endValue = dates[endIdx];

  c.dispatchAction({ type: 'dataZoom', startValue, endValue });
  c.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: barIndex });
}

let renderRaf = 0;

function render() {
  const c = chart.value;
  if (!c) return;
  if (liveMode.value) {
    renderLiveChart();
    return;
  }
  if (!pendingDataZoom && preserveDataZoom.value) {
    const cur = captureDataZoom();
    if (cur) pendingDataZoom = { ...cur, lockByTime: false, lockByAnchor: true };
  }
  const withLoadAnim = pendingLoadAnimation && !klineEntered;
  pendingLoadAnimation = false;
  klineEntered = true;
  const option = buildOption(props.detail) as Record<string, unknown>;
  // buildOption 内已按 pendingDataZoom 写入 dataZoom；这里取出用于 setOption 后再钉一次
  const pin = (() => {
    const dz = option.dataZoom;
    if (!Array.isArray(dz) || !dz.length) return null;
    const z0 = dz[0] as { start?: unknown; end?: unknown };
    const start = unwrapZoomPercent(z0.start, NaN);
    const end = unwrapZoomPercent(z0.end, NaN);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    return { start, end };
  })();
  if (withLoadAnim) {
    option.animation = true;
    option.animationThreshold = 2000;
    option.animationDuration = 520;
    option.animationDurationUpdate = 520;
    option.animationEasing = 'cubicOut';
    option.animationEasingUpdate = 'cubicOut';
    const series = Array.isArray(option.series) ? option.series : [];
    option.series = series.map((s) => {
      const row = { ...(s as Record<string, unknown>) };
      row.animation = true;
      row.animationDuration = 520;
      row.animationDurationUpdate = 520;
      return row;
    });
  }
  c.setOption(option, {
    notMerge: true,
    // 加载动画期间关闭 lazy，否则入场动画可能被跳过
    lazyUpdate: !withLoadAnim,
    silent: !withLoadAnim,
  });
  // 入场动画期间立刻 dispatch dataZoom 会把 520ms 动画掐掉；动画结束后再钉窗口。
  clearLoadAnimPinTimer();
  if (pin) {
    if (withLoadAnim) {
      loadAnimPinTimer = window.setTimeout(() => {
        loadAnimPinTimer = 0;
        chart.value?.dispatchAction({ type: 'dataZoom', start: pin.start, end: pin.end });
      }, 520);
    } else {
      c.dispatchAction({ type: 'dataZoom', start: pin.start, end: pin.end });
    }
  }
  pendingDataZoom = null;
  panExtendInFlight = false;
  void nextTick(() => refreshPlotRect());
}

function scheduleRender() {
  if (renderRaf) cancelAnimationFrame(renderRaf);
  // Two frames: collapse prop bursts when the parent opens a curve (detail + stop/tp/entry).
  renderRaf = requestAnimationFrame(() => {
    renderRaf = requestAnimationFrame(() => {
      renderRaf = 0;
      render();
      if (!preserveDataZoom.value) {
        focusBarByTime(focusAnchorTime.value ?? undefined);
      }
    });
  });
}

onMounted(() => {
  if (!chartRef.value) return;
  chart.value = echarts.init(chartRef.value, undefined, { renderer: 'canvas' });
  bindChartSelectHandlers();
  window.addEventListener('keydown', onGestureKeyDown);
  window.addEventListener('keydown', onStopMoveKeyDown);
  document.addEventListener('pointerdown', onDocPointerDownCloseCtx, true);
  render();
  ro = new ResizeObserver(() => {
    chart.value?.resize();
    if (!liveMode.value && !props.showVolumePriceRatioChart) {
      chart.value?.setOption({ grid: buildKlineVolumeGrids() }, { lazyUpdate: true, silent: true });
    }
    void nextTick(() => refreshPlotRect());
  });
  ro.observe(chartRef.value);
  void nextTick(() => {
    focusBarByTime(focusAnchorTime.value ?? undefined);
    refreshPlotRect();
  });
});

onBeforeUnmount(() => {
  stopLive();
  if (renderRaf) cancelAnimationFrame(renderRaf);
  renderRaf = 0;
  if (srOverlayRaf) cancelAnimationFrame(srOverlayRaf);
  srOverlayRaf = 0;
  pendingLoadAnimation = false;
  clearLoadAnimPinTimer();
  onBracketDragEnd();
  onStopLinePointerUp({ pointerId: stopDragPointerId ?? 0 } as PointerEvent);
  window.removeEventListener('keydown', onGestureKeyDown);
  window.removeEventListener('keydown', onStopMoveKeyDown);
  disarmAllMoves();
  document.removeEventListener('pointerdown', onDocPointerDownCloseCtx, true);
  detachDocDrawListeners();
  unbindChartSelectHandlers();
  ro?.disconnect();
  ro = null;
  chart.value?.dispose();
  chart.value = null;
});

watch(
  () => props.detail,
  () => {
    // 追加动画由 playAppendLoadAnimation 单独调度，避免被无动画渲染抢掉
    if (pendingLoadAnimation) return;
    if (liveMode.value) return;
    scheduleRender();
  },
);

watch(
  () => props.realtimeInstId,
  (next) => {
    const inst = String(next || '').trim();
    if (!liveMode.value) return;
    if (inst && inst !== liveInst) void startLive();
  },
);

watch(
  () => props.selectedOrderId,
  (next, prev) => {
    if (next === prev) return;
    manualSrZones.value = [];
    prevAxisDates = [];
    srOverlayRects.value = [];
    emit('update:manualSrCount', 0);
    drawSrMode.value = 'off';
    preserveDataZoom.value = false;
    pendingDataZoom = null;
    if (!chart.value) return;
    focusBarByTime(focusAnchorTime.value ?? undefined);
  },
);

watch(
  () => props.gestureSession,
  (next, prev) => {
    if (next === prev) return;
    pendingLoadAnimation = false;
    manualSrZones.value = [];
    prevAxisDates = [];
    srOverlayRects.value = [];
    emit('update:manualSrCount', 0);
    drawSrMode.value = 'off';
    preserveDataZoom.value = false;
    pendingDataZoom = null;
  },
);

watch(
  () => props.enableGestures,
  (on) => {
    if (on) bindChartGestureHandlers();
    else unbindChartGestureHandlers();
    scheduleRender();
  },
);

watch(
  () => [props.drawSrMode, props.selectedChartTime, props.overlayTradeFills] as const,
  (next, prev) => {
    if (!prev || next[0] !== prev[0]) clearDraftGraphic();
    scheduleRender();
  },
  { deep: true },
);

watch(
  () => props.barType,
  () => {
    emit('update:selectedChartTime', null);
    preserveDataZoom.value = false;
    pendingDataZoom = null;
    klineEntered = false;
    pendingLoadAnimation = true;
  },
);

watch(
  () => props.stopPrice,
  () => {
    syncDraftStopFromProp();
    if (!stopDragging.value) scheduleRender();
  },
);

watch(
  () => props.stopPriceDraggable,
  (on) => {
    if (!on) {
      onStopLinePointerUp({ pointerId: stopDragPointerId ?? 0 } as PointerEvent);
      stopLineHover.value = false;
      disarmStopMove();
    }
    syncDraftStopFromProp();
    scheduleRender();
  },
);

watch(
  () => props.stopMoveArmed,
  (v) => {
    const want = !!v && !!props.stopPriceDraggable;
    if (want === stopMoveArmedLocal.value) return;
    if (want) armStopMove();
    else disarmStopMove();
  },
);

watch(
  () => props.takeProfitPrice,
  () => {
    syncDraftTpFromProp();
    if (!tpDragging.value) scheduleRender();
  },
);

watch(
  () => props.takeProfitEditable,
  (on) => {
    if (!on) {
      onTpLinePointerUp({ pointerId: tpDragPointerId ?? 0 } as PointerEvent);
      tpLineHover.value = false;
      disarmTpMove();
    }
    syncDraftTpFromProp();
    scheduleRender();
  },
);

watch(
  () => props.guidePrice,
  () => {
    syncDraftEntryFromProp();
    if (!entryDragging.value) scheduleRender();
  },
);

watch(
  () => props.entryPriceEditable,
  (on) => {
    if (!on) {
      onEntryLinePointerUp({ pointerId: entryDragPointerId ?? 0 } as PointerEvent);
      entryLineHover.value = false;
      disarmEntryMove();
    }
    syncDraftEntryFromProp();
    scheduleRender();
  },
);

watch(
  () => props.entryMoveArmed,
  (v) => {
    const want = !!v && !!props.entryPriceEditable;
    if (want === entryMoveArmedLocal.value) return;
    if (want) armEntryMove();
    else disarmEntryMove();
  },
);

watch(
  () => props.tpMoveArmed,
  (v) => {
    const want = !!v && !!props.takeProfitEditable;
    if (want === tpMoveArmedLocal.value) return;
    if (want) armTpMove();
    else disarmTpMove();
  },
);
</script>

<style scoped lang="less">
.kline-panel {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  height: 100%;
  background: transparent;
  border-radius: 24px;
  border: 1px solid var(--lp-line, rgba(255, 255, 255, 0.85));
  box-shadow:
    0 24px 60px rgba(92, 58, 32, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.72);
  overflow: hidden;

  &::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    border-radius: inherit;
    background: var(--lp-glass-shell, rgba(255, 250, 245, 0.46));
    backdrop-filter: blur(12px) saturate(1.15);
    -webkit-backdrop-filter: blur(12px) saturate(1.15);
  }

  > * {
    position: relative;
    z-index: 1;
  }

  /* Order-dialog curve panel: match ScanInfoDialog inner cards */
  &--inner {
    background: rgba(255, 255, 255, 0.55);
    border: 1px solid rgba(255, 255, 255, 0.7);
    border-radius: 16px;
    box-shadow: 0 8px 20px rgba(90, 58, 36, 0.06);

    &::before {
      content: none;
      display: none;
      background: none;
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }
  }
}

.kline-panel__head {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  padding: 16px 20px 8px;
  gap: 10px;
}

.kline-panel__head-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  min-width: 0;
  width: 100%;
}

.kline-panel__head-titles {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 42%;
  overflow: hidden;
}

.kline-panel__head-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
}

.kline-panel__bar-switch {
  flex-shrink: 0;
}

.kline-panel__gesture-tip {
  font-size: 12px;
  color: #8B6A55;
  line-height: 1.4;
  white-space: nowrap;
}

.kline-panel__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--tr-text);
}

.kline-panel__hint--live {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: baseline;
}
.kline-panel__live-px {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.kline-panel__live-chg {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.kline-panel__live-status {
  color: #8a7a70;
  font-size: 12px;
}
.kline-panel__hint--live .is-up {
  color: #2e8f7c;
}
.kline-panel__hint--live .is-down {
  color: #c45b4d;
}
.kline-panel__hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--tr-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.kline-panel__title + .kline-panel__hint {
  margin-top: 6px;
}

.kline-panel__legend {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-content: flex-start;
  gap: 8px 14px;
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  color: var(--tr-muted);
}

.kline-panel__legend .dot {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  user-select: none;

  &::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 2px;
  }

  &.is-off {
    opacity: 0.35;
    text-decoration: line-through;
  }

  &.kline::before {
    background: #3AAF9A;
  }

  &.open::before {
    background: #F0C14B;
    clip-path: polygon(50% 0%, 0% 100%, 100% 100%);
  }

  &.close::before {
    background: #F0C14B;
    clip-path: polygon(0% 0%, 100% 0%, 50% 100%);
  }

  &.sr-support::before {
    background: rgba(63, 191, 171, 0.55);
    width: 12px;
    height: 8px;
    border-radius: 2px;
  }

  &.sr-resistance::before {
    background: rgba(238, 124, 104, 0.55);
    width: 12px;
    height: 8px;
    border-radius: 2px;
  }

  &.peak-high::before {
    background: #EE7C68;
    height: 3px;
    border-radius: 1px;
  }

  &.peak-low::before {
    background: #3FBFAB;
    height: 3px;
    border-radius: 1px;
  }

  &.peak-mix::before {
    background: #A888C8;
    height: 3px;
    border-radius: 1px;
  }

  &.large-peak::before {
    background: #e6a23c;
    height: 3px;
    border-radius: 1px;
  }

  &.vol-up::before {
    background: var(--okx-rise);
    border-radius: 2px;
  }

  &.vol-down::before {
    background: var(--okx-fall);
    border-radius: 2px;
  }

  &.vol-ma::before {
    background: transparent;
    border: 1.5px solid #f5a623;
    border-radius: 0;
    height: 0;
    width: 12px;
  }

  &.rise-up::before {
    background: var(--okx-rise);
    border-radius: 2px;
  }

  &.rise-down::before {
    background: var(--okx-fall);
    border-radius: 2px;
  }

  &.vpr::before {
    background: #B399E0;
    border-radius: 2px;
  }

  &.vpr-mean::before {
    background: transparent;
    border: 1.5px dashed #B399E0;
    border-radius: 0;
    height: 0;
    width: 14px;
    top: 50%;
    transform: translateY(-50%);
  }
}

.kline-panel__body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0 0 10px;
}

.kline-panel__chart-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.kline-panel__chart {
  flex: 1;
  min-height: 380px;
  width: 100%;

  &--with-vpr {
    min-height: 440px;
  }

  &--gestures {
    cursor: grab;
  }

  &--drawing {
    cursor: crosshair;
  }
}

.kline-panel__stop-line {
  position: absolute;
  z-index: 9;
  height: 0;
  pointer-events: none;
  transform: translateY(-1px);
}

.kline-panel__stop-line-rule {
  position: absolute;
  left: 0;
  right: 0;
  top: -1px;
  border-top: 2px dashed transparent;
  pointer-events: none;
}

.kline-panel__stop-line-hit {
  position: absolute;
  left: 0;
  right: 0;
  top: -12px;
  height: 24px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: default;
  pointer-events: none;
}

.kline-panel__stop-line.is-armed .kline-panel__stop-line-hit {
  cursor: ns-resize;
  pointer-events: auto;
}

.kline-panel__stop-line-label {
  position: absolute;
  right: 4px;
  top: -16px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  color: #e05c4a;
  background: rgba(255, 250, 247, 0.92);
  border: 1px solid rgba(224, 92, 74, 0.35);
  box-shadow: 0 2px 8px rgba(90, 58, 36, 0.08);
  white-space: nowrap;
  pointer-events: none;
}

.kline-panel__stop-line.is-hover .kline-panel__stop-line-rule,
.kline-panel__stop-line.is-dragging .kline-panel__stop-line-rule,
.kline-panel__stop-line.is-armed .kline-panel__stop-line-rule {
  border-top-color: #e05c4a;
}

.kline-panel__stop-line.is-armed .kline-panel__stop-line-label,
.kline-panel__stop-line.is-dragging .kline-panel__stop-line-label,
.kline-panel__stop-line.is-hover.is-armed .kline-panel__stop-line-label {
  background: rgba(14, 203, 129, 0.12);
  border-color: rgba(46, 174, 150, 0.45);
}

.kline-panel__stop-line.is-clamped .kline-panel__stop-line-label {
  color: #c0392b;
  border-color: rgba(192, 57, 43, 0.45);
  background: rgba(255, 236, 232, 0.95);
}

.kline-panel__tp-line .kline-panel__stop-line-label {
  color: #1e8a6f;
  border-color: rgba(46, 174, 150, 0.4);
}

.kline-panel__tp-line.is-armed .kline-panel__stop-line-rule,
.kline-panel__tp-line.is-hover .kline-panel__stop-line-rule,
.kline-panel__tp-line.is-dragging .kline-panel__stop-line-rule {
  border-top-color: #2eae96;
}

.kline-panel__tp-line.is-armed .kline-panel__stop-line-label,
.kline-panel__tp-line.is-dragging .kline-panel__stop-line-label,
.kline-panel__tp-line.is-hover.is-armed .kline-panel__stop-line-label {
  background: rgba(14, 203, 129, 0.12);
  border-color: rgba(46, 174, 150, 0.45);
  color: #1e8a6f;
}

.kline-panel__pos-zone {
  position: absolute;
  z-index: 6;
  pointer-events: none;
  box-sizing: border-box;
  border-left: 0;
  border-right: 0;
}

.kline-panel__pos-zone.is-profit {
  background: rgba(46, 174, 150, 0.14);
}

.kline-panel__pos-zone.is-loss {
  background: rgba(224, 92, 74, 0.14);
}

.kline-panel__pos-zone-label {
  position: absolute;
  left: 8px;
  top: 4px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.02em;
  pointer-events: none;
  text-shadow: 0 1px 0 rgba(255, 253, 250, 0.7);
}

.kline-panel__pos-zone.is-profit .kline-panel__pos-zone-label {
  color: rgba(30, 138, 111, 0.85);
}

.kline-panel__pos-zone.is-loss .kline-panel__pos-zone-label {
  color: rgba(192, 70, 58, 0.85);
}

.kline-panel__line-save {
  position: absolute;
  left: 8px;
  top: 8px;
  z-index: 11;
  margin: 0;
  padding: 3px 10px;
  border: 1px solid rgba(46, 174, 150, 0.55);
  border-radius: 8px;
  background: rgba(46, 174, 150, 0.92);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  line-height: 16px;
  letter-spacing: 0.02em;
  cursor: pointer;
  pointer-events: auto;
  box-shadow: 0 4px 12px rgba(46, 174, 150, 0.22);
}

.kline-panel__line-save:hover:not(:disabled) {
  background: #249883;
}

.kline-panel__line-save:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  box-shadow: none;
}

.kline-panel__line-save.is-flip {
  top: auto;
  bottom: 8px;
}

.kline-panel__entry-hit {
  position: absolute;
  z-index: 9;
  height: 0;
  pointer-events: none;
  transform: translateY(-1px);
}

.kline-panel__entry-hit-bar {
  position: absolute;
  left: 0;
  right: 0;
  top: -12px;
  height: 24px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: default;
  pointer-events: none;
}

.kline-panel__entry-hit.is-armed .kline-panel__entry-hit-bar {
  cursor: ns-resize;
  pointer-events: auto;
}

.kline-panel__draft-sr {
  position: absolute;
  z-index: 5;
  box-sizing: border-box;
  pointer-events: none;
  border: 1.5px solid;
  border-radius: 2px;

  &.is-support {
    background: rgba(14, 203, 129, 0.18);
    border-color: #3FBFAB;
  }

  &.is-resistance {
    background: rgba(246, 70, 93, 0.18);
    border-color: #EE7C68;
  }
}

.kline-panel__sr-overlay {
  overflow: hidden;

  .kline-panel__sr-overlay-label {
    position: absolute;
    top: 2px;
    left: 4px;
    font-size: 10px;
    font-weight: 600;
    line-height: 1.2;
    white-space: nowrap;
  }

  &.is-support .kline-panel__sr-overlay-label {
    color: #0a8f5c;
  }

  &.is-resistance .kline-panel__sr-overlay-label {
    color: #c23445;
  }
}

.kline-panel__ctx {
  position: absolute;
  z-index: 20;
  min-width: 148px;
  padding: 6px;
  border-radius: 8px;
  background: transparent;
  border: 1px solid #ebedf0;
  box-shadow: 0 8px 24px rgba(18, 18, 20, 0.12);
  display: flex;
  flex-direction: column;
  gap: 2px;

  button {
    border: 0;
    background: transparent;
    text-align: left;
    padding: 7px 10px;
    border-radius: 6px;
    font-size: 13px;
    color: #3A2C24;
    cursor: pointer;

    &:hover:not(:disabled) {
      background: #f2f3f5;
    }

    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    &.is-danger {
      color: #c23445;

      &:hover:not(:disabled) {
        background: #fdecee;
      }
    }
  }
}

.kline-panel__ctx-sep {
  height: 1px;
  margin: 4px 6px;
  background: #ebedf0;
}
</style>

<style lang="less">
/* ECharts html tooltip：涨幅涨跌色、量价比（挂载在 body，不可 scoped） */
.kline-chart-tooltip {
  .kline-tip {
    margin: 0;
    line-height: 1.5;
    color: #3A2C24;
  }

  .kline-tip__time {
    margin: 0 0 6px;
    font-weight: 600;
    font-size: 12px;
  }

  .kline-tip__ohlc {
    margin: 0 0 8px;
    font-size: 12px;
    color: #3A2C24;
  }

  .kline-tip__row {
    margin: 0 0 4px;
    font-size: 12px;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px;
  }

  .kline-tip__label {
    color: #8B6A55;
    min-width: 3em;
  }

  .kline-tip__val {
    font-weight: 600;
    color: #3A2C24;
  }

  .kline-tip__hint {
    color: #8B6A55;
    font-size: 11px;
  }

  .kline-tip__rise-up {
    color: #3FBFAB !important;
    font-weight: 700;
  }

  .kline-tip__rise-down {
    color: #EE7C68 !important;
    font-weight: 700;
  }

  .kline-tip__rise-flat {
    color: #8B6A55 !important;
    font-weight: 600;
  }

  .kline-tip__vpr {
    color: #B399E0 !important;
    font-weight: 700;
  }
}
</style>
