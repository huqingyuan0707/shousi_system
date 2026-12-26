// 收货地址服务：增删改查、默认地址维护与地址校验
const storage = require('./storage');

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
  return (
    next.find(function (a) {
      return a.id === nextId;
    }) || null
  );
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
  return next;
}

module.exports = {
  normalizeAddress,
  listAddresses,
  getAddress,
  getDefaultAddress,
  saveAddress,
  removeAddress
};