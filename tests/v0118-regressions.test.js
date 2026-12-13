'use strict';
/** v0.11.8: hồi quy lỗi biên — đối chiếu tự về Chưa đối chiếu khi tính lại đổi tiền, áp dụng bảng tính bỏ tuyến trùng ngày, số kiểu VN trên giao diện, ngày mặc định theo giờ VN. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createApp, SEED_DIR } = require('../src/app');
const { parseNumber } = require('../src/utils/vnNumber');
const { todayLocal } = require('../src/utils/datetime');
const VN = require('../renderer/vn-number');

const SAMPLE = path.join(__dirname, 'fixtures', 'sample-v47.xlsx');
const seed = JSON.parse(fs.readFileSync(path.join(SEED_DIR, 'sample-v47.json'), 'utf8'));
const R = path.join(__dirname, '..', 'renderer');

async function seededApp() {
  const app = createApp({ dbFile: ':memory:', driver: 'node:sqlite' });
  app.seed.load(seed);
  const vp = await app.vehicleImport.preview({ filePath: SAMPLE });
  app.vehicleImport.commit(vp.token);
  const o = await app.imports.open({ filePath: SAMPLE });
  const si = app.imports.sheetInfo(o.token, o.suggestedSheet);
  const dot = app.db.get(`SELECT id FROM dot_van_chuyen WHERE ma_dot='PON-V47'`);
  app.imports.preview(o.token, { sheetName: si.sheetName, headerRow: si.headerRow, mapping: si.mapping, dotId: dot.id });
  app.imports.commit(o.token, {});
  return app;
}
const resets = (app, id) => app.db.all(`SELECT * FROM audit_log WHERE action='RESET_DOI_CHIEU' AND entity='phieu_can' AND entity_id=?`, [id]);
const pricedTickets = (app, n) => app.db.all(`SELECT * FROM phieu_can WHERE trang_thai='ACTIVE' AND trang_thai_tinh_gia='OK' AND chot_ky_id IS NULL ORDER BY id LIMIT ?`, [n]);

test('Mục 1: tính lại làm đổi đơn giá/tổng tiền → phiếu KHOP/LECH về CHUA_DOI_CHIEU + audit; không đổi tiền thì giữ KHOP', async (t) => {
  const app = await seededApp();
  t.after(() => app.close());
  const [a, b] = pricedTickets(app, 2);
  assert.ok(a && b, 'mẫu V.47 phải có phiếu đã tính giá');
  app.db.run(`UPDATE phieu_can SET trang_thai_doi_chieu='KHOP' WHERE id=?`, [a.id]);
  app.db.run(`UPDATE phieu_can SET trang_thai_doi_chieu='LECH' WHERE id=?`, [b.id]);

  // Tính lại không đổi gì → giữ nguyên kết quả đối chiếu, không ghi audit
  app.cost.recalc({ ids: [a.id, b.id] });
  assert.equal(app.tickets.get(a.id).trang_thai_doi_chieu, 'KHOP');
  assert.equal(app.tickets.get(b.id).trang_thai_doi_chieu, 'LECH');
  assert.equal(resets(app, a.id).length, 0);

  // Bảng giá đang dùng đổi đơn giá → tính lại đổi đơn giá & tổng tiền → phải đối chiếu lại
  app.db.run('UPDATE bang_gia_van_chuyen SET don_gia_ap_dung = don_gia_ap_dung * 2 WHERE id IN (?, ?)', [a.bang_gia_id, b.bang_gia_id]);
  app.cost.recalc({ ids: [a.id, b.id] });
  for (const [x, cu] of [[a, 'KHOP'], [b, 'LECH']]) {
    const now = app.tickets.get(x.id);
    assert.notEqual(now.tong_tien, x.tong_tien);
    assert.equal(now.trang_thai_doi_chieu, 'CHUA_DOI_CHIEU');
    const log = resets(app, x.id);
    assert.equal(log.length, 1);
    assert.deepEqual(JSON.parse(log[0].old_value), { trang_thai_doi_chieu: cu });
    assert.deepEqual(JSON.parse(log[0].new_value), { trang_thai_doi_chieu: 'CHUA_DOI_CHIEU' });
    assert.match(log[0].note, /số tiền\/đơn giá/);
  }
});

test('Mục 1: tính lại làm đổi đơn vị vận chuyển → về CHUA_DOI_CHIEU, lý do ghi "đơn vị vận chuyển"', async (t) => {
  const app = await seededApp();
  t.after(() => app.close());
  const [a] = pricedTickets(app, 1);
  const other = app.db.get('SELECT id FROM don_vi_van_chuyen WHERE id<>? ORDER BY id LIMIT 1', [a.don_vi_van_chuyen_id]);
  assert.ok(other, 'cần ít nhất 2 đơn vị vận chuyển');
  // phiếu lưu đơn vị cũ (vd trước khi sửa lịch sử xe–đơn vị) và đã đối chiếu; tính lại trả về đơn vị đúng
  app.db.run(`UPDATE phieu_can SET don_vi_van_chuyen_id=?, trang_thai_doi_chieu='KHOP' WHERE id=?`, [other.id, a.id]);
  app.cost.recalc({ ids: [a.id] });
  const now = app.tickets.get(a.id);
  assert.equal(now.don_vi_van_chuyen_id, a.don_vi_van_chuyen_id);
  assert.equal(now.trang_thai_doi_chieu, 'CHUA_DOI_CHIEU');
  assert.match(resets(app, a.id)[0].note, /đơn vị vận chuyển/);
});

test('Mục 1: sửa loại hàng trên phiếu đã đối chiếu → CHUA_DOI_CHIEU', async (t) => {
  const app = await seededApp();
  t.after(() => app.close());
  const [a] = pricedTickets(app, 1);
  app.db.run(`UPDATE phieu_can SET trang_thai_doi_chieu='KHOP' WHERE id=?`, [a.id]);
  app.tickets.update(a.id, { loai_hang: 'KEO-THU' }, 'đổi loại hàng');
  assert.equal(app.tickets.get(a.id).trang_thai_doi_chieu, 'CHUA_DOI_CHIEU');
});

test('Mục 2: tuyến đã có bảng giá mở đúng ngày áp dụng → xem trước đánh dấu bỏ qua, áp dụng vẫn tạo cho tuyến còn lại', async (t) => {
  const app = await seededApp();
  t.after(() => app.close());
  const NGAY = '2026-10-08';
  const before = app.price.previewApplySheet({ ngay_ap_dung: NGAY, gia_dau: 25000 });
  const ok = before.items.filter((i) => !i.skip);
  assert.ok(ok.length >= 2, 'mẫu cần ít nhất 2 tuyến điều chỉnh theo dầu');
  const trung = ok[0];
  const ruleId = app.price.createVersion({ tuyen_id: trung.tuyen_id, tu_ngay: NGAY, ghi_chu: 'giá mở sẵn đúng ngày' });
  const ma = app.db.get('SELECT ma_bang_gia FROM bang_gia_van_chuyen WHERE id=?', [ruleId]).ma_bang_gia;

  const pv = app.price.previewApplySheet({ ngay_ap_dung: NGAY, gia_dau: 25000 });
  const item = pv.items.find((i) => i.tuyen_id === trung.tuyen_id);
  assert.equal(item.skip, `Đã có bảng giá ${ma} bắt đầu đúng ngày áp dụng ${NGAY}`);
  assert.equal(pv.items.filter((i) => !i.skip).length, ok.length - 1);

  const res = app.price.applySheet({ ngay_ap_dung: NGAY, gia_dau: 25000 });
  assert.equal(res.created, ok.length - 1);
  assert.ok(res.skipped.some((s) => s.tuyen_id === trung.tuyen_id && /đúng ngày áp dụng/.test(s.skip)));
  // bảng giá mở sẵn của tuyến bị bỏ qua không bị đụng tới
  assert.equal(app.db.get(`SELECT COUNT(*) n FROM bang_gia_van_chuyen WHERE tuyen_id=? AND tu_ngay=? AND trang_thai='ACTIVE'`, [trung.tuyen_id, NGAY]).n, 1);
  for (const i of ok.slice(1)) assert.equal(app.price.activeRule(i.tuyen_id, NGAY).ghi_chu, 'Từ bảng tính đơn giá');
});

test('Mục 2: mọi tuyến đều trùng ngày → báo lỗi rõ ràng, không tạo gì', async (t) => {
  const app = await seededApp();
  t.after(() => app.close());
  const NGAY = '2026-10-08';
  const items = app.price.previewApplySheet({ ngay_ap_dung: NGAY, gia_dau: 25000 }).items.filter((i) => !i.skip);
  for (const i of items) app.price.createVersion({ tuyen_id: i.tuyen_id, tu_ngay: NGAY });
  const n = app.db.get('SELECT COUNT(*) n FROM bang_gia_van_chuyen').n;
  assert.throws(() => app.price.applySheet({ ngay_ap_dung: NGAY, gia_dau: 25000 }), /Không có tuyến nào áp dụng được từ ngày 2026-10-08/);
  assert.equal(app.db.get('SELECT COUNT(*) n FROM bang_gia_van_chuyen').n, n);
});

test('Mục 3: giao diện đọc số cùng quy tắc với backend (38,5 · 19.250,5 · 38.563 · 1.000.000)', () => {
  const cases = ['38,5', '19.250,5', '38.563', '38,563', '1.234.567,89', '1.000.000', '-12.5', '19250', ' 25 000 ', '', 'abc', '1,2,3', '1.23.4', null, undefined, 19250, NaN, Infinity];
  for (const v of cases) assert.ok(Object.is(VN.parseNumber(v), parseNumber(v)), `khác nhau ở ${JSON.stringify(v)}`);
  assert.equal(VN.parseNumber('38,5'), 38.5);
  assert.equal(VN.parseNumber('19.250,5'), 19250.5);
  assert.equal(VN.parseNumber('38.563'), 38.563);

  const catalog = fs.readFileSync(path.join(R, 'views', 'catalog.js'), 'utf8');
  assert.ok(!/Number\(raw\)/.test(catalog), 'readNumber phải dùng parseNum');
  assert.ok(!/Number\(all\[k\]\.value\)/.test(catalog), 'wirePriceCalc phải dùng parseNum');
  assert.ok(!/toISOString\(\)\.slice\(0, 10\)/.test(catalog), 'ngày mặc định phải theo giờ máy');
  const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
  assert.ok(html.indexOf('src="vn-number.js"') > 0 && html.indexOf('src="vn-number.js"') < html.indexOf('src="app.js"'), 'vn-number.js nạp trước app.js');
});

test('Mục 4: ngày mặc định khi in lấy đúng ngày giờ VN lúc 00:30 (17:30 UTC hôm trước)', async (t) => {
  const oldTz = process.env.TZ; const RealDate = global.Date;
  process.env.TZ = 'Asia/Ho_Chi_Minh';
  const FIXED = RealDate.parse('2026-12-12T17:30:00Z');
  global.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [FIXED])); } static now() { return FIXED; } };
  t.after(() => { global.Date = RealDate; if (oldTz === undefined) delete process.env.TZ; else process.env.TZ = oldTz; });

  assert.equal(new Date().toISOString().slice(0, 10), '2026-12-12', 'giờ UTC vẫn là hôm trước');
  assert.equal(todayLocal(), '2026-12-13');
  assert.equal(VN.todayLocal(), '2026-12-13');

  const app = createApp({ dbFile: ':memory:', driver: 'node:sqlite' });
  t.after(() => app.close());
  app.seed.load(seed);
  const { priceDoc } = require('../src/print/forms');
  assert.equal(priceDoc(app, {}).sh.ngay, '2026-12-13');

  const { contractFor } = require('../src/print/documents');
  const dv = app.db.get('SELECT id FROM don_vi_van_chuyen ORDER BY id LIMIT 1').id;
  app.db.run(`UPDATE hop_dong SET trang_thai='INACTIVE'`);
  app.db.run(`INSERT INTO hop_dong(ma, so_hop_dong, don_vi_van_chuyen_id, tu_ngay, den_ngay) VALUES ('HD-CU','CU',?, '2026-01-01','2026-12-12')`, [dv]);
  app.db.run(`INSERT INTO hop_dong(ma, so_hop_dong, don_vi_van_chuyen_id, tu_ngay) VALUES ('HD-MOI','MOI',?, '2026-12-13')`, [dv]);
  assert.equal(contractFor(app, dv, null).so_hop_dong, 'MOI');
});
