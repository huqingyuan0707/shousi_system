// 门店切换页：门店列表、地址/电话/营业时间、是否支持外卖、切换当前门店
import { state, currentStore, setCurrentStore } from '../store.js';
import { appEl, esc, toast, navbar } from '../ui.js';

export function render() {
  const stores = (state.meta && state.meta.stores) || [];
  const cur = currentStore();
  const list = stores
    .map(function (s) {
      const active = s.id === cur.id;
      return (
        '<div class="store-card ' + (active ? 'active' : '') + '">' +
        '<div class="store-card-head"><div class="store-name">' + esc(s.fullName || s.name) + '</div>' +
        (active ? '<span class="tag red">当前门店</span>' : '') + '</div>' +
        '<div class="store-slogan">' + esc(s.slogan || '') + '</div>' +
        '<div class="store-line"><span class="store-icon" data-icon="location"></span>' + esc(s.address) + '</div>' +
        '<div class="store-line"><span class="store-icon" data-icon="phone"></span>' + esc(s.phone) + ' · 营业时间 ' + esc(s.businessHours) + '</div>' +
        '<div class="store-line">' + (s.supportsDelivery ? '<span class="store-icon" data-icon="shop"></span>支持外卖配送（约 ' + s.deliveryEstimateMinutes + ' 分钟）' : '<span class="store-icon" data-icon="shop"></span>仅支持到店自取（不支持外卖配送）') +
        ' · 自取约 ' + s.pickupEstimateMinutes + ' 分钟</div>' +
        (active
          ? '<button class="btn ghost block" disabled>当前已选择</button>'
          : '<button class="btn primary block" data-action="store-select" data-id="' + esc(s.id) + '">切换到该门店</button>') +
        '</div>'
      );
    })
    .join('');
  appEl.innerHTML = navbar('切换门店', '#/menu') + '<main class="page stores-page">' + list + '</main>';
}

export const actions = {
  'store-select': function (el) {
    const store = (state.meta.stores || []).find((s) => s.id === el.dataset.id);
    if (!store) return;
    setCurrentStore(store.id);
    if (!store.supportsDelivery && state.deliveryType === 'delivery') {
      state.deliveryType = 'pickup';
      toast('该门店仅支持到店自取，已切换为自取');
    } else {
      toast('已切换到 ' + store.fullName);
    }
    location.hash = '#/menu';
  },
};