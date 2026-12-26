// 收货地址服务：增删改查、默认地址维护与地址校验；后端启用时下单/列表优先服务端地址
const storage = require('./storage');
const api = require('./api');

const ADDR_KEY = 'shousi:addresses:v1';

// 地址字段校验与规整（下单与地址管理共用同一套规则）
function normalizeAddress(addr) {
  const a = addr || {};
  const name = String(a.name || '').trim();
  const phone = String(a.phone || '').trim();
  const detail = String(a.detail || '').trim();
  if (!name) throw new Error('请填写收货人姓名');
  if (!/^1[3-9]\d{9}$/.test(phone)) throw new Error('请填写正确的 11 位手机号');
  if (detail.length < 5) throw new Error('请填写完整的收货地址（不少于 5 个字）');
  return { name: name, phone: phone, detail: detail };
}

function listAddresses() {
  const l = storage.get(ADDR_KEY, []);
  return Array.isArray(l) ? l : [];
}

function saveAddresses(list) {
  storage.set(ADDR_KEY, list);
}

// 从后端刷新地址列表到本地存储；未启用 API 或失败时保持本地列表，返回是否刷新成功
function refreshAddresses() {
  if (!api.isEnabled()) return Promise.resolve(false);
  return api
    .get('/api/addresses')
    .then(function (body) {
      if (!body || !Array.isArray(body.addresses)) return false;
      saveAddresses(body.addresses);
      return true;
    })
    .catch(function () {
      return false;
    });
}

function getAddress(id) {
  return (
    listAddresses().find(function (a) {
      return a.id === id;
    }) || null
  );
}

function getDefaultAddress() {
  const list = listAddresses();
  return (
    list.find(function (a) {
      return a.isDefault;
    }) ||
    list[0] ||
    null
  );
}

// 新增或更新地址；isDefault 为 true 时其余地址取消默认；首条地址自动设为默认
function saveAddress(input) {
  const data = normalizeAddress(input);
  const list = listAddresses();
  const id = input.id;
  const isDefault = !!input.isDefault || list.length === 0;
  let nextId = id;

  let next;
  if (id) {
    const exists = list.some(function (a) {
      return a.id === id;
    });
    if (!exists) throw new Error('地址不存在');
    next = list.map(function (a) {
      return a.id === id ? Object.assign({}, a, data, { isDefault: isDefault }) : a;
    });
  } else {
    nextId = 'addr' + Date.now() + Math.floor(Math.random() * 1000);
    next = list.concat([Object.assign({ id: nextId }, data, { isDefault: isDefault })]);
  }

  if (isDefault) {
    next = next.map(function (a) {
      return a.id === nextId ? a : Object.assign({}, a, { isDefault: false });
    });
  }

  saveAddresses(next);
  const saved = next.find(function (a) {
    return a.id === nextId;
  });
  // 同步到后端（尽力而为）：新增走 POST、编辑走 PUT，成功后以服务端返回刷新本地
  if (saved && api.isEnabled()) {
    const payload = { name: saved.name, phone: saved.phone, detail: saved.detail, isDefault: !!saved.isDefault };
    const call = id ? api.put('/api/addresses/' + encodeURIComponent(id), payload) : api.post('/api/addresses', payload);
    call
      .then(function () {
        return refreshAddresses();
      })
      .catch(function () {});
  }
  return saved || null;
}

function removeAddress(id) {
  const list = listAddresses();
  const target = list.find(function (a) {
    return a.id === id;
  });
  if (!target) return list;
  let next = list.filter(function (a) {
    return a.id !== id;
  });
  // 删除的是默认地址时，把剩余第一条补为默认
  if (target.isDefault && next.length) {
    next = next.map(function (a, idx) {
      return idx === 0 ? Object.assign({}, a, { isDefault: true }) : a;
    });
  }
  saveAddresses(next);
  if (api.isEnabled()) {
    api
      .del('/api/addresses/' + encodeURIComponent(id))
      .then(function () {
        return refreshAddresses();
      })
      .catch(function () {});
  }
  return next;
}

module.exports = {
  normalizeAddress,
  listAddresses,
  refreshAddresses,
  getAddress,
  getDefaultAddress,
  saveAddress,
  removeAddress
};