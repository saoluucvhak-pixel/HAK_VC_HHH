'use strict';
/**
 * Tên tệp sao lưu lấy giờ Việt Nam (UTC+7): sao lưu lúc 0h30 ngày 15/12/2026 giờ Việt Nam (= 17h30 ngày 14/12 giờ UTC)
 * phải mang ngày 2026-12-15. Trước khi sửa, tên tệp lấy giờ UTC nên lùi về 2026-12-14.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { uniqueBackupPath } = require('../src/database/snapshot');

test('Tên tệp sao lưu theo giờ Việt Nam', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-hhh-bk-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  t.mock.method(Date, 'now', () => Date.parse('2026-12-14T17:30:00.000Z'));
  const f = uniqueBackupPath(dir, 'AUTO');
  assert.equal(path.basename(f), 'app_2026-12-15T00-30-00_AUTO.db');
});
