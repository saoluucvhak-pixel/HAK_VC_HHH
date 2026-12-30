'use strict';
// Giờ Việt Nam: mã kỳ chốt theo tháng của giờ máy, không theo UTC.
process.env.TZ = 'Asia/Ho_Chi_Minh';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createApp, SEED_DIR } = require('../src/app');

const seed = JSON.parse(fs.readFileSync(path.join(SEED_DIR, 'sample-v47.json'), 'utf8'));

function setup() {
  const app = createApp({ dbFile: ':memory:', driver: 'node:sqlite' });
  app.seed.load(seed);
  return app;
}

const dhRoute = (app) => app.db.get("SELECT id FROM tuyen_van_chuyen WHERE ma_tuyen='DH-TIENSA'").id;
const genericRulesOn = (app, tuyenId, day) => app.db.all(`SELECT ma_bang_gia FROM bang_gia_van_chuyen WHERE trang_thai='ACTIVE' AND tuyen_id=?
  AND don_vi_van_chuyen_id IS NULL AND loai_hang IS NULL AND tu_ngay <= ? AND IFNULL(den_ngay,'9999-12-31') >= ?`, [tuyenId, day, day]).map((r) => r.ma_bang_gia);

test('duyệt kỳ giá dầu không tạo bảng giá trùng ngày với bảng giá đã mở đúng ngày áp dụng', (t) => {
  const app = setup();
  t.after(() => app.close());
  const dh = dhRoute(app);
  app.price.createVersion({ tuyen_id: dh, tu_ngay: '2026-10-01', ma_bang_gia: 'DH-THU-1001', gia_dau_ap_dung: 30000 });
  const kyId = app.price.createFuelPeriod({ ma_ky: 'K-TRUNG-NGAY', loai_dau: seed.gia_dau.loai_dau,
    tu_ngay_tham_chieu: '2026-09-18', den_ngay_tham_chieu: '2026-09-23', ngay_ap_dung: '2026-10-01' });

  const item = app.price.previewFuelPeriod(kyId).items.find((i) => i.tuyen_id === dh);
  assert.match(item.skip, /DH-THU-1001/);

  app.price.approveFuelPeriod(kyId);
  // Mỗi ngày từ 01/10 chỉ có MỘT bảng giá chung cho tuyến → phiếu không bị MULTIPLE_PRICE
  assert.deepEqual(genericRulesOn(app, dh, '2026-10-05'), ['DH-THU-1001']);
  // Các tuyến khác vẫn được điều chỉnh bình thường
  const dn = app.db.get("SELECT id FROM tuyen_van_chuyen WHERE ma_tuyen='DN-TIENSA'").id;
  assert.deepEqual(genericRulesOn(app, dn, '2026-10-05'), ['DN-TIENSA-2026-10-01']);
});

test('tạo phiên bản giá bị chặn khi còn bảng giá cùng tuyến chồng hiệu lực', (t) => {
  const app = setup();
  t.after(() => app.close());
  const dh = dhRoute(app);
  app.price.createVersion({ tuyen_id: dh, tu_ngay: '2026-10-01', ma_bang_gia: 'DH-THU-1001', gia_dau_ap_dung: 30000 });
  assert.throws(() => app.db.tx(() => app.price._insertVersion(null, {
    ma_bang_gia: 'DH-CHONG', tuyen_id: dh, don_vi_van_chuyen_id: null, tu_ngay: '2026-10-15', den_ngay: null, phuong_thuc: 'CO_DINH',
    don_gia_goc: 1000, don_gia_dieu_chinh: 0, don_gia_ap_dung: 1000, don_vi_tinh: 'DONG_TAN', vat_percent: 8, trang_thai: 'ACTIVE',
  })), /DH-THU-1001/);
  assert.equal(app.db.get("SELECT COUNT(*) n FROM bang_gia_van_chuyen WHERE ma_bang_gia='DH-CHONG'").n, 0);
});

test('mã kỳ chốt lấy tháng theo giờ Việt Nam (chốt lúc 00:30 ngày 01/12 mang mã tháng 12)', (t) => {
  const app = setup();
  t.after(() => app.close());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-30T17:30:00Z') });
  assert.equal(app.lock._ma(), 'CK-202612-001');
});


test('tạo bảng giá kiểm VAT bắt buộc, giới hạn 0–100% và giữ thuế suất 0 khi kế thừa', (t) => {
  const app = setup();
  t.after(() => app.close());
  const route = dhRoute(app);
  const first = { tuyen_id: route, tu_ngay: '2020-01-01', don_gia_goc: 100000 };
  assert.throws(() => app.price.createVersion(first), /Cần nhập VAT/);
  for (const vat of [-5, 120, NaN, 'không hợp lệ']) {
    assert.throws(() => app.price.createVersion({ ...first, vat_percent: vat }), /VAT phải trong khoảng 0–100%/);
  }
  assert.deepEqual(genericRulesOn(app, route, first.tu_ngay), []);
  app.price.createVersion({ ...first, vat_percent: 0 });
  app.price.createVersion({ ...first, tu_ngay: '2020-02-01', vat_percent: '' });
  assert.equal(app.price.activeRule(route, '2020-02-01').vat_percent, 0);
});

test('áp dụng giá dầu ngày sau khi giá cũ hết hạn cho kết quả như xem trước', (t) => {
  const app = setup();
  t.after(() => app.close());
  const route = dhRoute(app);
  const args = { ngay_ap_dung: '2026-11-01', gia_dau: 22500.5 };
  const previous = app.price.activeRule(route, '2026-10-31');
  app.db.run("UPDATE bang_gia_van_chuyen SET den_ngay='2026-10-31', khoang_cach_km=NULL WHERE id=?", [previous.id]);
  assert.equal(app.price.activeRule(route, args.ngay_ap_dung) ?? null, null);
  const planned = app.price.previewApplySheet(args).items.find((r) => r.tuyen_id === route);
  assert.equal(planned.skip, undefined);
  assert.ok(planned.gia_moi > 0);

  app.price.applySheet(args);
  const created = app.price.activeRule(route, args.ngay_ap_dung);
  assert.equal(created.don_gia_ap_dung, planned.gia_moi);
  assert.equal(created.vat_percent, previous.vat_percent);
  assert.equal(created.bang_gia_goc_id, null);

  assert.equal(app.price.removeRule(created.id).mo_lai, null);
  assert.equal(app.price.activeRule(route, '2026-10-31').den_ngay, '2026-10-31');
  assert.equal(app.price.activeRule(route, args.ngay_ap_dung) ?? null, null);
});

test('phiên bản giá mới: chặn đơn giá gốc ≤ 0, km/định mức dầu âm và đơn giá áp dụng tính ra ≤ 0 (không tạo bảng giá ACTIVE 0 đ)', (t) => {
  const app = setup();
  t.after(() => app.close());
  const dh = dhRoute(app);
  const count = () => app.db.get('SELECT COUNT(*) n FROM bang_gia_van_chuyen').n;
  const before = count();
  const rej = (o, re) => assert.throws(() => app.price.createVersion({ tuyen_id: dh, tu_ngay: '2026-12-01', ...o }), (e) => e.name === 'ValidationError' && re.test(e.message), String(re));
  rej({ don_gia_goc: 0, phuong_thuc: 'CO_DINH' }, /Đơn giá gốc phải > 0/);
  rej({ don_gia_goc: -160000, phuong_thuc: 'CO_DINH' }, /Đơn giá gốc phải > 0/);
  rej({ khoang_cach_km: -78 }, /Khoảng cách \(km\) không được âm/);
  rej({ dinh_muc_dau: -35 }, /Định mức dầu không được âm/);
  // Điều chỉnh theo dầu: giá dầu áp dụng quá thấp làm đơn giá áp dụng âm → chặn ở _insertVersion (mọi đường tạo giá)
  rej({ don_gia_goc: 20000, gia_dau_ap_dung: 1 }, /Đơn giá áp dụng .* phải > 0/);
  assert.equal(count(), before, 'không bảng giá nào được tạo');
  // Giá hợp lệ vẫn tạo bình thường
  assert.ok(app.price.createVersion({ tuyen_id: dh, tu_ngay: '2026-12-01', don_gia_goc: 100000, gia_dau_ap_dung: 30000 }) > 0);
});

test('kỳ giá dầu: giá dầu kỳ tham chiếu đổi sau khi tạo kỳ → xem trước báo bình quân thực dùng, duyệt bị chặn; tạo lại kỳ thì duyệt được', (t) => {
  const app = setup();
  t.after(() => app.close());
  const mk = (ma_ky) => app.price.createFuelPeriod({ ma_ky, loai_dau: seed.gia_dau.loai_dau,
    tu_ngay_tham_chieu: '2026-09-18', den_ngay_tham_chieu: '2026-09-23', ngay_ap_dung: '2026-10-01' });
  const kyId = mk('K-DAU-DOI');
  const pv0 = app.price.previewFuelPeriod(kyId);
  assert.equal(pv0.gia_dau_doi, false);
  assert.equal(pv0.canh_bao, null);
  assert.equal(pv0.gia_dau_binh_quan, pv0.ky.gia_dau_binh_quan);

  // Ghi đè giá dầu 1 ngày trong kỳ tham chiếu: 31.640 → 32.240 (bình quân 6 ngày 31.640 → 31.740)
  const row = app.db.get("SELECT id FROM gia_dau WHERE ngay='2026-09-20' AND loai_dau=?", [seed.gia_dau.loai_dau]);
  app.catalog.update('gia_dau', row.id, { gia: 32240 });
  const pv = app.price.previewFuelPeriod(kyId);
  assert.equal(pv.ky.gia_dau_binh_quan, 31640);
  assert.equal(pv.gia_dau_binh_quan, 31740);
  assert.equal(pv.gia_dau_doi, true);
  assert.match(pv.canh_bao, /lúc tạo 31640 .* nay 31740/);
  // Bảng giá xem trước tính theo bình quân thực dùng (khớp số hiển thị)
  assert.ok(pv.items.filter((i) => !i.skip).every((i) => i.breakdown.currentFuelPrice === 31740));

  const rules = () => app.db.get('SELECT COUNT(*) n FROM bang_gia_van_chuyen').n;
  const n0 = rules();
  assert.throws(() => app.price.approveFuelPeriod(kyId), (e) => e.name === 'ValidationError' && /tạo lại kỳ/.test(e.message));
  assert.equal(rules(), n0, 'duyệt bị chặn thì không sinh bảng giá');
  assert.equal(app.db.get('SELECT trang_thai FROM ky_dieu_chinh_gia_dau WHERE id=?', [kyId]).trang_thai, 'NHAP');

  // Xóa kỳ nháp, tạo lại: bình quân lưu = bình quân dùng để tính bảng giá
  app.price.removeFuelPeriod(kyId);
  const ky2 = mk('K-DAU-DOI-2');
  const { created } = app.price.approveFuelPeriod(ky2);
  assert.ok(created.length > 0);
  const stored = app.price.listFuelPeriods().find((k) => k.id === ky2).gia_dau_binh_quan;
  assert.equal(stored, 31740);
  for (const id of created) assert.equal(JSON.parse(app.db.get('SELECT cong_thuc FROM bang_gia_van_chuyen WHERE id=?', [id]).cong_thuc).currentFuelPrice, stored);
});
