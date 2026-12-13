'use strict';
/**
 * Phân tích số nhập ở giao diện — CÙNG quy tắc với src/utils/vnNumber.js parseNumber (backend), test tests/v0118-regressions.test.js giữ hai bên khớp nhau.
 * - "38.5", "38.563", "-12.5", "19250": chuỗi chuẩn JS, dấu "." là thập phân.
 * - "38,5", "19.250,5", "1.234.567,89", "1.000.000": kiểu Việt Nam — bỏ "." ngăn nghìn, đổi "," → ".".
 * - Chuỗi rác → NaN (không ném lỗi).
 */
(function (root) {
  function parseNumber(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
    if (v === null || v === undefined) return NaN;
    const s = String(v).replace(/\s/g, '');
    if (s === '') return NaN;
    if (/^[-+]?\d+(\.\d+)?$/.test(s)) return Number(s);
    if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^[-+]?\d+,\d+$/.test(s) || /^[-+]?\d+,$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
    return NaN;
  }
  root.VnNumber = { parseNumber };
  if (typeof module !== 'undefined' && module.exports) module.exports = { parseNumber };
})(typeof window !== 'undefined' ? window : globalThis);
