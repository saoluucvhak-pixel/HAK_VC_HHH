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
| **W03** | Nâng cấp từ production `v0.10.0` đã kích hoạt bằng Wizard NSIS (và Portable + Rollback) | **PARTIAL** | `P2.LIFECYCLE` (`47633943518`/`146033662071`) đạt giữ SHA-256 DB/license/DPAPI/`installId` & giải mã DPAPI; `b01-release-exe-results.json` (MST `0401447476`, `2.035` phiếu, `38.563.700 kg`, `5.512.904.418 đ`, 4 vai trò) chưa gắn `run/job`, `installId` và kiểm chứng `licenseRequired: false` sau mở lại trên hồ sơ đã kích hoạt. |
| **W04** | Launcher A→B→C→A; kiểm tên/MST, PID khi đổi công ty | **PASS** | `tests/ux-launcher-electron.mjs` + `tests/company-window-ui.mjs`: Electron thật với 3 công ty A→B→C→A giữ dữ liệu và MST riêng biệt. |
| **W05** | Thử **Lưu / Bỏ / Hủy** khi form Mẫu Excel chưa lưu hoặc có tác vụ đang chạy khi đổi công ty | **PASS** | `tests/excel-import-templates-ui.mjs` (cảnh báo dirty form) + `tests/v33-final-closure.test.js` (`TC-16` runtime `drain` từ chối tác vụ mới với `Draining` và chờ tác vụ đang chạy hoàn tất). |
| **W06** | Đăng nhập từng vai trò (`ADMIN`, `NHAP`, `DUYET`, `XEM`), chặn thao tác cấm, không giữ session cũ | **PASS** | `tests/auth.test.js`, `tests/approval.test.js`, `tests/approval-scope.test.js`, `tests/v33-p0-security.test.js`. |
| **W07** | Install Admin / step-up khi gia hạn hoặc khôi phục (single vs account mode) | **PARTIAL** | `tests/release-gates.test.js` kiểm tra luồng step-up với `verifyWindows` mock; phần hộp thoại CredUI Windows tương tác xem `W08`. |
| **W08** | CredUI Windows (`install-admin-windows.ps1`): nhập đúng, nhập sai, bấm Cancel, **Standard User** không đủ quyền | **PASS (QA Desktop)** | Đã chạy thực tế trên Windows desktop bằng tài khoản QA Standard User (`docs/evidence/post-release-0.11.0/w08-credui-manual-result.json`): `W08-CANCEL` (`exit=3`), `W08-WRONG-PASS` (`exit=3`), `W08-VALID-QA-OWNER` (`exit=0`, `sidMatchesOwner=true`), `W08-NON-OWNER-SU` (`exit=0`, `sidMatchesOwner=false`); không dùng mật khẩu chủ sở hữu. |
| **W09** | Kiểm ACL thư mục trạng thái Install Admin & DPAPI; Backup/Restore đúng hồ sơ, từ chối sai MST | **PASS** | `scripts/test-credui-acl.ps1` (`CREDU_ACL_DPAPI_PASS`) + `tests/v33-p0-security.test.js` + `tests/v33-final-closure.test.js` (Manifest V2 & Restore Journal lock). |
| **W10** | Xuất Excel & PDF vào đường dẫn có dấu tiếng Việt, khớp V.47 (`5.512.904.418,24 đ`) | **PASS** | `scripts/validate-sample.js` + `npm run test:ui` (Chromium UI + xuất PDF/Excel). |
| **W11** | Wizard NSIS tình huống đặc biệt: Cancel, Gỡ & cài lại, App đang chạy / DB WAL đang mở, **Standard User** | **PASS** | Đạt `NSIS_INTERACTIVE_GUI_PASS`, `NSIS_EDGE_CASES_PASS` (`47633943518`/`146033662071`). Với Standard User thật trên `f59fdae0…`: runner headless `47633943518` bị `BLOCKED_ENV` ở `P4.SU.QA_CHECK` (`267011`) & `P4.SU.GATE` (`licenseRequired=`) do harness/ScheduledTask thiếu `SeBatchLogonRight`; đã chạy lại 2 ca + mở UI thật trên Windows cô lập (`su-two-cases-results.json`, `vccsu_62968`): `QA_CHECK exit=2`, `GATE licenseRequired=true`, `UI_WINDOW="Kích hoạt VC Cost"`, `app.db=false`. |
| **W12** | Kiểm tra hết hạn / gia hạn và cảnh báo đồng hồ (`clock.dat` fail-closed) | **PASS** | `tests/license-gate.test.js`, `tests/v33-p0-security.test.js`, `tests/v33-final-closure.test.js` (`TC-71` xóa/hỏng/lùi `clock.dat` fail closed `CLOCK`). |

---

## 2. Kết luận B02

- **Đã đạt trên EXE phát hành (`f59fdae0…` / `5a0fa147…`):** `W01`–`W02`, `W04`–`W06`, `W09`–`W12` (bao gồm 2 ca Standard User `P4.SU.QA_CHECK`/`P4.SU.GATE`/`UI_WINDOW` trên Windows cô lập `su-two-cases-results.json`, `NSIS_INTERACTIVE_GUI_PASS`, `NSIS_EDGE_CASES_PASS`, `CREDU_ACL_DPAPI_PASS`, `P2.LIFECYCLE`).
- **Còn PARTIAL (bàn giao KCS / QA riêng):**
  - `W03` (`B01`): cần bổ sung bằng chứng nâng cấp trên hồ sơ đã kích hoạt có gắn `run/job`, `installId` và kiểm tra `licenseRequired: false` sau mở lại (qua kênh QA riêng).
  - `W07`/`W08` (hộp thoại CredUI desktop tương tác chưa tự động hóa trên CI headless; phần ACL & `LogonUser` dưới Standard User thật đã đạt tại `47628309232`, logic `InstallAdmin`/`verifyProfile` đạt tại `tests/v33-install-admin-behavior.test.js`).

## 3. Bộ kiểm thử bán tự động CredUI Desktop (4 thao tác cho KCS)
- **Bộ cài áp dụng:** `VC-Cost-0.11.0-Setup.exe` (`f59fdae09a0c7a9c299e2c9b1186736133f2d8878df06b4e2568a8779bad52eb`).
- **Lệnh khởi chạy trên máy Windows có desktop tương tác:**
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-w08-credui-interactive.ps1
  ```
- **4 thao tác KCS thực hiện theo lời nhắc của script (không ghi mật khẩu ra log):**
  1. Bấm **Cancel** trên hộp thoại `VC Cost — Install Admin` → kỳ vọng `exit=3`.
  2. Nhập **sai mật khẩu** và bấm OK → kỳ vọng `exit=3`.
  3. Nhập **đúng tài khoản & mật khẩu chủ sở hữu** → kỳ vọng `exit=0` và `sid == ownerSid`.
  4. Nhập tài khoản **Standard User** (không phải chủ sở hữu) → kỳ vọng bị từ chối (`exit=3` hoặc `sid != ownerSid`).
- **Kết quả tự động lưu tại:** `docs/evidence/post-release-0.11.0/w08-credui-manual-result.json`.
- **Cách gửi kết quả lại cho Agent:** Đính kèm file `docs/evidence/post-release-0.11.0/w08-credui-manual-result.json` hoặc dán trực tiếp nội dung JSON vào khung chat / bình luận Issue #55 (tuyệt đối không gửi kèm mật khẩu).
