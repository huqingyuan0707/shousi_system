// 收货地址页：地址列表、新增/编辑、设为默认、删除（二次确认）；外卖订单必须至少有一个有效地址
import { api } from '../api.js';
import { state, requireLogin } from '../store.js';
import { appEl, esc, toast, showModal, navbar } from '../ui.js';

let page = { selectMode: false, fromMenu: false, form: null, saving: false };

function renderForm() {
  const f = page.form;
  appEl.innerHTML =
    navbar(f.id ? '编辑地址' : '新增地址', '#/address') +
    '<main class="page form-page">' +
    '<div class="sheet-card form-card">' +
    '<label class="form-label">收货人</label><input id="addr-name" class="input" maxlength="20" placeholder="请输入收货人姓名" value="' + esc(f.name || '') + '" />' +
    '<label class="form-label">手机号</label><input id="addr-phone" class="input" type="tel" maxlength="11" placeholder="请输入 11 位手机号" value="' + esc(f.phone || '') + '" />' +
    '<label class="form-label">详细地址</label><textarea id="addr-detail" class="textarea" maxlength="120" placeholder="请输入详细地址（不少于 5 个字）">' + esc(f.detail || '') + '</textarea>' +
    '<label class="switch-row"><span>设为默认地址</span><button class="switch ' + (f.isDefault ? 'on' : '') + '" data-action="address-form-default"><i></i></button></label>' +
    '</div>' +
    '<div class="form-actions"><button class="btn ghost block" data-action="address-form-cancel">取消</button>' +
    '<button class="btn primary block ' + (page.saving ? 'disabled' : '') + '" data-action="address-save">' + (page.saving ? '保存中…' : '保存地址') + '</button></div>' +
    '</main>';
  // 返回键改为取消表单（回退到列表），避免当前哈希即 #/address 时跳转无响应被困在表单
  const backBtn = appEl.querySelector('[data-action="go-back"]');
  if (backBtn) backBtn.dataset.action = 'address-form-cancel';
}

export async function render(route) {
  // 每次渲染按当前查询参数重置选择模式，避免从结算页返回后状态残留
  page.selectMode = !!(route && route.query && route.query.get('select') === '1');
  page.fromMenu = !!(route && route.query && route.query.get('from') === 'menu');
  const redirect = page.selectMode ? 'address?select=1' + (page.fromMenu ? '&from=menu' : '') : 'address';
  if (!requireLogin(redirect)) return;
  state.addressSelectMode = page.selectMode;
  if (!page.form) {
    try {
      const data = await api.listAddresses();
      state.addresses = data.addresses || [];
    } catch (err) {
      appEl.innerHTML = navbar('收货地址', page.selectMode ? (page.fromMenu ? '#/menu' : '#/checkout') : '#/profile') +
        '<div class="empty"><div class="empty-icon" data-icon="refresh"></div><div class="empty-text">' + esc(err.message || '加载失败') + '</div>' +
        '<button class="empty-btn" data-action="reload">重新加载</button></div>';
      return;
    }
  }
  if (page.form) {
    renderForm();
    return;
  }
  const list = state.addresses || [];
  const listHtml = list.length
    ? list
        .map(function (a) {
          return (
            '<div class="address-card" data-action="address-choose" data-id="' + esc(a.id) + '">' +
            '<div class="addr-main"><div class="addr-line"><span class="addr-name">' + esc(a.name) + '</span><span class="addr-phone">' + esc(a.phone) + '</span>' +
            (a.isDefault ? '<span class="tag red">默认地址</span>' : '') + '</div>' +
            '<div class="addr-detail">' + esc(a.detail) + '</div>' +
            (a.isDefault ? '' : '<button class="link-btn addr-default-btn" data-action="address-default" data-id="' + esc(a.id) + '">设为默认</button>') + '</div>' +
            '<div class="address-ops">' +
            '<button class="icon-op" data-action="address-edit" data-id="' + esc(a.id) + '" aria-label="编辑"><span data-icon="edit"></span></button>' +
            '<button class="icon-op danger" data-action="address-delete" data-id="' + esc(a.id) + '" aria-label="删除"><span data-icon="trash"></span></button>' +
            '</div></div>'
          );
        })
        .join('')
    : '<div class="empty"><div class="empty-icon" data-icon="location"></div><div class="empty-text">还没有收货地址</div>' +
      '<button class="empty-btn" data-action="address-add">新增收货地址</button></div>';

  appEl.innerHTML =
    navbar('收货地址', page.selectMode ? (page.fromMenu ? '#/menu' : '#/checkout') : '#/profile') +
    '<main class="page address-page">' +
    (page.selectMode ? '<div class="cart-type-tip">请选择一个收货地址用于本次外卖配送</div>' : '') +
    '<div class="address-list">' + listHtml + '</div>' +
    (list.length ? '<div class="form-actions addr-foot"><button class="btn primary block" data-action="address-add">新增收货地址</button></div>' : '') +
    '</main>';
}

function refresh() {
  page.form = null;
  const query = {};
  if (page.selectMode) query.select = '1';
  if (page.fromMenu) query.from = 'menu';
  return render({ query: new URLSearchParams(query) });
}

export const actions = {
  'address-form-cancel': function () {
    page.form = null;
    page.saving = false;
    refresh();
  },
  'address-add': function () {
    page.form = { id: null, name: '', phone: '', detail: '', isDefault: !(state.addresses || []).length };
    renderForm();
  },
  'address-edit': function (el) {
    const a = (state.addresses || []).find((x) => x.id === el.dataset.id);
    if (!a) return;
    page.form = { id: a.id, name: a.name, phone: a.phone, detail: a.detail, isDefault: !!a.isDefault };
    renderForm();
  },
  'address-form-default': function () {
    if (page.form) page.form.isDefault = !page.form.isDefault;
    renderForm();
  },
  'address-save': async function () {
    if (page.saving || !page.form) return;
    const f = page.form;
    if (!f.name || !f.name.trim()) {
      toast('请填写收货人姓名');
      return;
    }
    if (!/^1[3-9]\d{9}$/.test((f.phone || '').trim())) {
      toast('请填写正确的 11 位手机号');
      return;
    }
    if ((f.detail || '').trim().length < 5) {
      toast('请填写完整的收货地址（不少于 5 个字）');
      return;
    }
    page.saving = true;
    renderForm();
    try {
      const body = { name: f.name.trim(), phone: f.phone.trim(), detail: f.detail.trim(), isDefault: !!f.isDefault };
      if (f.id) await api.updateAddress(f.id, body);
      else await api.createAddress(body);
      page.saving = false;
      toast('地址已保存');
      await refresh();
    } catch (err) {
      page.saving = false;
      toast((err && err.message) || '保存失败');
      renderForm();
    }
  },
  'address-default': async function (el) {
    const a = (state.addresses || []).find((x) => x.id === el.dataset.id);
    if (!a) return;
    try {
      await api.updateAddress(a.id, { name: a.name, phone: a.phone, detail: a.detail, isDefault: true });
      toast('已设为默认地址');
      await refresh();
    } catch (err) {
      toast((err && err.message) || '操作失败');
    }
  },
  'address-delete': async function (el) {
    const a = (state.addresses || []).find((x) => x.id === el.dataset.id);
    if (!a) return;
    const ok = await showModal({ title: '删除地址', content: '确定要删除「' + a.name + ' ' + a.phone + '」这个地址吗？', confirmText: '删除' });
    if (!ok) return;
    try {
      const data = await api.deleteAddress(a.id);
      state.addresses = data.addresses || [];
      if (state.selectedAddressId === a.id) state.selectedAddressId = null;
      toast('地址已删除');
      await refresh();
    } catch (err) {
      toast((err && err.message) || '删除失败');
    }
  },
  'address-choose': function (el) {
    const id = el.dataset.id;
    if (!id) return;
    if (!page.selectMode) return;
    const a = (state.addresses || []).find((x) => x.id === id);
    if (!a) return;
    state.selectedAddressId = id;
    state.addressSelectMode = false;
    page.selectMode = false;
    location.hash = page.fromMenu ? '#/menu' : '#/checkout';
  },
};

export function onInput(event) {
  const t = event.target;
  if (!t || !t.id || !page.form) return;
  if (t.id === 'addr-name') page.form.name = t.value;
  else if (t.id === 'addr-phone') page.form.phone = t.value;
  else if (t.id === 'addr-detail') page.form.detail = t.value;
}