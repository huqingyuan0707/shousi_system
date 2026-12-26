const orderService = require('../../services/order-service');
const { ORDER_STATUS, STATUS_TEXT } = orderService;
const { formatMoney, formatTime, formatCountdown } = require('../../utils/format');

Page({
  data: {
    orderNo: '',
    order: null,
    notFound: false,
    items: [],
    amounts: {
      goodsText: '0.00',
      packingText: '0.00',
      deliveryFeeText: '¥0.00',
      totalText: '0.00'
    },
    statusText: '',
    statusHint: '',
    countdownText: '',
    createdText: '',
    paidText: '',
    completedText: '',
    cancelledText: '',
    closedText: '',
    payBtnText: '',
    canPay: false,
    canCancel: false,
    canMockDeliver: false,
    canMockComplete: false,
    showFoot: false,
    paying: false
  },

  onLoad(options) {
    this.setData({ orderNo: (options && options.orderNo) || '' });
  },

  onShow() {
    this.refresh();
  },

  onHide() {
    this.stopCountdown();
  },

  onUnload() {
    this.stopCountdown();
  },

  refresh() {
    const order = orderService.getOrder(this.data.orderNo);
    if (!order) {
      this.stopCountdown();
      this.setData({ order: null, notFound: true, showFoot: false });
      return;
    }

    const items = order.items.map(function (it) {
      return Object.assign({}, it, {
        unitPriceText: formatMoney(it.unitPrice),
        subtotalText: formatMoney(it.subtotal)
      });
    });

    const status = order.status;
    const isPending = status === ORDER_STATUS.PENDING_PAY;
    const isPaid = status === ORDER_STATUS.PAID;
    const isDelivering = status === ORDER_STATUS.DELIVERING;
    const isPickup = order.deliveryType === 'pickup';

    const isDelivery = !isPickup;
    const deliveryFeeText = isDelivery
      ? order.deliveryFee === 0
        ? '免配送费'
        : '¥' + formatMoney(order.deliveryFee)
      : '¥0.00';

    let statusHint = '';
    if (isPending) statusHint = '下单后请在 ' + formatCountdown(order.payDeadline - Date.now()) + ' 内完成支付，超时订单将自动关闭';
    else if (isPaid) statusHint = '已收到付款，餐品制作中';
    else if (isDelivering) statusHint = '骑手配送中，请留意来电';
    else if (status === ORDER_STATUS.COMPLETED) statusHint = '订单已完成，欢迎再次光临';
    else if (status === ORDER_STATUS.CANCELLED) statusHint = '订单已取消';
    else if (status === ORDER_STATUS.CLOSED) statusHint = '超过支付时限，订单已自动关闭';

    const canPay = isPending;
    const canCancel = isPending;
    const canMockDeliver = isPaid && isDelivery;
    const canMockComplete = (isPaid && isPickup) || isDelivering;
    const isFinal =
      status === ORDER_STATUS.COMPLETED || status === ORDER_STATUS.CANCELLED || status === ORDER_STATUS.CLOSED;

    this.setData({
      order: order,
      notFound: false,
      items: items,
      amounts: {
        goodsText: formatMoney(order.goodsAmount),
        packingText: formatMoney(order.packingFee),
        deliveryFeeText: deliveryFeeText,
        totalText: formatMoney(order.totalAmount)
      },
      statusText: STATUS_TEXT[status] || status,
      statusHint: statusHint,
      createdText: formatTime(order.createdAt),
      paidText: formatTime(order.paidAt),
      completedText: formatTime(order.completedAt),
      cancelledText: formatTime(order.cancelledAt),
      closedText: formatTime(order.closedAt),
      payBtnText: '立即支付 ¥' + formatMoney(order.totalAmount),
      canPay: canPay,
      canCancel: canCancel,
      canMockDeliver: canMockDeliver,
      canMockComplete: canMockComplete,
      showFoot: canPay || canCancel || isFinal
    });

    if (isPending) {
      this.startCountdown();
    } else {
      this.stopCountdown();
      if (this.data.countdownText) this.setData({ countdownText: '' });
    }
  },

  startCountdown() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tickCountdown(), 1000);
  },

  tickCountdown() {
    const order = this.data.order;
    if (!order || order.status !== ORDER_STATUS.PENDING_PAY) {
      this.stopCountdown();
      return;
    }
    const remain = order.payDeadline - Date.now();
    if (remain <= 0) {
      this.stopCountdown();
      // 超时后刷新一次，orderService 会把订单置为超时关闭
      this.refresh();
      return;
    }
    this.setData({
      countdownText: formatCountdown(remain),
      statusHint: '下单后请在 ' + formatCountdown(remain) + ' 内完成支付，超时订单将自动关闭'
    });
  },

  stopCountdown() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  },

  onPay() {
    if (this.data.paying || !this.data.order) return;
    const order = this.data.order;
    this.setData({ paying: true });
    wx.showModal({
      title: '模拟支付',
      content: '订单金额 ¥' + formatMoney(order.totalAmount) + '，当前为演示支付（不会真实扣款），确认支付？',
      confirmText: '确认支付',
      cancelText: '取消',
      success: (res) => {
        if (!res.confirm) {
          this.setData({ paying: false });
          return;
        }
        orderService
          .payOrder(order.orderNo)
          .then(() => {
            this.setData({ paying: false });
            wx.showToast({ title: '支付成功', icon: 'success' });
            this.refresh();
          })
          .catch((err) => {
            this.setData({ paying: false });
            wx.showToast({ title: (err && err.message) || '支付失败', icon: 'none', duration: 2000 });
            this.refresh();
          });
      }
    });
  },

  onCancel() {
    const order = this.data.order;
    if (!order) return;
    wx.showModal({
      title: '取消订单',
      content: '确定取消该订单吗？',
      success: (res) => {
        if (!res.confirm) return;
        try {
          orderService.cancelOrder(order.orderNo);
          wx.showToast({ title: '订单已取消', icon: 'none' });
        } catch (err) {
          wx.showToast({ title: (err && err.message) || '取消失败', icon: 'none' });
        }
        this.refresh();
      }
    });
  },

  // 演示辅助：示例没有独立商家端/骑手端，提供模拟按钮以走通履约状态机
  onMockDeliver() {
    this.transition(ORDER_STATUS.DELIVERING, '已模拟骑手取餐，配送中');
  },

  onMockComplete() {
    this.transition(ORDER_STATUS.COMPLETED, '订单已完成');
  },

  transition(toStatus, okMsg) {
    const order = this.data.order;
    if (!order) return;
    try {
      orderService.transitionOrder(order.orderNo, toStatus);
      wx.showToast({ title: okMsg, icon: 'none' });
    } catch (err) {
      wx.showToast({ title: (err && err.message) || '状态更新失败', icon: 'none' });
    }
    this.refresh();
  },

  onGoOrders() {
    wx.switchTab({ url: '/pages/orders/orders' });
  },

  onGoMenu() {
    wx.switchTab({ url: '/pages/menu/menu' });
  }
});