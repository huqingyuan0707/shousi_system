// 门店与取餐方式：当前门店、自取/外卖切换（本地持久化）
const storage = require('./storage');
const { STORES } = require('../config/rules');

const STORE_KEY = 'shousi:store:v1';
const TYPE_KEY = 'shousi:deliveryType:v1';

function getStores() {
  return STORES;
}

function getCurrentStore() {
  const id = storage.get(STORE_KEY, '');
  return (
    STORES.find(function (s) {
      return s.id === id;
    }) || STORES[0]
  );
}

function setCurrentStore(id) {
  const store = STORES.find(function (s) {
    return s.id === id;
  });
  if (!store) throw new Error('门店不存在');
  storage.set(STORE_KEY, store.id);
  return store;
}

function getDeliveryType() {
  return storage.get(TYPE_KEY, 'delivery') === 'pickup' ? 'pickup' : 'delivery';
}

function setDeliveryType(type) {
  const t = type === 'pickup' ? 'pickup' : 'delivery';
  storage.set(TYPE_KEY, t);
  return t;
}

module.exports = { getStores, getCurrentStore, setCurrentStore, getDeliveryType, setDeliveryType };