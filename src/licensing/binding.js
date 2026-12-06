'use strict';
/**
 * Ràng buộc công ty ↔ dữ liệu (Master V3.3):
 * - Chuẩn hóa MST canonical đầy đủ: 10 số hoặc 10-3 (13 số liền tự chuyển 10-3, giữ số 0 đầu).
 * - KHÔNG tự gộp hoặc tách chi nhánh theo 10 số đầu: 0123456789 và 0123456789-001 là hai định danh độc lập.
 * - Đọc danh tính dữ liệu ở chế độ chỉ đọc (preflight) trước khi mở/migrate DB, phân biệt MISSING vs CORRUPT.
 */
const fs = require('node:fs');
const crypto = require('node:crypto');
const { LicenseError } = require('./protocol');

const MST_RE = /^\d{10}(-\d{3})?$/;

/** Chuẩn hóa MST canonical: bỏ khoảng trắng, dấu chấm; 13 số liền → 10-3; giữ số 0 đầu; sai định dạng → null. */
function normalizeMst(value) {
  let v = String(value == null ? '' : value).replace(/[\s.]/g, '');
  if (/^\d{13}$/.test(v)) v = `${v.slice(0, 10)}-${v.slice(10)}`;
  return MST_RE.test(v) ? v : null;
}

/** @deprecated Chỉ giữ để tương thích helper cũ, KHÔNG dùng để gộp chi nhánh trong binding/registry V3.3. */
const mstCore = (mst) => (normalizeMst(mst) || '').slice(0, 10);

/** Khóa định danh canonical cho binding và registry (đầy đủ 10 hoặc 10-3). */
const canonicalMstKey = (mst) => normalizeMst(mst) || '';

/**
 * Đối chiếu công ty của giấy phép với ràng buộc của dữ liệu theo MST canonical đầy đủ.
 * @returns {{ok: true, bind: boolean}|{ok: false, message: string, code: 'MST'}}
 */
function checkBinding(binding, company) {
  const lic = canonicalMstKey(company && company.ma_so_thue);
  if (!lic) return { ok: false, code: 'MST', message: 'Giấy phép chưa có mã số thuế hợp lệ của công ty. Nhờ HAK nhập MST (10 hoặc 13 số) rồi cấp lại mã và file.' };
  const boundMst = binding ? canonicalMstKey(binding.mst) : '';
  if (!boundMst) return { ok: true, bind: true };
  if (boundMst === lic) return { ok: true, bind: false };
  return {
    ok: false,
    code: 'MST',
    message: `Giấy phép thuộc công ty có MST ${lic}${company.ten ? ` (${company.ten})` : ''}, nhưng dữ liệu hiện có thuộc MST ${boundMst}${binding.ten ? ` (${binding.ten})` : ''}. Chỉ được cập nhật bằng giấy phép CÙNG mã số thuế (phân biệt cả mã chi nhánh). Muốn dùng công ty khác, chọn “Cài mới” (dữ liệu cũ được giữ riêng).`,
  };
}

/**
 * Đọc "danh tính công ty" trực tiếp từ file CSDL ở chế độ chỉ đọc (không tạo file, không WAL, không chạy migration).
 * Phân biệt rõ MISSING (chưa có file) và CORRUPT (file hỏng / không phải SQLite hợp lệ).
 */
function readDataIdentity(dbFile) {
  if (!dbFile || !fs.existsSync(dbFile)) {
    return { status: 'MISSING', binding: null, legacy: null, databaseId: null, schemaVersion: null };
  }
  let raw = null;
  try {
    try {
      const Better = require('better-sqlite3');
      raw = new Better(dbFile, { readonly: true, fileMustExist: true });
    } catch {
      const { DatabaseSync } = require('node:sqlite');
      raw = new DatabaseSync(dbFile, { readOnly: true });
    }
    const get = (key) => {
      const row = raw.prepare('SELECT value_json FROM settings WHERE key=?').get(key);
      try { return row ? JSON.parse(row.value_json) : null; } catch { return null; }
    };
    const b = get('company_binding');
    const co = get('company');
    const dbIdRow = get('database_id');
    const authRow = raw.prepare("SELECT value_json FROM settings WHERE key='phan_quyen'").get();
    let accountMode = null;
    try {
      const auth = authRow ? JSON.parse(authRow.value_json) : { enabled: false };
      if (auth?.enabled === true) accountMode = 'account';
      else if (auth?.enabled === false && auth.setupRequired !== true) accountMode = 'single';
    } catch { /* Launcher không cấp quyền nếu không đọc được chế độ */ }
    const mst = co && normalizeMst(co.ma_so_thue);
    let schemaVersion = null;
    try {
      const sv = raw.prepare('SELECT MAX(version) v FROM schema_version').get();
      schemaVersion = sv ? Number(sv.v) : null;
    } catch {
      schemaVersion = null;
    }
    const normB = b && typeof b.mst === 'string' ? { ...b, mst: normalizeMst(b.mst) || b.mst } : null;
    return {
      status: 'OK',
      binding: normB,
      legacy: mst ? { mst, ten: String(co.ten || '') } : null,
      databaseId: typeof dbIdRow === 'string' ? dbIdRow : (dbIdRow && dbIdRow.id ? dbIdRow.id : null),
      schemaVersion, accountMode,
    };
  } catch (e) {
    return { status: 'CORRUPT', error: e.message, binding: null, legacy: null, databaseId: null, schemaVersion: null };
  } finally {
    try { raw && raw.close(); } catch { /* đã đóng */ }
  }
}

const readBindingFile = (dbFile) => readDataIdentity(dbFile).binding;

/** Thông tin công ty NHẬP TAY cũ (trước giấy phép) có MST khác giấy phép → cảnh báo trước khi gắn dữ liệu với MST của giấy phép. */
function checkLegacy(legacy, company) {
  const lic = canonicalMstKey(company && company.ma_so_thue);
  const leg = legacy ? canonicalMstKey(legacy.mst) : '';
  if (!leg || !lic || leg === lic) return { ok: true };
  return {
    ok: false,
    code: 'LEGACY',
    message: `MST trong giấy phép (${lic}${company.ten ? `, ${company.ten}` : ''}) KHÁC thông tin công ty đã nhập tay trong dữ liệu (MST ${leg}${legacy.ten ? `, ${legacy.ten}` : ''}). Nếu tiếp tục, dữ liệu này được gắn với MST của giấy phép và thông tin pháp lý cũ bị thay bằng thông tin trong giấy phép.`,
  };
}

/**
 * Quyết định lúc khởi động (dùng cho main.js, có test):
 *  ok | conflict | legacy | corrupt
 */
function startupDecision(identity, company) {
  if (identity && identity.status === 'CORRUPT') {
    return { action: 'corrupt', message: `Không đọc được dữ liệu CSDL hiện tại (tệp hỏng hoặc sai định dạng): ${identity.error || ''}` };
  }
  const chk = checkBinding(identity.binding, company);
  if (!chk.ok) return { action: 'conflict', message: chk.message };
  if (!identity.binding) {
    const lg = checkLegacy(identity.legacy, company);
    if (!lg.ok) return { action: 'legacy', message: lg.message };
  }
  return { action: 'ok' };
}

/** Ghi ràng buộc lần đầu (qua SettingsService). Không ghi đè ràng buộc đã có. */
function bindIfNeeded(settings, company, now = () => new Date()) {
  const r = checkBinding(settings.get('company_binding'), company);
  if (r.ok && r.bind) {
    settings.set('company_binding', { mst: normalizeMst(company.ma_so_thue), ten: company.ten || '', at: now().toISOString() });
  }
  return r;
}

/** Đảm bảo DB có database_id UUID v4 duy nhất (chỉ tạo nếu chưa có, không ghi đè). */
function ensureDatabaseId(settings) {
  let id = settings.get('database_id');
  if (!id) {
    id = crypto.randomUUID();
    if (typeof settings.setInternal === 'function') settings.setInternal('database_id', id);
    else settings.set('database_id', id);
  }
  return typeof id === 'string' ? id : id.id;
}

module.exports = {
  normalizeMst,
  mstCore,
  canonicalMstKey,
  checkBinding,
  checkLegacy,
  startupDecision,
  readDataIdentity,
  readBindingFile,
  bindIfNeeded,
  ensureDatabaseId,
  LicenseError,
};
