// 应用入口：哈希路由 + 事件委托（点击 data-action / input / change 分发给当前页面模块）
import { appEl, layerEl, toast, globalActions, hydrateIcons } from './ui.js';
import { state, loadBase } from './store.js';
import * as menuPage from './pages/menu.js';
import * as dishPage from './pages/dish.js';
import * as cartPage from './pages/cart.js';
import * as checkoutPage from './pages/checkout.js';
import * as payResultPage from './pages/pay-result.js';
import * as ordersPage from './pages/orders.js';
import * as orderDetailPage from './pages/order-detail.js';
import * as profilePage from './pages/profile.js';
import * as addressPage from './pages/address.js';
import * as couponsPage from './pages/coupons.js';
import * as favoritesPage from './pages/favorites.js';
import * as reviewPage from './pages/review.js';
import * as searchPage from './pages/search.js';
import * as storesPage from './pages/stores.js';
import * as aftersalePage from './pages/aftersale.js';
import * as helpPage from './pages/help.js';
import * as settingsPage from './pages/settings.js';
import * as loginPage from './pages/login.js';
import * as contactPage from './pages/contact.js';
import * as trackPage from './pages/track.js';

const routes = [
  { re: /^\/menu$/, page: menuPage },
  { re: /^\/dish\/([^/]+)$/, page: dishPage },
  { re: /^\/cart$/, page: cartPage },
  { re: /^\/checkout$/, page: checkoutPage },
  { re: /^\/pay-result\/([^/]+)$/, page: payResultPage },
  { re: /^\/orders$/, page: ordersPage },
  { re: /^\/order\/([^/]+)$/, page: orderDetailPage },
  { re: /^\/profile$/, page: profilePage },
  { re: /^\/address$/, page: addressPage },
  { re: /^\/coupons$/, page: couponsPage },
  { re: /^\/favorites$/, page: favoritesPage },
  { re: /^\/review\/([^/]+)$/, page: reviewPage },
  { re: /^\/search$/, page: searchPage },
  { re: /^\/stores$/, page: storesPage },
  { re: /^\/aftersale\/([^/]+)$/, page: aftersalePage },
  { re: /^\/help$/, page: helpPage },
  { re: /^\/settings$/, page: settingsPage },
  { re: /^\/login$/, page: loginPage },
  { re: /^\/contact$/, page: contactPage },
  { re: /^\/track\/([^/]+)$/, page: trackPage },
];

let current = null;

function parseHash() {
  let raw = location.hash.replace(/^#/, '');
  if (!raw) raw = '/menu';
  if (raw.charAt(0) !== '/') raw = '/' + raw;
  const qIndex = raw.indexOf('?');
  const path = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
  const query = new URLSearchParams(qIndex >= 0 ? raw.slice(qIndex + 1) : '');
  return { path: path || '/menu', query: query };
}

function matchRoute(path) {
  for (let i = 0; i < routes.length; i++) {
    const m = routes[i].re.exec(path);
    if (m) {
      const params = m.slice(1).map(function (p) {
        try {
          return decodeURIComponent(p);
        } catch (e) {
          return p;
        }
      });
      return { page: routes[i].page, params: params };
    }
  }
  return null;
}

function bootScreen() {
  appEl.innerHTML = '<div class="boot-loading"><div class="boot-logo">鮨</div><div>鮨 · 松本 正在为您准备菜单…</div></div>';
}

function errorScreen(message) {
  appEl.innerHTML =
    '<div class="empty boot-error"><div class="empty-icon" data-icon="refresh"></div><div class="empty-text">' +
    String(message || '加载失败') +
    '</div><button class="empty-btn" data-action="reload">重新加载</button></div>';
}

let rendering = false;
let pendingRerender = false;

async function renderRoute() {
  if (rendering) {
    pendingRerender = true;
    return;
  }
  rendering = true;
  try {
    // 换页时关闭首页规格弹层
    state.popup = null;
    const oldPopup = layerEl.querySelector('.popup-mask');
    if (oldPopup) oldPopup.remove();
    state.cartManage = false;

    if (!state.meta || !state.dishes.length) {
      bootScreen();
      try {
        await loadBase();
      } catch (err) {
        current = null;
        errorScreen((err && err.message) || '菜单加载失败，请检查网络后重试');
        return;
      }
    }

    const route = parseHash();
    const matched = matchRoute(route.path);
    if (!matched) {
      location.hash = '#/menu';
      return;
    }
    current = matched.page;
    window.scrollTo(0, 0);
    try {
      await current.render({ path: route.path, params: matched.params, query: route.query });
    } catch (err) {
      errorScreen((err && err.message) || '页面加载失败，请重试');
    }
  } finally {
    rendering = false;
    if (pendingRerender) {
      pendingRerender = false;
      renderRoute();
    }
  }
}

const globals = globalActions();

document.addEventListener('click', function (event) {
  const el = event.target.closest('[data-action]');
  if (!el) return;
  if (el.disabled) return;
  const action = el.dataset.action;
  const handler = (current && current.actions && current.actions[action]) || globals[action];
  if (!handler) return;
  event.preventDefault();
  try {
    const result = handler(el, event);
    if (result && typeof result.catch === 'function') {
      result.catch(function (err) {
        toast((err && err.message) || '操作失败');
      });
    }
  } catch (err) {
    toast((err && err.message) || '操作失败');
  }
});

document.addEventListener('keydown', function (event) {
  if (current && current.onKeydown) {
    try {
      current.onKeydown(event);
    } catch (e) {
      // 按键处理异常不打断输入
    }
  }
});

document.addEventListener('input', function (event) {
  if (current && current.onInput) {
    try {
      current.onInput(event);
    } catch (e) {
      // 输入处理异常不打断输入
    }
  }
});

document.addEventListener('change', function (event) {
  if (current && current.onChange) {
    try {
      const result = current.onChange(event);
      if (result && typeof result.catch === 'function') {
        result.catch(function (err) {
          toast((err && err.message) || '处理失败');
        });
      }
    } catch (err) {
      toast((err && err.message) || '处理失败');
    }
  }
});

window.addEventListener('hashchange', renderRoute);

// 页面 / 弹层每次渲染后，把 data-icon 占位统一替换为线性 SVG 图标
new MutationObserver(function () {
  hydrateIcons(appEl);
  hydrateIcons(layerEl);
}).observe(document.body, { childList: true, subtree: true });

renderRoute();