'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { auditAnomalies } = require('../src/services/TimeAnomalyService');
const { ticketsWorkbook } = require('../src/excel/exporters');

test('audit gộp cờ bì, quay vòng và tải trọng trên cùng phiếu, giữ biển số hiển thị', () => {
  const vehicle = { bien_so: '92H-00903', bien_so_chuan: '92H00903' };
  const tickets = [
    { ...vehicle, id: 1, ngay_gio_can_1: '2026-10-01T08:00:00', ngay_gio_can_2: '2026-10-01T08:05:00', can_lan_1: 10000, can_lan_2: 25000, kl_hang_kg: 15000 },
    { ...vehicle, id: 2, ngay_gio_can_1: '2026-10-01T08:06:00', ngay_gio_can_2: '2026-10-01T08:11:00', can_lan_1: 11200, can_lan_2: 51200, kl_hang_kg: 40000 },
  ];
  const result = auditAnomalies(tickets);
  assert.equal(result.anomalyCount, 1);
  assert.equal(result.issues[0].ticket_id, 2);
  assert.equal(result.issues[0].bien_so, vehicle.bien_so);
  assert.deepEqual(result.issues[0].flags.map(({ code }) => code).sort(), ['OVERLOAD_SPIKE', 'SHORT_GAP', 'TARA_DRIFT']);
});

test('xuất 2.500 phiếu với STT liên tục và ô văn bản an toàn', async () => {
  const row = { so_phieu: '=1+1', bien_so: '+A1', noi_xuat_goc: '-A1', ghi_chu: '@A1', tai_xe: '00123', kl_hang_kg: 15000 };
  const rows = Array(2500).fill(row);
  rows[1] = { ...row, so_phieu: '00007', ghi_chu: '-12' };
  rows.indexOf = () => assert.fail('Không dò lại toàn bộ danh sách để lấy STT');
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await ticketsWorkbook({ rows, total: rows.length }, {}));
  const sheet = book.getWorksheet(1);
  for (let i = 0; i < rows.length; i++) assert.equal(sheet.getCell(i + 5, 1).value, i + 1);
  for (const [address, value] of Object.entries({ B5: '=1+1', E5: '+A1', G5: '-A1', V5: '@A1', W5: '00123', B6: '00007', V6: '-12' })) {
    const cell = sheet.getCell(address);
    assert.equal(cell.type, ExcelJS.ValueType.String);
    assert.equal(cell.numFmt, '@');
    assert.equal(cell.value, value);
  }
  assert.equal(sheet.getCell('L2505').value.formula, 'SUBTOTAL(9,L5:L2504)');
});

test('sửa tài xế ghi audit, giữ trạng thái duyệt và từ chối trọng lượng sai', (t) => {
  const { createApp } = require('../src/app');
  const app = createApp({ driver: 'node:sqlite' });
  t.after(() => app.close());
  app.settings.set('duyet_phieu', { bat: true });
  const { id } = app.db.run(`INSERT INTO phieu_can(so_phieu, ngay_gio_can_1, bien_so_goc, bien_so, bien_so_chuan,
    can_lan_1, can_lan_2, kl_hang_kg, noi_xuat_goc, business_key, strong_key, fingerprint, trang_thai_duyet)
    VALUES ('00007', '2026-10-01T08:00:00', '92H-00903', '92H-00903', '92H00903',
    30000, 13000, 17000, 'Kho', '00007|KHO', 'strong', 'fp', 'DA_DUYET')`);
  const updated = app.tickets.update(id, { tai_xe: 'Tài xế mẫu' }, 'Cập nhật người lái');
  assert.equal(updated.tai_xe, 'Tài xế mẫu');
  assert.deepEqual(app.reports.tickets({ search: 'Tài xế mẫu' }).rows.map((row) => row.id), [id]);
  assert.equal(updated.trang_thai_duyet, 'DA_DUYET');
  const audit = app.db.get("SELECT * FROM audit_log WHERE action='UPDATE_TICKET' AND entity_id=?", [id]);
  assert.equal(JSON.parse(audit.new_value).tai_xe, 'Tài xế mẫu');
  assert.equal(audit.note, 'Cập nhật người lái');
  for (const [key, value] of [['can_lan_1', NaN], ['can_lan_2', 'không hợp lệ']]) {
    assert.throws(() => app.tickets.update(id, { [key]: value }, 'Cân lại'), /số hữu hạn/);
  }
  assert.equal(app.tickets.get(id).can_lan_1, 30000);
  assert.equal(app.tickets.get(id).can_lan_2, 13000);
});

test('chi tiết vận chuyển và lỗi import giữ chữ số đầu và ký tự giống công thức', async () => {
  const { detailWorkbook } = require('../src/excel/forms');
  const { importIssuesWorkbook } = require('../src/excel/exporters');
  const benA = { ten: 'Bên A', ma: 'A' }, benB = { ten: 'Bên B', ma: 'B' };
  const row = { so_phieu: '00007', bien_so: '+A1', noi_xuat: '=1+1', noi_den: '-A1', kl_hang_kg: 15000 };
  const next = { ...row, so_phieu: '@A1' };
  const detail = await detailWorkbook({ benA, period: { text: 'Đợt thử' }, sections: [{
    benB, title: 'Chi tiết vận chuyển', sheet: 'Chi tiết', don_vi: 'B',
    xes: [{ bien_so: row.bien_so, rows: [row, next], so_chuyen: 2, kg: 30000, tien: 0 }],
    tot: { xe: 1, so_chuyen: 2, kg: 30000, tien: 0 },
  }] });
  const issues = await importIssuesWorkbook([row, next].map((r, i) => ({
    ...r, source_row: i + 2, phan_loai: 'ERROR', errors: ['Dữ liệu lỗi'],
  })));
  for (const [buffer, expected] of [[detail, ['00007', '+A1', '=1+1', '-A1', '@A1']], [issues, ['00007', '+A1', '=1+1', '@A1']]]) {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(buffer);
    const textValues = new Set();
    book.getWorksheet(1).eachRow((r) => r.eachCell((c) => {
      if (c.type === ExcelJS.ValueType.String && c.numFmt === '@') textValues.add(c.value);
    }));
    for (const value of expected) assert.ok(textValues.has(value), value);
  }
});


test('printTable lưu cột văn bản thành chuỗi kể cả khi đầu vào là số', async () => {
  const { printTable } = require('../src/excel/exporters');
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Văn bản');
  printTable(sheet, 1, [{ header: 'Số phiếu', text: true, get: (row) => row }], ['00123', 12345, '=1+1']);
  const reopened = new ExcelJS.Workbook();
  await reopened.xlsx.load(await book.xlsx.writeBuffer());
  for (const [i, value] of ['00123', '12345', '=1+1'].entries()) {
    const cell = reopened.getWorksheet(1).getCell(i + 2, 1);
    assert.equal(cell.type, ExcelJS.ValueType.String);
    assert.equal(cell.numFmt, '@');
    assert.equal(cell.value, value);
  }
});
