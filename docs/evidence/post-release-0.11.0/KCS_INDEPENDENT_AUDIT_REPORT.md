# BÁO CÁO KIỂM ĐỊNH KCS ĐỘC LẬP — HAK_VC_HHH (`audit/vchhh-0.11.0`, PR #58)

**Agent KCS độc lập:** `31857c89-1ece-4fef-a9d6-c4a4dd5cb75f` (read-only, khác tác giả triển khai)  
**Kết quả kiểm định thực chất:** **ĐẠT (0 P0 / 0 P2; P1 duy nhất về working tree chưa commit đã được tác giả commit & push ngay sau kiểm định)**

## 1. Phạm vi đã kiểm định thực tế
1. **Assertion thực tế trong các file test mới:**
   - `tests/v33-final-closure.test.js` (`TC-16`, `TC-58`, `TC-69`, `TC-70`, `TC-71`, Backup Manifest V2, Restore Journal, 4 bảng kê V.47).
   - `tests/v33-behavior-closure.test.js` (`TC-24`, `TC-31`, `TC-40`, `TC-45`, `TC-46`, `TC-47`, `TC-53`, `TC-55`, `TC-61`, `TC-63`, `LC-41`).
   - `tests/v33-install-admin-behavior.test.js` (`TC-44`, `TC-50`, `TC-67` với `InstallAdmin` & `verifyProfile` trên `better-sqlite3` thật).
   - `scripts/audit-rc1-pinned.mjs` (Playwright Chromium thật trên đúng blob git `RC1` SHA `6d93ce29e4be6c5af5ca5ca3daee42f744b4da84daa7279d7de3eff1df94edd9`).
2. **Kết quả chạy lệnh kiểm định trực tiếp:**
   - `npm test`: **360/360 PASS** (`0 fail`, `0 skipped`).
   - `node scripts/audit-matrix.js`: `215` ID duy nhất (`151 PASS` / `151 BEHAVIOR`, `52 PARTIAL`, `6 BLOCKED`, `6 N/A`, `0 NOT_RUN`, `0 flagged`, `0 missingRefFiles`; giữ các ID B01/G3 liên quan ở `PARTIAL` cho hồ sơ nhiều tài khoản và `installId`; bằng chứng một người dùng xem bên dưới).
   - `scripts/audit-su-two-cases.ps1` (`docs/evidence/post-release-0.11.0/su-two-cases-results.json`): Đạt `P4.SU.QA_CHECK` (`exit=2`), `P4.SU.GATE` (`licenseRequired=true`, `app.db=false`) và `P4.SU.UI_WINDOW` (`"Kích hoạt VC Cost"`) dưới Standard User thật trên Windows cô lập; làm rõ `exit=267011` tại `47633943518`/`146033662071` là `BLOCKED_ENV` của harness/ScheduledTask trên runner headless.
   - `npm run validate -- tests/fixtures/sample-v47.xlsx ...`: Khớp **100%** Golden V.47 (`2.035` phiếu, `38.563.700 kg`, `5.512.904.418,24 đ` Excel; `5.512.904.418 đ` tổng 4 bảng kê `HAK 416.454.167`, `HHH 4.074.119.881`, `QC 624.215.138`, `ĐH 398.115.232`).
   - `npm run test:rc1`: **PASS** (`RC1 COMPATIBILITY E2E OK`).
3. **Đối chiếu SHA-256 EXE phát hành & RC1:**
   - `VC-Cost-0.11.0-Setup.exe`: `f59fdae09a0c7a9c299e2c9b1186736133f2d8878df06b4e2568a8779bad52eb` (khớp 100% `b01-release-exe-results.json`, `provenance-linux.json`, `WINDOWS_RELEASE_AUDIT_REPORT.md`, `release-audit.yml`).
   - `VC-Cost-0.11.0-Portable.exe`: `5a0fa147b06dd1a497ba4f21370dbef716878655682679af66e76d54e4562aa9` (khớp 100%).
   - `VC-Cost-0.11.1-Setup.exe`: `2772e0e48427c38db3e027bb9c45c1eddb989b35b86d85b869365c1732fc6ea9` (`7a19ac6`, Release `v0.11.1` id `471272281`).
   - `VC-Cost-0.11.1-Portable.exe`: `58155bb9bfa604342735343370f00f1c549e4987875792b2c73d5bbf1150fd48` (`7a19ac6`, Release `v0.11.1` id `471272281`).
   - `VC-Cost-0.10.0-Setup.exe`: `8c0080bcf2dbe2414491f9fa5f8eb4f28b48e0069c0d205b194f6a11fca17f11`.
   - `B01` cô lập `v0.10.0 → v0.11.1` (`docs/evidence/post-release-0.11.0/b01-0.11.1-isolated-results.json`, Run build `47661186095`, Release `47663433318`, SHA `7a19ac6`): đã xác minh nguyên nhân `VCCOST_SMOKE=1` trả `exit=1` trước đó (kỳ đã chốt `chot_ky` trong DB sao chép), chạy mở UI thật (`"VC Cost — Chi phí vận chuyển"`, `licensePromptShown: false`) đạt `ok: true` trên cả `v0.10.0` baseline, `v0.11.1` Setup, mở lại `v0.11.1`, `v0.11.1` Portable và Rollback `v0.10.0`; bảo toàn `licenseShaPreserved: true`, `databaseId: 5ddca9c4-e113-4a66-b805-b4bf21cdd58b`, `schemaVersion: 10`, `integrity: ok`, `2035` chuyến / `38563700 kg` / `5512904418240` (`5.512.904.418,24 đ`) ở chế độ `SINGLE_USER` (`userCount: 0`, `installId: null`); giữ `B01` **`PARTIAL`**: còn nâng cấp chế độ nhiều tài khoản và đối chiếu `installId` trước/sau; run build/release trên chỉ xác định xuất xứ EXE, không phải run kiểm nhiều tài khoản.
   - `W08` CredUI Windows Desktop (`docs/evidence/post-release-0.11.0/w08-credui-manual-result.json`): đã chạy thực tế bằng tài khoản QA Standard User (`vccqa_own_9545` / `vccqa_std_3206`, không dùng mật khẩu chủ sở hữu) — `W08-CANCEL` (`exit=3`), `W08-WRONG-PASS` (`exit=3`), `W08-VALID-QA-OWNER` (`exit=0`, `sidMatchesOwner=true`), `W08-NON-OWNER-SU` (`exit=0`, `sidMatchesOwner=false`) đều `ok: true`.
   - Xử lý 3 điểm đỏ Audit #14 (`47729441536` / `146335195655`) trên `v0.11.1`: đã sửa `scripts/test-nsis-interactive.ps1` & `.github/workflows/release-audit.yml` (lấy `-ExpectedVersion` động, dọn `finally`) đạt `NSIS_INTERACTIVE_GUI_PASS`; chạy riêng `scripts/test-nsis-edge-cases.ps1` đạt `NSIS_EDGE_CASES_PASS`; chạy `scripts/audit-su-two-cases.ps1` trên `VC-Cost-0.11.1-Setup.exe` (`2772e0e4...`, `vccsu_7881`) đạt `P4.SU.QA_CHECK`, `P4.SU.GATE`, `P4.SU.UI_WINDOW` (`docs/evidence/post-release-0.11.0/su-two-cases-0.11.1-results.json`).
4. **Rà soát PR #58 & Workflow khi merge `main`:**
   - Không sửa mã nguồn sản phẩm (`src/`, `electron/`, `renderer/`, `package.json`).
   - Khi merge PR #58 vào `main`: `ci.yml` và `windows.yml` (`push`) sẽ chạy kiểm thử & dựng artifact CI, nhưng **`release.yml` không tự động chạy, không tag, không publish hay ghi đè Release `v0.11.0`** (chỉ chạy `workflow_dispatch` và chặn trùng tag/release).

---

## Đối chiếu độc lập hồ sơ hậu kiểm v0.11.1

KCS agent rà trên mốc `6a123387c67890ef32c401c1ef2e45f87106fff3` và đếm độc lập 215 dòng. Kết quả 151 PASS / 52 PARTIAL / 6 BLOCKED / 6 N/A. [Wizard](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47746494116/job/146389378375) và [Edge](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47746494116/job/146389378075) ghi SHA-256 đầy đủ của Setup release và dấu PASS. Edge còn kiểm SHA của app.db khi WAL đang mở. W08 4/4 xác nhận helper CredUI desktop, bằng chứng kiểm từ chối thao tác ở cấp app W07 vẫn riêng.

B01 desktop một người giữ dữ liệu và license qua các pha, số tài khoản bằng 0 và không có installId. [Bốn tài khoản SOURCE/QA](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47749559484) mô hình hóa license và định danh. Tại mốc rà soát này, B01 nhiều tài khoản trên EXE phát hành còn `BLOCKED_ENV`. TC-08, TC-30, TC-66, LC-16, VCHHH-35, RC-59, G3 và G4 giữ PARTIAL. [Bằng chứng đối chiếu](b01-0.11.1-multi-account-checkpoint.json).

## Rà kỹ thuật độc lập TC-44, TC-50, TC-67, LC-42 và RC-60

KCS agent đối chiếu mốc `9ed57141ad53c53d9e334d758ef961755358f824`. Chạy lại hai bộ kiểm SOURCE trên Linux đạt 10/10, với callback xác thực Windows trong ca Install Admin. [Bằng chứng và mốc SHA](kcs-v0.11.1-focused-review.json).

| ID | Kết luận kỹ thuật | Trạng thái |
|---|---|---|
| TC-44 | SOURCE: Install Admin step-up không mở session công ty; auth.users trả AuthRequired, tài khoản NHAP nhận Forbidden. W08 chỉ kiểm helper. Chưa có W07 cấp app trên EXE phát hành. | PARTIAL |
| TC-50 | SOURCE: recovery xoay mã phục hồi, giữ định danh bản cài và tài khoản công ty; không cấp session nghiệp vụ. W08 chỉ kiểm helper, chưa có recovery tương tác đầy đủ trên EXE phát hành. | PARTIAL |
| TC-67 | SOURCE: verifyProfile từ chối thiếu Company Admin hoặc dùng NHAP; grant mất hiệu lực sau đổi mật khẩu. Chưa có ca cấp app trên Windows kiểm đúng yêu cầu gia hạn theo chế độ và hai phạm vi quyền khi reattach. | PARTIAL |
| LC-42 | KCS agent đã rà độc lập hồ sơ kỹ thuật. RC1 đã ghim vẫn ghi RC-51..54 BLOCKED và tách RC2 QA. Còn chờ chữ ký KCS nhân sự và quyết định License Center theo thẩm quyền. | PARTIAL |
| RC-60 | CI/Windows ở SHA nguồn release v0.11.1 có kiểm SOURCE và QA. EXE phát hành có NSIS Wizard/Edge và B01 desktop một người. Recovery E2E trên EXE và B01 bốn tài khoản còn thiếu. HAKR1/HAKRA1 production OFF; chữ ký KCS nhân sự chờ xác nhận. | PARTIAL |

Bước ACL/LogonUser/DPAPI đạt ở job 146014752647 trên run 47628309232. Kết luận toàn run vẫn failure. W08 desktop xác nhận 4/4 ca ở helper với tài khoản QA Standard User. Ca nhập thông tin Windows hợp lệ của người khác chủ trả SID khác chủ. W07 từ chối thao tác trong ứng dụng vẫn thiếu bằng chứng. [Log Windows](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47628309232/job/146014752647) · [Artifact](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47628309232/artifacts/15978482260).

G3 và G4 giữ PARTIAL. Chữ ký bên dưới dành cho nhân sự có thẩm quyền.

Cập nhật từ người phụ trách B01 ngày 08/12/2026. VM Windows QA cách ly đã xác minh SHA-256 của cả ba EXE bằng Get-FileHash; Setup v0.10.0 xác minh mã và ghi tệp giấy phép, trình cài đặt đã hiện màn hoàn tất. Khi mở EXE đã cài, cổng giấy phép báo PowerShell hết thời gian chờ trên VM. Mốc hồ sơ B01 là BLOCKED_ENV; nâng cấp, vai trò, Portable và rollback vẫn NOT_RUN. Kết luận KCS ở trên áp dụng cho các mốc được ghi tại từng phần. KCS kỹ thuật đối chiếu phép đo bổ sung: DPAPI CurrentUser đọc được giấy phép đã lưu (exit 0); số đo giải mã 247 ms, toàn lệnh 25,22 giây. Phép đo trực tiếp chưa xác nhận EXE mở lại thành công. [Log Windows đã lọc](b01-0.11.1-multi-account-checkpoint.json).

## 2. Xác nhận của Nhân sự KCS Có Thẩm Quyền (Chờ ký tay — Agent không tự ký thay)

- **Người kiểm định được chỉ định:** `___________________________`
- **Bằng chứng W08:** 4/4 ca trình xác thực desktop QA đạt, xem [JSON](w08-credui-manual-result.json); không thay thế W07 cấp ứng dụng. **Xác nhận của người kiểm:** `[ ] PASS  [ ] FAIL`
- **Chữ ký / Xác nhận G4:** `___________________________` | **Ngày:** `____/____/2026`
