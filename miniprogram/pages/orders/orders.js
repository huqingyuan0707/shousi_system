const orderService = require('../../services/order-service');
const { ORDER_STATUS, STATUS_TEXT } = orderService;
const { formatMoney, formatTime } = require('../../utils/format');

const FILTERS = [
  { id: 'all', name: '全部' },
  { id: 'pending', name: '待支付' },
  { id: 'active', name: '进行中' },
  { id: 'done', name: '已完成' },
  { id: 'closed', name: '已取消' }
];

function matchFilter(order, filterId) {
  if (filterId === 'pending') return order.status === ORDER_STATUS.PENDING_PAY;
  if (filterId === 'active') {
    return order.status === ORDER_STATUS.PAID || order.status === ORDER_STATUS.DELIVERING;
  }
  if (filterId === 'done') return order.status === ORDER_STATUS.COMPLETED;
  if (filterId === 'closed') {
    return order.status === ORDER_STATUS.CANCELLED || order.status === ORDER_STATUS.CLOSED;
  }
  return true;
}

function decorate(order) {
  return {
    orderNo: order.orderNo,
    status: order.status,
    statusText: STATUS_TEXT[order.status] || order.status,
    deliveryText: order.deliveryType === 'pickup' ? '到店自取' : '外卖配送',
    summary: order.items
      .map(function (it) {
        return it.name + ' ×' + it.qty;
      })
      .join('、'),
    count: order.count,
    totalText: formatMoney(order.totalAmount),
    createdText: formatTime(order.createdAt),
    canPay: order.status === ORDER_STATUS.PENDING_PAY,
    canCancel: order.status === ORDER_STATUS.PENDING_PAY
  };
}

Page({
  data: {
    filters: FILTERS,
    activeFilter: 'all',
    orders: [],
    empty: true
  },

  onShow() {
    this.refresh();
  },

  onPullDownRefresh() {
    this.refresh();
    wx.stopPullDownRefresh();
  },

  refresh() {
    const filterId = this.data.activeFilter;
    // listOrders 读取前会自动把超时的待支付订单置为超时关闭
    const list = orderService
      .listOrders()
      .filter(function (o) {
        return matchFilter(o, filterId);
      })
      .map(decorate);
    this.setData({ orders: list, empty: list.length === 0 });
  },

  onSwitchFilter(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || id === this.data.activeFilter) return;
    this.setData({ activeFilter: id }, () => this.refresh());
  },

  onTapOrder(e) {
    const orderNo = e.currentTarget.dataset.orderNo;
    if (!orderNo) return;
    wx.navigateTo({ url: '/pages/order-detail/order-detail?orderNo=' + orderNo });
  },

  onCancel(e) {
    const orderNo = e.currentTarget.dataset.orderNo;
    if (!orderNo) return;
    wx.showModal({
      title: '取消订单',
      content: '确定取消该订单吗？',
      success: (res) => {
        if (!res.confirm) return;
        try {
          orderService.cancelOrder(orderNo);
          wx.showToast({ title: '订单已取消', icon: 'none' });
        } catch (err) {
          wx.showToast({ title: (err && err.message) || '取消失败', icon: 'none' });
        }
        this.refresh();
      }
    });
  },

  onGoMenu() {
    wx.switchTab({ url: '/pages/menu/menu' });
  }
});