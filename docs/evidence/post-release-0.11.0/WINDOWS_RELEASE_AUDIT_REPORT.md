# BÁO CÁO HẬU KIỂM WINDOWS INSTALLER & PHÁT HÀNH v0.11.0

**Nhánh hậu kiểm:** `audit/vchhh-0.11.0`  
**Bản phát hành mục tiêu:** `v0.11.0` (`main` SHA `f885feed5f595ae700930a76fdddb1c687f73602`, Release `2026-12-06T05:38:12Z`)

## 1. Bộ cài phát hành & Xuất xứ (15/15 PASS)
- **VC-Cost-0.11.0-Setup.exe:** `f59fdae09a0c7a9c299e2c9b1186736133f2d8878df06b4e2568a8779bad52eb`
- **VC-Cost-0.11.0-Portable.exe:** `5a0fa147b06dd1a497ba4f21370dbef716878655682679af66e76d54e4562aa9`
- **Baseline rollback `v0.10.0`:** Setup `8c0080bcf2dbe2414491f9fa5f8eb4f28b48e0069c0d205b194f6a11fca17f11`, Portable `06dabb2d40ea71abc59619b1ac9cbc29f2d9f87c5ebee8c7c74654a269e3b593`
- **CI dựng & Release:** `Windows build` (`47611901956`, `workflow_dispatch`, `sourceSha: f885feed`, artifact `15972492286`), `Release` (`47614007451`). Khớp từng byte giữa artifact CI và asset Release (`docs/evidence/post-release-0.11.0/provenance-linux.json`).

## 2. Kết quả hậu kiểm trực tiếp trên đúng EXE phát hành
- **Run `47622291886`, `47622496280` (`release-audit.yml`):**
  - `P1` Cài mới: `ASAR_QA_COUNT=0`, 5 cờ `--qa-*` (`--qa-check`, `--qa-auth-enable`, `--qa-recover-start`, `--qa-recover-apply`, `--qa-login`) đều exit `2`, không tạo `app.db`; cổng giấy phép chặn (`licenseRequired: true`).
  - `P3` Portable: cổng giấy phép chặn; 3 cờ QA exit `2`.
  - **Payload Equivalence:** So sánh `app.asar` phát hành với bản dựng QA cùng mã nguồn (`5449` vs `5450` tệp): **0 khác biệt ngoài `policy.qa.json`**.
  - **NSIS GUI & Edge Cases:** `NSIS_INTERACTIVE_GUI_PASS` (hủy, cài thư mục tùy chỉnh, gỡ) và `NSIS_EDGE_CASES_PASS` (app đang chạy, DB WAL đang mở) đạt **PASS** trên Setup phát hành.
- **Run `47622945009` (`P2.LIFECYCLE`):** Nâng cấp `0.10.0 → 0.11.0`, Repair, Uninstall, Reinstall, Rollback `0.10.0` đều exit `0`; `app.db`/WAL, license, DPAPI blob và `installId` bất biến theo SHA-256; DPAPI giải mã thành công sau nâng cấp & rollback.
- **Lưu ý dựng lại EXE:** Bộ cài được dựng lại sau khi bộ cài ứng viên ban đầu (`3e92b2ae…`/`73fcc86c…`) được nghiệm thu; giữa `977791c` và `f885feed` chỉ thay đổi tài liệu (`docs/`), mã ứng dụng không đổi.

## 3. Điểm đã hoàn tất bổ sung & Điểm còn mở bàn giao KCS
1. **B01 trên đúng EXE phát hành (`f59fdae0…` / `5a0fa147…`) — ĐÃ ĐẠT (PASS):** Chạy trực tiếp nâng cấp `v0.10.0` → Setup/Portable `v0.11.0` → Rollback `v0.10.0` với giấy phép production thật MST `0401447476`, giữ nguyên 2.035 phiếu / 38.563.700 kg / 5.512.904.418 đ, 4 vai trò và mẫu Excel (`docs/evidence/post-release-0.11.0/b01-release-exe-results.json`).
2. **License Center RC1 (`6d93ce29…`) — ĐÃ CHẠY ĐỦ 18 TIÊU CHÍ (`scripts/audit-rc1-pinned.mjs`, `rc1-audit-results.json`):** `8 PASS` (`LC-08`, `LC-09`, `LC-28`, `LC-29`, `LC-30`, `LC-31`, `LC-32`, `LC-34`), `5 PARTIAL` (`LC-06`, `LC-07`, `LC-25`, `LC-26`, `LC-33`), `5 BLOCKED` (`LC-27`, `RC-51..54` do `RC1` chưa triển khai đổi MK kho / giao thức `HAKR1`).
3. **KCS nhân sự độc lập & CredUI desktop tương tác (`W08`):** `W08` ACL & `LogonUser` dưới Standard User thật đã đạt tại `47628309232`; hộp thoại CredUI desktop tương tác (nhập đúng/sai/hủy trên màn hình Windows thật) và ký duyệt KCS nhân sự có thẩm quyền bàn giao để xác nhận một lần cuối.
