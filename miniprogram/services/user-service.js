// 用户登录态：优先向后端换取 JWT；后端不可用时回退本地昵称登录
const storage = require('./storage');
const api = require('./api');

const USER_KEY = 'shousi:user:v1';
const DEFAULT_PROFILE = {
  nickname: '食客',
  avatar: '食',
  memberLevel: '黄金会员',
  points: 320
};

function getUser() {
  return storage.get(USER_KEY, null);
}

function login(nickname) {
  const name = String(nickname || '').trim().slice(0, 20) || DEFAULT_PROFILE.nickname;
  const localUser = {
    nickname: name,
    avatar: DEFAULT_PROFILE.avatar
  };
  if (!api.isEnabled()) {
    storage.set(USER_KEY, localUser);
    return Promise.resolve(localUser);
  }
  const run = typeof wx !== 'undefined' && typeof wx.login === 'function'
    ? new Promise(function (resolve) {
        wx.login({
          success: function (res) {
            resolve((res && res.code) || '');
          },
          fail: function () {
            resolve('');
          }
        });
      }).then(function (code) {
        if (code) return api.post('/api/auth/wechat', { code: code, nickname: name });
        return api.post('/api/auth/login', { nickname: name });
      })
    : api.post('/api/auth/login', { nickname: name });

  return run.then(function (data) {
    api.setToken(data.token);
    const user = Object.assign({}, localUser, data.user || {});
    storage.set(USER_KEY, user);
    return user;
  }).catch(function (err) {
    if (err && err.code === 'API_UNAVAILABLE') {
      storage.set(USER_KEY, localUser);
      return localUser;
    }
    throw err;
  });
}

function logout() {
  storage.set(USER_KEY, null);
  api.setToken('');
}

module.exports = { DEFAULT_PROFILE, getUser, login, logout };
