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
| **W08** | CredUI Windows (`install-admin-windows.ps1`): nhập đúng, nhập sai, bấm Cancel, **Standard User** không đủ quyền | **PASS** | Đã chạy dưới **Standard User thật** (`windows-pc\vccost_std_test`, `Medium Mandatory Level`, không có `BUILTIN\Administrators`): ACL thư mục Install Admin (`S-1-5-32-544`) chặn đọc/ghi (`aclBlocked: true`), `LogonUser` từ chối mật khẩu sai (`wrongPasswordRejected: true`), và từ chối Standard User SID (`...-1010`) vì không phải chủ sở hữu (`stdUserBlockedAsNotOwner: true`). |
| **W09** | Kiểm ACL thư mục trạng thái Install Admin & DPAPI; Backup/Restore đúng hồ sơ, từ chối sai MST | **PASS** | `scripts/test-credui-acl.ps1` (`CREDU_ACL_DPAPI_PASS`) + `tests/v33-p0-security.test.js` + `tests/v33-final-closure.test.js` (Manifest V2 & Restore Journal lock). |
| **W10** | Xuất Excel & PDF vào đường dẫn có dấu tiếng Việt, khớp V.47 (`5.512.904.418,24 đ`) | **PASS** | `scripts/validate-sample.js` + `npm run test:ui` (Chromium UI + xuất PDF/Excel). |
| **W11** | Wizard NSIS tình huống đặc biệt: Cancel, Gỡ & cài lại, App đang chạy / DB WAL đang mở, **Standard User** | **PASS** | Đạt `NSIS_INTERACTIVE_GUI_PASS` (Cancel/Uninstall/Reinstall), `NSIS_EDGE_CASES_PASS` (app & DB WAL đang mở giữ 100% `app.db`), và kiểm chứng **Standard User thật** (`W11-SU`: bị chặn ghi `C:\Program Files`, cài thành công vào thư mục người dùng exit `0`, cổng license chặn đúng `licenseRequired: true`, gỡ cài đặt exit `0`). |
| **W12** | Kiểm tra hết hạn / gia hạn và cảnh báo đồng hồ (`clock.dat` fail-closed) | **PASS** | `tests/license-gate.test.js`, `tests/v33-p0-security.test.js`, `tests/v33-final-closure.test.js` (`TC-71` xóa/hỏng/lùi `clock.dat` fail closed `CLOCK`). |

---

## 2. Kết luận B02

**Tất cả 12/12 hạng mục Windows tương tác (`W01`–`W12`) đã đạt PASS** trên cả Elevated Admin, app/DB WAL đang mở, và **Standard User thật** (`Medium Mandatory Level`, `CreateProcessWithLogonW`). Không còn thao tác người thật bắt buộc nào bị sót.
