// 登录页（演示）：一键登录，登录后返回原页面
import { state, setUser } from '../store.js';
import { appEl, esc, toast, navbar } from '../ui.js';

let nickname = '';

export function render(route) {
  const redirect = (route && route.query && route.query.get('redirect')) || '/profile';
  if (!nickname) nickname = (state.profile && state.profile.nickname) || '寿司食客';
  appEl.innerHTML =
    navbar('登录', '#/profile') +
    '<main class="page login-page">' +
    '<div class="login-logo">🍣</div>' +
    '<div class="login-title">欢迎来到 鮨 · 松本</div>' +
    '<div class="login-sub">登录后可同步会员等级、优惠券与订单</div>' +
    '<div class="sheet-card"><label class="form-label">昵称</label>' +
    '<input id="login-nickname" class="input" maxlength="20" value="' + esc(nickname) + '" placeholder="请输入昵称" /></div>' +
    '<div class="form-actions"><button class="btn primary block" data-action="login-submit" data-redirect="' + esc(redirect) + '">微信一键登录（演示）</button></div>' +
    '<div class="login-tip">演示环境不校验手机号与验证码</div>' +
    '</main>';
}

export const actions = {
  'login-submit': function (el) {
    const name = (nickname || '').trim() || '寿司食客';
    setUser({ nickname: name, avatar: '🍣' });
    toast('登录成功');
    const redirect = el.dataset.redirect || '/profile';
    location.hash = '#/' + redirect.replace(/^#?\/?/, '');
  },
};

export function onInput(event) {
  const t = event.target;
  if (t && t.id === 'login-nickname') nickname = t.value;
}