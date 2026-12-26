// 展示格式化工具：金额一律以「分」为输入，避免浮点误差。
function formatMoney(fen) {
  const n = Math.round(Number(fen) || 0);
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const yuan = Math.floor(abs / 100);
  const cent = abs % 100;
  return sign + yuan + '.' + (cent < 10 ? '0' + cent : String(cent));
}

function pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return pad2(m) + ':' + pad2(s);
}

function formatTime(ts) {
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

module.exports = { formatMoney, formatCountdown, formatTime };