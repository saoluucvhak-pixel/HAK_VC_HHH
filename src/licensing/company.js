'use strict';
/**
 * Thông tin công ty nằm TRONG giấy phép HAK (tải trọng đã ký + mã hóa của file .haksetup), do HAK chọn ở HTML quản trị.
 * Đổi thông tin công ty = HAK cấp lại mã HAKA4 + file .haksetup. App chỉ ĐỌC, không sửa được.
 * Định dạng phẳng giống HTML quản trị: { TenCty, DiaChi, MST, SDT, ... }; các trường khác (Google Sheets…) VC Cost bỏ qua.
 */
const { LicenseError } = require('./protocol');
const { normalizeMst } = require('./binding');

// trường trong giấy phép → khóa trong cấu hình `company` của app (SettingsService)
const FIELDS = [
  { from: 'TenCty', to: 'ten', max: 200, required: true, label: 'Tên công ty' },
  { from: 'MST', to: 'ma_so_thue', max: 40, required: true, label: 'Mã số thuế' },
  { from: 'DiaChi', to: 'dia_chi', max: 300, required: true, label: 'Địa chỉ' },
  { from: 'SDT', to: 'dien_thoai', max: 40, required: true, label: 'Số điện thoại' },
];
const LOCKED_KEYS = FIELDS.map((f) => f.to);
const missing = (f) => (f.to === 'ma_so_thue' ? MST_MESSAGE : f.to === 'ten' ? 'Giấy phép chưa có thông tin công ty. Nhờ HAK chọn công ty rồi cấp lại mã và file.' : `Giấy phép chưa có ${f.label.toLowerCase()} của công ty. Nhờ HAK nhập đủ thông tin (tên, địa chỉ, MST, số điện thoại) rồi cấp lại mã và file.`);
const MST_MESSAGE = 'Giấy phép chưa có mã số thuế hợp lệ của công ty (10 hoặc 13 số). Nhờ HAK nhập MST rồi cấp lại mã và file.';
const CONTROL = /[\u0000-\u001f\u007f]/;

function parseCompany(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new LicenseError('Giấy phép chưa có thông tin công ty. Nhờ HAK chọn công ty rồi cấp lại mã và file.', 'COMPANY');
  const out = {};
  for (const f of FIELDS) {
    const raw = config[f.from];
    if (raw === undefined || raw === null) {
      if (f.required) throw new LicenseError(missing(f), 'COMPANY');
      out[f.to] = ''; continue;
    }
    if (typeof raw !== 'string' || raw.length > f.max || CONTROL.test(raw)) throw new LicenseError(`${f.label} trong giấy phép không hợp lệ.`, 'COMPANY');
    const v = raw.trim();
    if (f.required && !v) throw new LicenseError(missing(f), 'COMPANY');
    if (f.to === 'ma_so_thue') {   // MST dùng để đối chiếu với dữ liệu: bắt buộc đúng định dạng 10 hoặc 13 số
      const mst = normalizeMst(v);
      if (!mst) throw new LicenseError(MST_MESSAGE, 'COMPANY');
      out[f.to] = mst; continue;
    }
    out[f.to] = v;
  }
  return out;
}

module.exports = { parseCompany, LOCKED_KEYS, FIELDS };
