'use strict';
/**
 * "Áp dụng bảng tính đơn giá" phải mở phiên bản mới cho CẢ bảng giá riêng theo đơn vị VC (vd HHH) / loại hàng,
 * không chỉ giá chung của tuyến — PriceResolver ưu tiên giá riêng, bỏ sót thì phiếu HHH giữ giá cũ.
 * Số "phiếu tính lại" ở xem trước phải bằng số phiếu thật sự chuyển sang bảng giá mới.
 */
process.env.TZ = 'Asia/Ho_Chi_Minh';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createApp, SEED_DIR } = require('../src/app');
const { toDb } = require('../src/utils/dbMoney');

const seed = JSON.parse(fs.readFileSync(path.join(SEED_DIR, 'sample-v47.json'), 'utf8'));
const NGAY = '2026-10-01';
const GIA_DAU = 25000;

function setup() {
  const app = createApp({ dbFile: ':memory:', driver: 'node:sqlite' });
  app.seed.load(seed);
  return app;
}

const idOf = (app, table, col, v) => app.db.get(`SELECT id FROM ${table} WHERE ${col}=?`, [v]).id;
const route = (app, ma) => app.db.get('SELECT id, noi_xuat_id, noi_den_id FROM tuyen_van_chuyen WHERE ma_tuyen=?', [ma]);

/** Xe thuộc đơn vị `ma` từ trước tới nay. */
function addVehicle(app, plate, ma) {
  const xe = app.db.run('INSERT INTO xe(bien_so_chuan, bien_so_hien_thi) VALUES (?,?)', [plate, plate]).id;
  app.db.run('INSERT INTO xe_don_vi_lich_su(xe_id, don_vi_van_chuyen_id) VALUES (?,?)', [xe, idOf(app, 'don_vi_van_chuyen', 'ma', ma)]);
  return plate;
}

let seq = 0;
function addTicket(app, r, plate, day, loaiHang = null) {
  const so = `T${String(++seq).padStart(5, '0')}`;
  return app.db.run(`INSERT INTO phieu_can(so_phieu, ngay_gio_can_1, ngay_gio_can_2, bien_so_goc, bien_so, bien_so_chuan, can_lan_1, can_lan_2, kl_hang_kg,
    noi_xuat_id, noi_den_id, loai_hang, business_key, strong_key, fingerprint) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  [so, `${day}T08:00:00`, `${day}T08:30:00`, plate, plate, plate, 30000, 13000, 17000, r.noi_xuat_id, r.noi_den_id, loaiHang, `${so}|TEST`, `s-${so}`, `f-${so}`]).id;
}

/** Bảng giá riêng (đơn vị VC và/hoặc loại hàng) điều chỉnh theo dầu, ghi thẳng qua _insertVersion như các luồng tạo giá (`base` = bảng trước đó, tự đóng). */
function addSpecificRule(app, { tuyen_id, ma, loai_hang = null, tu_ngay, den_ngay = null, don_gia_goc = 100000, dinh_muc_dau = 35, km = 78, base = null }) {
  const carrier = ma ? idOf(app, 'don_vi_van_chuyen', 'ma', ma) : null;
  return app.db.tx(() => app.price._insertVersion(base && rule(app, base), {
    ma_bang_gia: `RIENG-${ma || loai_hang}-${tuyen_id}-${tu_ngay}`, tuyen_id, don_vi_van_chuyen_id: carrier, loai_hang, tu_ngay, den_ngay,
    phuong_thuc: 'DIEU_CHINH_DAU', don_gia_goc: toDb(don_gia_goc), don_gia_dieu_chinh: 0, don_gia_ap_dung: toDb(don_gia_goc), don_vi_tinh: 'DONG_TAN', vat_percent: 8,
    gia_dau_co_so: toDb(17240), gia_dau_ap_dung: toDb(17240), dinh_muc_dau, khoi_luong_binh_quan: 19, khoang_cach_km: km, trang_thai: 'ACTIVE',
  }));
}

const ticket = (app, id) => app.db.get('SELECT bang_gia_id, don_gia FROM phieu_can WHERE id=?', [id]);
const rule = (app, id) => app.price._rule(app.db.get('SELECT * FROM bang_gia_van_chuyen WHERE id=?', [id]));
const opened = (app, it) => app.db.get(`SELECT id FROM bang_gia_van_chuyen WHERE trang_thai='ACTIVE' AND tuyen_id=? AND IFNULL(don_vi_van_chuyen_id,0)=IFNULL(?,0)
  AND IFNULL(loai_hang,'')=IFNULL(?,'') AND tu_ngay=?`, [it.tuyen_id, it.don_vi_van_chuyen_id ?? null, it.loai_hang ?? null, NGAY]);

/** Mỗi bảng giá mới mở từ NGAY: số phiếu đang dùng nó phải bằng "phiếu tính lại" ở xem trước. */
function assertCountsMatch(app, items) {
  for (const it of items.filter((i) => !i.skip)) {
    const created = opened(app, it);
    assert.ok(created, `phải có bảng giá mới cho ${it.ma_tuyen}`);
    assert.equal(rule(app, created.id).don_gia_ap_dung, it.gia_moi, `giá mới ${it.ma_tuyen} như xem trước`);
    const real = app.db.get('SELECT COUNT(*) n FROM phieu_can WHERE bang_gia_id=?', [created.id]).n;
    assert.equal(real, it.so_phieu_tinh_lai, `số phiếu tính lại ${it.ma_tuyen}: xem trước ${it.so_phieu_tinh_lai}, thực tế ${real}`);
  }
}

test('bảng giá riêng HHH được mở phiên bản mới; phiếu HHH lấy giá mới; số phiếu xem trước = thực tế (trừ phiếu thuộc phiên bản sau)', (t) => {
  const app = setup();
  t.after(() => app.close());
  const dh = route(app, 'DH-TIENSA');
  const hhhRule = addSpecificRule(app, { tuyen_id: dh.id, ma: 'HHH', tu_ngay: '2026-09-18' });
  const laterRule = addSpecificRule(app, { tuyen_id: dh.id, ma: 'HHH', tu_ngay: '2026-10-15', don_gia_goc: 105000, base: hhhRule });   // đóng hhhRule đến 14/10
  const hhh = addVehicle(app, '43H11111', 'HHH');
  const hak = addVehicle(app, '43H22222', 'HAK');
  const before = addTicket(app, dh, hhh, '2026-09-25');
  const hhhA = addTicket(app, dh, hhh, '2026-10-05');
  const hhhB = addTicket(app, dh, hhh, '2026-10-06');
  const hhhLate = addTicket(app, dh, hhh, '2026-10-20');
  const hakT = addTicket(app, dh, hak, '2026-10-05');
  app.cost.recalc({ all: true });
  assert.equal(ticket(app, hhhA).bang_gia_id, hhhRule, 'trước khi áp dụng: phiếu HHH dùng giá riêng HHH');
  assert.equal(ticket(app, hhhLate).bang_gia_id, laterRule);
  const oldPrice = ticket(app, hhhA).don_gia;

  const pv = app.price.previewApplySheet({ ngay_ap_dung: NGAY, gia_dau: GIA_DAU });
  const itHHH = pv.items.find((i) => i.base_rule_id === hhhRule);
  assert.ok(itHHH, 'xem trước phải liệt kê bảng giá riêng HHH');
  assert.equal(itHHH.skip, undefined);
  assert.equal(itHHH.ma_tuyen, 'DH-TIENSA [HHH]');
  assert.equal(itHHH.dong_gia_cu_den, '2026-09-30');
  assert.equal(itHHH.mo_gia_moi_tu, NGAY);
  assert.notEqual(itHHH.gia_moi, itHHH.gia_cu);
  assert.equal(itHHH.so_phieu_tinh_lai, 2, 'chỉ 2 phiếu HHH 05–06/10; phiếu 20/10 thuộc phiên bản từ 15/10');
  const itGeneric = pv.items.find((i) => i.tuyen_id === dh.id && !i.base_rule_id);
  assert.equal(itGeneric.so_phieu_tinh_lai, 1, 'giá chung chỉ tính phiếu HAK, không tính phiếu HHH');
  assert.equal(pv.items.find((i) => i.base_rule_id === laterRule), undefined, 'phiên bản sau ngày áp dụng không bị đụng');

  // Kỳ điều chỉnh giá dầu dùng cùng cách đếm
  const kyId = app.price.createFuelPeriod({ ma_ky: 'K-HHH', loai_dau: seed.gia_dau.loai_dau, tu_ngay_tham_chieu: '2026-09-18', den_ngay_tham_chieu: '2026-09-23', ngay_ap_dung: NGAY });
  const fuel = app.price.previewFuelPeriod(kyId).items;
  assert.equal(fuel.find((i) => i.base_rule_id === hhhRule).so_phieu_tinh_lai, 2);
  assert.equal(fuel.find((i) => i.tuyen_id === dh.id && !(i.ma_tuyen || '').includes('[')).so_phieu_tinh_lai, 1);

  const r = app.price.applySheet({ ngay_ap_dung: NGAY, gia_dau: GIA_DAU });
  assert.equal(r.created, pv.items.filter((i) => !i.skip).length);
  const newHHH = opened(app, itHHH);
  const created = rule(app, newHHH.id);
  assert.equal(created.don_vi_van_chuyen_id, idOf(app, 'don_vi_van_chuyen', 'ma', 'HHH'));
  assert.equal(created.den_ngay, '2026-10-14', 'không chồng lên phiên bản từ 15/10');
  assert.equal(created.bang_gia_goc_id, hhhRule);
  assert.equal(created.gia_dau_ap_dung, GIA_DAU);
  assert.equal(rule(app, hhhRule).den_ngay, '2026-09-30');
  assert.equal(ticket(app, hhhA).bang_gia_id, newHHH.id, 'phiếu HHH sau ngày áp dụng dùng giá mới');
  assert.equal(ticket(app, hhhA).don_gia, toDb(itHHH.gia_moi));
  assert.notEqual(ticket(app, hhhA).don_gia, oldPrice);
  assert.equal(ticket(app, before).bang_gia_id, hhhRule, 'phiếu trước ngày áp dụng giữ giá cũ');
  assert.equal(ticket(app, hhhLate).bang_gia_id, laterRule);
  assert.equal(ticket(app, hakT).bang_gia_id, opened(app, itGeneric).id);
  assertCountsMatch(app, pv.items);
});

test('chỉ có giá chung: áp dụng như cũ, xem trước không thêm dòng giá riêng, số phiếu khớp', (t) => {
  const app = setup();
  t.after(() => app.close());
  const dh = route(app, 'DH-TIENSA');
  const hak = addVehicle(app, '43H33333', 'HAK');
  const ids = ['2026-09-28', '2026-10-02', '2026-10-09'].map((d) => addTicket(app, dh, hak, d));
  app.cost.recalc({ all: true });
  const pv = app.price.previewApplySheet({ ngay_ap_dung: NGAY, gia_dau: GIA_DAU });
  assert.ok(pv.items.length > 0);
  for (const it of pv.items) {
    assert.equal(it.base_rule_id, undefined, 'không có bảng giá riêng nào');
    assert.ok(!it.ma_tuyen.includes('['));
  }
  const generic = app.db.get(`SELECT COUNT(*) n FROM bang_gia_van_chuyen WHERE trang_thai='ACTIVE' AND phuong_thuc='DIEU_CHINH_DAU'
    AND don_vi_van_chuyen_id IS NULL AND loai_hang IS NULL AND tu_ngay <= '2026-09-30' AND IFNULL(den_ngay,'9999-12-31') >= '2026-09-30'`).n;
  assert.equal(pv.items.length, generic);
  const itDh = pv.items.find((i) => i.tuyen_id === dh.id);
  assert.equal(itDh.so_phieu_tinh_lai, 2);
  const r = app.price.applySheet({ ngay_ap_dung: NGAY, gia_dau: GIA_DAU });
  assert.equal(r.created, generic);
  assert.deepEqual(r.skipped, []);
  assert.equal(ticket(app, ids[1]).don_gia, toDb(itDh.gia_moi));
  assert.equal(rule(app, opened(app, itDh).id).ma_bang_gia, `DH-TIENSA-${NGAY}`);
  assertCountsMatch(app, pv.items);
});

test('bảng giá theo loại hàng cũng được mở mới; bảng giá riêng thiếu thông số hoặc đã mở đúng ngày được liệt kê bỏ qua kèm lý do', (t) => {
  const app = setup();
  t.after(() => app.close());
  const dn = route(app, 'DN-TIENSA');
  const qc = route(app, 'QC-TIENSA');
  const dh = route(app, 'DH-TIENSA');
  const byType = addSpecificRule(app, { tuyen_id: dn.id, loai_hang: 'DAM_KEO_THU', tu_ngay: '2026-09-18', km: 54 });
  const noNorm = addSpecificRule(app, { tuyen_id: qc.id, ma: 'HHH', tu_ngay: '2026-09-18', dinh_muc_dau: null, km: 110 });
  const dhHHH = addSpecificRule(app, { tuyen_id: dh.id, ma: 'HHH', tu_ngay: '2026-09-18' });
  const sameDay = addSpecificRule(app, { tuyen_id: dh.id, ma: 'HHH', tu_ngay: NGAY, base: dhHHH });
  const hak = addVehicle(app, '43H44444', 'HAK');
  const typed = addTicket(app, dn, hak, '2026-10-03', 'DAM_KEO_THU');
  const plain = addTicket(app, dn, hak, '2026-10-03');
  app.cost.recalc({ all: true });
  assert.equal(ticket(app, typed).bang_gia_id, byType);

  const pv = app.price.previewApplySheet({ ngay_ap_dung: NGAY, gia_dau: GIA_DAU });
  const itType = pv.items.find((i) => i.base_rule_id === byType);
  assert.equal(itType.skip, undefined);
  assert.equal(itType.ma_tuyen, 'DN-TIENSA [DAM_KEO_THU]');
  assert.equal(itType.so_phieu_tinh_lai, 1);
  assert.equal(pv.items.find((i) => i.tuyen_id === dn.id && !i.base_rule_id).so_phieu_tinh_lai, 1);
  const itNoNorm = pv.items.find((i) => i.base_rule_id === noNorm);
  assert.match(itNoNorm.skip, /định mức dầu/);
  assert.equal(itNoNorm.so_phieu_tinh_lai, 0);
  const itSame = pv.items.find((i) => i.tuyen_id === dh.id && i.ma_tuyen === 'DH-TIENSA [HHH]');
  assert.match(itSame.skip, new RegExp(`RIENG-HHH-${dh.id}-${NGAY}`));

  const before = app.db.get('SELECT COUNT(*) n FROM bang_gia_van_chuyen').n;
  const r = app.price.applySheet({ ngay_ap_dung: NGAY, gia_dau: GIA_DAU });
  assert.equal(r.created, pv.items.filter((i) => !i.skip).length);
  assert.equal(app.db.get('SELECT COUNT(*) n FROM bang_gia_van_chuyen').n, before + r.created);
  assert.deepEqual(r.skipped.map((s) => s.ma_tuyen).sort(), pv.items.filter((i) => i.skip).map((i) => i.ma_tuyen).sort());
  assert.equal(rule(app, noNorm).den_ngay, null, 'bảng giá bị bỏ qua giữ nguyên');
  assert.equal(app.db.get('SELECT COUNT(*) n FROM bang_gia_van_chuyen WHERE bang_gia_goc_id=?', [sameDay]).n, 0);
  const newType = rule(app, opened(app, itType).id);
  assert.equal(newType.loai_hang, 'DAM_KEO_THU');
  assert.equal(newType.don_vi_van_chuyen_id, null);
  assert.equal(ticket(app, typed).bang_gia_id, newType.id);
  assert.notEqual(ticket(app, plain).bang_gia_id, newType.id);
  assertCountsMatch(app, pv.items);
});
