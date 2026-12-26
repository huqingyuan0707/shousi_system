const orderService = require('../../services/order-service');
const cartService = require('../../services/cart-service');
const { ORDER_FILTERS, STORES } = require('../../config/rules');
const { formatMoney } = require('../../utils/format');
const ui = require('../../utils/ui');

// 按钮规则（对应文档 6. 订单列表页）
function buildButtons(order) {
  const s = order.status;
  const btns = [];
  const add = (id, text, primary) => btns.push({ id: id, text: text, primary: primary });
  if (s === 'PENDING_PAY') {
    add('pay', '去支付', true);
    add('cancel', '取消订单', false);
  } else if (s === 'PENDING_ACCEPT') {
    if (order.deliveryType === 'pickup') add('code', '查看取餐码', true);
    else add('detail', '查看订单', true);
    add('cancel', '取消订单', false);
  } else if (s === 'MAKING' || s === 'PAID') {
    if (order.deliveryType === 'pickup') add('code', '查看取餐码', true);
    else add('detail', '查看订单', true);
    add('cancel', '取消订单', false);
  } else if (s === 'WAITING_PICKUP') {
    add('code', '查看取餐码', true);
    add('cancel', '取消订单', false);
  } else if (s === 'DELIVERING') {
    add('track', '查看配送状态', true);
    add('contact', '联系商家', false);
  } else if (s === 'COMPLETED') {
    add('reorder', '再次下单', true);
    if (order.reviewed) add('detail', '查看评价', false);
    else add('review', '评价', false);
  } else {
    // CANCELLED / CLOSED
    add('reorder', '再次下单', true);
    add('detail', '查看详情', false);
  }
  return btns;
}

function decorate(order) {
  const items = order.items || [];
  const first = items[0] || {};
  let statusClass = '';
  if (order.status === 'COMPLETED') statusClass = 'done';
  else if (order.status === 'CANCELLED' || order.status === 'CLOSED') statusClass = 'cancel';
  const thumbItems = items.slice(0, 3).map((it) => ({ key: it.key || it.dishId, image: it.image, icon: it.icon || '🍣', qty: it.qty }));
  return {
    orderNo: order.orderNo,
    status: order.status,
    statusText: order.statusText,
    statusClass: statusClass,
    deliveryTypeText: order.deliveryType === 'pickup' ? '到店自取' : '外卖配送',
    storeName: order.storeName || '',
    thumbs: thumbItems,
    moreCount: Math.max(0, items.length - 3),
    firstName: first.name || '',
    firstSpec: first.specText || '',
    totalCount: order.count || 0,
    totalText: formatMoney(order.totalAmount),
    refundText: order.refundStatus === 'refunded' ? '已原路退款' : order.refundStatus === 'refunding' ? '退款处理中' : '',
    afterSaleText: order.afterSale ? order.afterSale.progressText || '售后处理中' : '',
    buttons: buildButtons(order)
  };
}

const PAGE_SIZE = 10;

Page({
  data: {
    filters: ORDER_FILTERS,
    activeFilter: 'all',
    orders: [],
    loading: true,
    loadError: '',
    payingNo: '',
    page: 1,
    total: 0,
    hasMore: false,
    loadingMore: false
  },

  onShow() {
    if (!ui.requireLogin('/pages/orders/orders')) return;
    const app = getApp();
    const pending = app && app.globalData ? app.globalData.pendingOrderFilter : null;
    if (pending && pending !== this.data.activeFilter) {
      app.globalData.pendingOrderFilter = null;
      this.setData({ activeFilter: pending }, () => this.refresh());
      return;
    }
    if (app && app.globalData) app.globalData.pendingOrderFilter = null;
    this.refresh();
  },

  onPullDownRefresh() {
    this.refresh();
    wx.stopPullDownRefresh();
  },

  onTabTap(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || id === this.data.activeFilter) return;
    this.setData({ activeFilter: id }, () => this.refresh());
  },

  // 加载第一页：后端启用时先拉全量筛选结果合并进本地缓存，再客户端分页切片
  async refresh() {
    try {
      await orderService.listOrdersRemote(undefined, this.data.activeFilter);
      const res = orderService.listOrdersPage(undefined, this.data.activeFilter, 1, PAGE_SIZE);
      this.setData({
        orders: res.list.map(decorate),
        loading: false,
        loadError: '',
        page: 1,
        total: res.total,
        hasMore: res.hasMore,
        loadingMore: false
      });
    } catch (err) {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败，请重试' });
    }
  },

  // 触底加载下一页
  onReachBottom() {
    if (!this.data.hasMore || this.data.loadingMore || this.data.loading) return;
    this.setData({ loadingMore: true });
    orderService
      .listOrdersRemote(undefined, this.data.activeFilter)
      .then(() => {
        const next = this.data.page + 1;
        const res = orderService.listOrdersPage(undefined, this.data.activeFilter, next, PAGE_SIZE);
        this.setData({
          orders: this.data.orders.concat(res.list.map(decorate)),
          page: next,
          hasMore: res.hasMore,
          loadingMore: false
        });
      })
      .catch(() => {
        this.setData({ loadingMore: false });
      });
  },

  onRetry() {
    this.setData({ loading: true });
    this.refresh();
  },

  onOrderTap(e) {
    const no = e.currentTarget.dataset.no;
    wx.navigateTo({ url: '/pages/order-detail/order-detail?orderNo=' + no });
  },

  onAction(e) {
    const { no, act } = e.currentTarget.dataset;
    const order = orderService.getOrder(no);
    if (!order) {
      ui.toast('订单不存在');
      this.refresh();
      return;
    }
    if (act === 'pay') this.doPay(order);
    else if (act === 'cancel') this.doCancel(order);
    else if (act === 'track') {
      wx.navigateTo({ url: '/pages/track/track?orderNo=' + no });
    } else if (act === 'code' || act === 'detail') {
      const extra = act === 'code' ? '&showCode=1' : '';
      wx.navigateTo({ url: '/pages/order-detail/order-detail?orderNo=' + no + extra });
    } else if (act === 'contact') this.doContact(order);
    else if (act === 'reorder') this.doReorder(order);
    else if (act === 'review') wx.navigateTo({ url: '/pages/review/review?orderNo=' + no });
  },

  doPay(order) {
    if (this.data.payingNo) return;
    this.setData({ payingNo: order.orderNo });
    orderService
      .payOrder(order.orderNo, { channel: 'wechat' })
      .then(() => {
        this.setData({ payingNo: '' });
        wx.navigateTo({ url: '/pages/pay-result/pay-result?orderNo=' + order.orderNo + '&status=success' });
      })
      .catch((err) => {
        this.setData({ payingNo: '' });
        const msg = (err && err.message) || '支付失败，请重试';
        wx.navigateTo({
          url: '/pages/pay-result/pay-result?orderNo=' + order.orderNo + '&status=fail&msg=' + encodeURIComponent(msg)
        });
      });
  },

  doCancel(order) {
    ui.confirm('取消订单', '确定取消该订单吗？' + (order.paidAt ? '已支付金额将原路退回，优惠券一并退回。' : ''), '取消订单').then(async (ok) => {
      if (!ok) return;
      try {
        const next = await orderService.cancelOrderRemote(order.orderNo);
        ui.toast(next.refundStatus === 'refunded' ? '订单已取消，已原路退款' : '订单已取消');
      } catch (err) {
        ui.toast((err && err.message) || '取消失败');
      }
      this.refresh();
    });
  },

  doContact(order) {
    const no = order && order.orderNo ? '?orderNo=' + order.orderNo : '';
    wx.navigateTo({ url: '/pages/contact/contact' + no });
  },

  // 再次下单：把订单中仍可售的商品重新加入购物车
  doReorder(order) {
    const result = cartService.reorderFromOrder(order);
    if (result.added === 0) {
      ui.toast('订单中的商品暂不可售，请重新选择商品');
      return;
    }
    ui.toast(result.skipped > 0 ? '部分商品已售罄或下架，已加入其余商品' : '已重新加入购物车', 'success');
    wx.navigateTo({ url: '/pages/cart/cart' });
  },

  onGoMenu() {
    wx.switchTab({ url: '/pages/menu/menu' });
  }
});