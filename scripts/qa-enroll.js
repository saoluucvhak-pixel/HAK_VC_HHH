#!/usr/bin/env node
'use strict';
/** Kích hoạt BẢN KIỂM THỬ tại vị trí giấy phép mặc định của máy (CI nghiệm thu bộ cài): node scripts/qa-enroll.js <VC Cost.exe> <key.pem> */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const [exe, key] = process.argv.slice(2);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-qa-enroll-'));
const dev = path.join(dir, 'device.json');
// Chỉ kích hoạt GIẤY PHÉP: đặt VCCOST_DATA_DIR tạm để không chạm sổ công ty / thư mục dữ liệu mặc định (%APPDATA%\VCCost) — nghiệm thu bộ cài (accept-windows.ps1)
// yêu cầu thư mục đó CHƯA tồn tại để chứng minh bộ cài tự tạo dữ liệu mới.
const envNoData = { ...process.env, VCCOST_DATA_DIR: path.join(dir, 'khong-dung-du-lieu') };
const step = (label, r) => { if (r.status !== 0) { console.error(`${label} lỗi (exit ${r.status}) ${r.stderr || ''}`); process.exit(1); } };
step('prepare', spawnSync(exe, ['--qa-prepare', dev], { windowsHide: true, env: envNoData }));
step('issue', spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'qa-license.js'), 'issue', '--key', key, '--request', '@' + dev, '--out', dir], { encoding: 'utf8' }));
step('accept', spawnSync(exe, ['--qa-accept', path.join(dir, 'HAK-CaiDat.haksetup'), path.join(dir, 'phan-hoi.txt')], { windowsHide: true, env: envNoData }));
fs.rmSync(dir, { recursive: true, force: true });
console.log('Đã kích hoạt bản kiểm thử trên máy này (khóa thử).');
