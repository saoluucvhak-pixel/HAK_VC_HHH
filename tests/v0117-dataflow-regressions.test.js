'use strict';
/** v0.11.7: hồi quy luồng dữ liệu P0/P1 — số kiểu VN, phiên xem trước, cờ toàn vẹn, khóa đối chiếu, hoàn tác import, đơn vị hiển thị. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { xlsxBuffer } = require('./helpers/xlsx');
const { createApp } = require('../src/app');
const { parseNumber } = require('../src/utils/vnNumber');
const ps = require('../src/utils/previewStore');
const { weightProblem } = require('../src/utils/weight');
const { auditAnomalies } = require('../src/services/TimeAnomalyService');

const H = ['Số phiếu', 'Biển số', 'Nơi xuất', 'Giờ cân 1', 'Giờ cân 2', 'Cân 1', 'Cân 2', 'KL hàng'];

function insertPhieu(app, over = {}) {
  const p = { so_phieu: '00007', bien_so: '92H-00903', noi_xuat: 'Kho', can_lan_1: 30000, can_lan_2: 13000, kl_hang_kg: 17000,
    ngay_gio_can_1: '2026-10-01T08:00:00', ngay_gio_can_2: '2026-10-01T08:30:00', business_key: '00007|KHO', ...over };
  return app.db.run(`INSERT INTO phieu_can(so_phieu, ngay_gio_can_1, ngay_gio_can_2, bien_so_goc, bien_so, bien_so_chuan,
    can_lan_1, can_lan_2, kl_hang_kg, noi_xuat_goc, business_key, strong_key, fingerprint, trang_thai_duyet, trang_thai_doi_chieu)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'DA_DUYET',?)`,
    [p.so_phieu, p.ngay_gio_can_1, p.ngay_gio_can_2, p.bien_so, p.bien_so, '92H00903', p.can_lan_1, p.can_lan_2, p.kl_hang_kg,
      p.noi_xuat, p.business_key, 'strong-' + p.business_key, 'fp-' + p.business_key, p.trang_thai_doi_chieu || 'CHUA_DOI_CHIEU']).id;
}

test('parseNumber: "." là thập phân khi chuỗi kiểu JS; chuỗi kiểu VN bỏ ngăn nghìn; rác thì NaN', () => {
  assert.equal(parseNumber('1.234.567,89'), 1234567.89);
  assert.equal(parseNumber('1.000.000'), 1000000);
  assert.equal(parseNumber('38,563'), 38.563);
  assert.equal(parseNumber('38.563'), 38.563);
  assert.equal(parseNumber('-12.5'), -12.5);
  assert.equal(parseNumber(19250), 19250);
  for (const v of ['', null, undefined, 'abc', NaN, Infinity]) assert.ok(Number.isNaN(parseNumber(v)), String(v));
});

test('phiên xem trước: quá hạn thì tự xóa; vượt giới hạn thì bỏ phiên cũ nhất', () => {
  const m = new Map();
  ps.setPreview(m, 'hết-hạn', { x: 1 }, { ttlMs: 1000 });
  m.get('hết-hạn').createdAt -= 5000;
  assert.equal(ps.getPreview(m, 'hết-hạn', { ttlMs: 1000 }), undefined);
  for (let i = 0; i < ps.PREVIEW_MAX + 2; i++) ps.setPreview(m, 't' + i, { i });
  assert.equal(m.size, ps.PREVIEW_MAX);
  assert.equal(ps.getPreview(m, 't0'), undefined);
  assert.equal(ps.getPreview(m, 't' + (ps.PREVIEW_MAX + 1)).i, ps.PREVIEW_MAX + 1);
});

test('thông báo KL và tara dùng số kiểu VN (không phụ thuộc locale của máy)', () => {
  assert.match(weightProblem(500, { min_kg: 1000, max_kg: 100000 }), /ngưỡng tối thiểu 1\.000 kg/);
  assert.match(weightProblem(150000), /vượt 100\.000 kg\/chuyến/);
  const v = { bien_so: '92H-00903', bien_so_chuan: '92H00903' };
  const { issues } = auditAnomalies([
    { ...v, id: 1, ngay_gio_can_1: '2026-10-01T08:00:00', ngay_gio_can_2: '2026-10-01T08:05:00', can_lan_1: 10000, can_lan_2: 25000, kl_hang_kg: 15000 },
    { ...v, id: 2, ngay_gio_can_1: '2026-10-01T08:30:00', ngay_gio_can_2: '2026-10-01T08:35:00', can_lan_1: 11200, can_lan_2: 36200, kl_hang_kg: 25000 },
  ]);
  assert.ok(issues.some((i) => i.flags.some((f) => f.code === 'TARA_DRIFT' && f.text.includes('(1.200 kg so với chuyến trước)'))), JSON.stringify(issues));
});

test('sửa phiếu: trùng business_key với phiếu đang hoạt động bị chặn; đổi trường đối chiếu thì về CHUA_DOI_CHIEU', (t) => {
  const app = createApp({ dbFile: ':memory:', driver: 'node:sqlite' });
  t.after(() => app.close());
  insertPhieu(app);
  // dòng có khóa cũ lệch (00008|KHO) nhưng số phiếu thật là 00007: sửa làm khóa tính lại trùng với phiếu a
  const b = insertPhieu(app, { so_phieu: '00007', business_key: '00008|KHO' });
  assert.throws(() => app.tickets.update(b, { kl_hang_kg: 16000, can_lan_2: 14000 }, 'thử'), /trùng khóa.*#/);
  assert.equal(app.tickets.get(b).kl_hang_kg, 17000);

  const c = insertPhieu(app, { so_phieu: '00009', business_key: '00009|KHO', trang_thai_doi_chieu: 'KHOP' });
  app.tickets.update(c, { tai_xe: 'Không đổi số liệu' }, 'ghi chú');
  app.tickets.update(c, { can_lan_1: 30000 }, 'lưu lại cân 1');
  assert.equal(app.tickets.get(c).trang_thai_doi_chieu, 'KHOP');
  app.tickets.update(c, { kl_hang_kg: 16000, can_lan_2: 14000 }, 'sửa KL');
  assert.equal(app.tickets.get(c).trang_thai_doi_chieu, 'CHUA_DOI_CHIEU');
});

test('toàn vẹn: phát hiện trùng khóa đang hoạt động (khi thiếu chỉ mục) và phiếu OK thiếu đơn giá', (t) => {
  const app = createApp({ dbFile: ':memory:', driver: 'node:sqlite' });
  t.after(() => app.close());
  insertPhieu(app, { so_phieu: '00011', business_key: 'DUP|KHO' });
  app.db.run('DROP INDEX ux_phieu_business_key');
  insertPhieu(app, { so_phieu: '00011', business_key: 'DUP|KHO' });
  const gia = insertPhieu(app, { so_phieu: '00012', business_key: 'GIA|KHO' });
  app.db.run(`UPDATE phieu_can SET trang_thai_tinh_gia='OK', bang_gia_id=NULL, don_gia=NULL WHERE id=?`, [gia]);
  const { checks } = app.integrity.check();
  const byId = Object.fromEntries(checks.map((c) => [c.id, c]));
  assert.equal(byId.PHIEU_TRUNG_KHOA.count, 1);
  assert.equal(byId.PHIEU_TRUNG_KHOA.severity, 'LOI');
  assert.equal(byId.GIA_OK_THIEU_DON_GIA.count, 1);
  assert.equal(byId.GIA_OK_THIEU_DON_GIA.sample[0].id, gia);
});

test('hoàn tác import: phiếu được khôi phục về CHUA_DOI_CHIEU và bị chặn khi đợt đã khóa', async (t) => {
  const app = createApp({ dbFile: ':memory:', driver: 'node:sqlite' });
  t.after(() => app.close());
  const dot = app.db.run(`INSERT INTO dot_van_chuyen(ma_dot, trang_thai) VALUES ('DD-HOAN-TAC', 'MO')`).id;
  const open = async (rows) => {
    const o = await app.imports.open({ buffer: await xlsxBuffer([H, ...rows]), fileName: 'f.xlsx' });
    const si = app.imports.sheetInfo(o.token, o.suggestedSheet);
    app.imports.preview(o.token, { sheetName: si.sheetName, headerRow: si.headerRow, mapping: si.mapping, dotId: dot });
    return { commit: () => app.imports.commit(o.token, {}) };
  };
  const row = (kl) => ['00021', '43H-00021', 'Kho', '02/10/2026 10:00', '02/10/2026 10:30', 30000, 30000 - kl, kl];
  (await open([row(17000)])).commit();
  const id = app.db.get(`SELECT id FROM phieu_can WHERE so_phieu='00021' AND trang_thai='ACTIVE'`).id;
  const batch = (await open([row(16000)])).commit();
  app.imports.resolveReview(app.imports.pendingReviews().find((r) => r.phieu_can_id === id).id, 'UPDATE', 'theo file mới');
  app.db.run(`UPDATE phieu_can SET trang_thai_doi_chieu='KHOP' WHERE id=?`, [id]);

  app.db.run(`UPDATE dot_van_chuyen SET trang_thai='KHOA' WHERE id=?`, [dot]);
  assert.throws(() => app.imports.undoBatch(batch.batchId, 'thử'), /đợt đã khóa/);
  assert.equal(app.tickets.get(id).kl_hang_kg, 16000);

  app.db.run(`UPDATE dot_van_chuyen SET trang_thai='MO' WHERE id=?`, [dot]);
  app.imports.undoBatch(batch.batchId, 'hoàn tác');
  assert.equal(app.tickets.get(id).kl_hang_kg, 17000);
  assert.equal(app.tickets.get(id).trang_thai_doi_chieu, 'CHUA_DOI_CHIEU');
  assert.ok(app.db.get(`SELECT id FROM audit_log WHERE action='RESET_DOI_CHIEU' AND entity_id=?`, [id]));
});

test('đối chiếu: sau khi chạy xong, phiên xem trước bị giải phóng; chạy lại phải chọn lại file', async (t) => {
  const app = createApp({ dbFile: ':memory:', driver: 'node:sqlite' });
  t.after(() => app.close());
  const rows = [['STT', 'Số phiếu', 'Biển số', 'Ngày', 'KL (kg)', 'Đơn giá', 'Thành tiền'], [1, '00031', '43H-00031', '2026-10-01', 15000, 200000, 3000000]];
  const op = await app.recon.open({ buffer: await xlsxBuffer(rows, 'BangKe'), fileName: 'doi-tac.xlsx' });
  const info = app.recon.sheetInfo(op.token, op.suggestedSheet);
  const params = { ten: 'Đợt kiểm', sheetName: info.sheetName, headerRow: info.headerRow, mapping: info.mapping, tolMoney: 1 };
  assert.ok(app.recon.run(op.token, params).batchId);
  assert.equal(app.recon.previews.has(op.token), false);
  assert.throws(() => app.recon.run(op.token, params), /hết hạn/);
});
