'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { promisify } = require('node:util');
const { execFile } = require('node:child_process');
const { InstallAdmin } = require('../src/licensing/install-admin');

function createInstallAdmin(dir, dialog) {
  return new InstallAdmin(dir, {
    async verifyWindows() {
      if (process.platform !== 'win32') throw new Error('Máy này không hỗ trợ xác thực Windows cho Install Admin');
      fs.mkdirSync(dir, { recursive: true });
      const cmd = fs.readFileSync(path.join(__dirname, 'install-admin-windows.ps1'), 'utf8');
      const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      try {
        const { stdout } = await promisify(execFile)(ps, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(cmd, 'utf16le').toString('base64')], {
          env: { ...process.env, VCCOST_INSTALL_ADMIN_ROOT: dir }, windowsHide: true, timeout: 120000,
        });
        return JSON.parse(stdout.trim());
      } catch { throw new Error('Xác thực Windows thất bại, bị hủy hoặc không khả dụng'); }
    },
    async saveRecovery(value) {
      const result = await dialog.showSaveDialog({
        title: 'Lưu tệp phục hồi riêng của quản trị bản cài', defaultPath: 'VC-Cost-Install-Admin.hakrecovery',
        filters: [{ name: 'Tệp phục hồi Install Admin', extensions: ['hakrecovery'] }],
      });
      if (result.canceled || !result.filePath) return false;
      fs.writeFileSync(result.filePath, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
      return true;
    },
  });
}

module.exports = { createInstallAdmin };
