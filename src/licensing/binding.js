'use strict';
/**
 * Ràng buộc công ty ↔ dữ liệu: lần đầu dùng giấy phép trên một bộ dữ liệu, mã số thuế (MST) của công ty trong giấy phép được ghi vào
 * CSDL (settings 'company_binding', đi theo bản sao lưu). Từ đó cập nhật/cấp lại giấy phép hoặc phục hồi mật khẩu quản trị phải CÙNG MST,
 * để giấy phép của công ty khác không mở được dữ liệu công ty này. So sánh theo 10 số đầu của MST (mã chi nhánh -NNN bỏ qua).
 */
const fs = require('node:fs');
const { LicenseError } = require('./protocol');

const MST_RE = /^\d{10}(-\d{3})?$/;

/** Chuẩn hóa MST: bỏ khoảng trắng, dấu chấm; trả null nếu sai định dạng. */
function normalizeMst(value) {
  const v = String(value == null ? '' : value).replace(/[\s.]/g, '');
  return MST_RE.test(v) ? v : null;
}
const mstCore = (mst) => (normalizeMst(mst) || '').slice(0, 10);

/**
 * Đối chiếu công ty của giấy phép với ràng buộc của dữ liệu.
 * @returns {{ok: true, bind: boolean}|{ok: false, message: string, code: 'MST'}} bind=true: dữ liệu chưa ràng buộc → ghi MST này.
 */
function checkBinding(binding, company) {
  const lic = mstCore(company && company.ma_so_thue);
  if (!lic) return { ok: false, code: 'MST', message: 'Giấy phép chưa có mã số thuế hợp lệ của công ty. Nhờ HAK nhập MST (10 hoặc 13 số) rồi cấp lại mã và file.' };
  if (!binding || !mstCore(binding.mst)) return { ok: true, bind: true };
  if (mstCore(binding.mst) === lic) return { ok: true, bind: false };
  return { ok: false, code: 'MST', message: `Giấy phép thuộc công ty có MST ${normalizeMst(company.ma_so_thue)}${company.ten ? ` (${company.ten})` : ''}, nhưng dữ liệu hiện có thuộc MST ${binding.mst}${binding.ten ? ` (${binding.ten})` : ''}. Chỉ được cập nhật bằng giấy phép CÙNG mã số thuế. Muốn dùng công ty khác, chọn “Cài mới” (dữ liệu cũ được giữ riêng).` };
}

/**
 * Đọc "danh tính công ty" của dữ liệu trực tiếp từ file CSDL (chỉ đọc, không chạy migration) — dùng khi CSDL chưa được app mở
 * (Setup, kích hoạt lúc khởi động). binding = MST ghi bởi giấy phép; legacy = thông tin công ty NHẬP TAY trước khi có giấy phép (nếu có MST).
 */
function readDataIdentity(dbFile) {
  const none = { binding: null, legacy: null };
  if (!dbFile || !fs.existsSync(dbFile)) return none;
  let raw = null;
  try {
    try { const Better = require('better-sqlite3'); raw = new Better(dbFile, { readonly: true, fileMustExist: true }); }
    catch { const { DatabaseSync } = require('node:sqlite'); raw = new DatabaseSync(dbFile, { readOnly: true }); }
    const get = (key) => { const row = raw.prepare('SELECT value_json FROM settings WHERE key=?').get(key); try { return row ? JSON.parse(row.value_json) : null; } catch { return null; } };
    const b = get('company_binding'); const co = get('company');
    const mst = co && normalizeMst(co.ma_so_thue);
    return { binding: b && typeof b.mst === 'string' ? b : null, legacy: mst ? { mst, ten: String(co.ten || '') } : null };
  } catch { return none; } finally { try { raw && raw.close(); } catch { /* đã đóng */ } }
}
const readBindingFile = (dbFile) => readDataIdentity(dbFile).binding;

/** Thông tin công ty NHẬP TAY cũ (trước giấy phép) có MST khác giấy phép → cảnh báo trước khi gắn dữ liệu với MST của giấy phép. */
function checkLegacy(legacy, company) {
  const lic = mstCore(company && company.ma_so_thue);
  if (!legacy || !mstCore(legacy.mst) || !lic || mstCore(legacy.mst) === lic) return { ok: true };
  return { ok: false, code: 'LEGACY', message: `MST trong giấy phép (${normalizeMst(company.ma_so_thue)}${company.ten ? `, ${company.ten}` : ''}) KHÁC thông tin công ty đã nhập tay trong dữ liệu (MST ${legacy.mst}${legacy.ten ? `, ${legacy.ten}` : ''}). Nếu tiếp tục, dữ liệu này được gắn với MST của giấy phép và thông tin pháp lý cũ bị thay bằng thông tin trong giấy phép.` };
}

/**
 * Quyết định lúc khởi động (dùng cho main.js, có test):
 *  ok = mở bình thường | conflict = dữ liệu đã gắn MST khác (chỉ cho thoát hoặc dùng dữ liệu mới) |
 *  legacy = dữ liệu cũ nhập tay có MST khác (cho thoát / dùng dữ liệu mới / vẫn dùng giấy phép này).
 */
function startupDecision(identity, company) {
  const chk = checkBinding(identity.binding, company);
  if (!chk.ok) return { action: 'conflict', message: chk.message };
  if (!identity.binding) { const lg = checkLegacy(identity.legacy, company); if (!lg.ok) return { action: 'legacy', message: lg.message }; }
  return { action: 'ok' };
}

/** Ghi ràng buộc lần đầu (qua SettingsService). Không ghi đè ràng buộc đã có. */
function bindIfNeeded(settings, company, now = () => new Date()) {
  const r = checkBinding(settings.get('company_binding'), company);
  if (r.ok && r.bind) settings.set('company_binding', { mst: normalizeMst(company.ma_so_thue), ten: company.ten || '', at: now().toISOString() });
  return r;
}

module.exports = { normalizeMst, mstCore, checkBinding, checkLegacy, startupDecision, readDataIdentity, readBindingFile, bindIfNeeded, LicenseError };
