// 业务规则集中配置。
// 说明：以下数值为开发阶段暂定的默认值，均已在 README「待确认项」中列出，待业务确认后仅需改此处。
// 金额统一使用整数「分」，禁止浮点数参与金额计算。
const RULES = {
  minOrderAmount: 3000, // 外卖配送起送金额：30 元
  deliveryFee: 600, // 外卖配送费：6 元
  freeDeliveryThreshold: 6800, // 商品小计满 68 元免配送费
  packingFeePerItem: 0, // 打包费：暂不收取
  payTimeoutMinutes: 15, // 待支付订单超时自动关闭：15 分钟
  maxQtyPerItem: 99 // 单个购物车条目最大数量
};

const STORE = {
  name: '元气寿司',
  slogan: '现点现做 · 准时送达',
  address: '朝阳区望京街道阜通东大街 6 号院 1 号楼底商',
  phone: '010-5550-0123',
  businessHours: '10:30 - 21:30'
};

const PAY_CONFIG = {
  // mock：本地模拟支付，用于开发与演示；wechat：真实微信支付（需后端统一下单 + 商户号）
  mode: 'mock',
  mockDelayMs: 300
};

module.exports = { RULES, STORE, PAY_CONFIG };