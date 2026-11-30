'use strict';
/**
 * Theo dõi số lần LIÊN TIẾP không đọc được số serial phần cứng (PowerShell/WMI bị chặn, chậm, lỗi).
 * Giấy phép vẫn mở được nhờ serial đã lưu lúc kích hoạt (dung sai), nhưng nếu lỗi kéo dài người dùng cần được báo rõ để xử lý
 * trước khi bị khóa. Trạng thái ghi ở file thường cạnh giấy phép (không chứa bí mật).
 */
const fs = require('node:fs');
const path = require('node:path');

const THRESHOLD = 3;

class HwHealth {
  constructor(file) { this.file = file; }
  _read() { try { const j = JSON.parse(fs.readFileSync(this.file, 'utf8')); return Number.isInteger(j.fails) && j.fails >= 0 ? j.fails : 0; } catch { return 0; } }
  /** Ghi nhận một lần đọc: serialOk=false → tăng bộ đếm liên tiếp, true → về 0. Trả số lần lỗi liên tiếp. */
  record(serialOk) {
    const prev = this._read(); const next = serialOk ? 0 : prev + 1;
    if (next !== prev) { try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify({ fails: next })); } catch { /* phụ */ } }
    return next;
  }
  /** Thông báo cho người dùng khi lỗi liên tiếp đạt ngưỡng; null nếu chưa cần. */
  message(fails) {
    if (fails < THRESHOLD) return null;
    return `VC Cost đã ${fails} lần liên tiếp không đọc được số serial phần cứng của máy (PowerShell/WMI bị chặn hoặc quá chậm).\n\n` +
      'Hiện app vẫn mở nhờ serial đã lưu lúc kích hoạt, nhưng nếu tình trạng này kéo dài giấy phép có thể bị từ chối do khác mã máy.\n\n' +
      'Cách xử lý: nhờ bộ phận IT cho phép PowerShell/WMI cho tài khoản Windows này (hoặc tắt phần mềm chặn), rồi mở lại VC Cost. Nếu vẫn lỗi, gửi thông báo này cho HAK.';
  }
}

module.exports = { HwHealth, THRESHOLD };
