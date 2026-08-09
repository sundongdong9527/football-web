import dayjs from 'dayjs';
import type { TradeOrder } from './mockData';

export interface OkxPaperOrderItem {
  id?: string | number;
  idStr?: string;
  instId?: string;
  side?: string;
  status?: string;
  type?: string;
  closeReason?: string | null;
  openTime?: string;
  closeTime?: string | null;
  openPrice?: number | string | null;
  pnl?: number | string | null;
}

export function normalizeSide(side?: string): TradeOrder['side'] {
  const v = (side ?? '').toUpperCase();
  if (v === 'LONG' || v === 'BUY') return 'buy';
  return 'sell';
}

export function resolveCloseReasonText(item: OkxPaperOrderItem): string {
  const status = (item.status ?? '').toUpperCase();
  if (status !== 'CLOSED') return status || '-';

  const raw = (item.closeReason ?? '').trim();
  if (!raw) return '已平仓';
  const reason = raw.toUpperCase();
  const reasonMap: Record<string, string> = {
    TP: '止盈',
    TAKE_PROFIT: '止盈',
    SL: '止损',
    STOP_LOSS: '止损',
    MANUAL: '手动平仓',
    SIGNAL: '信号平仓',
    TIMEOUT: '超时平仓',
    RISK: '风控平仓',
    LIQUIDATION: '强平',
  };
  if (reasonMap[reason]) return reasonMap[reason];
  // 兼容历史编码损坏的平仓原因
  if (raw.includes('止盈') || raw.includes('姝㈢泩')) return '止盈';
  if (raw.includes('止损') || raw.includes('姝㈡崯')) return '止损';
  if (raw.includes('强平') || raw.includes('寮哄钩')) return '强平';
  if ((raw.includes('满') && raw.includes('小时')) || raw.includes('鎸佷粨') || raw.includes('72')) {
    return '超时平仓';
  }
  return raw;
}

/** 选中自然日 → 平仓时间闭区间 [当天 00:00:00, 当天 23:59:59] */
export function buildCloseTimeBetween(dateStr: string): [string, string] {
  const d = dayjs(dateStr, 'YYYY-MM-DD', true);
  const day = d.isValid() ? d : dayjs();
  const start = day.startOf('day').format('YYYY-MM-DD HH:mm:ss');
  const end = day.endOf('day').format('YYYY-MM-DD HH:mm:ss');
  return [start, end];
}

export function toTradeOrder(item: OkxPaperOrderItem, index: number): TradeOrder {
  const id = String(item.idStr ?? item.id ?? index);
  const openTime = item.openTime ?? '';
  const closeTime = item.closeTime ?? '';
  const displayTime = closeTime || openTime;
  const timestamp = dayjs(displayTime).isValid() ? dayjs(displayTime).valueOf() : Date.now() + index;
  const parsedOpenPrice = Number(item.openPrice);
  const price = Number.isFinite(parsedOpenPrice) ? parsedOpenPrice : 0;
  const parsedPnl = Number(item.pnl);
  const pnl = Number.isFinite(parsedPnl) ? parsedPnl : null;

  const instId = (item.instId ?? '').trim();
  return {
    id,
    name: `${instId || '未知标的'} · ${item.type ?? '未知类型'}`,
    instId: instId || undefined,
    openTime: openTime || undefined,
    closeReasonText: resolveCloseReasonText(item),
    pnl,
    timeLabel: displayTime || dayjs(timestamp).format('YYYY-MM-DD HH:mm:ss'),
    timestamp,
    side: normalizeSide(item.side),
    status: (item.status ?? '').toUpperCase(),
    barIndex: 0,
    price,
  };
}

function paperOrderTimestamp(item: OkxPaperOrderItem): number {
  const displayTime = item.closeTime || item.openTime || '';
  return dayjs(displayTime).isValid() ? dayjs(displayTime).valueOf() : 0;
}

/** 历史曲线列表：保留 hist|instId 行 id，写入当日最近一笔平仓的展示字段 */
export function mergeLatestPaperOrderIntoHistoryRow(
  row: TradeOrder,
  item: OkxPaperOrderItem,
): TradeOrder {
  const openTime = item.openTime ?? '';
  const closeTime = item.closeTime ?? '';
  const displayTime = closeTime || openTime;
  const timestamp = dayjs(displayTime).isValid() ? dayjs(displayTime).valueOf() : row.timestamp;
  const parsedPnl = Number(item.pnl);
  const pnl = Number.isFinite(parsedPnl) ? parsedPnl : null;

  return {
    ...row,
    closeReasonText: resolveCloseReasonText(item),
    pnl,
    timeLabel: displayTime || row.timeLabel,
    timestamp,
    side: normalizeSide(item.side),
    status: (item.status ?? '').toUpperCase() || row.status,
    openTime: openTime || undefined,
    instId: row.historyInstId ?? row.instId,
  };
}

export function mergePaperOrdersIntoHistoryRows(
  rows: TradeOrder[],
  paperOrders: OkxPaperOrderItem[],
): TradeOrder[] {
  const latestByInst = new Map<string, OkxPaperOrderItem>();
  for (const item of paperOrders) {
    const inst = (item.instId ?? '').trim();
    if (!inst) continue;
    const prev = latestByInst.get(inst);
    if (!prev || paperOrderTimestamp(item) >= paperOrderTimestamp(prev)) {
      latestByInst.set(inst, item);
    }
  }
  return rows.map((row) => {
    const inst = (row.historyInstId ?? '').trim();
    const paper = inst ? latestByInst.get(inst) : undefined;
    return paper ? mergeLatestPaperOrderIntoHistoryRow(row, paper) : row;
  });
}
