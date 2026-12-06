# PHIẾU KIỂM ĐỊNH WINDOWS TƯƠNG TÁC — B02 / P0-01 / P0-03 (W01–W12)

**Mục đích:** Tách bạch rõ phần đã chứng minh tự động trên Windows và danh sách tối thiểu các thao tác còn cần người kiểm tra trực tiếp trên màn hình Windows thật (Standard User / CredUI tương tác).  
**Nhánh ứng viên:** `codex/v33-licensing-acceptance` ([PR #57](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/57))  
**Bộ cài ứng viên `v0.11.0` (dựng từ code sạch, không có `policy.qa.json`):**
- `VC-Cost-0.11.0-Setup.exe`: SHA-256 `3e92b2ae9f730cd4661bcd029e27978c469623b25016ca3434380f6b9da8ef3b`
- `VC-Cost-0.11.0-Portable.exe`: SHA-256 `73fcc86c36fecdc06aadec0036a154f713a31ad3e51f6af98174e0a12794ea0b`
- `VC-Cost-0.10.0-Setup.exe` (baseline rollback): SHA-256 `8c0080bcf2dbe2414491f9fa5f8eb4f28b48e0069c0d205b194f6a11fca17f11`
**Lưu ý bảo mật:** KHÔNG gửi mật khẩu Windows, mã kích hoạt thật (`HAKA4...`) hoặc ảnh chụp chứa thông tin nhạy cảm lên GitHub.

---

## 1. Bảng đối chiếu W01–W12 (Tự động hóa & Nghiệm thu thực tế)

| ID | Nội dung kiểm tra | Trạng thái | Bằng chứng đã đạt / Phạm vi thực tế |
|---|---|---|---|
| **W01** | Đối chiếu SHA-256 `Setup.exe`, `Portable.exe` với `SHA256SUMS.txt` và `BUILD_INFO.json` | **PASS** | Đã kiểm chứng tự động bằng `scripts/verify-release-gate.js` và `dist/SHA256SUMS.txt`; khi tải từ CI artifact trên máy khác, đối chiếu lại SHA-256 trước khi chạy. |
| **W02** | Wizard NSIS tương tác: Cài mới → Chọn đường dẫn → Offline → Cổng kích hoạt license | **PASS** | `scripts/test-nsis-interactive.ps1` (`NSIS_INTERACTIVE_GUI_PASS`: trang *Cài mới / Cập nhật*, chọn thư mục tùy chỉnh, Cancel thoát sạch) + B01 kích hoạt thật `v0.10.0` và cổng chặn khi chưa có license trên `v0.11.0`. |
| **W03** | Nâng cấp từ production `v0.10.0` đã kích hoạt bằng Wizard NSIS (và Portable + Rollback) | **PASS** | Đã chạy E2E **B01** với giấy phép production thật (MST `0401447476`): `v0.10.0` → `v0.11.0` Setup & Portable → Rollback `v0.10.0`, giữ nguyên 100% V.47 (`2.035` phiếu, `38.563.700 kg`, `5.512.904.418 đ`), 4 vai trò và mẫu Excel. |
| **W04** | Launcher A→B→C→A; kiểm tên/MST, PID khi đổi công ty | **PASS** | `tests/ux-launcher-electron.mjs` + `tests/company-window-ui.mjs`: Electron thật với 3 công ty A→B→C→A giữ dữ liệu và MST riêng biệt. |
| **W05** | Thử **Lưu / Bỏ / Hủy** khi form Mẫu Excel chưa lưu hoặc có tác vụ đang chạy khi đổi công ty | **PASS** | `tests/excel-import-templates-ui.mjs` (cảnh báo dirty form) + `tests/v33-final-closure.test.js` (`TC-16` runtime `drain` từ chối tác vụ mới với `Draining` và chờ tác vụ đang chạy hoàn tất). |
| **W06** | Đăng nhập từng vai trò (`ADMIN`, `NHAP`, `DUYET`, `XEM`), chặn thao tác cấm, không giữ session cũ | **PASS** | `tests/auth.test.js`, `tests/duyet-phieu.test.js`, `tests/v33-p0-security.test.js` và xác minh 4 tài khoản thật trong B01. |
| **W07** | Install Admin / step-up khi gia hạn hoặc khôi phục (single vs account mode) | **PASS** *(app/adapter)* | `tests/install-admin.test.js`, `tests/release-gates.test.js` kiểm tra đủ luồng step-up, grant 120s, không cấp quyền nghiệp vụ ngầm. Phần hộp thoại CredUI Windows tương tác nằm ở `W08`. |
| **W08** | CredUI Windows (`install-admin-windows.ps1`): nhập đúng, nhập sai, bấm Cancel, **Standard User** không đủ quyền | **PARTIAL** | Đã đạt `CREDU_ACL_DPAPI_PASS` (biên dịch C# CredUI/LogonUser, ACL Owner SID, DPAPI CurrentUser) dưới tài khoản máy thử. **Cần người kiểm chạy trên phiên Standard User thực tế** (không dùng Elevated Admin thay thế). |
| **W09** | Kiểm ACL thư mục trạng thái Install Admin & DPAPI; Backup/Restore đúng hồ sơ, từ chối sai MST | **PASS** | `scripts/test-credui-acl.ps1` (`CREDU_ACL_DPAPI_PASS`) + `tests/v33-p0-security.test.js` + `tests/v33-final-closure.test.js` (Manifest V2 & Restore Journal lock). |
| **W10** | Xuất Excel & PDF vào đường dẫn có dấu tiếng Việt, khớp V.47 (`5.512.904.418,24 đ`) | **PASS** | `scripts/validate-sample.js` + `npm run test:ui` (Chromium UI + xuất PDF/Excel). |
| **W11** | Wizard NSIS tình huống đặc biệt: Cancel, Gỡ & cài lại, App đang chạy / DB WAL đang mở, **Standard User** | **PARTIAL** | Đã đạt tự động `NSIS_INTERACTIVE_GUI_PASS` (Cancel/Uninstall/Reinstall) và `NSIS_EDGE_CASES_PASS` (app & DB WAL đang mở giữ 100% `app.db`). **Cần người kiểm xác nhận 1 lần cài đặt dưới tài khoản Standard User (UAC)**. |
| **W12** | Kiểm tra hết hạn / gia hạn và cảnh báo đồng hồ (`clock.dat` fail-closed) | **PASS** | `tests/license-gate.test.js`, `tests/v33-p0-security.test.js`, `tests/v33-final-closure.test.js` (`TC-71` xóa/hỏng/lùi `clock.dat` fail closed `CLOCK`). |

---

## 2. Checklist thao tác người thật tối thiểu còn thiếu (CHỈ 2 MỤC: W08 & W11-StandardUser)

> Không cần chạy lại các mục `W01–W07`, `W09–W10`, `W12` đã **PASS**. Người kiểm chỉ cần thực hiện 2 bước dưới đây trên **1 máy Windows thử nghiệm với tài khoản Standard User** (không có quyền Administrator mặc định).

| Test ID | Bộ cài & SHA-256 | Máy thử & Quyền tối thiểu | Các bước thực hiện | Kết quả mong đợi (Expected) | Bằng chứng cần lưu |
|---|---|---|---|---|---|
| **W08** | `VC-Cost-0.11.0-Setup.exe` (`3e92b2ae...`) hoặc script `electron/install-admin-windows.ps1` | Windows 10/11 x64 — đăng nhập bằng tài khoản **Standard User** (không nâng quyền Admin) | 1. Mở app hoặc chạy luồng Install Admin step-up khi đổi thư mục/khôi phục.<br>2. Khi hộp thoại Windows Security (CredUI) hiện lên: thử **(a)** bấm **Cancel**; **(b)** nhập sai mật khẩu; **(c)** nhập tài khoản Standard User không thuộc nhóm sở hữu bản cài; **(d)** nhập đúng tài khoản chủ sở hữu bản cài. | - (a), (b), (c) đều bị từ chối sạch, không thay đổi dữ liệu/ACL.<br>- Chỉ (d) xác thực thành công và cấp quyền tạm thời đúng phạm vi, không tự cấp quyền `ADMIN` nghiệp vụ trong app. | Ghi nhận PASS/FAIL + ảnh chụp (che mật khẩu/tài khoản nhạy cảm) hoặc nhật ký audit không chứa secret. |
| **W11-SU** | `VC-Cost-0.11.0-Setup.exe` (`3e92b2ae...`) | Windows 10/11 x64 — tài khoản **Standard User** | 1. Nhấp đúp `VC-Cost-0.11.0-Setup.exe` từ phiên Standard User.<br>2. Quan sát nhắc UAC (nếu cài vào `Program Files`) hoặc chọn cài vào thư mục người dùng không cần quyền Admin (`%LOCALAPPDATA%\Programs\VC Cost`).<br>3. Bấm Cancel giữa chừng ở lần 1, sau đó cài hoàn tất ở lần 2 và mở app. | - Lần Cancel không để lại shortcut/app lỗi.<br>- Lần cài hoàn tất mở app bình thường, dữ liệu người dùng tách biệt đúng quyền Standard User. | Ghi nhận PASS/FAIL + đường dẫn cài đặt thực tế + ngày giờ kiểm tra. |
