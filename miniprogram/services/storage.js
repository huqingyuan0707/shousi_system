// 本地存储封装：对 wx 同步存储做容错；测试环境通过全局 wx mock 驱动
function get(key, fallback) {
  try {
    if (typeof wx === 'undefined' || !wx.getStorageSync) return fallback;
    const v = wx.getStorageSync(key);
    if (v === '' || v === undefined || v === null) return fallback;
    return v;
  } catch (e) {
    return fallback;
  }
}

function set(key, value) {
  try {
    if (typeof wx !== 'undefined' && wx.setStorageSync) {
      wx.setStorageSync(key, value);
    }
  } catch (e) {
    // 存储失败不阻断主流程（例如存储空间不足时保持内存态返回）
  }
}

module.exports = { get, set };