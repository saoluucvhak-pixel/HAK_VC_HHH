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
  const row = { so_phieu: '=1+1', bien_so: '+A1', noi_xuat_goc: '-A1', ghi_chu: '@A1', kl_hang_kg: 15000 };
  const rows = Array(2500).fill(row);
  rows[1] = { ...row, so_phieu: '00007', ghi_chu: '-12' };
  rows.indexOf = () => assert.fail('Không dò lại toàn bộ danh sách để lấy STT');
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await ticketsWorkbook({ rows, total: rows.length }, {}));
  const sheet = book.getWorksheet(1);
  for (let i = 0; i < rows.length; i++) assert.equal(sheet.getCell(i + 5, 1).value, i + 1);
  for (const [address, value] of Object.entries({ B5: '=1+1', E5: '+A1', G5: '-A1', V5: '@A1', B6: '00007', V6: '-12' })) {
    const cell = sheet.getCell(address);
    assert.equal(cell.type, ExcelJS.ValueType.String);
    assert.equal(cell.numFmt, '@');
    assert.equal(cell.value, value);
  }
  assert.equal(sheet.getCell('L2505').value.formula, 'SUBTOTAL(9,L5:L2504)');
});
