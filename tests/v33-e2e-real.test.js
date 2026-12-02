'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ExcelJS = require('exceljs');

const { createRuntime } = require('../src/runtime');
const { CompanyRegistry } = require('../src/licensing/registry');
const { canonicalMstKey } = require('../src/licensing/binding');

function tempRoot(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function call(rt, channel, args = {}) {
  const r = await rt.dispatch(channel, args);
  if (!r.ok) throw new Error(`${channel} failed: ${r.error}`);
  return r.data;
}

async function makeSimpleWorkbook(rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('CanHang');
  ws.addRow(['Mã phiếu', 'Biển số', 'Ngày giờ cân 1', 'Khối lượng hàng', 'Kho']);
  for (const r of rows) ws.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

test('E2E A→B→C→A: đa công ty (gồm chi nhánh 13 số) giữ nguyên databaseId, auth, template, phiếu cân, drain & relaunch', async () => {
  const root = tempRoot('v33-e2e-abc-');
  const regDir = path.join(root, 'reg');
  const dirA = path.join(root, 'Co-A');
  const dirB = path.join(root, 'Co-B-Branch');
  const dirC = path.join(root, 'Co-C');

  const mstA = '0300000001';
  const mstB = '0300000001-001';
  const mstC = '0900000009';

  const reg = new CompanyRegistry(regDir);
  reg.upsert({ ten: 'Cong ty A', mst: mstA, dir: dirA });
  reg.upsert({ ten: 'Chi nhanh B', mst: mstB, dir: dirB });
  reg.upsert({ ten: 'Cong ty C', mst: mstC, dir: dirC });

  const list = reg.list();
  assert.equal(list.length, 3, '10 số đầu giống nhau nhưng chi nhánh 001 không bị gộp');
  assert.notEqual(canonicalMstKey(mstA), canonicalMstKey(mstB));

  // --- A: mở runtime, nhập phiếu qua pipeline thật, tạo mẫu Excel, bật auth, drain & đóng ---
  let rt = createRuntime({
    dataDir: dirA,
    version: '0.10.0',
    licenseCompany: () => ({ ten: 'Cong ty A', ma_so_thue: mstA }),
  });
  const dbIdA = rt.app.settings.get('database_id');
  assert.ok(dbIdA, 'A phải có database_id');
  reg.upsert({ ten: 'Cong ty A', mst: mstA, dir: dirA, databaseId: dbIdA });

  const bufA = await makeSimpleWorkbook([['A-001', '29H-11111', '05/10/2026 08:00', 12000, 'Kho A']]);
  const openA = await call(rt, 'import.open', { fileName: 'a.xlsx', base64: bufA.toString('base64') });
  const mSimple = { so_phieu: 0, bien_so: 1, ngay_gio_can_1: 2, kl_hang_kg: 3, noi_xuat: 4 };
  await call(rt, 'import.preview', { token: openA.token, sheetName: 'CanHang', headerRow: 0, mapping: mSimple });
  await call(rt, 'import.commit', { token: openA.token });

  await call(rt, 'import.templates.update', {
    action: 'save',
    template: { name: 'Mau A', headerRow: 0, headerRows: 1, columns: { so_phieu: 'Mã phiếu', bien_so: 'Biển số', ngay_gio_can_1: 'Ngày giờ cân 1', kl_hang_kg: 'Khối lượng hàng', noi_xuat: 'Kho' }, fallbackUnit: 'kg' },
  });
  await call(rt, 'auth.enable', { xac_nhan: true, ten_dang_nhap: 'admin_a', mat_khau: 'AdminA@12345', ho_ten: 'Admin A' });
  await rt.drain();
  rt.close();

  // --- B (chi nhánh 0300000001-001): DB hoàn toàn tách biệt ---
  rt = createRuntime({
    dataDir: dirB,
    version: '0.10.0',
    licenseCompany: () => ({ ten: 'Chi nhanh B', ma_so_thue: mstB }),
  });
  const dbIdB = rt.app.settings.get('database_id');
  assert.ok(dbIdB && dbIdB !== dbIdA);
  reg.upsert({ ten: 'Chi nhanh B', mst: mstB, dir: dirB, databaseId: dbIdB });
  assert.equal(rt.app.db.all('SELECT id FROM phieu_can').length, 0, 'B không được thấy phiếu của A');
  assert.equal(rt.app.auth.enabled(), false, 'B không bị dính auth của A');

  const bufB = await makeSimpleWorkbook([['B-001', '29H-22222', '06/10/2026 08:00', 15000, 'Kho B']]);
  const openB = await call(rt, 'import.open', { fileName: 'b.xlsx', base64: bufB.toString('base64') });
  await call(rt, 'import.preview', { token: openB.token, sheetName: 'CanHang', headerRow: 0, mapping: mSimple });
  await call(rt, 'import.commit', { token: openB.token });
  await rt.drain();
  rt.close();

  // --- C: DB hoàn toàn tách biệt ---
  rt = createRuntime({
    dataDir: dirC,
    version: '0.10.0',
    licenseCompany: () => ({ ten: 'Cong ty C', ma_so_thue: mstC }),
  });
  const dbIdC = rt.app.settings.get('database_id');
  assert.ok(dbIdC && dbIdC !== dbIdA && dbIdC !== dbIdB);
  reg.upsert({ ten: 'Cong ty C', mst: mstC, dir: dirC, databaseId: dbIdC });

  const bufC = await makeSimpleWorkbook([['C-001', '29H-33333', '07/10/2026 08:00', 18000, 'Kho C']]);
  const openC = await call(rt, 'import.open', { fileName: 'c.xlsx', base64: bufC.toString('base64') });
  await call(rt, 'import.preview', { token: openC.token, sheetName: 'CanHang', headerRow: 0, mapping: mSimple });
  await call(rt, 'import.commit', { token: openC.token });
  await rt.drain();
  rt.close();

  // --- Relaunch về A: toàn bộ dữ liệu, database_id, template và auth của A còn nguyên ---
  rt = createRuntime({
    dataDir: dirA,
    version: '0.10.0',
    licenseCompany: () => ({ ten: 'Cong ty A', ma_so_thue: mstA }),
  });
  assert.equal(rt.app.settings.get('database_id'), dbIdA);
  assert.equal(rt.app.auth.enabled(), true);
  const loginRes = await call(rt, 'auth.login', { ten_dang_nhap: 'admin_a', mat_khau: 'AdminA@12345' });
  assert.equal(loginRes.user.ten_dang_nhap, 'admin_a');
  const phieuA = rt.app.db.all('SELECT so_phieu FROM phieu_can');
  assert.deepEqual(phieuA.map((r) => r.so_phieu), ['A-001']);
  const tplRes = rt.app.imports.templates();
  assert.ok(tplRes.templates.some((t) => t.name === 'Mau A'));
  await rt.drain();
  rt.close();

  fs.rmSync(root, { recursive: true, force: true });
});

test('E2E Mẫu nhập Excel: chỉ lưu cấu hình (không lưu file mẫu), dedup & rollback batch', async () => {
  const root = tempRoot('v33-e2e-tpl-');
  const rt = createRuntime({ dataDir: root, version: '0.10.0' });

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('CanHang');
  ws.addRow(['CÔNG TY VẬN TẢI HAK']);
  ws.addRow(['BẢNG KÊ PHIẾU CÂN']);
  ws.addRow(['Số phiếu', 'Biển số', 'Ngày cân', 'KL hàng (kg)', 'Kho']);
  ws.addRow(['PC-901', '92H-00101', '05/10/2026 08:15', 14200, 'Kho 1']);
  ws.addRow(['PC-902', '92H-00102', '05/10/2026 09:30', 16500, 'Kho 1']);
  const buf = Buffer.from(await wb.xlsx.writeBuffer());

  const tplSaved = await call(rt, 'import.templates.update', {
    action: 'save',
    template: {
      name: 'Mau Test Config Only',
      headerRow: 2,
      headerRows: 1,
      columns: {
        so_phieu: 'Số phiếu',
        bien_so: 'Biển số',
        ngay_gio_can_1: 'Ngày cân',
        kl_hang_kg: 'KL hàng (kg)',
        noi_xuat: 'Kho',
      },
      fallbackUnit: 'kg',
    },
  });
  const tplId = tplSaved.templates.at(-1).id;
  await call(rt, 'import.templates.update', { action: 'default', id: tplId });
  assert.ok(tplSaved.templates.some((t) => t.name === 'Mau Test Config Only'));

  // Kiểm tra DB không hề lưu nội dung file mẫu hay đường dẫn file mẫu
  const rawSettings = rt.app.db.all('SELECT * FROM settings');
  for (const row of rawSettings) {
    const s = JSON.stringify(row);
    assert.ok(!s.includes('PK\\u0003\\u0004'), 'Không được lưu binary xlsx vào settings');
    assert.ok(!s.includes('.xlsx'), 'Không được lưu đường dẫn file mẫu vào cấu hình mẫu');
  }

  const opened = await call(rt, 'import.open', { fileName: 'mau-nhap-test.xlsx', base64: buf.toString('base64') });
  const prev = await call(rt, 'import.preview', { token: opened.token, sheetName: 'CanHang' });
  assert.equal(prev.counts.new, 2);

  const committed = await call(rt, 'import.commit', { token: opened.token });
  assert.ok(committed.batchId);
  assert.equal(rt.app.db.all('SELECT id FROM phieu_can').length, 2);

  // Import lại cùng file → dedup nhận diện trùng (new = 0)
  const opened2 = await call(rt, 'import.open', { fileName: 'mau-nhap-test.xlsx', base64: buf.toString('base64') });
  const prev2 = await call(rt, 'import.preview', { token: opened2.token, sheetName: 'CanHang' });
  assert.equal(prev2.counts.new, 0);

  // Undo batch → batch được đánh dấu hoàn tác và dữ liệu không còn hiệu lực (nhập lại báo new = 2)
  const undoRes = await call(rt, 'import.undo', { batchId: committed.batchId, reason: 'E2E test rollback' });
  assert.ok(undoRes);
  const opened3 = await call(rt, 'import.open', { fileName: 'mau-nhap-test.xlsx', base64: buf.toString('base64') });
  const prev3 = await call(rt, 'import.preview', { token: opened3.token, sheetName: 'CanHang' });
  assert.equal(prev3.counts.new, 2);

  await rt.drain();
  rt.close();
  fs.rmSync(root, { recursive: true, force: true });
});
