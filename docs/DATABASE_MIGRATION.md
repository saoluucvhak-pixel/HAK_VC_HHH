# DATABASE MIGRATION & ROLLBACK — HAK_VC_HHH (VC Cost)

Tài liệu đặc tả quy trình nâng cấp cơ sở dữ liệu SQLite (Schema 1 → 10), nâng cấp Sổ công ty (`vccost-companies.json` v1 → v2), cơ chế sao lưu tiền nâng cấp và quy trình quay lui (rollback) theo **HAK Master Standard V3.3**.

---

## 1. Lịch sử nâng cấp Schema SQLite (1 → 10)

| Schema | Migration File | Nội dung chính | Bảo toàn dữ liệu |
|---|---|---|---|
| **1** | `001_init.sql` | Bảng danh mục (`xe`, `don_vi_van_chuyen`, `dia_diem`, `tuyen_van_chuyen`, `hop_dong`, `bang_gia_van_chuyen`, `gia_dau`, `dot_van_chuyen`), `phieu_can`, `import_batch`, `chot_ky`, `audit_log`, `settings` | Khởi tạo |
| **2–8** | `002..008_*.sql` | Bổ sung `nguoi_dung`, phân quyền, duyệt phiếu (`trang_thai_duyet`), chốt kỳ snapshot (`chot_ky_snapshot`), đối chiếu đối tác, bảng giá theo ngày cân, cảnh báo (`alerts`), lưu cấu hình lô nhập | `PRE_MIGRATION` trước nâng cấp |
| **9** | `009_*.sql` | Hỗ trợ mở rộng đối chiếu và cấu trúc mẫu nhập Excel (`excel_import_templates`) | Tự động nâng cấp an toàn |
| **10** | `010_tai_xe_phieu_can.sql` | Bổ sung cột `tai_xe` (Tài xế) vào bảng `phieu_can` | `ALTER TABLE ADD COLUMN` an toàn |

> **Lưu ý**: Mọi file migration nguồn được giữ nguyên, không xóa hoặc sửa đổi lịch sử đã phát hành. Mọi bản snapshot `chot_ky_snapshot` của kỳ đã chốt được bảo toàn bất biến.

---

## 2. Quy trình nâng cấp An toàn & Preflight Chỉ đọc

1. **Preflight chỉ đọc (`readDataIdentity`)**:
   - Trước khi `Store`/`Migrator` mở kết nối ghi hoặc chạy `PRAGMA journal_mode=WAL`, hệ thống đọc `data/app.db` ở chế độ `readonly` (`fileMustExist: true`).
   - Phân biệt rõ:
     - `MISSING` (`ENOENT`): Chỉ cho phép khởi tạo CSDL mới khi đang ở luồng tạo hồ sơ mới. Nếu hồ sơ đã đăng ký trong sổ công ty (`ACTIVE`) nhưng mất file DB → **khóa mở/ghi (`RECOVERY_REQUIRED`)**, tuyệt đối không tạo DB trắng.
     - `CORRUPT`: File hỏng hoặc không phải SQLite hợp lệ → **fail closed**, từ chối mở hoặc migrate.
     - `SCHEMA_NEWER`: Schema trong DB cao hơn phiên bản ứng dụng hỗ trợ → từ chối downgrade, giữ nguyên DB.
2. **Sao lưu Tiền Nâng Cấp (`PRE_MIGRATION`)**:
   - Trước khi chạy bất kỳ migration SQLite nào, `Migrator` gọi `BackupService.preMigration({ raw, from })` thực hiện `VACUUM INTO` từ kết nối đang mở (bao gồm cả dữ liệu còn trong WAL), kiểm tra `PRAGMA integrity_check` và schema version nguồn.
   - Nếu bước tạo hoặc xác minh bản sao `PRE_MIGRATION` lỗi → hủy nâng cấp ngay lập tức, DB nguồn giữ nguyên vẹn ở phiên bản cũ.

---

## 3. Nâng cấp Sổ Công Ty (`vccost-companies.json` v1 → v2)

- **Chuẩn hóa MST canonical đầy đủ**: Chuyển khóa từ 10 số đầu (`mstCore`) sang canonical MST đầy đủ (`10` số hoặc `10-3`, 13 số liền tự chuyển `10-3`, giữ số `0` đầu). Không tự gộp trụ sở và chi nhánh.
- **Định danh `databaseId`**: Mỗi công ty được gắn một UUID v4 (`database_id` lưu trong bảng `settings` của DB và `databaseId` trong `vccost-companies.json` v2).
- **Bảo toàn trước nâng cấp**: Khi phát hiện `v: 1`, `CompanyRegistry` tự động sao lưu nguyên bản sang `vccost-companies.json.v1.bak` trước khi ghi bản `v: 2` atomic (qua tệp tạm `.tmp` + `renameSync`) và đồng bộ bản dự phòng `vccost-companies.lkg.json`.
- **Xung đột**: Nếu 2 entry v1 trùng canonical MST nhưng khác thư mục dữ liệu, hoặc MST không hợp lệ → đưa vào danh sách `conflicts` để xử lý thủ công, không tự ghi đè.
- **Gỡ công ty (Tombstone)**: Thao tác gỡ chỉ đánh dấu `status: "REMOVED"` và `removedAt`, giữ nguyên `databaseId` và thư mục dữ liệu. Đăng ký lại sẽ khôi phục đúng `databaseId`, không reset auth hay dữ liệu.

---

## 4. Quy trình Rollback khi Nâng cấp Lỗi

1. **Rollback tự động khi Restore (`BackupService.restore`)**:
   - Bước 1: Kiểm tra tệp backup ở bản tạm (integrity, schema, `company_binding.mst` khớp MST hiện tại, `database_id` nếu khác thì yêu cầu xác nhận).
   - Bước 2: Tạo bản an toàn `PRE_RESTORE` (gồm cả tệp nguồn `imports`).
   - Bước 3: Đóng DB, dời DB + WAL/SHM hiện tại sang `.restore-old`, đưa DB mới vào và xác minh mở lại.
   - Bước 4: Nếu lỗi ở bước 3 → tự động trả `.restore-old` về chỗ cũ, mở lại DB gốc và thông báo rõ trạng thái.
2. **Rollback thủ công sau nâng cấp bộ cài (v0.10.0 → candidate)**:
   - Đóng hoàn toàn `VC Cost.exe`.
   - Khôi phục tệp `data/app.db` từ bản `backups/*_PRE_MIGRATION.db` (hoặc bản backup thủ công đã xuất ra ổ ngoài).
   - Nếu cần hạ cấp `vccost-companies.json`, khôi phục từ `vccost-companies.json.v1.bak`.
   - Cài đặt lại bộ cài `VC-Cost-0.10.0-Setup.exe` (hoặc chạy bản Portable tương ứng).
   - **Lưu ý bảo mật**: `clock.dat` (đồng hồ bảo mật) không bị hạ thấp khi khôi phục DB nghiệp vụ cũ (`TC-46`, `TC-71`).
