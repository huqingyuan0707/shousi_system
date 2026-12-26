// 评价页：总体星级、口味/包装/服务评分、文字评价、图片上传（压缩后随评价保存）、匿名评价
import { api } from '../api.js';
import { state, dishById, requireLogin } from '../store.js';
import { formatMoney } from '../format.js';
import { appEl, esc, toast, navbar, dishImg } from '../ui.js';

let page = { orderNo: '', draft: null, submitting: false };

function draftView(order) {
  const d = page.draft;
  function starRow(field, label) {
    const val = d[field] || 0;
    const starsHtml = [1, 2, 3, 4, 5]
      .map(function (n) {
        return (
          '<button class="star ' + (n <= val ? 'on' : '') + '" data-action="review-star" data-field="' + field + '" data-value="' + n + '" aria-label="' + n + ' 星">★</button>'
        );
      })
      .join('');
    return (
      '<div class="star-row"><span class="star-label">' + esc(label) + '</span><div class="stars">' + starsHtml + '</div>' +
      '<span class="star-text">' + (val ? val + ' 星' : '未评分') + '</span></div>'
    );
  }
  const imagesHtml = (d.images || [])
    .map(function (src, i) {
      return (
        '<div class="upload-thumb"><img src="' + esc(src) + '" alt="评价图片" /><button class="upload-del" data-action="review-remove-image" data-index="' + i + '">×</button></div>'
      );
    })
    .join('');
  const uploadBtn =
    (d.images || []).length < 3
      ? '<label class="upload-add"><input id="review-images" type="file" accept="image/*" multiple hidden />＋<span>图片(' + (d.images || []).length + '/3)</span></label>'
      : '';

  return (
    '<main class="page review-page">' +
    '<div class="sheet-card"><div class="card-title">评价商品</div>' +
    order.items
      .map(function (it) {
        const dish = dishById(it.dishId) || { name: it.name, image: it.image };
        return (
          '<div class="co-item">' + dishImg(dish, 'co-img') +
          '<div class="co-info"><div class="co-name">' + esc(it.name) + '</div><div class="co-spec">' + esc(it.specText) + ' · ×' + it.qty + '</div></div>' +
          '<div class="co-price">¥' + formatMoney(it.unitPrice * it.qty) + '</div></div>'
        );
      })
      .join('') +
    '</div>' +
    '<div class="sheet-card"><div class="card-title">总体评分<span class="required-hint">必选</span></div>' +
    '<div class="review-overall">' +
    [1, 2, 3, 4, 5]
      .map(function (n) {
        return '<button class="star big ' + (n <= (d.rating || 0) ? 'on' : '') + '" data-action="review-star" data-field="rating" data-value="' + n + '">★</button>';
      })
      .join('') +
    '</div>' +
    '<div class="review-overall-text">' + (d.rating ? ['', '非常差', '较差', '一般', '满意', '非常满意'][d.rating] : '点击星星评分') + '</div>' +
    '</div>' +
    '<div class="sheet-card">' +
    starRow('taste', '口味') +
    starRow('packaging', '包装') +
    starRow('service', order.deliveryType === 'pickup' ? '取餐服务' : '配送服务') +
    '</div>' +
    '<div class="sheet-card"><div class="card-title">评价内容</div>' +
    '<textarea id="review-content" class="textarea" maxlength="300" placeholder="说说口味、分量、包装或服务体验吧（选填，300 字以内）">' + esc(d.content || '') + '</textarea>' +
    '<div class="upload-list">' + imagesHtml + uploadBtn + '</div>' +
    '<label class="switch-row"><span>匿名评价</span><button class="switch ' + (d.anonymous ? 'on' : '') + '" data-action="review-anonymous"><i></i></button></label>' +
    '</div>' +
    '<div class="form-actions"><button class="btn primary block ' + (page.submitting ? 'disabled' : '') + '" data-action="review-submit">' + (page.submitting ? '提交中…' : '提交评价') + '</button></div>' +
    '</main>'
  );
}

function compressImage(file) {
  return new Promise(function (resolve, reject) {
    const reader = new FileReader();
    reader.onerror = function () {
      reject(new Error('图片读取失败'));
    };
    reader.onload = function () {
      const img = new Image();
      img.onerror = function () {
        reject(new Error('图片格式不支持'));
      };
      img.onload = function () {
        const max = 320;
        let w = img.width;
        let h = img.height;
        if (w > h && w > max) {
          h = Math.round((h * max) / w);
          w = max;
        } else if (h >= w && h > max) {
          w = Math.round((w * max) / h);
          h = max;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function freshDraft() {
  return { rating: 0, taste: 0, packaging: 0, service: 0, content: '', images: [], anonymous: false };
}

export async function render(route) {
  const orderNo = route.params[0];
  if (!requireLogin('review/' + encodeURIComponent(orderNo))) return;
  if (page.orderNo !== orderNo) {
    page = { orderNo: orderNo, draft: freshDraft(), submitting: false };
  }
  let order;
  try {
    order = await api.getOrder(orderNo);
  } catch (err) {
    appEl.innerHTML = navbar('评价', '#/orders') + '<main class="page"><div class="empty"><div class="empty-icon" data-icon="receipt"></div><div class="empty-text">' + esc(err.message || '订单不存在') + '</div><a class="empty-btn" href="#/orders">返回订单列表</a></div></main>';
    return;
  }
  if (order.status !== 'COMPLETED') {
    appEl.innerHTML = navbar('评价', '#/order/' + encodeURIComponent(orderNo)) + '<main class="page"><div class="empty"><div class="empty-icon" data-icon="utensils"></div><div class="empty-text">订单完成后才能评价</div><a class="empty-btn" href="#/order/' + encodeURIComponent(orderNo) + '">返回订单详情</a></div></main>';
    return;
  }
  if (order.reviewed) {
    appEl.innerHTML = navbar('评价', '#/order/' + encodeURIComponent(orderNo)) + '<main class="page"><div class="empty"><div class="empty-icon" data-icon="check"></div><div class="empty-text">该订单已评价，感谢你的反馈</div><a class="empty-btn" href="#/order/' + encodeURIComponent(orderNo) + '">查看评价</a></div></main>';
    return;
  }
  state.order = order;
  appEl.innerHTML = navbar('订单评价', '#/order/' + encodeURIComponent(orderNo)) + draftView(order);
}

async function handleFiles(files) {
  if (!page.draft) return;
  const remain = 3 - page.draft.images.length;
  const list = Array.prototype.slice.call(files || []).slice(0, remain);
  if (files && files.length > remain) toast('最多上传 3 张图片');
  for (let i = 0; i < list.length; i++) {
    try {
      const dataUrl = await compressImage(list[i]);
      page.draft.images.push(dataUrl);
    } catch (err) {
      toast((err && err.message) || '图片处理失败');
    }
  }
  const order = state.order;
  if (order) appEl.innerHTML = navbar('订单评价', '#/order/' + encodeURIComponent(page.orderNo)) + draftView(order);
}

export const actions = {
  'review-star': function (el) {
    if (!page.draft) return;
    const field = el.dataset.field;
    const value = Number(el.dataset.value);
    page.draft[field] = value;
    if (field === 'rating' && value) {
      if (!page.draft.taste) page.draft.taste = value;
      if (!page.draft.packaging) page.draft.packaging = value;
      if (!page.draft.service) page.draft.service = value;
    }
    appEl.innerHTML = navbar('订单评价', '#/order/' + encodeURIComponent(page.orderNo)) + draftView(state.order);
  },
  'review-anonymous': function () {
    page.draft.anonymous = !page.draft.anonymous;
    appEl.innerHTML = navbar('订单评价', '#/order/' + encodeURIComponent(page.orderNo)) + draftView(state.order);
  },
  'review-remove-image': function (el) {
    page.draft.images.splice(Number(el.dataset.index), 1);
    appEl.innerHTML = navbar('订单评价', '#/order/' + encodeURIComponent(page.orderNo)) + draftView(state.order);
  },
  'review-submit': async function () {
    if (page.submitting || !page.draft) return;
    if (!page.draft.rating) {
      toast('请选择总体评分');
      return;
    }
    page.submitting = true;
    appEl.innerHTML = navbar('订单评价', '#/order/' + encodeURIComponent(page.orderNo)) + draftView(state.order);
    try {
      await api.reviewOrder(page.orderNo, {
        rating: page.draft.rating,
        taste: page.draft.taste || page.draft.rating,
        packaging: page.draft.packaging || page.draft.rating,
        service: page.draft.service || page.draft.rating,
        content: page.draft.content || '',
        images: page.draft.images,
        anonymous: !!page.draft.anonymous,
      });
      page.submitting = false;
      toast('评价成功，感谢你的反馈');
      location.hash = '#/order/' + encodeURIComponent(page.orderNo);
    } catch (err) {
      page.submitting = false;
      toast((err && err.message) || '提交失败，请重试');
      appEl.innerHTML = navbar('订单评价', '#/order/' + encodeURIComponent(page.orderNo)) + draftView(state.order);
    }
  },
};

export function onInput(event) {
  const t = event.target;
  if (!t) return;
  if (t.id === 'review-content' && page.draft) {
    page.draft.content = t.value;
  }
}

export function onChange(event) {
  const t = event.target;
  if (t && t.id === 'review-images') {
    handleFiles(t.files);
  }
}