// 后端 API 请求层：wx.request 封装。未配置 baseUrl 或环境不支持时以
// code='API_UNAVAILABLE' 拒绝，上层服务据此兜底本地实现；服务端业务错误
// （HTTP 非 2xx 的 detail）以 code='API_BUSINESS' 拒绝并原样抛出文案。
const { API_CONFIG } = require('../config/rules');
const storage = require('./storage');
const TOKEN_KEY = 'shousi:token:v1';

function getToken() {
  return storage.get(TOKEN_KEY, '') || '';
}

function setToken(token) {
  storage.set(TOKEN_KEY, token || '');
}

function isEnabled() {
  return !!(
    API_CONFIG &&
    API_CONFIG.baseUrl &&
    typeof wx !== 'undefined' &&
    typeof wx.request === 'function'
  );
}

function unavailable(message) {
  const err = new Error(message || '后端接口未启用（API_CONFIG.baseUrl 未配置）');
  err.code = 'API_UNAVAILABLE';
  return err;
}

function request(method, path, data) {
  return new Promise(function (resolve, reject) {
    if (!isEnabled()) {
      reject(unavailable());
      return;
    }
    const header = { 'content-type': 'application/json' };
    const token = getToken();
    if (token) header.Authorization = 'Bearer ' + token;
    wx.request({
      url: String(API_CONFIG.baseUrl).replace(/\/+$/, '') + path,
      method: method,
      data: data,
      header: header,
      timeout: API_CONFIG.timeoutMs || 8000,
      success: function (res) {
        const body = res && res.data;
        if (res && res.statusCode >= 200 && res.statusCode < 300) {
          resolve(body);
        } else {
          const msg = (body && (body.detail || body.message)) || '请求失败（' + (res && res.statusCode) + '）';
          const err = new Error(msg);
          err.code = 'API_BUSINESS';
          err.status = res && res.statusCode;
          reject(err);
        }
      },
      fail: function (err) {
        reject(unavailable('网络异常，已切换本地数据：' + ((err && err.errMsg) || '')));
      }
    });
  });
}

function get(path) {
  return request('GET', path);
}

function post(path, data) {
  return request('POST', path, data);
}

function put(path, data) {
  return request('PUT', path, data);
}

function del(path) {
  return request('DELETE', path);
}

module.exports = { isEnabled, unavailable, request, get, post, put, del, getToken, setToken };
