import dayjs from 'dayjs';

export interface KlineBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export type TradeSide = 'buy' | 'sell';

export interface TradeOrder {
  id: string;
  name: string;
  closeReasonText?: string;
  pnl?: number | null;
  timeLabel: string;
  timestamp: number;
  side: TradeSide;
  status?: string;
  barIndex: number;
  price: number;
  /** 合约 id（历史曲线 / 交易记录分析接口用） */
  instId?: string;
  /** 历史曲线页：列表来自「所选日有 K 线数据」接口，详情请求用 instId */
  historyInstId?: string;
  /** 交易记录：开仓时刻，用于策略仿真分析默认断面 */
  openTime?: string;
  /** 历史曲线页（旧）：所选日是否模拟成交；当前列表已不按此字段展示 */
  historyTradedOnSelectedDate?: boolean;
  /** 历史曲线页：所选自然日是否有模拟平仓成交（/okx/okxHistoryInstIdsTradedOnDate），用于左侧列表标注 */
  historyHasPaperTradeOnDate?: boolean;
  /** 历史曲线目录：该合约数据开始时间 */
  historyDataStartTime?: string;
}

/** 生成演示用 K 线与订单（多空点位落在不同交易日上，便于折线串联） */
export function buildDemoDataset(): { bars: KlineBar[]; orders: TradeOrder[] } {
  const bars: KlineBar[] = [];
  let prevClose = 58.2 + Math.random() * 4;
  const dayCount = 78;

  for (let i = 0; i < dayCount; i++) {
    const d = dayjs().subtract(dayCount - 1 - i, 'day');
    const open = +(prevClose + (Math.random() - 0.5) * 1.8).toFixed(2);
    const close = +(open + (Math.random() - 0.48) * 2.6).toFixed(2);
    const high = +(Math.max(open, close) + Math.random() * 1.4).toFixed(2);
    const low = +(Math.min(open, close) - Math.random() * 1.4).toFixed(2);
    bars.push({ date: d.format('YYYY-MM-DD'), open, high, low, close });
    prevClose = close;
  }

  const barIndices = [7, 14, 21, 29, 38, 46, 55, 63, 71];
  const sides: TradeSide[] = ['buy', 'sell', 'buy', 'sell', 'buy', 'sell', 'buy', 'sell', 'buy'];

  const orders: TradeOrder[] = barIndices.map((barIndex, i) => {
    const bar = bars[barIndex];
    const h = 9 + (i % 4) * 2;
    const m = (i * 7) % 60;
    const timeLabel = `${bar.date} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const ts = dayjs(`${bar.date} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`).valueOf();
    return {
      id: `TR-${bar.date}-${i}`,
      name:
        sides[i] === 'buy'
          ? `做多 · BTC/USDT 永续 #${i + 1}`
          : `做空 · ETH/USDT 永续 #${i + 1}`,
      timeLabel,
      timestamp: ts,
      side: sides[i],
      barIndex,
      price: bar.close,
    };
  });

  return { bars, orders };
}
