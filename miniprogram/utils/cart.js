// 购物车纯函数：条目按「菜品 + 规格组合」合并
const { RULES } = require('../config/rules');
const { calcUnitPrice } = require('./pricing');

function clampQty(qty) {
  const n = Math.floor(Number(qty) || 0);
  return Math.max(1, Math.min(RULES.maxQtyPerItem, n));
}

// 规整规格选择：每个规格组补齐选项（默认取第一个）；忽略不属于该菜品的脏入参
function normalizeSelections(dish, selections) {
  const input = Array.isArray(selections) ? selections : [];
  const result = [];
  (dish.specGroups || []).forEach(function (group) {
    const opts = group.options || [];
    if (!opts.length) return;
    const picked = input.find(function (s) {
      return s.groupId === group.id;
    });
    const optionId = picked ? picked.optionId : opts[0].id;
    const opt = opts.find(function (o) {
      return o.id === optionId;
    });
    if (!opt) throw new Error('规格选项不存在：' + group.name);
    result.push({
      groupId: group.id,
      groupName: group.name,
      optionId: opt.id,
      optionName: opt.name
    });
  });
  return result;
}

function buildKey(dishId, selections) {
  const suffix = (selections || [])
    .map(function (s) {
      return s.groupId + ':' + s.optionId;
    })
    .join('|');
  return suffix ? dishId + '#' + suffix : dishId;
}

function buildSpecText(selections) {
  if (!selections || !selections.length) return '默认规格';
  return selections
    .map(function (s) {
      return s.optionName;
    })
    .join(' / ');
}

function createCartItem(dish, selections, qty) {
  if (!dish) throw new Error('菜品不存在');
  const normalized = normalizeSelections(dish, selections);
  const unitPrice = calcUnitPrice(dish, normalized);
  return {
    key: buildKey(dish.id, normalized),
    dishId: dish.id,
    name: dish.name,
    icon: dish.icon || '🍣',
    selections: normalized,
    specText: buildSpecText(normalized),
    unitPrice: unitPrice,
    qty: clampQty(qty == null ? 1 : qty)
  };
}

// 加入购物车：同 key 合并数量，超出单品上限则封顶
function addItem(cart, item) {
  const list = (cart || []).map(function (i) {
    return Object.assign({}, i);
  });
  const idx = list.findIndex(function (i) {
    return i.key === item.key;
  });
  if (idx >= 0) {
    list[idx] = Object.assign({}, list[idx], {
      name: item.name,
      icon: item.icon,
      specText: item.specText,
      selections: item.selections,
      unitPrice: item.unitPrice,
      qty: Math.min(RULES.maxQtyPerItem, list[idx].qty + item.qty)
    });
  } else {
    list.push(Object.assign({}, item, { qty: clampQty(item.qty) }));
  }
  return list;
}

function removeItem(cart, key) {
  return (cart || []).filter(function (i) {
    return i.key !== key;
  });
}

// 设置某条目数量：<=0 视为移除
function setQty(cart, key, qty) {
  const n = Math.floor(Number(qty) || 0);
  if (n <= 0) return removeItem(cart, key);
  return (cart || []).map(function (i) {
    if (i.key !== key) return i;
    return Object.assign({}, i, { qty: Math.min(RULES.maxQtyPerItem, n) });
  });
}

function updateQty(cart, key, delta) {
  const cur = (cart || []).find(function (i) {
    return i.key === key;
  });
  if (!cur) return (cart || []).slice();
  return setQty(cart, key, cur.qty + delta);
}

function countQty(cart) {
  return (cart || []).reduce(function (s, i) {
    return s + (i.qty || 0);
  }, 0);
}

function countDish(cart, dishId) {
  return (cart || [])
    .filter(function (i) {
      return i.dishId === dishId;
    })
    .reduce(function (s, i) {
      return s + (i.qty || 0);
    }, 0);
}

module.exports = {
  createCartItem,
  addItem,
  removeItem,
  setQty,
  updateQty,
  countQty,
  countDish,
  buildKey,
  normalizeSelections
};