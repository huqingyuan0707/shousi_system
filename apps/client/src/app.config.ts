export default defineAppConfig({
  pages: [
    'pages/menu/index',
    'pages/orders/index',
    'pages/profile/index',
    'pages/dish-detail/index',
    'pages/cart/index',
    'pages/checkout/index',
    'pages/pay-result/index',
    'pages/order-detail/index',
    'pages/address/index',
    'pages/coupons/index',
    'pages/review/index',
    'pages/favorites/index',
    'pages/search/index',
    'pages/stores/index',
    'pages/aftersale/index',
    'pages/help/index',
    'pages/settings/index',
    'pages/login/index',
    'pages/contact/index',
    'pages/track/index'
  ],
  window: {
    backgroundTextStyle: 'dark',
    navigationBarBackgroundColor: '#1f1d1b',
    navigationBarTitleText: '鮨 · 松本',
    navigationBarTextStyle: 'white',
    backgroundColor: '#f7f3ec'
  },
  tabBar: {
    color: '#8a857e',
    selectedColor: '#b4452f',
    backgroundColor: '#ffffff',
    list: [
      { pagePath: 'pages/menu/index', text: '点餐' },
      { pagePath: 'pages/orders/index', text: '订单' },
      { pagePath: 'pages/profile/index', text: '我的' }
    ]
  }
})
