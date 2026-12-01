'use strict';
// Sổ công ty + kho giấy phép theo công ty + kiểm tra thư mục "Tạo dữ liệu mới" (không cần Electron).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CompanyRegistry, LicenseStore, validateNewDir, suggestDir, isCompanyDirMissing } = require('../src/licensing/registry');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vcreg-'));
const mkData = (d) => { fs.mkdirSync(path.join(d, 'data'), { recursive: true }); fs.writeFileSync(path.join(d, 'data', 'app.db'), 'x'); };

test('thêm/tra/cập nhật công ty theo MST canonical đầy đủ; chi nhánh -001 là hồ sơ độc lập (V3.3)', () => {
  const base = tmp(); const reg = new CompanyRegistry(path.join(base, 'boot'));
  assert.deepEqual(reg.list(), []);
  reg.upsert({ mst: '4300000000', ten: 'Cong ty A', dir: path.join(base, 'A') });
  assert.equal(reg.dirFor('4300000000-001'), null, 'chi nhánh -001 không bị gộp với trụ sở');
  reg.upsert({ mst: '4300000000-001', ten: 'Chi nhanh A1', dir: path.join(base, 'A1') });
  assert.equal(reg.list().length, 2);
  assert.equal(reg.get('4300000000').ten, 'Cong ty A');
  assert.equal(reg.get('4300000000-001').ten, 'Chi nhanh A1');
  reg.upsert({ mst: '0300000002', ten: 'Cong ty B', dir: path.join(base, 'B') });
  assert.equal(reg.list().length, 3);
  assert.throws(() => reg.upsert({ mst: '0300000002', ten: 'B', dir: path.join(base, 'A') }), /đã là dữ liệu của công ty/, 'một thư mục chỉ thuộc một công ty');
  assert.throws(() => reg.upsert({ mst: 'abc', ten: 'x', dir: base }), /Mã số thuế/);
  reg.touch('0300000002'); assert.equal(reg.last(), '0300000002'); assert.equal(reg.list()[0].key, '0300000002', 'công ty mở gần nhất lên đầu');
  const prevDbId = reg.get('0300000002').databaseId;
  assert.ok(prevDbId);
  reg.remove('0300000002'); assert.equal(reg.last(), null); assert.equal(reg.get('0300000002'), null);
  assert.equal(reg.getTombstone('0300000002').status, 'REMOVED');
  reg.upsert({ mst: '0300000002', ten: 'Cong ty B', dir: path.join(base, 'B') });
  assert.equal(reg.get('0300000002').databaseId, prevDbId, 'đăng ký lại tombstone giữ nguyên databaseId');
  fs.rmSync(base, { recursive: true, force: true });
});

test('file sổ hỏng → fail closed (RECOVERY_REQUIRED), không âm thầm trả sổ trống (TC-39)', () => {
  const base = tmp(); const reg = new CompanyRegistry(base);
  assert.deepEqual(reg.list(), []);
  fs.writeFileSync(reg.file, '{hỏng');
  assert.throws(() => reg.list(), /Sổ danh mục công ty bị hỏng/);
  assert.throws(() => reg.last(), /Sổ danh mục công ty bị hỏng/);
  fs.rmSync(base, { recursive: true, force: true });
});

test('validateNewDir: chấp nhận thư mục trống/mới; từ chối thư mục đã có dữ liệu, trùng/lồng nhau, gốc ổ đĩa, rỗng', () => {
  const base = tmp(); const reg = new CompanyRegistry(path.join(base, 'boot'));
  reg.upsert({ mst: '4300000000', ten: 'A', dir: path.join(base, 'A') }); mkData(path.join(base, 'A'));
  assert.equal(validateNewDir(path.join(base, 'B-moi'), reg).ok, true);
  assert.equal(fs.existsSync(path.join(base, 'B-moi')), true, 'tạo thư mục khi hợp lệ');
  assert.match(validateNewDir(path.join(base, 'A'), reg).error, /trùng hoặc lồng/);
  assert.match(validateNewDir(path.join(base, 'A', 'con'), reg).error, /trùng hoặc lồng/);
  assert.match(validateNewDir(base, reg).error, /trùng hoặc lồng/, 'thư mục chứa thư mục dữ liệu khác');
  const hasDb = path.join(base, 'Cu'); mkData(hasDb);
  assert.match(validateNewDir(hasDb, reg).error, /đã có dữ liệu/);
  assert.match(validateNewDir(path.join(base, 'X'), reg, [path.join(base, 'X')]).error, /trùng hoặc lồng/, 'thư mục cần tránh');
  assert.match(validateNewDir('', reg).error, /Chưa chọn/);
  assert.match(validateNewDir(path.parse(base).root, reg).error, /gốc/);
  fs.rmSync(base, { recursive: true, force: true });
});

test('suggestDir gắn canonical MST; LicenseStore lưu/đặt lại đúng bản của từng công ty', () => {
  assert.equal(suggestDir('/d/VCCost', '4300000000-001'), '/d/VCCost-4300000000-001');
  const base = tmp(); const active = path.join(base, 'lic', 'license.haklic'); const st = new LicenseStore(active);
  fs.mkdirSync(path.dirname(active), { recursive: true });
  fs.writeFileSync(active, 'GP-A'); st.save('4300000000');
  fs.writeFileSync(active, 'GP-B'); st.save('0300000002');
  assert.equal(st.has('4300000000'), true); assert.equal(st.has('0900000000'), false);
  st.activate('4300000000'); assert.equal(fs.readFileSync(active, 'utf8'), 'GP-A');
  st.activate('0300000002'); assert.equal(fs.readFileSync(active, 'utf8'), 'GP-B');
  assert.equal(fs.readdirSync(st.dir).filter((f) => f.endsWith('.tmp')).length, 0, 'không để lại file tạm');
  fs.rmSync(base, { recursive: true, force: true });
});

test('thư mục dữ liệu mặc định chưa tạo (lần chạy đầu sau cài) KHÔNG bị coi là mất; thư mục khác không còn thì là mất', () => {
  const def = path.join(os.tmpdir(), 'vc-khong-co', 'VCCost');
  assert.equal(isCompanyDirMissing(def, def, () => false), false, 'mặc định chưa tồn tại → app tạo mới, không báo lỗi');
  assert.equal(isCompanyDirMissing(def.toUpperCase(), def, () => false), false, 'so sánh không phân biệt hoa thường (Windows)');
  assert.equal(isCompanyDirMissing(path.join(os.tmpdir(), 'USB', 'B'), def, () => false), true, 'thư mục tự chọn không còn → báo mất');
  assert.equal(isCompanyDirMissing(path.join(os.tmpdir(), 'USB', 'B'), def, () => true), false, 'tồn tại → không mất');
});
