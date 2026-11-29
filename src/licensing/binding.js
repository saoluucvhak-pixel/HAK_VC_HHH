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

/** Đọc ràng buộc trực tiếp từ file CSDL (chỉ đọc, không chạy migration) — dùng khi CSDL chưa được app mở (Setup, kích hoạt lúc khởi động). */
function readBindingFile(dbFile) {
  if (!dbFile || !fs.existsSync(dbFile)) return null;
  let raw = null;
  try {
    try { const Better = require('better-sqlite3'); raw = new Better(dbFile, { readonly: true, fileMustExist: true }); }
    catch { const { DatabaseSync } = require('node:sqlite'); raw = new DatabaseSync(dbFile, { readOnly: true }); }
    const row = raw.prepare("SELECT value_json FROM settings WHERE key='company_binding'").get();
    const v = row ? JSON.parse(row.value_json) : null;
    return v && typeof v.mst === 'string' ? v : null;
  } catch { return null; } finally { try { raw && raw.close(); } catch { /* đã đóng */ } }
}

/** Ghi ràng buộc lần đầu (qua SettingsService). Không ghi đè ràng buộc đã có. */
function bindIfNeeded(settings, company, now = () => new Date()) {
  const r = checkBinding(settings.get('company_binding'), company);
  if (r.ok && r.bind) settings.set('company_binding', { mst: normalizeMst(company.ma_so_thue), ten: company.ten || '', at: now().toISOString() });
  return r;
}

module.exports = { normalizeMst, mstCore, checkBinding, readBindingFile, bindIfNeeded, LicenseError };
