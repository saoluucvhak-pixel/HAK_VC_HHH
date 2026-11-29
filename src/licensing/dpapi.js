'use strict';
/**
 * Vùng lưu trữ được bảo vệ của Windows: DPAPI phạm vi người dùng hiện tại (CurrentUser) kèm entropy = mã app,
 * giống bản tham chiếu Báo cáo ngày (ProtectedData.Protect). Gọi qua Windows PowerShell (.NET System.Security) nên không cần module native.
 * Không dùng safeStorage của Electron: khóa của nó nằm trong "Local State" và chỉ được ghi khi tiến trình thoát bình thường,
 * nên tiến trình thoát bằng app.exit (Setup, lệnh kiểm thử) có thể để lại dữ liệu không giải mã được ở lần chạy sau.
 */
const { execFileSync } = require('node:child_process');
const { PRODUCT } = require('./protocol');

const SCRIPT = (op) => `$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;` +
  `$b=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim());` +
  `$e=[Text.Encoding]::UTF8.GetBytes('${PRODUCT}');` +
  `[Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::${op}($b,$e,[Security.Cryptography.DataProtectionScope]::CurrentUser)))`;

function run(op, buf, exec = execFileSync) {
  const out = exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT(op)],
    { input: Buffer.from(buf).toString('base64'), encoding: 'utf8', timeout: 30000, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  return Buffer.from(String(out).trim(), 'base64');
}

const dpapi = (exec) => ({
  encrypt: (buf) => run('Protect', buf, exec),
  decrypt: (buf) => run('Unprotect', buf, exec),
});

module.exports = { dpapi, SCRIPT };
