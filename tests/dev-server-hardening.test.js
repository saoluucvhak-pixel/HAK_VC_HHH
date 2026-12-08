'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { start } = require('../tools/dev-server');

function request(server, target, { body, method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: server.address().port, path: target, method,
      headers: { connection: 'close', ...headers } }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

test('dev server giới hạn file tĩnh, xử lý lỗi API và tải tên tệp tiếng Việt', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-dev-hardening-'));
  const dev = await start({ port: 0, dataDir: dir, driver: 'node:sqlite' });
  await dev.rt.ready;
  t.after(() => { dev.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const get = (target, options) => request(dev.server, target, options);
  for (const target of ['/package.json', '/../package.json', '/src/runtime.js']) {
    assert.equal((await get(target)).status, 404, target);
  }
  assert.equal((await get('/%E0%A4%A')).status, 400);
  assert.equal((await get('/')).status, 200);
  assert.equal((await get('/app.js')).status, 200);
  assert.equal((await get('/node_modules/@fontsource/manrope/400.css')).status, 200);

  assert.equal((await get('/api/app.info', { method: 'POST', body: '{' })).status, 400);
  assert.equal((await get('/api/app.info', { method: 'POST', headers: { 'content-length': 50 * 1024 * 1024 + 1 } })).status, 413);
  assert.equal(JSON.parse((await get('/api/app.info', { method: 'POST' })).body).ok, true);

  const originalDispatch = dev.rt.dispatch;
  try {
    dev.rt.dispatch = async () => { throw new Error('Chi tiết nội bộ'); };
    const invalid = await get('/api/app.info', { method: 'POST' });
    assert.equal(invalid.status, 500);
    assert.equal(JSON.parse(invalid.body).ok, false);
    assert.doesNotMatch(invalid.body, /Chi tiết nội bộ/);
  } finally { dev.rt.dispatch = originalDispatch; }

  const name = 'Bảng kê.pdf';
  fs.writeFileSync(path.join(dev.rt.dirs.exports, name), '%PDF mẫu');
  const downloaded = await get('/exports/' + encodeURIComponent(name));
  assert.equal(downloaded.status, 200);
  assert.equal(downloaded.headers['content-type'], 'application/pdf');
  assert.ok(downloaded.headers['content-disposition'].includes("filename*=UTF-8''" + encodeURIComponent(name)));
  assert.equal(downloaded.body, '%PDF mẫu');
});
