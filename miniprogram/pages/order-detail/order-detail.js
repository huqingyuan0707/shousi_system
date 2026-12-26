const orderService = require('../../services/order-service');
const cartService = require('../../services/cart-service');
const menuService = require('../../services/menu-service');
const { statusText, STORES, PAY_CHANNELS, REFUND_STATUS_TEXT } = require('../../config/rules');
const { formatMoney, formatTime } = require('../../utils/format');
const ui = require('../../utils/ui');

const STEP_NAMES = ['待付款', '已付款', '商家接单', '制作中', '待取餐/配送中', '已完成'];

function progressIndexOf(order) {
  const s = order.status;
  if (s === 'PENDING_PAY') return 0;
  if (s === 'PENDING_ACCEPT') return 2;
  if (s === 'MAKING' || s === 'PAID') return 3;
  if (s === 'WAITING_PICKUP' || s === 'DELIVERING') return 4;
  if (s === 'COMPLETED') return 5;
  return -1;
}

function statusDesc(order) {
  const s = order.status;
  const pickup = order.deliveryType === 'pickup';
  if (s === 'PENDING_PAY') return '请在 ' + formatTime(order.payDeadline) + ' 前完成支付，超时订单将自动关闭';
  if (s === 'PENDING_ACCEPT') return '已支付成功，等待商家接单';
  if (s === 'MAKING') return pickup ? '商家已接单，正在为您现做' : '商家已接单，正在为您现做，稍后安排骑手配送';
  if (s === 'WAITING_PICKUP') return '餐品已备好，请凭取餐码到店取餐';
  if (s === 'DELIVERING') return '骑手已取餐，正在配送中';
  if (s === 'COMPLETED') return '订单已完成，感谢您的惠顾';
  if (s === 'CANCELLED') {
    const by = order.cancelledBy === 'merchant' ? '商家拒单' : '用户取消';
    let t = by + (order.cancelReason ? '：' + order.cancelReason : '');
    if (order.refundStatus === 'refunded') t += '（已原路退款）';
    return t;
  }
  if (s === 'CLOSED') return '超过支付时限，订单已自动关闭';
  return '';
}

function formatStars(n) {
  return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
}

Page({
  data: {
    loading: true,
    loadError: '',
    orderNo: '',
    order: null,
    statusText: '',
    statusDesc: '',
    steps: [],
    cancelled: false,
    isPickup: false,
    showCodeCard: false,
    highlightCode: false,
    feeRows: [],
    timeRows: [],
    buttons: [],
    demoButtons: [],
    reviewView: null,
    afterSale: null,
    showDeliveryCard: false,
    highlightDelivery: false,
    deliverySteps: [],
    paying: false
  },

  onLoad(options) {
    const o = options || {};
    this._orderNo = o.orderNo || '';
    this._highlightCode = o.showCode === '1';
    this._highlightDelivery = o.track === '1';
    this.setData({ orderNo: this._orderNo });
  },

  onShow() {
    this.load();
  },

  onPullDownRefresh() {
    this.load();
    wx.stopPullDownRefresh();
  },

  load() {
    if (!this._orderNo) {
      this.setData({ loading: false, loadError: '缺少订单编号' });
      return;
    }
    try {
      const order = orderService.getOrder(this._orderNo);
      if (!order) {
        this.setData({ loading: false, loadError: '订单不存在或已失效' });
        return;
      }
      this.applyOrder(order);
      this.setData({ loading: false, loadError: '' });
    } catch (err) {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败，请重试' });
    }
  },

  applyOrder(order) {
    const s = order.status;
    const isPickup = order.deliveryType === 'pickup';
    const idx = progressIndexOf(order);
    const cancelled = s === 'CANCELLED' || s === 'CLOSED';
    const steps = STEP_NAMES.map((name, i) => ({
      name: i === 4 ? (isPickup ? '待取餐' : '配送中') : name,
      state: cancelled ? 'todo' : i < idx ? 'done' : i === idx ? 'active' : 'todo'
    }));

    const feeRows = [
      { label: '商品金额', value: '¥' + formatMoney(order.goodsAmount), emphasis: false },
      { label: '打包费', value: '¥' + formatMoney(order.packingFee), emphasis: false },
      { label: '配送费', value: order.deliveryType === 'pickup' ? '免配送费' : '¥' + formatMoney(order.deliveryFee), emphasis: false }
    ];
    if (order.couponDiscount > 0 || order.couponId) {
      feeRows.push({
        label: '优惠券' + (order.couponTitle ? '（' + order.couponTitle + '）' : ''),
        value: '-¥' + formatMoney(order.couponDiscount),
        emphasis: true
      });
    }

    const viewOrder = Object.assign({}, order, {
      totalAmountText: formatMoney(order.totalAmount),
      items: (order.items || []).map((it) =>
        Object.assign({}, it, {
          subtotal: it.subtotal != null ? it.subtotal : it.unitPrice * it.qty,
          subtotalText: formatMoney(it.subtotal != null ? it.subtotal : it.unitPrice * it.qty)
        })
      )
    });

    const timeRows = [
      { label: '订单编号', value: order.orderNo },
      { label: '下单时间', value: formatTime(order.createdAt) }
    ];
    if (order.paidAt) {
      timeRows.push({ label: '支付时间', value: formatTime(order.paidAt) });
      const ch = PAY_CHANNELS.find((c) => c.id === order.payChannel);
      timeRows.push({ label: '支付方式', value: ch ? ch.name : '在线支付' });
    }
    if (order.cancelledAt) timeRows.push({ label: '取消时间', value: formatTime(order.cancelledAt) });
    if (order.completedAt) timeRows.push({ label: '完成时间', value: formatTime(order.completedAt) });

    const showCodeCard = isPickup && !!order.pickupCode && ['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP'].indexOf(s) >= 0;

    // 配送跟踪时间线（外卖订单）
    const trackPoints = [
      { label: '已下单', at: order.createdAt },
      { label: '已支付', at: order.paidAt },
      { label: '商家已接单', at: order.acceptedAt },
      { label: '骑手配送中', at: order.deliveringAt },
      { label: '预计送达', at: order.estimatedAt, isEta: true },
      { label: '已确认收货', at: order.completedAt }
    ];
    const deliverySteps = trackPoints.map((p) => ({
      label: p.label,
      timeText: p.at ? formatTime(p.at) : p.isEta ? '' : '等待中',
      done: !!p.at && !p.isEta,
      eta: !!p.isEta
    }));
    const showDeliveryCard = !isPickup && !cancelled && !!order.paidAt;

    // 当前可执行操作：不同状态只展示当前可执行的操作
    const buttons = [];
    if (s === 'PENDING_PAY') {
      buttons.push({ id: 'pay', text: '去支付', primary: true });
      buttons.push({ id: 'cancel', text: '取消订单', primary: false });
    } else if (s === 'PENDING_ACCEPT') {
      buttons.push({ id: 'cancel', text: '取消订单', primary: false });
    }
    if (s === 'COMPLETED') {
      if (!order.reviewed) buttons.push({ id: 'review', text: '去评价', primary: true });
      buttons.push({ id: 'reorder', text: '再次下单', primary: order.reviewed });
      if (!order.afterSale) buttons.push({ id: 'aftersale', text: '申请售后', primary: false });
    }
    if (['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP', 'DELIVERING', 'PAID'].indexOf(s) >= 0 && !order.afterSale) {
      buttons.push({ id: 'aftersale', text: '申请售后', primary: false });
    }
    if (s === 'CANCELLED' || s === 'CLOSED') {
      buttons.push({ id: 'reorder', text: '再次下单', primary: true });
    }
    buttons.push({ id: 'contact', text: '联系商家', primary: false });

    // 演示按钮：模拟商家/骑手侧操作（真实业务由商家端触发）
    const demoButtons = [];
    if (s === 'PENDING_ACCEPT') {
      demoButtons.push({ id: 'accept', text: '模拟商家接单' });
      demoButtons.push({ id: 'reject', text: '模拟商家拒单' });
    } else if (s === 'MAKING' || s === 'PAID') {
      demoButtons.push({ id: isPickup ? 'ready' : 'rider', text: isPickup ? '模拟出餐完成' : '模拟骑手取餐' });
    } else if (s === 'WAITING_PICKUP') {
      demoButtons.push({ id: 'picked', text: '我已取餐' });
    } else if (s === 'DELIVERING') {
      demoButtons.push({ id: 'received', text: '确认收货' });
    }

    let reviewView = null;
    if (order.reviewed && order.review) {
      reviewView = {
        stars: formatStars(order.review.rating),
        rating: order.review.rating,
        taste: order.review.taste,
        packaging: order.review.packaging,
        service: order.review.service,
        content: order.review.content || '用户未填写文字评价',
        images: order.review.images || [],
        anonymous: order.review.anonymous,
        author: order.review.anonymous ? '匿名用户' : '我',
        timeText: formatTime(order.review.createdAt)
      };
    }

    let afterSale = null;
    if (order.afterSale) {
      afterSale = Object.assign({}, order.afterSale, {
        typeText: order.afterSale.type,
        appliedText: formatTime(order.afterSale.appliedAt),
        statusText: order.afterSale.status === 'pending' ? '商家审核中' : order.afterSale.status === 'approved' ? '已通过' : '已拒绝',
        canApply: false
      });
    }

    this._order = order;
    this.setData({
      order: viewOrder,
      statusText: statusText(order),
      statusDesc: statusDesc(order),
      steps: steps,
      cancelled: cancelled,
      isPickup: isPickup,
      showCodeCard: showCodeCard,
      highlightCode: this._highlightCode && showCodeCard,
      feeRows: feeRows,
      timeRows: timeRows,
      buttons: buttons,
      demoButtons: demoButtons,
      reviewView: reviewView,
      afterSale: afterSale,
      showDeliveryCard: showDeliveryCard,
      highlightDelivery: this._highlightDelivery && showDeliveryCard,
      deliverySteps: deliverySteps
    });
  },

  onRetry() {
    this.setData({ loading: true });
    this.load();
  },

  onAction(e) {
    const act = e.currentTarget.dataset.act;
    const order = this._order;
    if (!order) return;
    if (act === 'pay') this.doPay();
    else if (act === 'cancel') this.doCancel();
    else if (act === 'review') wx.navigateTo({ url: '/pages/review/review?orderNo=' + order.orderNo });
    else if (act === 'reorder') this.doReorder();
    else if (act === 'aftersale') {
      if (order.afterSale) {
        ui.toast(order.afterSale.status === 'pending' ? '售后审核中，请勿重复申请' : '该订单已申请过售后');
        return;
      }
      wx.navigateTo({ url: '/pages/aftersale/aftersale?orderNo=' + order.orderNo });
    } else if (act === 'contact') this.doContact();
  },

  doPay() {
    const order = this._order;
    if (!order || this.data.paying) return;
    this.setData({ paying: true });
    orderService
      .payOrder(order.orderNo, { channel: 'wechat' })
      .then(() => {
        this.setData({ paying: false });
        wx.navigateTo({ url: '/pages/pay-result/pay-result?orderNo=' + order.orderNo + '&status=success' });
      })
      .catch((err) => {
        this.setData({ paying: false });
        const msg = (err && err.message) || '支付失败，请重试';
        wx.navigateTo({ url: '/pages/pay-result/pay-result?orderNo=' + order.orderNo + '&status=fail&msg=' + encodeURIComponent(msg) });
      });
  },

  doCancel() {
    const order = this._order;
    ui.confirm('取消订单', '确定取消该订单吗？' + (order.paidAt ? '已支付金额将原路退回，优惠券一并退回。' : ''), '取消订单').then((ok) => {
      if (!ok) return;
      try {
        const next = orderService.cancelOrder(order.orderNo);
        ui.toast(next.refundStatus === 'refunded' ? '订单已取消，已原路退款' : '订单已取消');
      } catch (err) {
        ui.toast((err && err.message) || '取消失败');
      }
      this.load();
    });
  },

  doContact() {
    const order = this._order;
    const store = STORES.find((s) => s.id === (order && order.storeId)) || STORES[0];
    wx.makePhoneCall({
      phoneNumber: store.phone,
      fail: () => {
        wx.showModal({ title: '联系商家', content: store.fullName + ' 电话：' + store.phone, showCancel: false });
      }
    });
  },

  doReorder() {
    const order = this._order;
    if (!order) return;
    let added = 0;
    let skipped = 0;
    (order.items || []).forEach((it) => {
      const dish = menuService.getDish(it.dishId);
      if (!dish || dish.onSale === false || dish.soldOut) {
        skipped++;
        return;
      }
      const inCart = cartService.countDish(dish.id);
      const available = Math.min(it.qty, dish.stockRemaining - inCart);
      if (available <= 0) {
        skipped++;
        return;
      }
      try {
        cartService.addToCart(dish, it.selections || [], available);
        added++;
      } catch (err) {
        skipped++;
      }
    });
    if (added === 0) {
      ui.toast('订单中的商品暂不可售，请重新选择商品');
      return;
    }
    ui.toast(skipped > 0 ? '部分商品已售罄或下架，已加入其余商品' : '已重新加入购物车', 'success');
    wx.navigateTo({ url: '/pages/cart/cart' });
  },

  // ---------- 演示：模拟商家/骑手侧流转 ----------
  onDemo(e) {
    const act = e.currentTarget.dataset.act;
    const order = this._order;
    if (!order) return;
    try {
      if (act === 'accept') {
        orderService.transitionOrder(order.orderNo, 'MAKING');
        ui.toast('商家已接单');
      } else if (act === 'ready') {
        orderService.transitionOrder(order.orderNo, 'WAITING_PICKUP');
        ui.toast('餐品已备好，可凭取餐码取餐');
      } else if (act === 'rider') {
        orderService.transitionOrder(order.orderNo, 'DELIVERING');
        ui.toast('骑手已取餐，开始配送');
      } else if (act === 'picked') {
        orderService.transitionOrder(order.orderNo, 'COMPLETED');
        ui.toast('订单已完成，欢迎评价', 'success');
      } else if (act === 'received') {
        orderService.transitionOrder(order.orderNo, 'COMPLETED');
        ui.toast('已确认收货', 'success');
      } else if (act === 'reject') {
        ui.confirm('模拟商家拒单', '确认拒单？拒单后订单将取消并原路退款（原因：食材售罄，无法制作）', '确认拒单').then((ok) => {
          if (!ok) return;
          try {
            orderService.rejectOrder(order.orderNo, '食材售罄，无法制作');
            ui.toast('商家已拒单，已原路退款');
          } catch (err) {
            ui.toast((err && err.message) || '拒单失败');
          }
          this.load();
        });
        return;
      }
    } catch (err) {
      ui.toast((err && err.message) || '操作失败');
    }
    this.load();
  }
});