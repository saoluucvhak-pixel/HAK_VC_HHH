'use strict';
/** Thông tin công ty nằm trong giấy phép HAK: đọc đúng, khóa các trường, đổi công ty = cấp lại mã + file. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const L = require('../src/licensing');
const { parseCompany } = require('../src/licensing/company');
const { createRuntime } = require('../src/runtime');
const { newIssuer, issue, DEFAULT_COMPANY } = require('./helpers/test-issuer');

const MACHINE = L.fingerprint(() => ({ machine: 'GUID-C', serial: 'S-C' }));
const NOW = 1_800_000_000;
const code = (fn) => { try { fn(); } catch (e) { return e.code || e.message; } return null; };

function protector() {
  const key = crypto.randomBytes(32);
  return {
    encrypt: (b) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const e = Buffer.concat([c.update(b), c.final()]); return Buffer.concat([iv, c.getAuthTag(), e]); },
    decrypt: (b) => { const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); },
  };
}
function env() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vccomp-'));
  const issuer = newIssuer(); const clock = { now: NOW };
  const guard = new L.LicenseGuard({ file: path.join(dir, 'l.haklic'), protector: protector(), publicKey: issuer.x, machine: () => MACHINE, now: () => clock.now });
  const activate = (company, opts = {}) => { const en = guard.newEnrollment(); return en.accept(issue(issuer, en.wire, { issuedAt: NOW - 60, expiresAt: NOW + 86400 * 90, company, ...opts }).file); };
  return { dir, issuer, guard, clock, activate, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('parseCompany: đọc đủ 4 trường bắt buộc, bỏ trường lạ (Google Sheets…), cắt khoảng trắng, chuẩn hóa MST', () => {
  assert.deepEqual(parseCompany({ TenCty: '  Công ty A  ', MST: ' 0123456789 ', DiaChi: 'Quảng Ngãi', SDT: '0255 1', PhieuCan: 'https://docs.google.com/x', DNTT: 'y', XuatHang: 'z' }),
    { ten: 'Công ty A', ma_so_thue: '0123456789', dia_chi: 'Quảng Ngãi', dien_thoai: '0255 1' });
  assert.deepEqual(parseCompany({ TenCty: 'B', MST: '0123456789-001', DiaChi: 'Đ', SDT: '1' }), { ten: 'B', ma_so_thue: '0123456789-001', dia_chi: 'Đ', dien_thoai: '1' });
});

test('parseCompany: từ chối thiếu tên, tên rỗng, sai kiểu, quá dài, ký tự điều khiển, không phải đối tượng', () => {
  for (const bad of [{ TenCty: 'A', MST: '0123456789', SDT: '1' }, { TenCty: 'A', MST: '0123456789', DiaChi: 'x' }, { TenCty: 'A', MST: '0123456789', DiaChi: '  ', SDT: '1' }, { TenCty: 'A', MST: '0123456789', DiaChi: 'x', SDT: '   ' }, {}, { TenCty: '   ' }, { TenCty: 5 }, { TenCty: 'x'.repeat(201) }, { TenCty: 'A', MST: 'x'.repeat(41) }, { TenCty: 'A', MST: '0123456789', DiaChi: 'x'.repeat(301), SDT: '1' },
    { TenCty: 'A\nB', MST: '0123456789' }, { TenCty: 'A', MST: '0123456789', SDT: 'a\u0000b' }, { TenCty: 'A', MST: 12345 }, { TenCty: 'A' }, { TenCty: 'A', MST: '' }, { TenCty: 'A', MST: '12345' }, { TenCty: 'A', MST: 'abcdefghij' }, [], null, 'chuoi']) assert.equal(code(() => parseCompany(bad)), 'COMPANY', JSON.stringify(bad));
});

test('thiếu địa chỉ hoặc số điện thoại: thông báo nêu đúng mục còn thiếu và hướng dẫn cấp lại', () => {
  const base = { TenCty: 'A', MST: '0123456789', DiaChi: 'x', SDT: '1' };
  const msg = (c) => { try { parseCompany(c); } catch (e) { return e.message; } return null; };
  assert.match(msg({ ...base, DiaChi: '' }), /địa chỉ/); assert.match(msg({ ...base, SDT: undefined }), /số điện thoại/);
  assert.match(msg({ ...base, DiaChi: '' }), /cấp lại mã và file/);
  assert.equal(msg(base), null);
});

test('giấy phép mang công ty: check/summary trả đúng; mở lại sau khởi động; giấy phép {} cũ bị yêu cầu cấp lại', () => {
  const e = env();
  try {
    const r = e.activate(DEFAULT_COMPANY);
    assert.equal(r.company.ten, DEFAULT_COMPANY.TenCty);
    const c = e.guard.check();
    assert.equal(c.ok, true); assert.equal(c.company.ma_so_thue, DEFAULT_COMPANY.MST);
    assert.equal(e.guard.company().ten, DEFAULT_COMPANY.TenCty);
    const s = e.guard.summary();
    assert.equal(s.daysLeft, 90); assert.equal(s.expiresAt, NOW + 86400 * 90);
    // giấy phép {} (cấp trước khi có yêu cầu công ty) ghi thẳng vào kho → check phải đòi cấp lại, nói rõ lý do
    const old = env();
    try {
      const en = old.guard.newEnrollment();
      const file = issue(old.issuer, en.wire, { issuedAt: NOW - 60, expiresAt: NOW + 1000, company: { TenCty: 'tam', MST: '0123456789', DiaChi: 'd', SDT: '1' } }).file;
      en.accept(file);
      const en2 = old.guard.newEnrollment();
      old.guard._write({ v: 1, session: en2.session, authorization: issue(old.issuer, en2.wire, { issuedAt: NOW - 60, expiresAt: NOW + 1000, company: {} }).file.toString('base64') });
      const bad = old.guard.check();
      assert.equal(bad.ok, false); assert.equal(bad.code, 'COMPANY'); assert.match(bad.reason, /cấp lại mã và file/);
      assert.equal(old.guard.company(), null);
    } finally { old.done(); }
  } finally { e.done(); }
});

test('đổi công ty = cấp lại: yêu cầu mới + file mới thay thế; file của công ty khác/cũ không dùng lại được; thất bại giữ giấy phép cũ', () => {
  const e = env();
  try {
    e.activate(DEFAULT_COMPANY);
    const en = e.guard.newEnrollment();
    const next = issue(e.issuer, en.wire, { issuedAt: NOW - 60, expiresAt: NOW + 86400, company: { TenCty: 'Công ty B', MST: '0300000001', DiaChi: 'B', SDT: '2' } });
    const oldReq = e.guard.newEnrollment();                         // yêu cầu cũ hơn, bị thay thế
    assert.equal(code(() => oldReq.accept(next.file)), 'REQUEST', 'file của yêu cầu khác không nạp được');
    assert.equal(e.guard.check().company.ten, DEFAULT_COMPANY.TenCty, 'thất bại không đổi công ty');
    en.accept(next.file);
    assert.equal(e.guard.check().company.ten, 'Công ty B');
    assert.equal(e.guard.summary().daysLeft, 1);
    // mọi công ty HAK chọn đều mở được app: không có danh sách công ty trong app
    for (const name of ['Công ty C', 'Công ty D', 'HAK GROUP']) { const x = e.guard.newEnrollment(); x.accept(issue(e.issuer, x.wire, { issuedAt: NOW - 1, expiresAt: NOW + 500, company: { TenCty: name, MST: '0300000002', DiaChi: 'd', SDT: '1' } }).file); assert.equal(e.guard.check().company.ten, name); }
  } finally { e.done(); }
});

test('app: công ty từ giấy phép ghi đè 4 trường, khóa không sửa được qua settings.set, trường khác vẫn sửa được; app.info có license', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vccomp-rt-'));
  let company = { ten: 'Công ty từ giấy phép', ma_so_thue: '111', dia_chi: 'Địa chỉ GP', dien_thoai: '0999' };
  let lic = { company: { ten: company.ten }, expiresAt: NOW + 86400 * 5, daysLeft: 5 };
  const rt = createRuntime({ dataDir: dir, driver: 'node:sqlite', licenseCompany: () => company, licenseInfo: () => lic });
  try {
    await rt.ready;
    const call = (ch, a) => rt.dispatch(ch, a || {});
    assert.equal((await call('settings.all')).data.company.ten, 'Công ty từ giấy phép');
    const r = await call('settings.set', { key: 'company', value: { ten: 'TỰ SỬA', ma_so_thue: '000', dia_chi: 'x', dien_thoai: '1', dai_dien: 'Nguyễn A', chuc_vu: 'Giám đốc' } });
    assert.equal(r.ok, true, r.error);
    const got = (await call('settings.all')).data.company;
    assert.deepEqual([got.ten, got.ma_so_thue, got.dia_chi, got.dien_thoai], ['Công ty từ giấy phép', '111', 'Địa chỉ GP', '0999'], 'không sửa được trường khóa');
    assert.equal(got.dai_dien, 'Nguyễn A', 'trường người ký vẫn sửa được');
    const stored = rt.app.db.get(`SELECT value_json FROM settings WHERE key='company'`).value_json;
    assert.ok(!stored.includes('TỰ SỬA'), 'không lưu giá trị khóa vào CSDL');
    assert.equal(require('../src/print/documents').companyInfo(rt.app).ten, 'Công ty từ giấy phép', 'bảng kê/chứng từ in công ty theo giấy phép');
    assert.equal(require('../src/print/documents').companyInfo(rt.app).dai_dien, 'Nguyễn A');
    company = { ten: 'Công ty mới', ma_so_thue: '222', dia_chi: 'Mới', dien_thoai: '1' };   // HAK cấp lại → đổi ngay
    assert.equal(require('../src/print/documents').companyInfo(rt.app).ma_so_thue, '222');
    assert.deepEqual((await call('app.info')).data.license, lic);
  } finally { rt.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('không có giấy phép (dev/test): công ty sửa được như cũ và app.info.license = null', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vccomp-rt2-'));
  const rt = createRuntime({ dataDir: dir, driver: 'node:sqlite' });
  try {
    await rt.ready;
    assert.equal((await rt.dispatch('settings.set', { key: 'company', value: { ten: 'Tự nhập', ma_so_thue: '1' } })).ok, true);
    assert.equal((await rt.dispatch('settings.all', {})).data.company.ten, 'Tự nhập');
    assert.equal((await rt.dispatch('app.info', {})).data.license, null);
  } finally { rt.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
