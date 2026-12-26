// 业务规则、门店、支付与订单状态机（与 server/app/config.py 保持一致）
// 金额统一使用整数「分」，禁止浮点数参与金额计算。
const RULES = {
  minOrderAmount: 3000, // 外卖配送起送金额：30 元
  deliveryFee: 600, // 外卖配送费：6 元
  freeDeliveryThreshold: 6800, // 商品小计满 68 元免配送费
  packingFeePerItem: 0, // 打包费：暂不收取
  payTimeoutMinutes: 15, // 待支付订单超时自动关闭：15 分钟
  maxQtyPerItem: 99 // 单个购物车条目最大数量
};

// 后端 API 接入配置：baseUrl 为空时全程走本地 Storage（演示/离线模式，行为不变）；
// 填入后端地址（如 'http://127.0.0.1:8000'，真机需已备案域名或在开发者工具关闭域名校验）后自动优先调 /api/**。
// mode: 'auto' 网络不可用时兜底本地实现（业务错误 detail 仍原样抛出）；'api' 严格模式不兜底。
const API_CONFIG = {
  baseUrl: 'http://127.0.0.1:8000',
  mode: 'auto',
  timeoutMs: 8000
};

const STORES = [
  {
    id: 'guomao',
    name: '鮨 · 松本',
    branch: '国贸店',
    fullName: '鮨 · 松本（国贸店）',
    slogan: '当日鲜鱼，按份现做',
    address: '北京市朝阳区建国门外大街 1 号国贸商城 B2 层',
    phone: '010-6505-2888',
    businessHours: '10:30 - 21:30',
    supportsDelivery: true,
    pickupEstimateMinutes: 20,
    deliveryEstimateMinutes: 40
  },
  {
    id: 'wangjing',
    name: '鮨 · 松本',
    branch: '望京店',
    fullName: '鮨 · 松本（望京店）',
    slogan: '堂食专门店，仅支持到店自取',
    address: '北京市朝阳区望京街道阜通东大街 6 号院 1 号楼底商',
    phone: '010-6505-2999',
    businessHours: '11:00 - 22:00',
    supportsDelivery: false,
    pickupEstimateMinutes: 25,
    deliveryEstimateMinutes: 50
  }
];

const STORE = STORES[0];

const PAY_CONFIG = {
  // mock：本地模拟支付（演示用）；wechat：真实微信支付（需后端统一下单 + 商户号）
  mode: 'mock',
  mockDelayMs: 300,
  // 是否在结算页展示「模拟支付失败」演示开关（生产默认隐藏，演示时设为 true）
  showSimulateFail: false
};

const PAY_CHANNELS = [
  { id: 'wechat', name: '微信支付' },
  { id: 'alipay', name: '支付宝' }
];

const TIME_SLOTS = {
  pickup: ['尽快取餐（约 20 分钟）', '12:00', '12:30', '13:00', '13:30', '18:00', '18:30', '19:00'],
  delivery: ['尽快送达（约 40 分钟）', '12:00-12:30', '12:30-13:00', '13:00-13:30', '18:00-18:30', '19:00-19:30']
};

// 解析营业时间文案（如 '10:30 - 21:30'）为当日分钟数区间；格式不合法返回 null
function parseBusinessHours(store) {
  const text = store && store.businessHours ? String(store.businessHours) : '';
  const m = text.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const openMin = Number(m[1]) * 60 + Number(m[2]);
  const closeMin = Number(m[3]) * 60 + Number(m[4]);
  if (!(closeMin > openMin)) return null;
  return { openMin: openMin, closeMin: closeMin };
}

function toDate(now) {
  if (now instanceof Date) return now;
  if (typeof now === 'number') return new Date(now);
  return new Date();
}

// 当前是否在营业时间内（[开门, 打烊)）；营业时间配置不合法时不拦截下单
function isOpenNow(store, now) {
  const hours = parseBusinessHours(store);
  if (!hours) return true;
  const d = toDate(now);
  const mins = d.getHours() * 60 + d.getMinutes();
  return mins >= hours.openMin && mins < hours.closeMin;
}

function fmtSlotTime(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return (h < 10 ? '0' + h : String(h)) + ':' + (m < 10 ? '0' + m : String(m));
}

// 按当前时刻与营业时间动态生成可约时段：首项为尽快项，其余为自「当前+制备时间」起、
// 每 30 分钟一个、截至打烊前 30 分钟的时段；已过或临近打烊时仅尽快项
function genTimeSlots(store, type, now) {
  const isPickup = type === 'pickup';
  const asap = isPickup ? '尽快取餐（约 20 分钟）' : '尽快送达（约 40 分钟）';
  const hours = parseBusinessHours(store);
  if (!hours) return [asap];
  const d = toDate(now);
  const lead = isPickup ? 30 : 60;
  let start = d.getHours() * 60 + d.getMinutes() + lead;
  start = Math.ceil(start / 30) * 30;
  if (start < hours.openMin) start = Math.ceil(hours.openMin / 30) * 30;
  const last = hours.closeMin - 30;
  const slots = [asap];
  for (let t = start; t <= last; t += 30) {
    slots.push(isPickup ? fmtSlotTime(t) : fmtSlotTime(t) + '-' + fmtSlotTime(t + 30));
  }
  return slots;
}

const ORDER_STATUS = {
  PENDING_PAY: 'PENDING_PAY',
  PENDING_ACCEPT: 'PENDING_ACCEPT',
  MAKING: 'MAKING',
  WAITING_PICKUP: 'WAITING_PICKUP',
  DELIVERING: 'DELIVERING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  CLOSED: 'CLOSED'
};

const STATUS_TEXT = {
  PENDING_PAY: '待付款',
  PENDING_ACCEPT: '待接单',
  MAKING: '制作中',
  WAITING_PICKUP: '待取餐',
  DELIVERING: '配送中',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
  CLOSED: '已取消',
  PAID: '制作中' // 兼容历史订单
};

const REFUND_STATUS_TEXT = {
  none: '',
  refunding: '退款处理中',
  refunded: '已原路退款'
};

const DELIVERY_TYPE = { DELIVERY: 'delivery', PICKUP: 'pickup' };

// 订单状态流转（对应文档「六、订单状态流转」）
const TRANSITIONS = {
  PENDING_PAY: ['PENDING_ACCEPT', 'CANCELLED', 'CLOSED'],
  PENDING_ACCEPT: ['MAKING', 'CANCELLED'],
  MAKING: ['WAITING_PICKUP', 'DELIVERING', 'CANCELLED'],
  WAITING_PICKUP: ['COMPLETED', 'CANCELLED'],
  DELIVERING: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  CLOSED: []
};

// 订单列表状态 Tab（全部、待付款、待取餐、配送中、已完成、已取消）
const ORDER_FILTERS = [
  { id: 'all', name: '全部' },
  { id: 'pending', name: '待付款' },
  { id: 'awaiting', name: '待取餐' },
  { id: 'delivering', name: '配送中' },
  { id: 'done', name: '已完成' },
  { id: 'closed', name: '已取消' }
];

const FILTER_STATUS = {
  all: null,
  pending: ['PENDING_PAY'],
  awaiting: ['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP', 'PAID'],
  delivering: ['DELIVERING'],
  done: ['COMPLETED'],
  closed: ['CANCELLED', 'CLOSED']
};

function statusText(order) {
  const o = order || {};
  if (o.status === 'PAID') return o.deliveryType === 'pickup' ? '待取餐' : '制作中';
  return STATUS_TEXT[o.status] || o.status || '';
}

module.exports = {
  RULES,
  API_CONFIG,
  STORES,
  STORE,
  PAY_CONFIG,
  PAY_CHANNELS,
  TIME_SLOTS,
  parseBusinessHours,
  isOpenNow,
  genTimeSlots,
  ORDER_STATUS,
  STATUS_TEXT,
  REFUND_STATUS_TEXT,
  DELIVERY_TYPE,
  TRANSITIONS,
  ORDER_FILTERS,
  FILTER_STATUS,
  statusText
};