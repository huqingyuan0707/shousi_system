// 展示格式化工具：金额一律以「分」为输入，避免浮点误差。
export function formatMoney(fen) {
  const n = Math.round(Number(fen) || 0);
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const yuan = Math.floor(abs / 100);
  const cent = abs % 100;
  return sign + yuan + '.' + (cent < 10 ? '0' + cent : String(cent));
}

// 整数金额（无小数）：用于菜单卡片价签，38 元显示 38，带角分时保留两位
export function formatPriceShort(fen) {
  const n = Math.round(Number(fen) || 0);
  if (n % 100 === 0) return String(n / 100);
  const abs = Math.abs(n);
  const yuan = Math.floor(abs / 100);
  const cent = abs % 100;
  return (n < 0 ? '-' : '') + yuan + '.' + (cent < 10 ? '0' + cent : String(cent));
}

function pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

export function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return pad2(m) + ':' + pad2(s);
}

export function formatTime(ts) {
  if (!ts) return '';
  const d = ts instanceof Date ? ts : new Date(Number(ts));
  if (isNaN(d.getTime())) return '';
  return (
    d.getFullYear() +
    '-' +
    pad2(d.getMonth() + 1) +
    '-' +
    pad2(d.getDate()) +
    ' ' +
    pad2(d.getHours()) +
    ':' +
    pad2(d.getMinutes())
  );
}

// HH:mm，例如 12:30
export function formatClock(ts) {
  if (!ts) return '';
  const d = ts instanceof Date ? ts : new Date(Number(ts));
  if (isNaN(d.getTime())) return '';
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

// ---- 营业时间与动态时段（与小程序 config/rules.js 同一算法，双端统一） ----

// 解析营业时间文案（如 '10:30 - 21:30'）为当日分钟数区间；格式不合法返回 null
export function parseBusinessHours(store) {
  const text = store && store.businessHours ? String(store.businessHours) : '';
  const m = text.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const openMin = Number(m[1]) * 60 + Number(m[2]);
  const closeMin = Number(m[3]) * 60 + Number(m[4]);
  if (!(closeMin > openMin)) return null;
  return { openMin, closeMin };
}

// 当前是否在营业时间内（[开门, 打烊)）；营业时间配置不合法时不拦截下单
export function isOpenNow(store, now) {
  const hours = parseBusinessHours(store);
  if (!hours) return true;
  const d = now instanceof Date ? now : new Date(now == null ? Date.now() : Number(now));
  const mins = d.getHours() * 60 + d.getMinutes();
  return mins >= hours.openMin && mins < hours.closeMin;
}

function fmtSlotTime(mins) {
  return pad2(Math.floor(mins / 60)) + ':' + pad2(mins % 60);
}

// 按当前时刻与营业时间动态生成可约时段：首项为尽快项，其余为自「当前+制备时间」起、
// 每 30 分钟一个、截至打烊前 30 分钟的时段；已过或临近打烊时仅尽快项
export function genTimeSlots(store, type, now) {
  const isPickup = type === 'pickup';
  const asap = isPickup ? '尽快取餐（约 20 分钟）' : '尽快送达（约 40 分钟）';
  const hours = parseBusinessHours(store);
  if (!hours) return [asap];
  const d = now instanceof Date ? now : new Date(now == null ? Date.now() : Number(now));
  const lead = isPickup ? 30 : 60;
  let start = d.getHours() * 60 + d.getMinutes() + lead;
  start = Math.ceil(start / 30) * 30;
  if (start < hours.openMin) start = Math.ceil(hours.openMin / 30) * 30;
  const last = hours.closeMin - 30;
  const slots = [asap];
  for (let t = start; t <= last; t += 30) {
    slots.push(isPickup ? fmtSlotTime(t) : fmtSlotTime(t) + '-' + fmtSlotTime(t + 30));
  }
  return slots;
}

export function maskPhone(phone) {
  const p = String(phone || '');
  if (p.length < 7) return p;
  return p.slice(0, 3) + '****' + p.slice(-4);
}