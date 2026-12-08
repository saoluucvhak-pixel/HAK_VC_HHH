'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
let checked = 0;
let failed = 0;
function checkDirectory(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) checkDirectory(file);
    else if (entry.isFile() && /\.m?js$/.test(entry.name)) {
      const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
      checked++;
      if (result.status !== 0) {
        console.error(result.error || `Lỗi kiểm tra cú pháp: ${path.relative(root, file)}`);
        failed++;
      }
    }
  }
}

for (const dir of ['src', 'renderer', 'electron', 'tools', 'scripts']) checkDirectory(path.join(root, dir));
console.log(`Đã kiểm tra cú pháp ${checked} tệp, ${failed} lỗi.`);
if (failed) process.exitCode = 1;
