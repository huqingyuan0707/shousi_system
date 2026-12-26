// 帮助与客服页：常见问题 + 联系商家
import { state, currentStore } from '../store.js';
import { appEl, esc, navbar } from '../ui.js';
import { contactMerchant } from './shared.js';

const FAQ = [
  { q: '如何切换外送到店自取？', a: '在首页顶部选择「到店自取」或「外卖配送」，也可在确认订单页切换。门店名称下方可见当前支持的服务。' },
  { q: '外卖配送费怎么算？', a: '外卖订单商品满起送金额后起送；商品金额未达免配送门槛时收取固定配送费，达到免配送门槛免配送费。到店自取免配送费。' },
  { q: '优惠券为什么不能用？', a: '优惠券需满足使用门槛、有效期与适用范围。购物车与结算页会显示不可用原因（如未满门槛、仅限某类商品、已过期）。' },
  { q: '订单可以取消吗？', a: '待付款、待接单订单可以取消；商家接单制作后无法自行取消，可联系商家协商。已支付订单取消后原路退款，优惠券与库存自动退回。' },
  { q: '下单后多久可以取餐/送达？', a: '预计时间会显示在订单详情中。到店自取请在餐品备好后凭取餐码到店取餐；外卖可在订单详情查看配送进度。' },
  { q: '对餐品不满意怎么办？', a: '已完成订单可在订单详情申请售后，或直接联系商家门店电话处理。' },
];

export function render() {
  const store = currentStore();
  const faqHtml = FAQ.map(function (f) {
    return '<div class="faq-item"><div class="faq-q">' + esc(f.q) + '</div><div class="faq-a">' + esc(f.a) + '</div></div>';
  }).join('');
  appEl.innerHTML =
    navbar('帮助与客服', '#/profile') +
    '<main class="page help-page">' +
    '<div class="sheet-card contact-card">' +
    '<div class="contact-store">' + esc(store.fullName || store.name) + '</div>' +
    '<div class="contact-line">门店电话：' + esc(store.phone) + '</div>' +
    '<div class="contact-line">营业时间：' + esc(store.businessHours) + '</div>' +
    '<button class="btn primary block" data-action="help-contact">联系商家</button>' +
    '</div>' +
    '<div class="sheet-card"><div class="card-title">常见问题</div>' + faqHtml + '</div>' +
    '</main>';
}

export const actions = {
  'help-contact': function () {
    contactMerchant(null);
  },
};