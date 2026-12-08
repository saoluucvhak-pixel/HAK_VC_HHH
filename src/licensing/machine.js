'use strict';
/**
 * Mã máy 16 byte (Base64URL) = SHA-256("hak-device-v1\n" + định danh hệ điều hành + "\n" + số serial phần cứng)[0..16].
 * Cùng công thức với Báo cáo ngày (Windows: MachineGuid + serial bo mạch → UUID → ổ đĩa 0).
 * Linux/macOS chỉ để chạy dev/CI; app phát hành là Windows.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { encode } = require('./protocol');

const PLACEHOLDER = /^(?:0+|F+|[0-]+|[F-]+|DEFAULT STRING|TO BE FILLED BY O\.?E\.?M\.?|UNKNOWN|NONE|NOT SPECIFIED|SYSTEM SERIAL NUMBER)$/;

function normalize(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim().toUpperCase();
  return PLACEHOLDER.test(v) ? null : v;
}

const run = (file, args) => execFileSync(file, args, { encoding: 'utf8', timeout: 20000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
const readText = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };

function windowsIds() {
  const out = run('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64']);
  const m = /MachineGuid\s+REG_SZ\s+(\S+)/i.exec(out);
  const machine = normalize(m && m[1]);
  let serials = [];
  for (let attempt = 0; attempt < 2 && !serials.some(normalize); attempt++) {   // powershell lần đầu có thể chậm/hết giờ: thử lại một lần để mã máy ổn định
  try {
    const script = "$ErrorActionPreference='SilentlyContinue';(Get-CimInstance Win32_BaseBoard).SerialNumber;'---';(Get-CimInstance Win32_ComputerSystemProduct).UUID;'---';(Get-CimInstance Win32_DiskDrive|Where-Object{$_.Index -eq 0}|Select-Object -First 1).SerialNumber";
    serials = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script]).split('---').map((s) => s.trim());
  } catch { /* không đọc được số serial: dùng chuỗi rỗng như bản tham chiếu */ }
  }
  return { machine, serial: serials.map(normalize).find(Boolean) || '' };
}

function linuxIds() {
  let machine = normalize(readText('/etc/machine-id')) || normalize(readText('/var/lib/dbus/machine-id'));
  if (!machine) {
    const boot = normalize(readText('/proc/sys/kernel/random/boot_id'));
    const host = normalize(os.hostname());
    // Containers on the same host can share a boot ID.
    machine = boot && host ? `${boot}/${host}` : boot || host;
  }
  const serial = ['/sys/class/dmi/id/board_serial', '/sys/class/dmi/id/product_uuid'].map((p) => normalize(readText(p))).find(Boolean) || '';
  return { machine, serial };
}

function macIds() {
  const m = /"IOPlatformUUID"\s*=\s*"([^"]+)"/.exec(run('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice']));
  const s = /"IOPlatformSerialNumber"\s*=\s*"([^"]+)"/.exec(run('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice']));
  return { machine: normalize(m && m[1]), serial: normalize(s && s[1]) || '' };
}

/** Đọc định danh hệ điều hành + serial phần cứng của máy này: { machine, serial } (serial '' nếu không đọc được). */
function readIds() {
  return process.platform === 'win32' ? windowsIds() : process.platform === 'darwin' ? macIds() : linuxIds();
}

/** Mã máy 16 byte (Base64URL) từ { machine, serial }. */
function fromIds(ids) {
  if (!ids || !ids.machine) throw new Error('Không đọc được định danh của hệ điều hành trên máy này.');
  const hash = crypto.createHash('sha256').update(`hak-device-v1\n${ids.machine}\n${ids.serial || ''}`, 'utf8').digest();
  return encode(hash.subarray(0, 16));
}

function fingerprint(read = null) { return fromIds(read ? read() : readIds()); }

module.exports = { fingerprint, normalize, readIds, fromIds };
