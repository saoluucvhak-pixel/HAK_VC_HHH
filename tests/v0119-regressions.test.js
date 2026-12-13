'use strict';
/**
 * v0.11.9: hồi quy cho 9 mục sửa lỗi sau v0.11.8.
 *  1 TC-38 bắt tay LOCKED_READY (chạy lặp)        2 kênh chỉ đọc ở mức Xem
 *  3 Dashboard ↔ byDot cùng cơ sở KL giám định     4 phiếu chưa tính giá không lộ đơn giá / tiền
 *  5 KL kg giữ phần lẻ, cộng Decimal, chốt kỳ không báo lệch giả
 *  6 VehicleResolver thiếu ngày                    7 sửa danh mục → tính lại phiếu chưa chốt
 *  8 nút giao diện theo quyền                      9 đơn vị đ/chuyến trên bảng tính đơn giá
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { spawnSync } = require('child_process');
const ExcelJS = require('exceljs');
const { createApp, SEED_DIR } = require('../src/app');
const { createRuntime } = require('../src/runtime');
const { loadInitialData } = require('../src/services/InitialDataService');
const { permissionFor } = require('../src/utils/permissions');
const { VehicleResolver } = require('../src/services/VehicleResolver');
const { statementDoc } = require('../src/print/documents');
const { statementHtml } = require('../src/print/htmlTemplates');
const { statementWorkbook } = require('../src/excel/exporters');
const { priceDoc } = require('../src/print/forms');
const { fmtVN } = require('../src/utils/numfmt');
const { sum: dsum } = require('../src/utils/money');

const DRIVER = process.env.VCCOST_DRIVER || 'node:sqlite';
const PW = 'matkhau-manh-1';
async function mk() { const app = createApp({ dbFile: ':memory:', driver: DRIVER }); await loadInitialData(app, SEED_DIR); return app; }
const call = (rt, ch, a) => rt.dispatch(ch, a || {});
const login = (rt, u) => call(rt, 'auth.login', { ten_dang_nhap: u, mat_khau: PW });

test('1. TC-38 chạy lặp 3 lần đều đạt (bắt tay LOCKED_READY, không dựa vào setTimeout)', () => {
  for (let i = 0; i < 3; i++) {
    const r = spawnSync(process.execPath, ['--test', '--test-name-pattern=TC-38', path.join(__dirname, 'v33-gap-closure.test.js')],
      { encoding: 'utf8', env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'NODE_TEST_CONTEXT')), timeout: 120000 });
    assert.equal(r.status, 0, `lần ${i + 1}:\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /# pass 1\b/, `lần ${i + 1} phải chạy đúng TC-38`);
  }
});

test('2. Xem/Nhập gọi được recon.weight và price.previewFuel; vẫn bị chặn ở recon.resolve, lock.create, price.approveFuel', async () => {
  assert.equal(permissionFor('recon.weight'), 'xem');
  assert.equal(permissionFor('price.previewFuel'), 'xem');
  for (const ch of ['recon.resolve', 'lock.create', 'price.approveFuel']) assert.equal(permissionFor(ch), 'duyet', ch);
  const rt = createRuntime({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'vc0119-')), driver: DRIVER });
  try {
    assert.equal((await call(rt, 'auth.enable', { ten_dang_nhap: 'admin', ho_ten: 'QT', mat_khau: PW })).ok, true);
    for (const [u, r] of [['xem1', 'XEM'], ['nhap1', 'NHAP']]) assert.equal((await call(rt, 'auth.createUser', { ten_dang_nhap: u, ho_ten: u, vai_tro: r, mat_khau: PW })).ok, true);
    for (const u of ['xem1', 'nhap1']) {
      assert.equal((await login(rt, u)).ok, true, u);
      for (const ch of ['recon.weight', 'price.previewFuel']) assert.notEqual((await call(rt, ch, {})).type, 'Forbidden', `${u} phải qua cửa quyền ở ${ch}`);
      for (const ch of ['recon.resolve', 'lock.create', 'price.approveFuel']) assert.equal((await call(rt, ch, {})).type, 'Forbidden', `${u} phải bị chặn ở ${ch}`);
    }
  } finally { rt.close(); }
});

test('3. Dashboard và Báo cáo theo đợt tính chênh giám định trên cùng KL cân (gồm cả phiếu chưa tính giá)', async () => {
  const app = await mk();
  try {
    const dot = app.db.get(`SELECT dot_van_chuyen_id id FROM phieu_can WHERE trang_thai='ACTIVE' AND dot_van_chuyen_id IS NOT NULL AND trang_thai_tinh_gia='OK'
                            GROUP BY dot_van_chuyen_id HAVING COUNT(*) >= 2 ORDER BY COUNT(*) DESC LIMIT 1`);
    assert.ok(dot, 'dữ liệu mẫu phải có đợt có phiếu');
    const t = app.db.get(`SELECT id FROM phieu_can WHERE dot_van_chuyen_id=? AND trang_thai_tinh_gia='OK' ORDER BY id LIMIT 1`, [dot.id]);
    app.db.run(`UPDATE phieu_can SET trang_thai_tinh_gia='UNKNOWN_CARRIER', don_vi_van_chuyen_id=NULL WHERE id=?`, [t.id]);
    app.db.run('UPDATE dot_van_chuyen SET khoi_luong_giam_dinh=? WHERE id=?', [1234.5, dot.id]);
    const d = app.reports.dashboard({ dot_id: dot.id });
    const row = app.reports.byDot({ dot_id: dot.id }).find((r) => r.k === dot.id);
    assert.ok(d.kpi.chua_tinh.so_chuyen >= 1, 'có phiếu chưa tính giá trong đợt');
    assert.equal(d.kpi.tong_kg_can, d.kpi.tong_kg + d.kpi.chua_tinh.tong_kg);
    assert.equal(d.kpi.tong_tan_can, row.tong_tan, 'KL cân Dashboard = KL theo đợt');
    assert.deepEqual(d.giamDinh, { kl_giam_dinh_tan: row.kl_giam_dinh_tan, chenh_giam_dinh_tan: row.chenh_giam_dinh_tan, chenh_giam_dinh_pct: row.chenh_giam_dinh_pct });
  } finally { app.close(); }
});

test('4. Phiếu chưa tính giá (UNKNOWN_CARRIER/thiếu VAT) không lộ đơn giá; nhóm toàn phiếu chưa tính giá có tiền 0; chua_tinh_gia đếm theo NOT(pr)', async () => {
  const app = await mk();
  try {
    const plate = app.db.get(`SELECT bien_so_chuan b, COUNT(*) n FROM phieu_can WHERE trang_thai='ACTIVE' AND trang_thai_tinh_gia='OK' AND don_gia IS NOT NULL
                              GROUP BY bien_so_chuan HAVING COUNT(*) >= 2 ORDER BY n LIMIT 1`);
    const ids = app.db.all(`SELECT id FROM phieu_can WHERE trang_thai='ACTIVE' AND bien_so_chuan=? ORDER BY id`, [plate.b]).map((x) => x.id);
    // engine ghi UNKNOWN_CARRIER nhưng còn don_gia/tiền cũ; phiếu còn lại "OK" nhưng thiếu VAT → cũng là chưa tính giá
    app.db.run(`UPDATE phieu_can SET trang_thai_tinh_gia='UNKNOWN_CARRIER', don_vi_van_chuyen_id=NULL WHERE id=?`, [ids[0]]);
    app.db.run(`UPDATE phieu_can SET ty_le_vat=NULL WHERE id IN (${ids.slice(1).map(() => '?').join(',')})`, ids.slice(1));
    const rows = app.reports.tickets({}, { limit: 1_000_000 }).rows.filter((r) => ids.includes(r.id));
    assert.equal(rows.length, ids.length);
    for (const r of rows) assert.equal(r.don_gia, null, `phiếu #${r.id} không được hiện đơn giá`);
    const v = app.reports.byVehicle({}).find((x) => String(x.label).replace(/[^0-9A-Z]/gi, '').toUpperCase() === plate.b);
    assert.ok(v, 'có dòng của xe');
    assert.equal(v.chua_tinh_gia, ids.length);
    assert.equal(Number(v.tien_truoc_vat), 0); assert.equal(Number(v.tien_vat), 0); assert.equal(Number(v.tong_tien), 0);
    assert.ok(!v.don_gia_list && !(Array.isArray(v.don_gia) && v.don_gia.length), 'không có đơn giá nào của phiếu chưa tính giá');
    // tổng chưa tính giá của mọi nhóm = số phiếu chưa tính giá thật
    const total = app.reports.byOrigin({}).reduce((a, x) => a + x.chua_tinh_gia, 0);
    assert.equal(total, app.reports.dashboard({}).kpi.chua_tinh.so_chuyen);
  } finally { app.close(); }
});

test('5. KL kg có phần lẻ (19.250,5) giữ nguyên trên Bảng kê HTML/PDF và Excel; chốt kỳ không báo lệch giả; tổng cộng bằng Decimal', async () => {
  const app = await mk();
  try {
    const t = app.db.get(`SELECT id, don_vi_van_chuyen_id dv, ngay_can FROM phieu_can WHERE trang_thai='ACTIVE' AND trang_thai_tinh_gia='OK' AND chot_ky_id IS NULL ORDER BY id LIMIT 1`);
    app.db.run('UPDATE phieu_can SET kl_hang_kg=19250.5, can_lan_2=can_lan_1+19250.5 WHERE id=?', [t.id]);
    app.cost.recalc({ ids: [t.id] });
    const day = String(t.ngay_can).slice(0, 10);
    const others = app.db.all(`SELECT id FROM phieu_can WHERE trang_thai='ACTIVE' AND trang_thai_tinh_gia='OK' AND don_vi_van_chuyen_id=? AND substr(ngay_can,1,10)=? AND id<>?`, [t.dv, day, t.id]);
    // một phiếu nữa cũng lẻ 0,25 kg → tổng float dễ lệch
    if (others[0]) { app.db.run('UPDATE phieu_can SET kl_hang_kg=kl_hang_kg+0.25, can_lan_2=can_lan_2+0.25 WHERE id=?', [others[0].id]); app.cost.recalc({ ids: [others[0].id] }); }
    const filter = { don_vi_id: t.dv, tu_ngay: day, den_ngay: day };
    const doc = statementDoc(app, filter);
    const kgTot = Number(dsum(doc.tickets.map((x) => x.kl_hang_kg)));
    assert.ok(!Number.isInteger(kgTot), 'tổng kg phải có phần lẻ');
    assert.equal(doc.st.tong_kg, kgTot, 'tổng kg Bảng kê = tổng Decimal của phiếu');
    const html = statementHtml(doc);
    assert.ok(html.includes(fmtVN(kgTot, 0, 3)), `HTML phải có ${fmtVN(kgTot, 0, 3)}`);
    assert.ok(!html.includes(`>${fmtVN(Math.round(kgTot), 0)}<`), 'không làm tròn kg từ tấn');
    if (!others[0]) assert.ok(html.includes('19.250,5'));
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await statementWorkbook(doc));
    const cells = []; wb.worksheets[0].eachRow((row) => row.eachCell((c) => { if (c.value === kgTot) cells.push(c); }));
    assert.ok(cells.length >= 1, 'Excel phải có ô tổng kg đúng phần lẻ');
    assert.ok(cells.every((c) => c.numFmt === '#,##0.0##'), 'ô kg lẻ phải hiện số lẻ');
    // chốt kỳ với kg lẻ → toàn vẹn không báo CHOT_LECH_SO_LIEU
    const pv = app.lock.preview({ loai: 'KY', tu_ngay: day, den_ngay: day });
    assert.equal(pv.tong.tong_kg, Number(dsum(pv.statements.map((s) => s.tong_kg))));
    assert.equal(pv.chot_duoc, true, 'kỳ mẫu phải chốt được');
    app.lock.lock({ loai: 'KY', tu_ngay: day, den_ngay: day });
    const lech = app.integrity.check().checks.find((c) => c.id === 'CHOT_LECH_SO_LIEU');
    assert.ok(lech, 'có mục kiểm tra CHOT_LECH_SO_LIEU');
    assert.equal(lech.count, 0, 'không được báo lệch số liệu giả: ' + JSON.stringify(lech.sample));
    // lệch thật (1 kg) vẫn bị bắt
    app.db.run(`UPDATE chot_ky SET tong_kg=tong_kg+1 WHERE ma<>'KY-TEST'`);
    assert.ok(app.integrity.check().checks.find((c) => c.id === 'CHOT_LECH_SO_LIEU').count >= 1);
  } finally { app.close(); }
});

test('6. VehicleResolver: thiếu/sai ngày → UNKNOWN_CARRIER, không tự gán theo so chuỗi', () => {
  const r = new VehicleResolver([{ bien_so_chuan: '43C12345', don_vi_van_chuyen_id: 7, tu_ngay: '2026-01-01', den_ngay: null }], ['43C12345']);
  for (const d of [null, undefined, '', 'abc', 'null']) assert.deepEqual(r.resolve('43C-123.45', d), { status: 'UNKNOWN_CARRIER', carrierId: null }, String(d));
  assert.deepEqual(r.resolve('43C12345', '2026-02-01T07:00:00'), { status: 'OK', carrierId: 7 });
  assert.equal(r.resolve('99A99999', null).status, 'UNKNOWN_VEHICLE');
});

test('7. Sửa danh mục tuyến / bảng giá / địa điểm → tính lại phiếu OK chưa chốt, không đụng phiếu đã chốt', async () => {
  const app = await mk();
  try {
    const tuyen = app.db.get(`SELECT tuyen_id id FROM phieu_can WHERE trang_thai='ACTIVE' AND trang_thai_tinh_gia='OK' AND tuyen_id IS NOT NULL
                              GROUP BY tuyen_id HAVING COUNT(*) >= 2 ORDER BY COUNT(*) DESC LIMIT 1`).id;
    const [locked, open] = app.db.all(`SELECT id, ngay_can FROM phieu_can WHERE tuyen_id=? AND trang_thai_tinh_gia='OK' ORDER BY ngay_can, id`, [tuyen]);
    // giả lập phiếu đã chốt: gắn chot_ky_id (recalc chỉ lấy chot_ky_id IS NULL)
    const ky = app.db.run(`INSERT INTO chot_ky(ma, loai, tu_ngay, den_ngay, trang_thai, so_phieu, tong_kg, tien_truoc_vat, tien_vat, tong_tien)
                           VALUES ('KY-TEST','KY','2000-01-01','2000-01-01','DA_CHOT',1,0,0,0,0)`).id;
    app.db.run('UPDATE phieu_can SET chot_ky_id=? WHERE id=?', [ky, locked.id]);
    // ngừng dùng tuyến → phiếu OK chưa chốt của tuyến phải tính lại (thành chưa tính giá), phiếu đã chốt giữ nguyên
    app.catalog.update('tuyen_van_chuyen', tuyen, { trang_thai: 'INACTIVE' });
    assert.notEqual(app.db.get('SELECT trang_thai_tinh_gia s FROM phieu_can WHERE id=?', [open.id]).s, 'OK', 'phiếu chưa chốt phải được tính lại');
    assert.equal(app.db.get('SELECT trang_thai_tinh_gia s FROM phieu_can WHERE id=?', [locked.id]).s, 'OK', 'phiếu đã chốt không đổi');
    app.catalog.update('tuyen_van_chuyen', tuyen, { trang_thai: 'ACTIVE' });
    assert.equal(app.db.get('SELECT trang_thai_tinh_gia s FROM phieu_can WHERE id=?', [open.id]).s, 'OK');

    // bảng giá: sửa đơn giá → phiếu OK của tuyến lấy giá mới; phiếu đã chốt giữ giá cũ
    const rule = app.db.get(`SELECT b.* FROM bang_gia_van_chuyen b JOIN phieu_can p ON p.bang_gia_id=b.id WHERE p.id=?`, [open.id]);
    const giaChot = app.db.get('SELECT don_gia FROM phieu_can WHERE id=?', [locked.id]).don_gia;
    if (rule && rule.phuong_thuc === 'CO_DINH') {
      app.catalog.update('bang_gia_van_chuyen', rule.id, { don_gia_goc: Number(rule.don_gia_goc) / 1000 + 1000 });
      assert.notEqual(app.db.get('SELECT don_gia FROM phieu_can WHERE id=?', [open.id]).don_gia, giaChot);
    }
    assert.equal(app.db.get('SELECT don_gia FROM phieu_can WHERE id=?', [locked.id]).don_gia, giaChot);

    // địa điểm: đổi → mọi phiếu chưa chốt được tính lại (all), phiếu đã chốt không đụng
    const dd = app.db.get('SELECT id, ten FROM dia_diem ORDER BY id LIMIT 1');
    const seen = [];
    const orig = app.cost.recalc.bind(app.cost);
    app.cost.recalc = (f, o) => { seen.push(f); return orig(f, o); };
    app.catalog.update('dia_diem', dd.id, { ghi_chu: 'v0.11.9' });
    app.cost.recalc = orig;
    assert.ok(seen.some((f) => f && f.all === true), 'sửa địa điểm phải tính lại toàn bộ phiếu chưa chốt: ' + JSON.stringify(seen));
    assert.equal(app.db.get('SELECT chot_ky_id k FROM phieu_can WHERE id=?', [locked.id]).k, ky);
  } finally { app.close(); }
});

test('8. Nút "Đối chiếu mới", "Lưu" bất thường thời gian, xử lý dòng lệch có trong bảng quyền; Import xe theo quyền trang Import', () => {
  const src = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8');
  const block = src.match(/const ACTION_CHANNEL = (\{[\s\S]*?\n {2}\});/);
  assert.ok(block, 'tìm thấy ACTION_CHANNEL');
  const map = Function(`return ${block[1]}`)();
  assert.equal(map.new, 'recon.run'); assert.equal(map['save-time-anomaly'], 'settings.set'); assert.equal(map['recon-resolve'], 'recon.resolve');
  const RANK = { xem: 0, nhap: 1, duyet: 2, admin: 3 };
  for (const a of ['new', 'save-time-anomaly', 'recon-resolve']) assert.ok(RANK[permissionFor(map[a])] > RANK.xem, `XEM không thấy nút ${a}`);
  const rc = fs.readFileSync(path.join(__dirname, '../renderer/views/reconcile.js'), 'utf8');
  assert.match(rc, /\['CHAP_NHAN_A', 'CHAP_NHAN_B', 'DIEU_CHINH', 'BO_QUA'\]\.map\(\(x\) => \(\{ label: XL\[x\], act: 'recon-resolve'/);
  const cat = fs.readFileSync(path.join(__dirname, '../renderer/views/catalog.js'), 'utf8');
  assert.match(cat, /arg === 'xe' && App\.navAllowed\('import'\) \? h\('button'/);
  assert.match(src, /actionAllowed, navAllowed,/, 'App xuất navAllowed');
});

test('9. Bảng tính đơn giá: tuyến tính theo chuyến hiện đ/chuyến và "đồng/chuyến"; số trong thông báo không phụ thuộc locale', async () => {
  const app = await mk();
  try {
    const sh = app.price.priceSheet({ ngay: '2026-12-01' });
    const x = sh.rows.find((r) => !r.thieu);
    assert.ok(x, 'có tuyến có bảng giá');
    app.db.run(`UPDATE bang_gia_van_chuyen SET don_vi_tinh='DONG_CHUYEN', phuong_thuc='CO_DINH' WHERE ma_bang_gia=?`, [x.bang_gia]);
    const doc = priceDoc(app, { ngay: '2026-12-01' });
    const sec = doc.sections.find((s) => s.x.tuyen_id === x.tuyen_id);
    assert.equal(sec.x.don_vi_tinh, 'DONG_CHUYEN');
    assert.equal(sec.steps.find((s) => s.stt === 1).unit, 'đ/chuyến');
    assert.match(sec.giaBangChu, /đồng\/chuyến$/);
    const tan = doc.sections.find((s) => !s.x.thieu && s.x.don_vi_tinh !== 'DONG_CHUYEN');
    if (tan) assert.match(tan.giaBangChu, /đồng\/tấn$/);
    // không còn toLocaleString trong trang Hệ thống
    const sys = fs.readFileSync(path.join(__dirname, '../renderer/views/system.js'), 'utf8');
    assert.doesNotMatch(sys, /toLocaleString/);
    assert.match(sys, /'data-act': 'save-backup', onclick: async \(\) => \{ if \(!validNumbers\(\[\[bk,/);
  } finally { app.close(); }
});
