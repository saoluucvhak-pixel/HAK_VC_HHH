'use strict';
/**
 * Dev server: chạy giao diện trong trình duyệt (kiểm thử UI/Playwright) với CÙNG handlers như Electron.
 *   node tools/dev-server.js [port] [dataDir]
 * POST /api/<channel> {args} → {ok,data|error}
 */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createRuntime } = require('../src/runtime');

const ROOT = path.join(__dirname, '..');
const RENDERER = path.join(ROOT, 'renderer');
const FONTS = path.join(ROOT, 'node_modules', '@fontsource');
const FONT_URL = '/node_modules/@fontsource/';
const MAX_BODY = 50 * 1024 * 1024;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.pdf': 'application/pdf', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel', '.csv': 'text/csv; charset=utf-8', '.db': 'application/vnd.sqlite3', '.zip': 'application/zip',
};

function inside(base, target) {
  const relative = path.relative(base, target);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function getFile(base, name) {
  const target = path.resolve(base, name);
  if (!inside(base, target)) return null;
  try {
    const real = fs.realpathSync(target);
    return inside(fs.realpathSync(base), real) && fs.statSync(real).isFile() ? real : null;
  } catch { return null; }
}

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function handleApi(req, res, rt, channel) {
  const tooLarge = () => {
    res.setHeader('Connection', 'close');
    json(res, 413, { ok: false, error: 'Dung lượng dữ liệu gửi lên vượt quá 50 MB.' });
  };
  if (Number(req.headers['content-length']) > MAX_BODY) {
    req.resume();
    return tooLarge();
  }
  const chunks = [];
  let size = 0;
  req.on('data', (chunk) => {
    if (size > MAX_BODY) return;
    size += chunk.length;
    if (size <= MAX_BODY) chunks.push(chunk);
    else { chunks.length = 0; tooLarge(); }
  });
  req.on('error', () => { if (!res.writableEnded && !res.destroyed) res.destroy(); });
  req.on('end', async () => {
    if (size > MAX_BODY) return;
    let args;
    try { args = JSON.parse(Buffer.concat(chunks, size).toString('utf8') || '{}'); }
    catch { return json(res, 400, { ok: false, error: 'Dữ liệu JSON không hợp lệ.' }); }
    try { json(res, 200, await rt.dispatch(channel, args)); }
    catch { json(res, 500, { ok: false, error: 'Máy chủ không xử lý được yêu cầu.' }); }
  });
}

function serveFile(req, res, file, downloadName) {
  const headers = { 'Content-Type': MIME[path.extname(downloadName || file).toLowerCase()] || 'application/octet-stream' };
  if (downloadName) {
    const ascii = downloadName.replace(/[^\x20-\x7E]|["\\]/g, '_');
    const encoded = encodeURIComponent(downloadName).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16));
    headers['Content-Disposition'] = `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
  }
  if (req.method === 'HEAD') { res.writeHead(200, headers); return res.end(); }
  const stream = fs.createReadStream(file);
  stream.once('open', () => { res.writeHead(200, headers); stream.pipe(res); });
  stream.on('error', () => {
    if (res.headersSent) res.destroy();
    else res.writeHead(404).end('Not found');
  });
  res.once('close', () => stream.destroy());
}

function start({ port = 5180, dataDir = null, driver = null, firstRunSetup = false, licenseCompany = null, licenseInfo = null } = {}) {
  const dir = dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'vccost-dev-'));
  let browser = null;
  const renderPdf = async (html, options) => {
    let chromium;
    try { ({ chromium } = require('playwright-core')); }
    catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error;
      throw new Error('Chưa cài playwright-core. Hãy cài dependency của dự án và Chromium để xuất PDF.');
    }
    const executablePath = process.env.CHROMIUM_PATH;
    browser = browser || await chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'chromium' }), args: ['--no-sandbox'] });
    const page = await browser.newPage();
    try { await page.setContent(html, { waitUntil: 'load' }); return await page.pdf({ ...require('../src/print/pdfOptions').pdfOptions(), ...options }); } finally { await page.close(); }
  };
  const rt = createRuntime({ dataDir: dir, version: 'dev', driver, firstRunSetup, licenseCompany, licenseInfo, renderPdf });
  const server = http.createServer((req, res) => {
    let url;
    try { url = decodeURIComponent(req.url.split('?')[0]); }
    catch { return json(res, 400, { ok: false, error: 'Đường dẫn URL không hợp lệ.' }); }
    if (req.method === 'POST' && url.startsWith('/api/')) return handleApi(req, res, rt, url.slice(5));
    if (!['GET', 'HEAD'].includes(req.method) || !url.startsWith('/') || /[\\\x00-\x1F]/.test(url)
        || url.split('/').some((part) => part === '..' || part === '.')) return res.writeHead(404).end('Not found');

    let file, downloadName;
    if (url.startsWith('/exports/')) {
      downloadName = url.slice('/exports/'.length);
      if (!downloadName.includes('/')) file = getFile(rt.dirs.exports, downloadName);
    } else if (url.startsWith(FONT_URL)) {
      file = getFile(FONTS, url.slice(FONT_URL.length));
    } else if (!url.startsWith('/node_modules/')) {
      file = getFile(RENDERER, url === '/' ? 'index.html' : url.replace(/^\/(?:renderer\/)?/, ''));
    }
    if (!file) return res.writeHead(404).end('Not found');
    return serveFile(req, res, file, downloadName);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, rt, port, dir, close: () => { server.close(); rt.close(); if (browser) browser.close().catch(() => {}); } })));
}

module.exports = { start };
if (require.main === module) {
  start({ port: Number(process.argv[2]) || 5180, dataDir: process.argv[3] || null }).then((s) => console.log(`Dev server: http://127.0.0.1:${s.port}  (dữ liệu: ${s.dir})`));
}
