// 通用 UI 工具：转义、轻提示、弹窗、导航栏、底部 Tab、商品图
import { icon } from './icons.js';
export const appEl = document.getElementById('app');
export const layerEl = document.getElementById('layer');

export function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// 加购动效：按钮弹跳（anim-add）+ 悬浮购物车角标 bump（anim-cart-bump），与小程序端一致
export function animateAdd(el) {
  if (el && el.classList) {
    el.classList.remove('anim-add');
    void el.offsetWidth;
    el.classList.add('anim-add');
  }
  const badge = document.querySelector('.cart-badge');
  if (badge) {
    badge.classList.remove('anim-cart-bump');
    void badge.offsetWidth;
    badge.classList.add('anim-cart-bump');
  }
}

export function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  layerEl.appendChild(el);
  setTimeout(function () {
    el.remove();
  }, 1800);
}

// 确认弹窗：返回 Promise<boolean>
export function showModal(options) {
  const opts = Object.assign({ title: '', content: '', confirmText: '确定', cancelText: '取消', hideCancel: false }, options || {});
  return new Promise(function (resolve) {
    const wrap = document.createElement('div');
    wrap.className = 'mask dialog-mask';
    wrap.innerHTML =
      '<div class="dialog" role="dialog" aria-modal="true">' +
      '<div class="dialog-title">' +
      esc(opts.title) +
      '</div>' +
      '<div class="dialog-content">' +
      esc(opts.content) +
      '</div>' +
      '<div class="dialog-actions">' +
      (opts.hideCancel ? '' : '<button class="btn ghost" data-modal="cancel">' + esc(opts.cancelText) + '</button>') +
      '<button class="btn primary" data-modal="confirm">' +
      esc(opts.confirmText) +
      '</button>' +
      '</div></div>';
    function close(result) {
      wrap.remove();
      resolve(result);
    }
    wrap.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-modal]');
      if (btn) close(btn.dataset.modal === 'confirm');
      else if (e.target === wrap) close(false);
    });
    layerEl.appendChild(wrap);
  });
}

// 底部弹层：返回 { close }；点击遮罩或关闭按钮自动关闭并调用 onClose
export function showSheet(html, onClose) {
  const wrap = document.createElement('div');
  wrap.className = 'mask sheet';
  wrap.innerHTML = '<div class="sheet-panel">' + html + '</div>';
  function close() {
    if (!wrap.parentNode) return;
    wrap.remove();
    if (onClose) onClose();
  }
  wrap.addEventListener('click', function (e) {
    if (e.target === wrap) close();
  });
  layerEl.appendChild(wrap);
  return { el: wrap, close };
}

export function navbar(title, backHash, rightHtml) {
  const backBtn = backHash
    ? '<button class="navbar-back" data-action="go-back" data-target="' + esc(backHash) + '" aria-label="返回">' + icon('chevron-left') + '</button>'
    : '';
  return (
    '<header class="navbar">' +
    backBtn +
    '<div class="navbar-title">' +
    esc(title || '') +
    '</div>' +
    (rightHtml || '') +
    '</header>'
  );
}

// 底部一级 Tab：点餐 / 订单 / 我的（购物车为首页悬浮入口 + 二级页面）
export function tabbar(active) {
  return (
    '<nav class="tabbar">' +
    '<a class="tab ' + (active === 'menu' ? 'active' : '') + '" href="#/menu"><span class="tab-icon">' + icon('utensils') + '</span><span>点餐</span></a>' +
    '<a class="tab ' + (active === 'orders' ? 'active' : '') + '" href="#/orders"><span class="tab-icon">' + icon('receipt') + '</span><span>订单</span></a>' +
    '<a class="tab ' + (active === 'profile' ? 'active' : '') + '" href="#/profile"><span class="tab-icon">' + icon('user') + '</span><span>我的</span></a>' +
    '</nav>'
  );
}

const EMPTY_ICON_MAP = { '🎟️': 'ticket', '🔍': 'search', '🧾': 'receipt', '🛒': 'cart', '📍': 'location', '📡': 'refresh' };

// 将 <span data-icon="name"></span> 占位替换为统一线性 SVG 图标（渲染后自动调用）
export function hydrateIcons(root) {
  const scope = root || document;
  scope.querySelectorAll('[data-icon]').forEach(function (el) {
    if (el.getAttribute('data-icon-done') === '1') return;
    el.innerHTML = icon(el.getAttribute('data-icon'));
    el.setAttribute('data-icon-done', '1');
  });
}

export function emptyState(iconName, text, btnText, btnAction, btnTarget) {
  const name = EMPTY_ICON_MAP[iconName] || iconName;
  return (
    '<div class="empty"><div class="empty-icon" data-icon="' +
    esc(name) +
    '"></div><div class="empty-text">' +
    esc(text) +
    '</div>' +
    (btnText
      ? '<button class="empty-btn" data-action="' + esc(btnAction || 'go-menu') + '" data-target="' + esc(btnTarget || '#/menu') + '">' + esc(btnText) + '</button>'
      : '') +
    '</div>'
  );
}

// 商品图：优先真实图片，缺省回退 emoji 图标
export function dishImg(dish, cls) {
  const image = dish && dish.image;
  if (image) {
    return '<img class="' + esc(cls || 'dish-img') + '" src="' + esc(image) + '" alt="' + esc(dish.name || '') + '" loading="lazy" />';
  }
  return '<span class="dish-emoji ' + esc(cls || 'dish-img') + '">' + esc((dish && dish.icon) || '🍣') + '</span>';
}

export function stars(rating) {
  if (rating == null || rating === '') return '';
  return '<span class="rating">★ ' + esc(rating) + '</span>';
}

// 公共全局动作：返回 / 跳转 / 刷新
export function globalActions() {
  return {
    'go-back': function (el) {
      const target = el.dataset.target;
      if (target) location.hash = target;
      else history.length > 1 ? history.back() : (location.hash = '#/menu');
    },
    'go-hash': function (el) {
      if (el.dataset.target) location.hash = el.dataset.target;
    },
    reload: function () {
      location.reload();
    },
  };
}