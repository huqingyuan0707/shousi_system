App({
  globalData: {
    // 跨页一次性回传（例如地址页 -> 结算页）
    pendingAddress: null,
    // 一次性回传：个人中心快捷入口 -> 订单页筛选 Tab
    pendingOrderFilter: null,
    // 登录回跳目标：未登录拦截时记录来源页，登录成功后返回该页
    loginRedirect: null
  },
  onLaunch() {
    // 数据层基于本地 Storage，无需启动初始化
  }
});