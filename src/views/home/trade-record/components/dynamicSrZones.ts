/**
 * 动态撑压区域识别：模拟 OKX App 自动撑压带效果。
 * 不以 Swing High/Low 直接画线，而是连续价格密集区 + ATR 容差 + 离开方向分类，
 * 并向右延伸直至有效突破（可角色转换）。
 */

export type SrKind = 'support' | 'resistance';

export interface DynamicSrBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface DynamicSrZone {
  kind: SrKind;
  label: string;
  t0: string;
  t1: string;
  /** 密集区中心价（内部用） */
  price: number;
  /** 区域上下沿（图表 markArea） */
  y0: number;
  y1: number;
  score: number;
  touchCount: number;
}

export const ATR_PERIOD = 14;
export const LOOKBACK_BARS = 50;
export const PRICE_CLUSTER_ATR = 0.5;
export const MIN_CLUSTER_BARS = 5;
export const IMPULSE_ATR = 1.0;
export const IMPULSE_BARS = 10;
/** 区域过窄时至少扩展到 ATR × 该值 */
export const MIN_ZONE_WIDTH_ATR = 0.3;
/** 有效突破：连续收盘根数 */
export const BREAK_CONFIRM_BARS = 2;

function typicalPrice(b: DynamicSrBar): number {
  return (b.high + b.low + b.close) / 3;
}

/** Wilder ATR */
export function calcWilderAtr(bars: DynamicSrBar[], period = ATR_PERIOD): number[] {
  const n = bars.length;
  const tr = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const h = bars[i].high;
    const l = bars[i].low;
    if (i === 0) {
      tr[i] = Math.max(0, h - l);
      continue;
    }
    const prev = bars[i - 1].close;
    tr[i] = Math.max(h - l, Math.abs(h - prev), Math.abs(l - prev));
  }
  const atr = new Array<number>(n).fill(0);
  if (n === 0) return atr;
  let sum = 0;
  const warm = Math.min(period, n);
  for (let i = 0; i < warm; i++) sum += tr[i];
  atr[warm - 1] = sum / warm;
  for (let i = 0; i < warm - 1; i++) atr[i] = atr[warm - 1];
  for (let i = warm; i < n; i++) {
    atr[i] = (atr[i - 1] * (period - 1) + tr[i]) / period;
  }
  return atr;
}

type PriceCluster = {
  indices: number[];
  high: number;
  low: number;
  vol: number;
  sumTp: number;
  startIdx: number;
  endIdx: number;
};

function atrAt(atr: number[], i: number, fallback: number): number {
  const v = atr[i];
  return v > 0 && Number.isFinite(v) ? v : fallback;
}

/**
 * 在窗口内按典型价格做邻近聚类（可非严格连续），再按时间拆成连续段。
 */
function clusterInWindow(bars: DynamicSrBar[], atr: number[], from: number, to: number): PriceCluster[] {
  const atrSlice = atr.slice(from, to + 1).filter((v) => v > 0).sort((a, b) => a - b);
  const refAtr = atrSlice.length ? atrSlice[Math.floor(atrSlice.length / 2)] : 0;
  if (!(refAtr > 0)) return [];

  type Soft = { members: number[]; sumTp: number; high: number; low: number; vol: number };
  const soft: Soft[] = [];

  for (let i = from; i <= to; i++) {
    const b = bars[i];
    const tp = typicalPrice(b);
    if (!Number.isFinite(tp) || !(tp > 0)) continue;
    const a = atrAt(atr, i, refAtr);
    const tol = a * PRICE_CLUSTER_ATR;
    let hit: Soft | null = null;
    for (const c of soft) {
      const center = c.sumTp / c.members.length;
      if (Math.abs(tp - center) <= tol) {
        hit = c;
        break;
      }
    }
    if (hit) {
      hit.members.push(i);
      hit.sumTp += tp;
      hit.high = Math.max(hit.high, b.high);
      hit.low = Math.min(hit.low, b.low);
      hit.vol += Math.max(0, b.volume);
    } else {
      soft.push({
        members: [i],
        sumTp: tp,
        high: b.high,
        low: b.low,
        vol: Math.max(0, b.volume),
      });
    }
  }

  const out: PriceCluster[] = [];
  for (const c of soft) {
    if (c.members.length < MIN_CLUSTER_BARS) continue;
    // 拆成时间连续段：间隔 > 1 根则断开
    const sorted = [...c.members].sort((a, b) => a - b);
    let seg = [sorted[0]];
    const flush = () => {
      if (seg.length < MIN_CLUSTER_BARS) {
        seg = [];
        return;
      }
      let high = -Infinity;
      let low = Infinity;
      let vol = 0;
      let sumTp = 0;
      for (const i of seg) {
        const b = bars[i];
        high = Math.max(high, b.high);
        low = Math.min(low, b.low);
        vol += Math.max(0, b.volume);
        sumTp += typicalPrice(b);
      }
      out.push({
        indices: seg.slice(),
        high,
        low,
        vol,
        sumTp,
        startIdx: seg[0],
        endIdx: seg[seg.length - 1],
      });
      seg = [];
    };
    for (let k = 1; k < sorted.length; k++) {
      if (sorted[k] - sorted[k - 1] > 2) {
        flush();
        seg = [sorted[k]];
      } else {
        seg.push(sorted[k]);
      }
    }
    flush();
  }
  return out;
}

function expandZoneBand(
  low: number,
  high: number,
  atrRef: number,
): { y0: number; y1: number } {
  let y0 = low;
  let y1 = high;
  if (!(y1 > y0)) {
    const mid = Number.isFinite(low) ? low : high;
    const pad = Math.max(atrRef * MIN_ZONE_WIDTH_ATR, 1e-12);
    return { y0: mid - pad, y1: mid + pad };
  }
  const minW = atrRef * MIN_ZONE_WIDTH_ATR;
  if (y1 - y0 < minW) {
    const mid = (y0 + y1) / 2;
    const half = minW / 2;
    y0 = mid - half;
    y1 = mid + half;
  }
  return { y0, y1 };
}

type ClassifiedSeed = {
  kind: SrKind;
  startIdx: number;
  endIdx: number;
  y0: number;
  y1: number;
  dwell: number;
  vol: number;
  impulseMove: number;
  touchCount: number;
};

function classifyCluster(
  bars: DynamicSrBar[],
  atr: number[],
  c: PriceCluster,
): ClassifiedSeed | null {
  const n = bars.length;
  const a = atrAt(atr, c.endIdx, atrAt(atr, c.startIdx, 0));
  if (!(a > 0)) return null;
  const { y0, y1 } = expandZoneBand(c.low, c.high, a);
  const mid = (y0 + y1) / 2;

  let maxUp = 0;
  let maxDown = 0;
  const until = Math.min(n - 1, c.endIdx + IMPULSE_BARS);
  for (let j = c.endIdx + 1; j <= until; j++) {
    const b = bars[j];
    maxUp = Math.max(maxUp, b.high - mid, b.close - y1);
    maxDown = Math.max(maxDown, mid - b.low, y0 - b.close);
  }
  const need = a * IMPULSE_ATR;
  const upOk = maxUp >= need;
  const downOk = maxDown >= need;
  if (!upOk && !downOk) return null;

  let kind: SrKind;
  let impulseMove: number;
  if (upOk && !downOk) {
    kind = 'support';
    impulseMove = maxUp;
  } else if (downOk && !upOk) {
    kind = 'resistance';
    impulseMove = maxDown;
  } else if (maxUp >= maxDown) {
    kind = 'support';
    impulseMove = maxUp;
  } else {
    kind = 'resistance';
    impulseMove = maxDown;
  }

  let touches = 0;
  for (const i of c.indices) {
    const b = bars[i];
    if (b.low <= y1 && b.high >= y0) touches += 1;
  }

  return {
    kind,
    startIdx: c.startIdx,
    endIdx: c.endIdx,
    y0,
    y1,
    dwell: c.indices.length,
    vol: c.vol,
    impulseMove,
    touchCount: Math.max(touches, c.indices.length),
  };
}

function scoreZone(seed: {
  dwell: number;
  touchCount: number;
  impulseMove: number;
  vol: number;
  atrRef: number;
}): number {
  const dwellScore = Math.min(40, seed.dwell * 3);
  const touchScore = Math.min(25, seed.touchCount * 2.5);
  const impulseScore =
    seed.atrRef > 0 ? Math.min(20, (seed.impulseMove / seed.atrRef) * 8) : 0;
  const volScore = Math.min(15, Math.log10(1 + Math.max(0, seed.vol)) * 4);
  return Math.max(40, Math.min(100, 35 + dwellScore + touchScore + impulseScore + volScore));
}

function barTouchesZone(b: DynamicSrBar, y0: number, y1: number): boolean {
  return b.low <= y1 && b.high >= y0;
}

/**
 * 从种子区向右延伸，遇有效突破则切段；突破后角色转换继续延伸。
 */
function extendWithRoleFlip(
  bars: DynamicSrBar[],
  atr: number[],
  seed: ClassifiedSeed,
): DynamicSrZone[] {
  const n = bars.length;
  const out: DynamicSrZone[] = [];
  let kind = seed.kind;
  let y0 = seed.y0;
  let y1 = seed.y1;
  let segStart = seed.startIdx;
  let touches = seed.touchCount;
  let dwell = seed.dwell;
  let vol = seed.vol;
  let impulse = seed.impulseMove;
  let i = seed.endIdx + 1;
  let breakStreak = 0;

  const pushSeg = (endIdx: number) => {
    if (endIdx < segStart || segStart < 0 || endIdx >= n) return;
    const atrRef = atrAt(atr, endIdx, atrAt(atr, segStart, 0));
    const sc = scoreZone({
      dwell,
      touchCount: touches,
      impulseMove: impulse,
      vol,
      atrRef,
    });
    out.push({
      kind,
      label: '',
      t0: bars[segStart].date,
      t1: bars[endIdx].date,
      price: (y0 + y1) / 2,
      y0,
      y1,
      score: sc,
      touchCount: touches,
    });
  };

  while (i < n) {
    const b = bars[i];
    if (barTouchesZone(b, y0, y1)) {
      touches += 1;
      dwell += 1;
      vol += Math.max(0, b.volume);
    }

    const broken =
      kind === 'resistance'
        ? b.close > y1
        : b.close < y0;
    if (broken) {
      breakStreak += 1;
    } else {
      breakStreak = 0;
    }

    if (breakStreak >= BREAK_CONFIRM_BARS) {
      const endIdx = Math.max(segStart, i - BREAK_CONFIRM_BARS);
      pushSeg(endIdx);
      // 角色转换：同价带继续向右
      kind = kind === 'resistance' ? 'support' : 'resistance';
      segStart = i - BREAK_CONFIRM_BARS + 1;
      touches = 1;
      dwell = 1;
      vol = Math.max(0, b.volume);
      impulse = atrAt(atr, i, 0) * IMPULSE_ATR;
      breakStreak = 0;
      i += 1;
      continue;
    }
    i += 1;
  }
  pushSeg(n - 1);
  return out.filter((z) => z.t0 && z.t1 && z.y1 >= z.y0);
}

function dedupeNearZones(zones: DynamicSrZone[]): DynamicSrZone[] {
  if (zones.length <= 1) return zones;
  const sorted = [...zones].sort((a, b) => {
    const ta = a.t0.localeCompare(b.t0);
    if (ta !== 0) return ta;
    return b.score - a.score;
  });
  const kept: DynamicSrZone[] = [];
  for (const z of sorted) {
    const overlap = kept.find((k) => {
      if (k.kind !== z.kind) return false;
      const yOverlap = !(z.y1 < k.y0 || z.y0 > k.y1);
      if (!yOverlap) return false;
      // 时间大幅重叠则视为重复
      return !(z.t1 < k.t0 || z.t0 > k.t1);
    });
    if (!overlap) {
      kept.push(z);
      continue;
    }
    // 保留更重要的一段；若新段更长/更高分则替换
    if (z.score > overlap.score + 1e-6) {
      const idx = kept.indexOf(overlap);
      kept[idx] = z;
    }
  }
  return kept;
}

/**
 * 主入口：根据 K 线生成连续撑压区域。
 */
export function detectDynamicSrZones(bars: DynamicSrBar[]): DynamicSrZone[] {
  const n = bars.length;
  if (n < Math.max(MIN_CLUSTER_BARS + IMPULSE_BARS, ATR_PERIOD + 5)) {
    return [];
  }

  const atr = calcWilderAtr(bars, ATR_PERIOD);
  const clusterMap = new Map<string, PriceCluster>();

  // 滑动 LOOKBACK 窗口找密集区，再合并
  const step = Math.max(5, Math.floor(LOOKBACK_BARS / 2));
  for (let end = Math.min(n - 1, LOOKBACK_BARS - 1); end < n; end += step) {
    const from = Math.max(0, end - LOOKBACK_BARS + 1);
    const found = clusterInWindow(bars, atr, from, end);
    for (const c of found) {
      const key = `${c.startIdx}-${c.endIdx}-${c.low.toFixed(6)}-${c.high.toFixed(6)}`;
      const prev = clusterMap.get(key);
      if (!prev || c.indices.length > prev.indices.length) {
        clusterMap.set(key, c);
      }
    }
  }
  // 尾窗
  if (n > LOOKBACK_BARS) {
    const from = Math.max(0, n - LOOKBACK_BARS);
    for (const c of clusterInWindow(bars, atr, from, n - 1)) {
      const key = `${c.startIdx}-${c.endIdx}-${c.low.toFixed(6)}-${c.high.toFixed(6)}`;
      clusterMap.set(key, c);
    }
  }

  const clusters = Array.from(clusterMap.values()).sort((a, b) => a.endIdx - b.endIdx);
  const seeds: ClassifiedSeed[] = [];
  for (const c of clusters) {
    const seed = classifyCluster(bars, atr, c);
    if (seed) seeds.push(seed);
  }

  const rawZones: DynamicSrZone[] = [];
  for (const seed of seeds) {
    rawZones.push(...extendWithRoleFlip(bars, atr, seed));
  }

  const cleaned = dedupeNearZones(rawZones).sort((a, b) => a.t0.localeCompare(b.t0));

  let sSeq = 1;
  let rSeq = 1;
  for (const z of cleaned) {
    if (z.kind === 'support') {
      z.label = `支撑${sSeq++}`;
    } else {
      z.label = `阻力${rSeq++}`;
    }
  }
  return cleaned;
}
