'use strict';
/**
 * Đọc số và ngày nghiệp vụ phía giao diện — CÙNG quy tắc với backend (src/utils/vnNumber.js parseNumber):
 * - "38.563" / "-12.5" / "19250": chuỗi kiểu JS, dấu "." là thập phân.
 * - "38,5" / "1.234.567,89" / "1.000.000": chuỗi kiểu VN, bỏ "." ngăn nghìn rồi đổi "," → ".".
 * - Chuỗi rác / rỗng → NaN (không ném lỗi).
 * Nạp trong trình duyệt thành window.VNNumber; trong Node dùng được bằng require() (để kiểm thử khớp backend).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VNNumber = api;
}(typeof self !== 'undefined' ? self : this, () => {
  function parseNumber(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    if (v === null || v === undefined) return NaN;
    const s = String(v).replace(/\s/g, '');
    if (s === '') return NaN;
    if (/^[-+]?\d+(\.\d+)?$/.test(s)) return Number(s);
    if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^[-+]?\d+,\d+$/.test(s) || /^[-+]?\d+,$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
    return NaN;
  }

  /** Ngày hôm nay theo giờ máy (giờ Việt Nam), dạng YYYY-MM-DD — không dùng toISOString (giờ UTC lệch 7 tiếng). */
  function todayLocal(d = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  return { parseNumber, todayLocal };
}));
