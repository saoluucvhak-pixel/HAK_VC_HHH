# PHIẾU KIỂM ĐỊNH WINDOWS TƯƠNG TÁC — B02 / P0-01 / P0-03 (W01–W12)

**Mục đích:** Tách bạch rõ phần đã chứng minh tự động trên Windows và danh sách tối thiểu các thao tác còn cần người kiểm tra trực tiếp trên màn hình Windows thật (Standard User / CredUI tương tác).  
**Nhánh ứng viên:** `codex/v33-licensing-acceptance` ([PR #57](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/57))  
**Bộ cài phát hành `v0.11.0` (GitHub Release `v0.11.0`, `main` `f885feed`, Run `47611901956` / `47614007451`):**
- `VC-Cost-0.11.0-Setup.exe`: SHA-256 `f59fdae09a0c7a9c299e2c9b1186736133f2d8878df06b4e2568a8779bad52eb`
- `VC-Cost-0.11.0-Portable.exe`: SHA-256 `5a0fa147b06dd1a497ba4f21370dbef716878655682679af66e76d54e4562aa9`
- `VC-Cost-0.10.0-Setup.exe` (baseline rollback): SHA-256 `8c0080bcf2dbe2414491f9fa5f8eb4f28b48e0069c0d205b194f6a11fca17f11`
**Lưu ý bảo mật:** KHÔNG gửi mật khẩu Windows, mã kích hoạt thật (`HAKA4...`) hoặc ảnh chụp chứa thông tin nhạy cảm lên GitHub.

---

## 1. Bảng đối chiếu W01–W12 (Tự động hóa & Nghiệm thu thực tế)

| ID | Nội dung kiểm tra | Trạng thái | Bằng chứng đã đạt / Phạm vi thực tế |
|---|---|---|---|
| **W01** | Đối chiếu SHA-256 `Setup.exe`, `Portable.exe` với `SHA256SUMS.txt` và `BUILD_INFO.json` | **PASS** | Đã kiểm chứng tự động trên EXE phát hành (`scripts/audit-release-provenance.js`, `docs/evidence/post-release-0.11.0/provenance-linux.json`, `15/15 PASS`). |
| **W02** | Wizard NSIS tương tác: Cài mới → Chọn đường dẫn → Offline → Cổng kích hoạt license | **PASS** | `scripts/test-nsis-interactive.ps1` (`NSIS_INTERACTIVE_GUI_PASS` trên Setup phát hành `f59fdae0…`) + cổng license chặn khi chưa có license (`P1.GATE.SETUP`, `P3.PORTABLE.GATE`). |
| **W03** | Nâng cấp từ production `v0.10.0` đã kích hoạt bằng Wizard NSIS (và Portable + Rollback) | **PARTIAL** | Trên EXE phát hành `f59fdae0…`/`5a0fa147…` đã đạt `P2.LIFECYCLE` (`0.10.0`→`0.11.0`→Repair→Uninstall→Reinstall→Rollback giữ nguyên DB/DPAPI SHA-256); riêng **B01 có license production thật (MST `0401447476`)** mới chạy trên `3e92b2ae…`/`73fcc86c…`, CHƯA tái lập trên `f59fdae0…`/`5a0fa147…`. |
| **W04** | Launcher A→B→C→A; kiểm tên/MST, PID khi đổi công ty | **PASS** | `tests/ux-launcher-electron.mjs` + `tests/company-window-ui.mjs`: Electron thật với 3 công ty A→B→C→A giữ dữ liệu và MST riêng biệt. |
| **W05** | Thử **Lưu / Bỏ / Hủy** khi form Mẫu Excel chưa lưu hoặc có tác vụ đang chạy khi đổi công ty | **PASS** | `tests/excel-import-templates-ui.mjs` (cảnh báo dirty form) + `tests/v33-final-closure.test.js` (`TC-16` runtime `drain` từ chối tác vụ mới với `Draining` và chờ tác vụ đang chạy hoàn tất). |
| **W06** | Đăng nhập từng vai trò (`ADMIN`, `NHAP`, `DUYET`, `XEM`), chặn thao tác cấm, không giữ session cũ | **PASS** | `tests/auth.test.js`, `tests/approval.test.js`, `tests/approval-scope.test.js`, `tests/v33-p0-security.test.js`. |
| **W07** | Install Admin / step-up khi gia hạn hoặc khôi phục (single vs account mode) | **PARTIAL** | `tests/release-gates.test.js` kiểm tra luồng step-up với `verifyWindows` mock; phần hộp thoại CredUI Windows tương tác xem `W08`. |
| **W08** | CredUI Windows (`install-admin-windows.ps1`): nhập đúng, nhập sai, bấm Cancel, **Standard User** không đủ quyền | **PARTIAL** | Đã kiểm chứng ACL & `LogonUser` trên Windows runner dưới Standard User (`P4.W08.ACL_DENIED`, `P4.W08.WRONG_PASS_DENIED`, `P4.W08.NON_OWNER_DENIED`); phần CredUI desktop tương tác chưa chạy tự động trên CI. |
| **W09** | Kiểm ACL thư mục trạng thái Install Admin & DPAPI; Backup/Restore đúng hồ sơ, từ chối sai MST | **PASS** | `scripts/test-credui-acl.ps1` (`CREDU_ACL_DPAPI_PASS`) + `tests/v33-p0-security.test.js` + `tests/v33-final-closure.test.js` (Manifest V2 & Restore Journal lock). |
| **W10** | Xuất Excel & PDF vào đường dẫn có dấu tiếng Việt, khớp V.47 (`5.512.904.418,24 đ`) | **PASS** | `scripts/validate-sample.js` + `npm run test:ui` (Chromium UI + xuất PDF/Excel). |
| **W11** | Wizard NSIS tình huống đặc biệt: Cancel, Gỡ & cài lại, App đang chạy / DB WAL đang mở, **Standard User** | **PASS** | Đạt `NSIS_INTERACTIVE_GUI_PASS` (Cancel/Uninstall/Reinstall), `NSIS_EDGE_CASES_PASS` (app & DB WAL đang mở giữ 100% `app.db`), và kiểm chứng **Standard User thật** (`W11-SU`: bị chặn ghi `C:\Program Files`, cài thành công vào thư mục người dùng exit `0`, cổng license chặn đúng `licenseRequired: true`, gỡ cài đặt exit `0`). |
| **W12** | Kiểm tra hết hạn / gia hạn và cảnh báo đồng hồ (`clock.dat` fail-closed) | **PASS** | `tests/license-gate.test.js`, `tests/v33-p0-security.test.js`, `tests/v33-final-closure.test.js` (`TC-71` xóa/hỏng/lùi `clock.dat` fail closed `CLOCK`). |

---

## 2. Kết luận B02

- **Đã đạt trên EXE phát hành (`f59fdae0…` / `5a0fa147…`):** `W01`, `W02`, `W04`–`W06`, `W09`–`W12` (bao gồm `P4.SU` Standard User thật, `NSIS_INTERACTIVE_GUI_PASS`, `NSIS_EDGE_CASES_PASS`, `CREDU_ACL_DPAPI_PASS`, `P2.LIFECYCLE`).
- **Còn PARTIAL:** `W03` (B01 license thật chưa chạy lại trên `f59fdae0…`), `W07`/`W08` (CredUI desktop tương tác chưa chạy tự động trên CI; ACL & `LogonUser` đã chạy dưới Standard User thật).
