'use strict';

const fs = require('fs');
const path = require('path');
const { isInside } = require('../src/utils/safePath');

function existingFile(p) {
  if (typeof p !== 'string' || !path.isAbsolute(p)) return null;
  try {
    const real = fs.realpathSync.native(path.resolve(p));
    return fs.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

/** Giới hạn tệp theo thư mục hiện hành và tệp mà người dùng đã chọn lưu trong phiên. */
function allowedFile(p, roots, saved = new Set()) {
  const target = existingFile(p);
  if (!target) return null;
  if (saved.has(target)) return target;
  for (const root of roots) {
    if (!isInside(root, p)) continue;
    try {
      if (isInside(fs.realpathSync.native(root), target)) return target;
    } catch {
      // Thư mục dữ liệu có thể đã đổi hoặc bị xóa.
    }
  }
  return null;
}

module.exports = { existingFile, allowedFile };
