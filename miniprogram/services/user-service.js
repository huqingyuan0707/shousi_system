// 用户登录态（演示：本地存储昵称与头像，不校验手机号与验证码）
const storage = require('./storage');

const USER_KEY = 'shousi:user:v1';
const DEFAULT_PROFILE = {
  nickname: '寿司食客',
  avatar: '🍣',
  memberLevel: '银卡会员',
  points: 320
};

function getUser() {
  return storage.get(USER_KEY, null);
}

function login(nickname) {
  const user = {
    nickname: String(nickname || '').trim().slice(0, 20) || DEFAULT_PROFILE.nickname,
    avatar: DEFAULT_PROFILE.avatar
  };
  storage.set(USER_KEY, user);
  return user;
}

function logout() {
  storage.set(USER_KEY, null);
}

module.exports = { DEFAULT_PROFILE, getUser, login, logout };