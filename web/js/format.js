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

export function maskPhone(phone) {
  const p = String(phone || '');
  if (p.length < 7) return p;
  return p.slice(0, 3) + '****' + p.slice(-4);
}