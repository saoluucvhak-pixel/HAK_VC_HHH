'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');
const { createRuntime } = require('../src/runtime');

test('phân trang dùng mặc định khi limit sai, chuẩn hóa giới hạn âm về 0', (t) => {
  const app = createApp({ driver: 'node:sqlite' });
  t.after(() => app.close());
  app.audit.log('TEST', 'phieu_can', 1);
  app.alerts.open('TEST', 'phieu_can', 1, null, 'Cảnh báo thử');
  const methods = [
    (limit, offset) => app.alerts.list({ limit, offset }).rows,
    (limit, offset) => app.audit.list({ limit, offset }).rows,
    (limit, offset) => app.imports.batchRows(1, { limit, offset }).rows,
    (limit, offset) => app.reports.periods(limit),
    (limit, offset) => app.reports.tickets({}, { limit, offset }).rows,
    (limit, offset) => app.recon.results(1, { limit, offset }).rows,
  ];
  for (const list of methods) {
    const expected = list(undefined, 0);
    for (const invalid of ['abc', NaN]) assert.deepEqual(list(invalid, NaN), expected);
    assert.deepEqual(list(-10, -1), []);
  }
  assert.equal(app.audit.list({ limit: 'abc' }).rows.length, 1);
  assert.equal(app.alerts.list({ limit: NaN }).rows.length, 1);
});

test('các bản xem trước A4 dùng cùng HTML với bước xuất PDF và không tạo file', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-preview-a4-'));
  let rendered, pdfOptions;
  const rt = createRuntime({ dataDir, driver: 'node:sqlite', autoBackupMs: 0,
    renderPdf: async (html, options) => { rendered = html; pdfOptions = options; return Buffer.from('%PDF-1.4'); } });
  t.after(() => { rt.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const seed = await rt.dispatch('seed.loadSample', {});
  assert.ok(seed.ok, seed.error);
  const carrier = rt.app.db.get('SELECT id FROM don_vi_van_chuyen ORDER BY id LIMIT 1');
  const requests = [
    ['statement', { filter: { don_vi_id: carrier.id } }], ['priceSheet', { ngay: '2026-10-01' }],
    ['tauSummary', { filter: {} }], ['detail', { filter: {} }], ['report', { kind: 'carrier', filter: {} }],
  ];
  for (const [kind, params] of requests) {
    const files = fs.readdirSync(rt.dirs.exports);
    const preview = await rt.dispatch('print.preview', { kind, params });
    assert.equal(preview.ok, true, preview.error);
    assert.match(preview.data.html, /@page\s*\{\s*size: A4/);
    assert.deepEqual(fs.readdirSync(rt.dirs.exports), files);
    const pdf = await rt.dispatch(`export.${kind}Pdf`, params);
    assert.equal(pdf.ok, true, pdf.error);
    assert.equal(rendered, preview.data.html);
    if (kind === 'report') assert.equal(pdfOptions.landscape, true);
  }
  const unsupported = await rt.dispatch('print.preview', { kind: 'unsupported', params: {} });
  assert.equal(unsupported.ok, false);
});
