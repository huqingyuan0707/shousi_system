const { STORES } = require('../../config/rules');

const FAQS = [
  { q: '下单后多久可以取餐或送达？', a: '到店自取一般约 20 分钟（望京店约 25 分钟），外卖配送一般约 40 分钟，具体以结算页选择的时间为准。' },
  { q: '哪些门店支持外卖配送？', a: '国贸店支持外卖配送与到店自取；望京店仅支持到店自取。可在首页顶部或「门店切换」中切换门店。' },
  { q: '外卖起送价和配送费怎么算？', a: '外卖满 30 元起送，配送费 6 元；商品小计满 68 元免配送费。到店自取不设起送价，也不收配送费。' },
  { q: '如何取消订单或退款？', a: '待付款、待接单状态可在订单详情或订单列表点击「取消订单」，已支付金额将原路退回，优惠券一并退回；商家接单后如需取消请联系商家。商家拒单时会显示拒单原因并原路退款。' },
  { q: '优惠券为什么不可用？', a: '优惠券需满足使用门槛和适用范围。例如「满 68 减 6」仅限手握寿司商品使用，且手握寿司小计需满 68 元。优惠券页和结算页会说明不可用原因。' },
  { q: '餐品售罄或库存不足怎么办？', a: '售罄商品会置灰并标记「已售罄」，无法加入购物车；库存不足时会提示剩余份数，请减少数量或更换商品。' },
  { q: '如何申请售后？', a: '已支付且未取消的订单可在订单详情点击「申请售后」，填写原因后提交，商家审核期间请勿重复申请。' }
];

Page({
  data: {
    faqs: FAQS.map((f, i) => ({ index: i, q: f.q, a: f.a, open: i === 0 })),
    store: STORES[0]
  },

  onToggle(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const faqs = this.data.faqs.map((f) => (f.index === idx ? Object.assign({}, f, { open: !f.open }) : f));
    this.setData({ faqs: faqs });
  },

  onCall() {
    const store = this.data.store;
    wx.makePhoneCall({
      phoneNumber: store.phone,
      fail: () => {
        wx.showModal({ title: '联系商家', content: store.fullName + ' 电话：' + store.phone + '\n营业时间：' + store.businessHours, showCancel: false });
      }
    });
  },

  onOnlineService() {
    wx.showModal({ title: '在线客服', content: '演示环境暂未接入在线客服，请拨打门店电话 ' + this.data.store.phone + ' 咨询。', showCancel: false });
  },

  onFeedback() {
    wx.showModal({
      title: '意见反馈',
      content: '演示环境暂未接入反馈提交，可在订单完成后通过「评价」提交您的意见。',
      showCancel: false
    });
  }
});