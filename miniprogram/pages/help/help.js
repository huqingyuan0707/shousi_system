const storeService = require('../../services/store-service');
const ui = require('../../utils/ui');

const FAQS = [
  {
    q: '外卖配送和到店自取有什么区别？',
    a: '外卖配送需选择收货地址，商品小计满 30 元起送、满 68 元免配送费（配送费 6 元）；到店自取无需地址，在确认订单页选择取餐门店与取餐时间，凭取餐码到店取餐。'
  },
  {
    q: '订单支付后多久可以取餐 / 送达？',
    a: '支付成功后订单进入待接单状态，商家接单制作中，完成后自取订单生成取餐码、外卖订单进入配送中。预计时间见订单详情页（自取约 20 分钟、外卖约 40 分钟，以门店为准）。'
  },
  {
    q: '优惠券怎么用？为什么显示不可用？',
    a: '在购物车或确认订单页选择优惠券即可抵扣。优惠券有使用门槛、适用分类与有效期限制，不满足门槛时按钮不可选并会显示具体原因。'
  },
  {
    q: '商品售罄或库存不足怎么办？',
    a: '售罄商品加购按钮会置灰并显示「已售罄」；购物车中库存不足的商品会单独标记，无法参与结算，请减少数量、删除或更换其他商品后重新结算。'
  },
  {
    q: '支付失败了怎么办？',
    a: '支付失败页会显示失败原因，可点击「重新支付」继续支付（订单在 15 分钟内有效），也可返回订单页稍后支付；超时未支付订单会自动关闭，优惠券与库存退回。'
  },
  {
    q: '如何取消订单 / 申请售后？',
    a: '待付款或待接单订单可在订单页取消（已支付金额原路退回）。订单完成后如对餐品不满意，可在订单详情页点击「申请售后」，商家审核期间请勿重复申请。'
  },
  {
    q: '当前门店不支持配送怎么办？',
    a: '部分门店（如望京店）为堂食专门店、仅支持到店自取。在首页顶部可切换为「到店自取」，或点击门店名称切换到支持配送的门店。'
  }
];

Page({
  data: {
    faqs: FAQS,
    openIndex: -1,
    store: null
  },

  onShow() {
    this.setData({ store: storeService.getCurrentStore() });
  },

  onFaqTap(e) {
    const idx = Number(e.currentTarget.dataset.index);
    this.setData({ openIndex: this.data.openIndex === idx ? -1 : idx });
  },

  onContact() {
    const store = this.data.store || storeService.getCurrentStore();
    wx.makePhoneCall({
      phoneNumber: store.phone,
      fail: () => {
        wx.showModal({
          title: '联系商家',
          content: store.fullName + '\n电话：' + store.phone + '\n地址：' + store.address + '\n营业时间：' + store.businessHours,
          showCancel: false
        });
      }
    });
  },

  onSwitchStore() {
    wx.navigateTo({ url: '/pages/stores/stores' });
  },

  onGoOrders() {
    wx.switchTab({ url: '/pages/orders/orders' });
  }
});
