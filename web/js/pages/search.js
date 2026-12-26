// 搜索结果页：关键词搜索（名称/描述/标签/分类）、结果列表、加购、空状态
import { state, dishById, categoryName } from '../store.js';
import { formatPriceShort } from '../format.js';
import { appEl, esc, toast, navbar, dishImg, stars, emptyState, animateAdd } from '../ui.js';
import { addDishToCart, ensureDeliveryReady } from './menu.js';

let keyword = '';

const HOT = ['三文鱼', '金枪鱼', '海胆', '鳗鱼', '手卷', '天妇罗'];
const HISTORY_KEY = 'shousi:web:searchHistory';

// 搜索历史（与小程序一致）：localStorage 持久化，最近 8 条
function loadHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function saveHistory(word) {
  const w = String(word || '').trim();
  if (!w) return;
  const next = [w].concat(loadHistory().filter(function (x) { return x !== w; })).slice(0, 8);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch (e) {
    // 忽略存储异常
  }
}

function clearHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch (e) {
    // 忽略存储异常
  }
}

function matches(dish, kw) {
  if (!kw) return false;
  const text = [dish.name, dish.desc, dish.detailDesc, dish.badge || '', categoryName(dish.categoryId)].concat(dish.tags || []).join(' ').toLowerCase();
  return kw
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every(function (k) {
      return text.indexOf(k) >= 0;
    });
}

function resultsHtml() {
  const kw = keyword.trim();
  if (!kw) {
    const history = loadHistory();
    const historyHtml = history.length
      ? '<div class="search-empty"><div class="history-row"><span class="search-empty-title">搜索历史</span>' +
        '<button class="history-clear" data-action="search-clear-history">清空</button></div><div class="hot-list">' +
        history
          .map(function (h) {
            return '<button class="hot-tag" data-action="search-history" data-word="' + esc(h) + '">' + esc(h) + '</button>';
          })
          .join('') +
        '</div></div>'
      : '';
    return (
      historyHtml +
      '<div class="search-empty"><div class="search-empty-title">热门搜索</div><div class="hot-list">' +
      HOT.map(function (h) {
        return '<button class="hot-tag" data-action="search-hot" data-word="' + esc(h) + '">' + esc(h) + '</button>';
      }).join('') +
      '</div></div>'
    );
  }
  const list = state.dishes.filter((d) => matches(d, kw));
  if (!list.length) {
    return emptyState('🔍', '没有找到「' + kw + '」相关的商品', '去点餐', 'go-hash', '#/menu');
  }
  return (
    '<div class="list-tip">共找到 ' + list.length + ' 个商品</div>' +
    list
      .map(function (d) {
        const disabled = d.onSale === false || d.soldOut;
        let addBtn;
        if (d.onSale === false) addBtn = '<button class="dish-add soldout" disabled>已下架</button>';
        else if (d.soldOut) addBtn = '<button class="dish-add soldout" disabled>已售罄</button>';
        else
          addBtn =
            '<button class="dish-add" data-action="search-add" data-id="' + esc(d.id) + '">' +
            (d.needsSpecSelection ? '<span class="spec-btn">选规格</span>' : '<span class="plus">+</span>') +
            '</button>';
        return (
          '<div class="dish-card ' + (disabled ? 'disabled' : '') + '" data-action="dish-open" data-id="' + esc(d.id) + '">' +
          '<div class="dish-thumb">' + dishImg(d, 'dish-img') + '</div>' +
          '<div class="dish-info"><div class="dish-name">' + esc(d.name) + '</div><div class="dish-desc">' + esc(d.desc) + '</div>' +
          '<div class="dish-meta">' + stars(d.rating) + '<span>月销 ' + esc(d.sales || 0) + '</span></div>' +
          '<div class="dish-bottom"><div class="dish-price">¥' + formatPriceShort(d.unitPriceDefault) + (d.hasExtraPrice ? '<span class="price-from"> 起</span>' : '') + '</div>' + addBtn + '</div>' +
          '</div></div>'
        );
      })
      .join('')
  );
}

function paintResults() {
  const box = document.getElementById('search-results');
  if (box) box.innerHTML = resultsHtml();
}

export function render() {
  appEl.innerHTML =
    navbar('搜索', '#/menu') +
    '<main class="page search-page">' +
    '<div class="search-bar"><span class="search-icon" data-icon="search"></span>' +
    '<input id="search-input" class="search-input" type="search" placeholder="搜索寿司、刺身、卷物…" value="' + esc(keyword) + '" />' +
    (keyword ? '<button class="search-clear" data-action="search-clear">×</button>' : '') +
    '</div>' +
    '<div id="search-results" class="search-results">' + resultsHtml() + '</div>' +
    '</main>';
  const input = document.getElementById('search-input');
  if (input) {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
}

export const actions = {
  'search-hot': function (el) {
    keyword = el.dataset.word || '';
    saveHistory(keyword);
    render();
  },
  'search-history': function (el) {
    keyword = el.dataset.word || '';
    saveHistory(keyword);
    render();
  },
  'search-clear-history': function () {
    clearHistory();
    render();
  },
  'search-clear': function () {
    keyword = '';
    render();
  },
  'search-add': async function (el) {
    if (!(await ensureDeliveryReady())) return;
    const dish = dishById(el.dataset.id);
    if (!dish) return;
    if (dish.needsSpecSelection) {
      location.hash = '#/dish/' + encodeURIComponent(dish.id);
      return;
    }
    if (addDishToCart(dish, [], 1)) {
      paintResults();
      animateAdd(document.querySelector('[data-action="search-add"][data-id="' + dish.id + '"]'));
    }
  },
  'dish-open': function (el) {
    if (el.dataset.id) location.hash = '#/dish/' + encodeURIComponent(el.dataset.id);
  },
};

export function onInput(event) {
  const t = event.target;
  if (!t || t.id !== 'search-input') return;
  keyword = t.value;
  paintResults();
}

export function onKeydown(event) {
  const t = event.target;
  if (!t || t.id !== 'search-input') return;
  if (event.key === 'Enter') saveHistory(keyword);
}