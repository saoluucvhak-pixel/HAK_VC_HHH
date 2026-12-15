'use strict';
/**
 * Tên tệp nhật ký (logs/app_YYYY-MM-DD.log) lấy ngày theo giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7),
 * kể cả khi máy đặt múi giờ UTC. Trước đây dùng toISOString() nên 00:00–06:59 sáng giờ VN bị lùi một ngày.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

// Chạy runtime trong tiến trình con với TZ=UTC và đồng hồ giả cố định.
function logFilesAt(isoUtc) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vclog-'));
  const script = `
    const FIXED = Date.parse(${JSON.stringify(isoUtc)});
    const RealDate = Date;
    global.Date = class extends RealDate {
      constructor(...a) { if (a.length) super(...a); else super(FIXED); }
      static now() { return FIXED; }
    };
    const { createRuntime } = require(${JSON.stringify(path.join(ROOT, 'src', 'runtime'))});
    const rt = createRuntime({ dataDir: ${JSON.stringify(dir)}, driver: 'node:sqlite', autoBackupMs: 0 });
    rt.log('kiểm tra tên tệp nhật ký');
    rt.close();
    process.stdout.write(JSON.stringify({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone, offset: new RealDate(FIXED).getTimezoneOffset() }));
  `;
  const env = { ...process.env, TZ: 'UTC' };
  delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ['-e', script], { env, encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, r.stderr);
  const info = JSON.parse(r.stdout);
  const files = fs.readdirSync(path.join(dir, 'logs')).filter((f) => /^app_.*\.log$/.test(f));
  fs.rmSync(dir, { recursive: true, force: true });
  return { info, files };
}

test('TZ=UTC, 00:30 sáng 15/12/2026 giờ VN (17:30 UTC ngày 14): tệp nhật ký mang ngày 15/12', () => {
  const { info, files } = logFilesAt('2026-12-14T17:30:00Z');
  assert.equal(info.offset, 0, 'tiến trình con phải chạy ở múi giờ UTC');
  assert.deepEqual(files, ['app_2026-12-15.log']);
});

test('TZ=UTC, 06:59 sáng giờ VN vẫn là ngày VN; 07:00 sáng giờ VN không đổi ngày', () => {
  assert.deepEqual(logFilesAt('2026-12-14T23:59:00Z').files, ['app_2026-12-15.log']);
  assert.deepEqual(logFilesAt('2026-12-15T00:00:00Z').files, ['app_2026-12-15.log']);
});

test('TZ=UTC, 23:30 tối 31/12 giờ VN: vẫn là ngày 31/12, không nhảy sang năm mới', () => {
  assert.deepEqual(logFilesAt('2026-12-31T16:30:00Z').files, ['app_2026-12-31.log']);
});
