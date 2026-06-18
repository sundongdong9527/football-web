/**
 * 拉升统计买入点（start_dtime）特征提取 — 按合约批量拉 K 线
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const mysql = require('C:/Users/jack/AppData/Roaming/npm/node_modules/mcp-mysql/node_modules/mysql2/promise');

const SIGNAL_BARS_MIN = 201;
const EMA_FAST = 20, EMA_SLOW = 60, EMA_SLOPE_LB = 3;
const MACD_FAST = 12, MACD_SLOW = 26, MACD_SIG = 9;
const KDJ_N = 9, KDJ_K_MIN = 20, KDJ_K_MAX = 85;
const VOL_MA = 20, VOL_RATIO_MIN = 1.10;
const BAR_MS = 15 * 60 * 1000;
const LOOKBACK_MS = (SIGNAL_BARS_MIN + 5) * BAR_MS;

function ema(arr, period) {
  const out = new Array(arr.length).fill(NaN);
  if (arr.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += arr[i];
  out[period - 1] = sum / period;
  for (let i = period; i < arr.length; i++) out[i] = arr[i] * k + out[i - 1] * (1 - k);
  return out;
}

function computeMacd(closes) {
  const n = closes.length;
  const dif = new Array(n).fill(NaN);
  const dea = new Array(n).fill(NaN);
  const hist = new Array(n).fill(NaN);
  const ef = ema(closes, MACD_FAST);
  const es = ema(closes, MACD_SLOW);
  for (let i = 0; i < n; i++) if (Number.isFinite(ef[i]) && Number.isFinite(es[i])) dif[i] = ef[i] - es[i];
  const deaE = ema(dif.map((x) => (Number.isFinite(x) ? x : 0)), MACD_SIG);
  for (let i = MACD_SLOW + MACD_SIG - 2; i < n; i++) {
    if (Number.isFinite(dif[i]) && Number.isFinite(deaE[i])) {
      dea[i] = deaE[i];
      hist[i] = dif[i] - dea[i];
    }
  }
  return { dif, dea, hist };
}

function computeKdj(highs, lows, closes) {
  const n = closes.length;
  const k = new Array(n).fill(NaN);
  const d = new Array(n).fill(NaN);
  let prevK = 50, prevD = 50;
  for (let i = KDJ_N - 1; i < n; i++) {
    let hh = -Infinity, ll = Infinity;
    for (let t = i - KDJ_N + 1; t <= i; t++) { hh = Math.max(hh, highs[t]); ll = Math.min(ll, lows[t]); }
    const rsv = hh === ll ? 50 : ((closes[i] - ll) / (hh - ll)) * 100;
    const kv = (2 / 3) * prevK + (1 / 3) * rsv;
    const dv = (2 / 3) * prevD + (1 / 3) * kv;
    k[i] = kv; d[i] = dv;
    prevK = kv; prevD = dv;
  }
  return { k, d };
}

function volRatio(vols, idx) {
  if (idx < VOL_MA - 1) return NaN;
  let sum = 0;
  for (let i = idx - VOL_MA + 1; i <= idx; i++) sum += vols[i];
  const ma = sum / VOL_MA;
  return ma > 0 ? vols[idx] / ma : NaN;
}

function pct(n, total) { return total > 0 ? ((n / total) * 100).toFixed(1) + '%' : '0%'; }
function median(arr) {
  const a = arr.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function avg(arr) {
  const a = arr.filter(Number.isFinite);
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
}

function analyzeAtIndex(bars, idx) {
  if (idx < SIGNAL_BARS_MIN - 1) return null;
  const window = bars.slice(idx - SIGNAL_BARS_MIN + 1, idx + 1);
  const n = window.length;
  const closes = window.map((b) => b.c);
  const highs = window.map((b) => b.h);
  const lows = window.map((b) => b.l);
  const opens = window.map((b) => b.o);
  const vols = window.map((b) => b.vol);
  const li = n - 1;
  const c = closes[li], o = opens[li], h = highs[li], l = lows[li];

  const emaFast = ema(closes, EMA_FAST);
  const emaSlow = ema(closes, EMA_SLOW);
  const { dif, dea, hist } = computeMacd(closes);
  const { k: kLine, d: dLine } = computeKdj(highs, lows, closes);
  const vr = volRatio(vols, li);

  const maResonance = c > emaFast[li] && emaFast[li] > emaSlow[li] && emaFast[li] > emaFast[li - EMA_SLOPE_LB];
  const macdDifAboveDea = dif[li] > dea[li];
  const macdResonance = macdDifAboveDea && hist[li] >= 0 && hist[li] >= hist[li - 1];
  const kdjResonance = kLine[li] > dLine[li] && kLine[li] >= kLine[li - 1] && kLine[li] >= KDJ_K_MIN && kLine[li] <= KDJ_K_MAX;
  const volResonance = Number.isFinite(vr) && vr >= VOL_RATIO_MIN;
  const fourWay = maResonance && macdResonance && kdjResonance && volResonance;

  const range = h - l;
  const body = Math.abs(c - o);
  const lowerWick = Math.min(o, c) - l;
  const ret20 = li >= 20 ? (c - closes[li - 20]) / closes[li - 20] : NaN;
  let min48 = Infinity;
  for (let i = Math.max(0, li - 47); i <= li; i++) min48 = Math.min(min48, lows[i]);
  const bounceFromLow48 = min48 > 0 ? (c - min48) / min48 : NaN;

  return {
    checkPrice: c, maResonance, macdResonance, kdjResonance, volResonance, fourWay, macdDifAboveDea,
    emaFast: emaFast[li], emaSlow: emaSlow[li],
    emaSpreadPct: emaSlow[li] > 0 ? (emaFast[li] - emaSlow[li]) / emaSlow[li] : NaN,
    priceVsEma20Pct: emaFast[li] > 0 ? (c - emaFast[li]) / emaFast[li] : NaN,
    macdHist: hist[li], macdDif: dif[li],
    kdjK: kLine[li], kdjD: dLine[li], volRatio: vr,
    yang: c > o, bodyPct: range > 0 ? body / range : NaN, lowerWickPct: range > 0 ? lowerWick / range : NaN,
    ret20, bounceFromLow48, closeVsEma20: c > emaFast[li],
    macdGoldenCrossRecent: (() => {
      for (let i = Math.max(1, li - 8); i <= li; i++)
        if (dif[i - 1] <= dea[i - 1] && dif[i] > dea[i]) return true;
      return false;
    })(),
    kdjLowGoldenCross: kLine[li] < 50 && kLine[li] > dLine[li],
  };
}

async function main() {
  const conn = await mysql.createConnection({
    host: '172.245.156.199', port: 13306, user: 'root', password: 'Shit542397123+', database: 'myball',
  });

  const [hits] = await conn.query(`
    SELECT h.inst_id, h.start_dtime, h.rise_pct, h.max_drawdown_pct, h.bar_count
    FROM okx_smooth_rally_hit h
    JOIN okx_smooth_rally_batch b ON b.id = h.batch_id
    WHERE h.start_dtime >= '2026-01-01' AND b.status = 'DONE'
    ORDER BY h.inst_id, h.start_dtime
  `);
  console.log('总买入点(起点)数:', hits.length);

  const byInst = new Map();
  for (const h of hits) {
    if (!byInst.has(h.inst_id)) byInst.set(h.inst_id, []);
    byInst.get(h.inst_id).push(h);
  }
  console.log('涉及合约数:', byInst.size);

  const features = [];
  let noBars = 0;
  let done = 0;

  for (const [instId, instHits] of byInst) {
    const minT = Math.min(...instHits.map((h) => new Date(h.start_dtime).getTime()));
    const loadFrom = new Date(minT - LOOKBACK_MS);
    const [rows] = await conn.query(
      `SELECT UNIX_TIMESTAMP(dtime)*1000 AS ts, o, h, l, c, vol
       FROM okx_history WHERE inst_id=? AND type='15m' AND confirm='1' AND dtime>=?
       ORDER BY dtime`,
      [instId, loadFrom]
    );
    const bars = rows.map((r) => ({ ts: +r.ts, o: +r.o, h: +r.h, l: +r.l, c: +r.c, vol: +r.vol }));
    const tsIndex = new Map(bars.map((b, i) => [b.ts, i]));

    for (const hit of instHits) {
      const ts = new Date(hit.start_dtime).getTime();
      const idx = tsIndex.get(ts);
      if (idx == null || idx < SIGNAL_BARS_MIN - 1) { noBars++; continue; }
      const f = analyzeAtIndex(bars, idx);
      if (!f) { noBars++; continue; }
      features.push({ instId, risePct: +hit.rise_pct, barCount: hit.bar_count, maxDd: +hit.max_drawdown_pct, ...f });
    }
    done++;
    if (done % 50 === 0) console.log(`  已处理合约 ${done}/${byInst.size}, 样本 ${features.length}`);
  }

  const n = features.length;
  console.log('有效特征样本:', n, '跳过:', noBars);
  const count = (pred) => features.filter(pred).length;

  console.log('\n=== 四指标共振命中率（当前策略规则）===');
  for (const k of ['maResonance','macdResonance','kdjResonance','volResonance','fourWay','closeVsEma20','macdGoldenCrossRecent','kdjLowGoldenCross','yang']) {
    const v = count((f) => f[k]);
    console.log(`  ${k}: ${v}/${n} (${pct(v,n)})`);
  }

  console.log('\n=== 数值特征 中位数 / 均值 ===');
  for (const key of ['kdjK','kdjD','macdHist','macdDif','volRatio','emaSpreadPct','priceVsEma20Pct','ret20','bounceFromLow48','bodyPct','lowerWickPct','risePct','barCount','maxDd']) {
    console.log(`  ${key}: med=${median(features.map(f=>f[key])).toFixed(4)} avg=${avg(features.map(f=>f[key])).toFixed(4)}`);
  }

  const bins = (arr, edges, labels) => {
    const c = Object.fromEntries(labels.map((l) => [l, 0]));
    for (const v of arr) {
      if (!Number.isFinite(v)) continue;
      for (let i = 0; i < labels.length; i++) {
        if (v < edges[i + 1]) { c[labels[i]]++; break; }
      }
    }
    return c;
  };

  console.log('\n=== KDJ-K 分布 ===');
  for (const [k,v] of Object.entries(bins(features.map(f=>f.kdjK), [-Infinity,20,50,70,85,Infinity], ['<20','20-50','50-70','70-85','>85'])))
    console.log(`  ${k}: ${v} (${pct(v,n)})`);

  console.log('\n=== 量比分布 ===');
  for (const [k,v] of Object.entries(bins(features.map(f=>f.volRatio), [-Infinity,0.8,1.0,1.1,1.5,2.0,Infinity], ['<0.8','0.8-1.0','1.0-1.1','1.1-1.5','1.5-2.0','>2.0'])))
    console.log(`  ${k}: ${v} (${pct(v,n)})`);

  console.log('\n=== 买入前20根(5h)涨跌 ===');
  for (const [k,v] of Object.entries(bins(features.map(f=>f.ret20), [-Infinity,-0.1,-0.05,0,0.05,Infinity], ['跌>10%','跌5-10%','跌0-5%','涨0-5%','涨>5%'])))
    console.log(`  ${k}: ${v} (${pct(v,n)})`);

  const four = features.filter(f=>f.fourWay), non = features.filter(f=>!f.fourWay);
  console.log('\n=== 四共振 vs 非四共振 拉升段表现 ===');
  console.log(`  全共振 n=${four.length} 中位涨幅=${median(four.map(f=>f.risePct)).toFixed(4)} 中位bar=${median(four.map(f=>f.barCount))}`);
  console.log(`  未全共振 n=${non.length} 中位涨幅=${median(non.map(f=>f.risePct)).toFixed(4)} 中位bar=${median(non.map(f=>f.barCount))}`);

  await conn.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
