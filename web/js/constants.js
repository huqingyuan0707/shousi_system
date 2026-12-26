// 订单状态、筛选与展示文案（与后端 config.py 保持一致）
export const ORDER_STATUS = {
  PENDING_PAY: 'PENDING_PAY',
  PENDING_ACCEPT: 'PENDING_ACCEPT',
  MAKING: 'MAKING',
  WAITING_PICKUP: 'WAITING_PICKUP',
  DELIVERING: 'DELIVERING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  CLOSED: 'CLOSED',
};

export const STATUS_TEXT = {
  PENDING_PAY: '待付款',
  PENDING_ACCEPT: '待接单',
  MAKING: '制作中',
  WAITING_PICKUP: '待取餐',
  DELIVERING: '配送中',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
  CLOSED: '超时关闭',
};

export const REFUND_TEXT = {
  none: '',
  refunding: '退款处理中',
  refunded: '已原路退款',
};

// 订单列表状态 Tab（对应文档：全部、待付款、待取餐、配送中、已完成、已取消）
export const ORDER_FILTERS = [
  { id: 'all', name: '全部' },
  { id: 'pending', name: '待付款' },
  { id: 'awaiting', name: '待取餐' },
  { id: 'delivering', name: '配送中' },
  { id: 'done', name: '已完成' },
  { id: 'closed', name: '已取消' },
];

// 订单进度节点（文档：待付款 → 已付款 → 商家接单 → 制作中 → 待取餐/配送中 → 已完成）
export const PROGRESS_STEPS = ['待付款', '已付款', '商家接单', '制作中', '取餐/配送', '已完成'];

export function progressIndex(order) {
  const s = order.status;
  if (s === 'PENDING_PAY') return 0;
  if (s === 'PENDING_ACCEPT') return 2; // 已付款完成，等待商家接单
  if (s === 'MAKING') return 3;
  if (s === 'WAITING_PICKUP' || s === 'DELIVERING' || s === 'PAID') return 4;
  if (s === 'COMPLETED') return 5;
  return -1;
}