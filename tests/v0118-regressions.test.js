'use strict';
/** v0.11.8: hồi quy lỗi biên — đối chiếu tự về "Chưa đối chiếu" khi tiền đổi, áp dụng bảng tính bỏ qua tuyến trùng ngày, số kiểu VN ở giao diện, ngày in theo giờ VN. */
process.env.TZ = 'Asia/Ho_Chi_Minh';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createApp, SEED_DIR } = require('../src/app');
const { parseNumber } = require('../src/utils/vnNumber');
const { todayLocal } = require('../src/utils/datetime');
const uiNumber = require('../renderer/vnNumber.js');
const documents = require('../src/print/documents');
const forms = require('../src/print/forms');

const ROOT = path.join(__dirname, '..');
const seed = JSON.parse(fs.readFileSync(path.join(SEED_DIR, 'sample-v47.json'), 'utf8'));
const SAMPLE = path.join(__dirname, 'fixtures', 'sample-v47.xlsx');

function seeded() {
  const app = createApp({ dbFile: ':memory:', driver: 'node:sqlite' });
  app.seed.load(seed);
  return app;
}

async function withTickets() {
  const app = seeded();
  const pv = await app.vehicleImport.preview({ filePath: SAMPLE }); app.vehicleImport.commit(pv.token);
  const o = await app.imports.open({ filePath: SAMPLE }); const si = app.imports.sheetInfo(o.token, o.suggestedSheet);
  app.imports.preview(o.token, { sheetName: si.sheetName, headerRow: si.headerRow, mapping: si.mapping }); app.imports.commit(o.token, {});
  return app;
}

const setDc = (app, id, v) => app.db.run('UPDATE phieu_can SET trang_thai_doi_chieu=? WHERE id=?', [v, id]);
const dc = (app, id) => app.db.get('SELECT trang_thai_doi_chieu v FROM phieu_can WHERE id=?', [id]).v;
const resets = (app, id) => app.db.all(`SELECT * FROM audit_log WHERE action='RESET_DOI_CHIEU' AND entity='phieu_can' AND entity_id=?`, [id]);

/** Một tuyến có phiếu giá chung (không theo đơn vị/loại hàng) ở ít nhất hai ngày khác nhau. */
function pricedRoute(app) {
  const rows = app.db.all(`SELECT p.id, p.tuyen_id, p.ngay_can, p.don_gia FROM phieu_can p JOIN bang_gia_van_chuyen b ON b.id = p.bang_gia_id
    WHERE p.trang_thai='ACTIVE' AND p.chot_ky_id IS NULL AND p.don_gia IS NOT NULL AND b.don_vi_van_chuyen_id IS NULL AND b.loai_hang IS NULL
    ORDER BY p.tuyen_id, p.ngay_can, p.id`);
  const byRoute = new Map();
  for (const r of rows) { if (!byRoute.has(r.tuyen_id)) byRoute.set(r.tuyen_id, []); byRoute.get(r.tuyen_id).push(r); }
  for (const [tuyenId, list] of byRoute) {
    const days = [...new Set(list.map((r) => r.ngay_can))];
    if (days.length >= 2) {
      const last = days[days.length - 1];
      return { tuyenId, last, late: list.find((r) => r.ngay_can === last), early: list.find((r) => r.ngay_can === days[0]) };
    }
  }
  throw new Error('Mẫu không có tuyến nào có phiếu ở hai ngày khác nhau');
}

test('Mục 1: mở giá mới làm đổi đơn giá → phiếu Khớp/Lệch về Chưa đối chiếu và ghi RESET_DOI_CHIEU; phiếu không đổi tiền giữ nguyên', async (t) => {
  const app = await withTickets();
  t.after(() => app.close());
  const { tuyenId, last, late, early } = pricedRoute(app);
  setDc(app, late.id, 'KHOP');
  setDc(app, early.id, 'LECH');
  const base = app.price.activeRule(tuyenId, last);
  app.price.createVersion({ tuyen_id: tuyenId, tu_ngay: last, phuong_thuc: 'CO_DINH', don_gia_goc: base.don_gia_ap_dung + 5000, ghi_chu: 'thử v0.11.8' });

  const after = app.db.get('SELECT don_gia, trang_thai_doi_chieu FROM phieu_can WHERE id=?', [late.id]);
  assert.notEqual(after.don_gia, late.don_gia, 'đơn giá phải đổi theo bảng giá mới');
  assert.equal(after.trang_thai_doi_chieu, 'CHUA_DOI_CHIEU');
  const log = resets(app, late.id);
  assert.equal(log.length, 1);
  assert.equal(JSON.parse(log[0].old_value).trang_thai_doi_chieu, 'KHOP');
  assert.equal(JSON.parse(log[0].new_value).trang_thai_doi_chieu, 'CHUA_DOI_CHIEU');
  assert.match(log[0].note, /đơn giá\/số tiền/);

  // Phiếu trước ngày áp dụng: tính lại nhưng tiền không đổi → giữ Lệch, không ghi audit
  assert.equal(dc(app, early.id), 'LECH');
  assert.equal(resets(app, early.id).length, 0);
  // Tính lại toàn bộ lần nữa, không có gì đổi → không đụng trạng thái đối chiếu
  setDc(app, late.id, 'KHOP');
  app.cost.recalc({ all: true });
  assert.equal(dc(app, late.id), 'KHOP');
  assert.equal(resets(app, late.id).length, 1);
});

test('Mục 1: tính lại làm đổi đơn vị vận chuyển → về Chưa đối chiếu, audit nêu đơn vị vận chuyển', async (t) => {
  const app = await withTickets();
  t.after(() => app.close());
  const p = app.db.get(`SELECT id, don_vi_van_chuyen_id FROM phieu_can WHERE trang_thai='ACTIVE' AND chot_ky_id IS NULL AND don_vi_van_chuyen_id IS NOT NULL LIMIT 1`);
  const other = app.db.get('SELECT id FROM don_vi_van_chuyen WHERE id<>? LIMIT 1', [p.don_vi_van_chuyen_id]).id;
  // Mô phỏng dữ liệu lưu cũ (trước khi sửa lịch sử xe–đơn vị): phiếu đang ghi đơn vị khác với kết quả tính lại
  app.db.run('UPDATE phieu_can SET don_vi_van_chuyen_id=?, trang_thai_doi_chieu=? WHERE id=?', [other, 'LECH', p.id]);
  app.cost.recalc({ ids: [p.id] });
  assert.equal(app.db.get('SELECT don_vi_van_chuyen_id v FROM phieu_can WHERE id=?', [p.id]).v, p.don_vi_van_chuyen_id);
  assert.equal(dc(app, p.id), 'CHUA_DOI_CHIEU');
  const log = resets(app, p.id);
  assert.equal(log.length, 1);
  assert.equal(JSON.parse(log[0].old_value).trang_thai_doi_chieu, 'LECH');
  assert.match(log[0].note, /đơn vị vận chuyển/);
});

test('Mục 1: sửa loại hàng của phiếu đã Khớp → phiếu về Chưa đối chiếu', async (t) => {
  const app = await withTickets();
  t.after(() => app.close());
  const p = app.db.get(`SELECT id FROM phieu_can WHERE trang_thai='ACTIVE' AND chot_ky_id IS NULL AND dot_van_chuyen_id IS NULL LIMIT 1`)
    || app.db.get(`SELECT id FROM phieu_can WHERE trang_thai='ACTIVE' AND chot_ky_id IS NULL LIMIT 1`);
  app.db.run('UPDATE phieu_can SET dot_van_chuyen_id=NULL, trang_thai_doi_chieu=? WHERE id=?', ['KHOP', p.id]);
  app.tickets.update(p.id, { loai_hang: 'DAM_KEO_THU' }, 'đổi loại hàng');
  assert.equal(dc(app, p.id), 'CHUA_DOI_CHIEU');
});

test('Mục 2: áp dụng bảng tính bỏ qua tuyến đã có bảng giá mở đúng ngày, vẫn tạo cho tuyến còn lại', (t) => {
  const app = seeded();
  t.after(() => app.close());
  const dh = app.db.get("SELECT id FROM tuyen_van_chuyen WHERE ma_tuyen='DH-TIENSA'").id;
  const dn = app.db.get("SELECT id FROM tuyen_van_chuyen WHERE ma_tuyen='DN-TIENSA'").id;
  app.price.createVersion({ tuyen_id: dh, tu_ngay: '2026-10-01', ma_bang_gia: 'DH-THU-1001', gia_dau_ap_dung: 30000 });

  const pv = app.price.previewApplySheet({ ngay_ap_dung: '2026-10-01', gia_dau: 30000 });
  assert.match(pv.items.find((i) => i.tuyen_id === dh).skip, /DH-THU-1001.*2026-10-01/);
  assert.equal(pv.items.find((i) => i.tuyen_id === dn).skip, undefined);

  const r = app.price.applySheet({ ngay_ap_dung: '2026-10-01', gia_dau: 30000 });
  assert.equal(r.created, pv.items.filter((i) => !i.skip).length);
  assert.ok(r.created >= 1);
  assert.deepEqual(r.skipped.map((s) => s.tuyen_id), [dh]);
  const opened = (tuyenId) => app.db.all(`SELECT ma_bang_gia FROM bang_gia_van_chuyen WHERE trang_thai='ACTIVE' AND tuyen_id=? AND don_vi_van_chuyen_id IS NULL
    AND loai_hang IS NULL AND tu_ngay='2026-10-01'`, [tuyenId]).map((x) => x.ma_bang_gia);
  assert.deepEqual(opened(dh), ['DH-THU-1001']);
  assert.equal(opened(dn).length, 1);

  // Chạy lại cùng ngày: mọi tuyến đều đã có giá từ ngày này → báo lỗi rõ ràng, không tạo gì thêm
  const before = app.db.get('SELECT COUNT(*) n FROM bang_gia_van_chuyen').n;
  assert.throws(() => app.price.applySheet({ ngay_ap_dung: '2026-10-01', gia_dau: 30000 }), /đã có bảng giá bắt đầu đúng ngày 2026-10-01/);
  assert.equal(app.db.get('SELECT COUNT(*) n FROM bang_gia_van_chuyen').n, before);
});

test('Mục 3: số kiểu VN ở giao diện Bảng giá đọc giống hệt parseNumber của backend', () => {
  const cases = ['38,5', '19.250,5', '38.563', '38.5', '1.234.567,89', '1.000.000', '19250', '-12,5', ' 38,5 ', '', 'abc', '1,2,3', '12.34.5', '1.23,4', null, undefined, 42];
  for (const v of cases) {
    const a = uiNumber.parseNumber(v); const b = parseNumber(v);
    assert.ok(Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b)), `${JSON.stringify(v)}: giao diện ${a} ≠ backend ${b}`);
  }
  assert.equal(uiNumber.parseNumber('38,5'), 38.5);
  assert.equal(uiNumber.parseNumber('19.250,5'), 19250.5);
  assert.equal(uiNumber.parseNumber('38.563'), 38.563);

  const catalog = fs.readFileSync(path.join(ROOT, 'renderer', 'views', 'catalog.js'), 'utf8');
  const fn = (name) => catalog.slice(catalog.indexOf(`function ${name}(`), catalog.indexOf('\n  }\n', catalog.indexOf(`function ${name}(`)));
  for (const name of ['readNumber', 'wirePriceCalc']) {
    assert.match(fn(name), /parseNum\(/, `${name} phải dùng parseNum`);
    assert.doesNotMatch(fn(name), /Number\((raw|all\[k\]\.value)\)/, `${name} không được dùng Number(...) trực tiếp`);
  }
  const html = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf8');
  assert.ok(html.indexOf('src="vnNumber.js"') >= 0 && html.indexOf('src="vnNumber.js"') < html.indexOf('src="views/catalog.js"'));
});

test('Mục 4: ngày mặc định khi in lấy theo giờ Việt Nam (00:30 ngày 01/12 vẫn là 01/12)', (t) => {
  const app = seeded();
  t.after(() => app.close());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-30T17:30:00Z') });
  assert.equal(todayLocal(), '2026-12-01');

  let sheetDay = null;
  const orig = app.price.priceSheet.bind(app.price);
  app.price.priceSheet = (o) => { sheetDay = o.ngay; return orig(o); };
  forms.priceDoc(app, {});
  assert.equal(sheetDay, '2026-12-01');

  const donVi = app.db.get('SELECT id FROM don_vi_van_chuyen LIMIT 1').id;
  const seen = [];
  const get = app.db.get.bind(app.db);
  app.db.get = (sql, params) => { seen.push(params); return get(sql, params); };
  documents.contractFor(app, donVi, null);
  app.db.get = get;
  assert.deepEqual(seen[0], [donVi, '2026-12-01', '2026-12-01']);

  for (const f of ['src/print/documents.js', 'src/print/forms.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /toISOString\(\)\.slice\(0, ?10\)/, f);
  }
});
