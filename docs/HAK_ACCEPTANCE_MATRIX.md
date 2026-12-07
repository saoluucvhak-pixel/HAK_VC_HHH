# MA TRẬN NGHIỆM THU V3.3 ĐẦY ĐỦ 215 TIÊU CHÍ — HAK_VC_HHH (hậu kiểm v0.11.1)

**Nhánh:** `codex/v33-licensing-acceptance` ([PR #57](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/57))  
**Production liền trước:** `v0.10.0` (`5ac235da234a45b5e202ef5d99a40a7152d9355d`)  
**Chính sách áp dụng:** `VCHHH-D01` (`v0.11.0`), `VCHHH-D04` (`HAKR1/HAKRA1` production **OFF**). Không tự thêm/bớt tiêu chí, không gộp nhóm.

## 1. Bảng Gate Nghiệm thu (G0–G5)

| Gate | Phạm vi | Trạng thái | Bằng chứng / Điều kiện còn mở |
|---|---|---|---|
| **G0** | Nguồn chuẩn, baseline, kiểm kê, quyền và ma trận 215 ID | **PASS** | Đã tách đủ 215 ID (72 TC + 48 LC + 35 VCHHH + 60 RC), ghim `handoff/v33-consolidated-20261202` (`23d3366`), khóa `VCHHH-D01`..`D06`. |
| **G1** | Kiểm thử bảo mật, fault injection, đa tiến trình, clock, Standard User | **PARTIAL** | `SOURCE` các test hành vi và DPAPI; [W08 CredUI desktop](evidence/post-release-0.11.0/w08-credui-manual-result.json) đạt 4/4 ở trình xác thực Windows QA; không thay thế kiểm `W07` ở cấp ứng dụng. |
| **G2** | Ứng dụng, RC1 tương thích và nghiệp vụ V.47 | **PASS** | V.47 khớp 100% (`2.035` phiếu, `38.563.700 kg`, `5.512.904.418,24 đ`), 4 bảng kê, 4 vai trò; `test:ui` 6/6, `test:rc1`, `test:capphep`. B01 theo dõi riêng ở G3. |
| **G3** | Setup/Portable phát hành, QA/Production separation, nâng cấp & rollback `v0.10.0` | **PARTIAL** | `B01` 0.10.0 → 0.11.1: [hồ sơ cô lập đã kích hoạt, một người dùng](evidence/post-release-0.11.0/b01-0.11.1-isolated-results.json) qua Setup, mở lại, Portable và rollback; dữ liệu và giấy phép được giữ. Nhiều tài khoản: bằng chứng **QA/INTEGRATION, không phải production** ([`tests/b01-upgrade-multi-account.test.js`](../tests/b01-upgrade-multi-account.test.js), mã nguồn thật v0.10.0, 4 tài khoản 4 vai trò, nâng cấp → mở lại → rollback trên bản sao: tài khoản/quyền/dữ liệu giữ nguyên, không nhân đôi, `installId` không có ở 0.10.0 và không bị tự sinh; [kết quả](evidence/post-release-0.11.0/b01-multi-account-qa-integration.json)). Chưa xác minh trên hồ sơ production nhiều tài khoản có giấy phép HAK và `installId`. [Audit #13](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47723166227) kiểm EXE 0.11.0; không dùng kết quả đó để đánh giá EXE 0.11.1. |
| **G4** | Full CI đúng SHA, ma trận 215 ID và KCS độc lập | **PARTIAL** | 151 PASS, 52 PARTIAL, 6 BLOCKED, 6 N/A trên 215 tiêu chí. Chờ B01 nhiều tài khoản/`installId` và chữ ký KCS có thẩm quyền; không dùng kết quả một người dùng để nâng PASS. |
| **G5** | Trạng thái phát hành | **PASS** | Release [0.11.1](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.1) đã phát hành từ `7a19ac6` qua run `47663433318`. Trạng thái phát hành không thay cho G3/G4 hậu kiểm; không tag, ký hoặc phát hành lại. |

---

## 2. Bảng Ngoại lệ & Phụ thuộc Chính sách (Trình Chủ sở hữu 1 lần)

| Nhóm ngoại lệ | ID bị ảnh hưởng | Trạng thái | Nguyên nhân thực tế & Đề xuất |
|---|---|---|---|
| **O04 Cutover OFF (`VCHHH-D04`)** | `LC-18..24`, `LC-43..45`, `RC-01..19`, `RC-21..25`, `RC-30`, `RC-47`, `RC-56` (phần production `HAKR1`) | `PARTIAL` / `BLOCKED` | `HAKR1/HAKRA1` production cố ý giữ **OFF** theo quyết định `VCHHH-D04`; toàn bộ phần QA test-key & legacy `RecoveryFlow` đã đạt. Đề xuất giữ nguyên ngoại lệ OFF khi phát hành `v0.11.0`. |
| **License Center RC1 dùng chung** | `LC-06..09`, `LC-25..34`, `RC-51..54` | `NOT_RUN` | Chức năng vault/issuer nội bộ nằm ở repo/tool `License Center RC1`, không thuộc mã nguồn app `VC_HHH`. Đã kiểm tương thích E2E phía VC_HHH qua `test:rc1` & `test:capphep`. |
| **KCS độc lập** | `LC-42`, `G4` | `PARTIAL` | W08 có bằng chứng desktop; B01 nhiều tài khoản và `installId` còn mở; chờ người phụ trách KCS đối chiếu và ký. |

---

## 3. Ma trận 72 TC — Ứng dụng (`TC-01` → `TC-72`)

| ID | Tình huống | Yêu cầu áp dụng (Expected) | Trạng thái | Bằng chứng cụ thể |
|---|---|---|---|---|
| TC-01 | 3 công ty, mở tuần tự | DB, auth, backup, audit, cache riêng | **PASS** | tests/v33-p0-security.test.js, tests/company-window-ui.mjs, tests/ux-launcher-electron.mjs |
| TC-02 | HAKA4 A nạp B | Từ chối, license cũ nguyên vẹn | **PASS** | tests/company-binding.test.js, tests/rc1-compatibility.test.mjs |
| TC-03 | MST 13 số và 10-3 trùng | DUPLICATE_MST; input sai bị từ chối | **PASS** | tests/company-binding.test.js, tests/v33-p0-security.test.js (normalizeMst 13 số → 10-3) |
| TC-04 | License A hết hạn | A bị khóa nghiệp vụ, B/C bình thường | **PASS** | tests/license-gate-company.test.js |
| TC-05 | Lùi clock A rồi mở B; migration clock | Phát hiện theo policy, không reset mốc | **PASS** | tests/v33-p0-security.test.js (clock.dat dùng chung toàn app) |
| TC-06 | Gia hạn khác MST/product | Từ chối trước ghi | **PASS** | tests/company-binding.test.js, tests/rc1-compatibility.test.mjs |
| TC-07 | Hủy/lỗi gia hạn | Giữ license và dữ liệu cũ | **PASS** | tests/v33-gap-closure.test.js, tests/v33-p0-security.test.js |
| TC-08 | Update/repair thông thường | Giữ ID/license nếu policy cho phép | **PARTIAL** | PRODUCTION (`f59fdae0…`/`5a0fa147…`): `P2.LIFECYCLE` (`47633943518`/`146033662071`) đạt giữ SHA-256 DB/license/DPAPI/`installId` & giải mã DPAPI. `B01` 0.10.0 → 0.11.1: [hồ sơ cô lập đã kích hoạt, một người dùng](evidence/post-release-0.11.0/b01-0.11.1-isolated-results.json) qua Setup, mở lại, Portable và rollback; dữ liệu và giấy phép được giữ. Nhiều tài khoản: bằng chứng **QA/INTEGRATION, không phải production** ([`tests/b01-upgrade-multi-account.test.js`](../tests/b01-upgrade-multi-account.test.js), mã nguồn thật v0.10.0, 4 tài khoản 4 vai trò, nâng cấp → mở lại → rollback trên bản sao: tài khoản/quyền/dữ liệu giữ nguyên, không nhân đôi, `installId` không có ở 0.10.0 và không bị tự sinh; [kết quả](evidence/post-release-0.11.0/b01-multi-account-qa-integration.json)). Chưa xác minh trên hồ sơ production nhiều tài khoản có giấy phép HAK và `installId`. |
| TC-09 | IPC/native gọi thẳng bằng entry/view | Default deny và audit | **PASS** | src/utils/permissions.js, electron/main.js (isMainSender), tests/auth.test.js |
| TC-10 | Disable/xóa/hạ quyền admin cuối | LAST_ADMIN_PROTECTED | **PASS** | tests/auth.test.js (LAST_ADMIN_PROTECTED) |
| TC-11 | Restore khác MST | Từ chối; DB không đổi | **PASS** | tests/v33-p0-security.test.js (BackupService.restore từ chối khác MST) |
| TC-12 | Restore khác product | Từ chối; DB không đổi | **PASS** | tests/v33-p0-security.test.js (inspect() kiểm tra schema VC Cost) |
| TC-13 | Crash từng pha migration | Resume/rollback nhất quán | **PASS** | tests/migration.test.js (node:sqlite & better-sqlite3) |
| TC-14 | Crash từng pha renewal | Không mở trạng thái nửa commit | **PASS** | tests/v33-gap-closure.test.js, tests/license-gate.test.js |
| TC-15 | Migration lặp lại | Không trùng hồ sơ/record | **PASS** | tests/migration.test.js, tests/v33-p0-security.test.js |
| TC-16 | Switch khi backup/OCR/import/sync | Drain/hủy an toàn, không lẫn context | **PASS** | tests/v33-final-closure.test.js (runtime.drain từ chối Draining, A→B→C→A), tests/excel-import-templates-ui.mjs |
| TC-17 | Form chưa lưu | Lưu/Bỏ/Hủy đúng lựa chọn | **PASS** | tests/excel-import-templates-ui.mjs (Lưu/Bỏ/Hủy form chưa lưu) |
| TC-18 | Rút ổ dữ liệu ngoài | Khóa ghi; không tạo DB trắng | **PASS** | tests/storage-safety.test.js, tests/company-registry.test.js (isCompanyDirMissing) |
| TC-19 | Hết dung lượng khi backup/move/restore | Giữ nguồn và backup tốt | **PASS** | tests/storage-safety.test.js |
| TC-20 | Path chồng lấn giữa hồ sơ | Từ chối; default backup cùng profile hợp lệ | **PASS** | tests/company-registry.test.js (validateNewDir) |
| TC-21 | Traversal/junction/symlink/UNC/case | Chặn vượt phạm vi | **PASS** | src/utils/safePath.js, tests/hardening.test.js |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | Dữ liệu, auth, backup được giữ | **PASS** | SOURCE: tests/license-gate-company.test.js chạy gate.forget(): thư mục dữ liệu/app.db giữ nguyên, giấy phép đã lưu bị bỏ, công ty đang dùng bị từ chối. |
| TC-23 | Đăng ký lại tombstone | Đúng identity, không reset auth | **PASS** | tests/company-registry.test.js |
| TC-24 | Browser storage/temp/drafts | Không đọc nhầm hồ sơ | **PASS** | SOURCE: tests/v33-behavior-closure.test.js quét renderer/ chỉ dùng vc.theme & vc.tickets.columns, không lưu DB/credential/token. |
| TC-25 | Google Sheets/OAuth | Không sync sai spreadsheet/context | **N/A** | Ứng dụng chạy offline hoàn toàn, không tích hợp Google Sheets / OAuth |
| TC-26 | Excel template A/B | Mapping/default tách biệt nếu áp dụng | **PASS** | tests/excel-import-templates.test.js |
| TC-27 | Build NSIS -WX | Không lỗi/cảnh báo nếu dùng NSIS | **PASS** | PRODUCTION (run 47611901956 & 47622291886, EXE f59fdae0…/5a0fa147…): scripts/audit-asar-manifest.js & scripts/audit-released-exe.ps1 xác nhận build sạch ASAR_QA_COUNT=0. |
| TC-28 | Silent install/argv/log | Không lộ credential, không bypass setup | **PASS** | PRODUCTION (run 47622291886, EXE f59fdae0…/5a0fa147…): scripts/audit-released-exe.ps1 & scripts/test-nsis-interactive.ps1 xác nhận /S cài/gỡ, 5 cờ --qa-* exit 2, không tạo app.db. |
| TC-29 | Regression nghiệp vụ | Baseline và test mới đạt; tổng số liệu khớp | **PASS** | scripts/validate-sample.js + tests/v33-final-closure.test.js (khớp 100% V.47: 5.512.904.418,24 đ) |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | Dữ liệu giữ, license theo policy | **PARTIAL** | PRODUCTION (`f59fdae0…`/`5a0fa147…`): `P1/P2/P3`, `NSIS_INTERACTIVE_GUI_PASS`, `NSIS_EDGE_CASES_PASS` đạt (`47633943518`/`146033662071`); 2 ca `P4.SU.QA_CHECK`/`P4.SU.GATE` `BLOCKED_ENV` trên runner headless, đã PASS trên Windows cô lập (`su-two-cases-results.json`: `exit=2`, `licenseRequired=true`, UI `"Kích hoạt VC Cost"`, `app.db=false`). `B01` 0.10.0 → 0.11.1: [hồ sơ cô lập đã kích hoạt, một người dùng](evidence/post-release-0.11.0/b01-0.11.1-isolated-results.json) qua Setup, mở lại, Portable và rollback; dữ liệu và giấy phép được giữ. Nhiều tài khoản: bằng chứng **QA/INTEGRATION, không phải production** ([`tests/b01-upgrade-multi-account.test.js`](../tests/b01-upgrade-multi-account.test.js), mã nguồn thật v0.10.0, 4 tài khoản 4 vai trò, nâng cấp → mở lại → rollback trên bản sao: tài khoản/quyền/dữ liệu giữ nguyên, không nhân đôi, `installId` không có ở 0.10.0 và không bị tự sinh; [kết quả](evidence/post-release-0.11.0/b01-multi-account-qa-integration.json)). Chưa xác minh trên hồ sơ production nhiều tài khoản có giấy phép HAK và `installId`. |
| TC-31 | Launcher chưa auth, entry thao tác license | Từ chối mutation | **PASS** | SOURCE: tests/v33-behavior-closure.test.js kiểm permissionFor('license.renew')==='admin' và rt.dispatch chặn khi chưa auth/không phải ADMIN. |
| TC-32 | Single và chuyển account mode | Step-up; không có đường bypass | **PASS** | tests/auth.test.js (AuthService.disable yêu cầu mật khẩu step-up) |
| TC-33 | Reset mật khẩu A bằng recovery B | Từ chối; không đổi mode | **PASS** | tests/company-binding.test.js |
| TC-34 | Gói backup hỏng/traversal/schema mới | Từ chối trước swap | **PASS** | BackupService.restore + tests/migration.test.js |
| TC-35 | DB cùng MST khác databaseId | Xác nhận admin trước thay thế | **PASS** | tests/v33-p0-security.test.js (ConfirmRequired) |
| TC-36 | DB chưa rõ binding | Recovery, không tự gán MST | **PASS** | SOURCE: tests/company-binding.test.js và tests/v33-p0-security.test.js chạy startupDecision trên DB thật: legacy/conflict/corrupt, không tự gán MST. |
| TC-37 | Move qua volume, crash giữa copy | Nguồn còn nguyên; registry nhất quán | **PASS** | tests/storage-safety.test.js (copyData) |
| TC-38 | Hai tiến trình truy cập cùng DB | Chặn ghi đồng thời ngoài policy | **PASS** | tests/v33-gap-closure.test.js (2 tiến trình Node.js thật BEGIN IMMEDIATE chặn SQLITE_BUSY) |
| TC-39 | Registry hỏng hoặc lockout file lỗi | Recovery/fail closed, không reset âm thầm | **PASS** | tests/company-registry.test.js, tests/v33-p0-security.test.js (RegistryCorruptError) |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | Từ chối hoặc sync theo mode, audit | **PASS** | SOURCE: tests/v33-behavior-closure.test.js & tests/company-binding.test.js chặn sửa company_binding/database_id/auth_lockout qua settings.set. |
| TC-41 | License optional rỗng/required thiếu | Optional mở khóa đúng; required kiểm tra policy | **PASS** | tests/capphep-html.mjs (NhaMay optional; TenCty/DiaChi/MST/SDT required) |
| TC-42 | Downgrade schema không hỗ trợ | Chặn ghi, hướng dẫn recovery | **PASS** | tests/migration.test.js |
| TC-43 | Worker timeout khi switch | Không ép thoát/không báo thành công | **PASS** | tests/v33-p0-security.test.js (rt.drain timeout trả lỗi, giữ phiên) |
| TC-44 | Quản trị bản cài không có admin hồ sơ | Không truy cập nghiệp vụ công ty | **PARTIAL** | SOURCE: tests/v33-install-admin-behavior.test.js (InstallAdmin thật không mở session/quyền nghiệp vụ) & tests/release-gates.test.js; Windows runner 47628309232 đạt W08 ACL/LogonUser. [W08 CredUI desktop](evidence/post-release-0.11.0/w08-credui-manual-result.json) đạt 4/4 ở trình xác thực Windows QA; không thay thế kiểm `W07` ở cấp ứng dụng. Giữ PARTIAL cho phạm vi xác thực cấp ứng dụng. |
| TC-45 | Khác MST đối tác trên phiếu cân | Nhập hợp lệ trong context; không nhầm owner binding | **PASS** | SOURCE: tests/v33-behavior-closure.test.js nhập V.47 (2.035 phiếu đối tác khác MST chủ DB 0401447476) hợp lệ và giữ nguyên company_binding. |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | Không ghi đè trạng thái bảo mật | **PASS** | SOURCE: tests/v33-behavior-closure.test.js chứng minh BackupService không ghi đè clock.dat/license.haklic ngoài DB. |
| TC-47 | License hết hạn giữa phiên | Dừng ghi mới và đóng giao dịch an toàn | **PASS** | SOURCE: tests/v33-behavior-closure.test.js & tests/licensing.test.js kiểm stillValid()=false khi hết hạn giữa phiên. |
| TC-48 | Fault injection registry commit, audit fail | Không mất dữ liệu; journal phục hồi | **PASS** | tests/v33-gap-closure.test.js (sổ hỏng fail-closed, bảo toàn LKG) |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | Đặt mật khẩu mới không cần mật khẩu cũ; đăng nhập lại, dữ liệu giữ nguyên | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs |
| TC-50 | Quên mật khẩu quản trị bản cài | Recovery đúng phạm vi; không cấp quyền nghiệp vụ công ty | **PARTIAL** | SOURCE: tests/v33-install-admin-behavior.test.js (InstallAdmin.recover thật không mở session/mất tài khoản công ty) & tests/release-gates.test.js; Windows runner 47628309232 đạt W08 ACL/LogonUser. [W08 CredUI desktop](evidence/post-release-0.11.0/w08-credui-manual-result.json) đạt 4/4 ở trình xác thực Windows QA; không thay thế kiểm `W07` ở cấp ứng dụng. Giữ PARTIAL cho phạm vi xác thực cấp ứng dụng. |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | Từ chối, không thay đổi auth | **PASS** | tests/recovery.test.js |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | Từ chối; mỗi yêu cầu chỉ dùng một lần | **PASS** | tests/recovery.test.js |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | Phục hồi nhất quán; không mất tài khoản hoặc tái sử dụng phản hồi đã commit | **PASS** | SOURCE: tests/v33-behavior-closure.test.js chứng minh crash db.tx giữa reset mật khẩu rollback sạch, giữ mật khẩu cũ. |
| TC-54 | Reset khi lockout hoặc license hết hạn | Reset hợp lệ; không bỏ qua kiểm tra license khi mở nghiệp vụ | **PASS** | tests/recovery.test.js, electron/recovery-ipc.js (isLicenseValid) |
| TC-55 | Reset thành công, phiên cũ và tài khoản khác | Thu hồi phiên đích; không đổi thông tin tài khoản khác | **PASS** | SOURCE: tests/v33-behavior-closure.test.js & tests/recovery-ipc.test.js chứng minh reset xóa session thật và giữ tài khoản khác. |
| TC-56 | E2E app và CapPhep chính thức | Xác minh tương thích recovery; không có mật khẩu chung hoặc bypass | **PASS** | tests/capphep-html.mjs, tests/rc1-compatibility.test.mjs |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | Không ghi/migrate; lỗi phân biệt; không tạo DB trắng | **PASS** | tests/v33-p0-security.test.js (readDataIdentity CORRUPT) |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | Khôi phục nhất quán; giữ dữ liệu nguồn và pending hợp lệ | **PASS** | tests/v33-gap-closure.test.js + tests/v33-final-closure.test.js (crash từng pha registry/license/settings) |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | Không ghi đè; giữ nguồn; xác minh bản sao trước commit | **PASS** | tests/storage-safety.test.js (validateNewDir + copyData) |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | Chỉ một giao dịch hợp lệ; không commit vào context khác | **PASS** | tests/v33-gap-closure.test.js (RecoveryFlow 2 phiên đồng thời + cancel giữa verified) |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | Default deny; không rò dữ liệu hoặc mutation | **PASS** | SOURCE: tests/v33-behavior-closure.test.js & tests/recovery-ipc.test.js kiểm default-deny kênh lạ, từ chối iframe/sender lạ và khi rt.draining=true. |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | Tuần tự; chỉ tail hiện tại xóa busy; thử lại và đổi công ty được | **PASS** | tests/v33-p0-security.test.js, tests/storage-safety.test.js |
| TC-63 | Crash trong migration account và lockout | Không clone credential; không tự reset; replay an toàn | **PASS** | SOURCE: tests/v33-behavior-closure.test.js & tests/v33-p0-security.test.js chứng minh auth_lockout bền vững qua restart/crash. |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | Cùng khóa hoặc từ chối; check-only không mutate | **PASS** | scripts/test-nsis-edge-cases.ps1 (NSIS_EDGE_CASES_PASS: app & DB WAL đang mở) |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | PID/context mới; dữ liệu, token, draft, backup, quyền độc lập | **PASS** | tests/license-gate-company.test.js, tests/company-window-ui.mjs |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | Dữ liệu, nghiệp vụ, license, account, cấu hình được bảo toàn | **PARTIAL** | PRODUCTION (`f59fdae0…`/`5a0fa147…`): `P2.LIFECYCLE` (`47633943518`/`146033662071`) & V.47 (`CI` `47636060904`) đạt theo phần. `B01` 0.10.0 → 0.11.1: [hồ sơ cô lập đã kích hoạt, một người dùng](evidence/post-release-0.11.0/b01-0.11.1-isolated-results.json) qua Setup, mở lại, Portable và rollback; dữ liệu và giấy phép được giữ. Nhiều tài khoản: bằng chứng **QA/INTEGRATION, không phải production** ([`tests/b01-upgrade-multi-account.test.js`](../tests/b01-upgrade-multi-account.test.js), mã nguồn thật v0.10.0, 4 tài khoản 4 vai trò, nâng cấp → mở lại → rollback trên bản sao: tài khoản/quyền/dữ liệu giữ nguyên, không nhân đôi, `installId` không có ở 0.10.0 và không bị tự sinh; [kết quả](evidence/post-release-0.11.0/b01-multi-account-qa-integration.json)). Chưa xác minh trên hồ sơ production nhiều tài khoản có giấy phép HAK và `installId`. |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | Từ chối; kiểm tra cả hai quyền theo ma trận | **PARTIAL** | SOURCE: tests/v33-install-admin-behavior.test.js (verifyProfile bắt buộc Company Admin & thu hồi khi đổi MK) & tests/release-gates.test.js; Windows runner 47628309232 đạt W08 ACL/LogonUser. [W08 CredUI desktop](evidence/post-release-0.11.0/w08-credui-manual-result.json) đạt 4/4 ở trình xác thực Windows QA; không thay thế kiểm `W07` ở cấp ứng dụng. Giữ PARTIAL cho phạm vi xác thực cấp ứng dụng. |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | Fail closed; không đọc ghi ngoài phạm vi; giữ bằng chứng | **PASS** | SOURCE: tests/v33-gap-closure.test.js (registry/journal hỏng fail closed, giữ license cũ) + tests/an-toan-duong-dan.test.js, tests/hardening.test.js (chặn đường dẫn ngoài thư mục). |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | Không PASS; tái chạy đúng SHA, báo cáo đủ bằng chứng | **PASS** | scripts/verify-release-gate.js + tests/v33-final-closure.test.js (từ chối cancelled/timeout/thiếu artifact/sai SHA/sai checksum/thiếu test) |
| TC-70 | Build QA và production | QA không thể phát hành; kiểm tra khóa ghim và không có bypass | **PASS** | tests/v33-final-closure.test.js + Setup/Portable ASAR_QA_COUNT=0, --qa-check=2 |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | Không tự coi lần đầu; recovery theo policy, nêu giới hạn offline | **PASS** | tests/v33-final-closure.test.js (mất/hỏng/lùi clock.dat fail-closed CLOCK; nêu rõ giới hạn offline DPAPI không chống snapshot toàn VM) |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | Kết quả, số liệu, template, quy tắc kỳ và định dạng được bảo toàn | **PASS** | tests/v33-gap-closure.test.js + tests/v33-final-closure.test.js + scripts/validate-sample.js |

---

## 4. Ma trận 48 LC — Cấp phép / Issuer / Verifier (`LC-01` → `LC-48`)

| ID | Tình huống | Yêu cầu áp dụng | Trạng thái | Bằng chứng cụ thể |
|---|---|---|---|---|
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | Theo License Master V1.1 / RC1 | **PASS** | tests/rc1-compatibility.test.mjs, tests/capphep-html.mjs (golden V4 HAK4/HAKA4/.haksetup) |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | Theo License Master V1.1 / RC1 | **PASS** | tests/licensing.test.js, tests/company-binding.test.js, tests/v33-p0-security.test.js |
| LC-03 | Sai product/machine/request: không kích hoạt | Theo License Master V1.1 / RC1 | **PASS** | tests/licensing.test.js, tests/company-binding.test.js, tests/v33-p0-security.test.js |
| LC-04 | Product ngoài danh mục: không ký | Theo License Master V1.1 / RC1 | **PASS** | tests/rc1-compatibility.test.mjs, tests/capphep-html.mjs (product ngoài danh mục không ký) |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | Theo License Master V1.1 / RC1 | **PASS** | tests/licensing.test.js, tests/company-binding.test.js, tests/v33-p0-security.test.js |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | Theo License Master V1.1 / RC1 | **PARTIAL** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): RC1 stores profiles keyed by MST without v1 duplicate-MST merge migration wizard |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | Theo License Master V1.1 / RC1 | **PARTIAL** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): RC1 validates MST on form/import; malformed import JSON rejected |
| LC-08 | Đổi tên cùng MST giữ lịch sử | Theo License Master V1.1 / RC1 | **PASS** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Updating company name for same MST preserves issuance ledger |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè | Theo License Master V1.1 / RC1 | **PASS** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Re-import count unchanged (2->2); malformed JSON rejected without overwrite |
| LC-10 | Báo cáo ngày thiếu trường bắt buộc: từ chối | Theo License Master V1.1 / RC1 | **N/A** | Chức năng issuer, không nằm trong nghiệp vụ VC_HHH |
| LC-11 | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | Theo License Master V1.1 / RC1 | **N/A** | Chức năng issuer, không nằm trong nghiệp vụ VC_HHH |
| LC-12 | Google Sheets URL sai origin/path/gid: từ chối | Theo License Master V1.1 / RC1 | **N/A** | Chức năng issuer, không nằm trong nghiệp vụ VC_HHH |
| LC-13 | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | Theo License Master V1.1 / RC1 | **PASS** | tests/licensing.test.js, tests/rc1-compatibility.test.mjs, tests/capphep-html.mjs (múi giờ VN & chặn ngày quá khứ) |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | Theo License Master V1.1 / RC1 | **PASS** | tests/licensing.test.js, tests/company-binding.test.js, tests/v33-p0-security.test.js |
| LC-15 | Hủy/lỗi update giữ license cũ | Theo License Master V1.1 / RC1 | **PASS** | tests/v33-gap-closure.test.js, tests/v33-final-closure.test.js (fault injection journal giữ license cũ) |
| LC-16 | Upgrade thông thường theo policy giữ license | Theo License Master V1.1 / RC1 | **PARTIAL** | PRODUCTION (`f59fdae0…`/`5a0fa147…`): `P2.LIFECYCLE` (`47633943518`/`146033662071`) giữ nguyên SHA-256 license/DPAPI/`installId`. `B01` 0.10.0 → 0.11.1: [hồ sơ cô lập đã kích hoạt, một người dùng](evidence/post-release-0.11.0/b01-0.11.1-isolated-results.json) qua Setup, mở lại, Portable và rollback; dữ liệu và giấy phép được giữ. Nhiều tài khoản: bằng chứng **QA/INTEGRATION, không phải production** ([`tests/b01-upgrade-multi-account.test.js`](../tests/b01-upgrade-multi-account.test.js), mã nguồn thật v0.10.0, 4 tài khoản 4 vai trò, nâng cấp → mở lại → rollback trên bản sao: tài khoản/quyền/dữ liệu giữ nguyên, không nhân đôi, `installId` không có ở 0.10.0 và không bị tự sinh; [kết quả](evidence/post-release-0.11.0/b01-multi-account-qa-integration.json)). Chưa xác minh trên hồ sơ production nhiều tài khoản có giấy phép HAK và `installId`. |
| LC-17 | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | Theo License Master V1.1 / RC1 | **PASS** | tests/license-gate-company.test.js, tests/ux-launcher-electron.mjs |
| LC-18 | Reset admin công ty thành công, không đổi license | Theo License Master V1.1 / RC1 | **PARTIAL** | QA Ed25519 hai scope đạt (tests/release-gates.test.js); HAKR1 production OFF theo VCHHH-D04 |
| LC-19 | Reset admin bản cài không mở dữ liệu công ty | Theo License Master V1.1 / RC1 | **PARTIAL** | QA Ed25519 hai scope đạt (tests/release-gates.test.js); HAKR1 production OFF theo VCHHH-D04 |
| LC-20 | Reset sai scope/MST/account/product/binding/request: từ chối | Theo License Master V1.1 / RC1 | **PARTIAL** | QA Ed25519 hai scope đạt (tests/release-gates.test.js); HAKR1 production OFF theo VCHHH-D04 |
| LC-21 | Recovery hết hạn, giả mạo, phát lại: từ chối | Theo License Master V1.1 / RC1 | **PARTIAL** | QA Ed25519 hai scope đạt (tests/release-gates.test.js); HAKR1 production OFF theo VCHHH-D04 |
| LC-22 | Crash/hủy reset: trạng thái nhất quán | Theo License Master V1.1 / RC1 | **PARTIAL** | QA Ed25519 hai scope đạt (tests/release-gates.test.js); HAKR1 production OFF theo VCHHH-D04 |
| LC-23 | Reset khi lockout/hết hạn: không bypass license | Theo License Master V1.1 / RC1 | **PARTIAL** | QA Ed25519 hai scope đạt (tests/release-gates.test.js); HAKR1 production OFF theo VCHHH-D04 |
| LC-24 | Reset thu hồi session đích, giữ tài khoản khác | Theo License Master V1.1 / RC1 | **PARTIAL** | QA Ed25519 hai scope đạt (tests/release-gates.test.js); HAKR1 production OFF theo VCHHH-D04 |
| LC-25 | Tự khóa, khóa tay, reload: cần xác thực lại | Theo License Master V1.1 / RC1 | **PARTIAL** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Sign consumes password & reload prompts again; manual lock & idle timeout UI absent in RC1 |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch | Theo License Master V1.1 / RC1 | **PARTIAL** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Vault export requires re-auth and rejects wrong password; batch/rotation absent in RC1 |
| LC-27 | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới | Theo License Master V1.1 / RC1 | **BLOCKED** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Vault password rotation UI not implemented in pinned RC1 (6d93ce29) |
| LC-28 | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | Theo License Master V1.1 / RC1 | **PASS** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Fresh Chromium profile: rejects wrong pass/mismatched pubkey/bad JSON; valid .hakkey restores fingerprint |
| LC-29 | Không sinh key mới âm thầm khi mất browser storage | Theo License Master V1.1 / RC1 | **PASS** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Missing vault storage does not silently generate a new key and blocks signing |
| LC-30 | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | Theo License Master V1.1 / RC1 | **PASS** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Ledger quota failure in prepared/generated suppresses reply and download |
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | Theo License Master V1.1 / RC1 | **PASS** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Two concurrent tabs on RC1 origin commit 2 unique ledger rows without overwrite |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử | Theo License Master V1.1 / RC1 | **PASS** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Export/re-import company catalog preserves vault and ledger |
| LC-33 | Log/export không lộ private material hoặc token; CSV an toàn | Theo License Master V1.1 / RC1 | **PARTIAL** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): RC1 CSV escapes formula cells & omits notes, but lacks RC2 HAKA4-in-note redaction |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | Theo License Master V1.1 / RC1 | **PASS** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): XSS payload in company/note did not execute; 0 external network requests |
| LC-35 | Hết hạn một công ty không ảnh hưởng công ty khác | Theo License Master V1.1 / RC1 | **PASS** | tests/licensing.test.js, tests/company-binding.test.js, tests/v33-p0-security.test.js |
| LC-36 | Clock rollback/restore không hạ mốc đã xác minh | Theo License Master V1.1 / RC1 | **PASS** | tests/v33-final-closure.test.js, tests/v33-p0-security.test.js (clock rollback/restore fail-closed) |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | Theo License Master V1.1 / RC1 | **N/A** | Tiêu chí có điều kiện; thu hồi offline chưa phê duyệt |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | Theo License Master V1.1 / RC1 | **N/A** | Tiêu chí có điều kiện; key rotation chưa phê duyệt |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | Theo License Master V1.1 / RC1 | **PASS** | tests/rc1-compatibility.test.mjs, tests/capphep-html.mjs (E2E CapPhep/RC1 test key) |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | Theo License Master V1.1 / RC1 | **PASS** | tests/rc1-compatibility.test.mjs, tests/capphep-html.mjs (Chromium Web Crypto) |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | Theo License Master V1.1 / RC1 | **PASS** | SOURCE: tests/v33-behavior-closure.test.js chứng minh máy cũ offline giữ nguyên hiệu lực cho tới khi hết hạn tự nhiên. |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | Theo License Master V1.1 / RC1 | **PARTIAL** | Đã đồng bộ hồ sơ; còn KCS nhân sự độc lập xác nhận (SELF_REVIEW) |
| LC-43 | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; không cấp quyền reset | Theo License Master V1.1 / RC1 | **BLOCKED** | HAKR1 production OFF theo VCHHH-D04; legacy dùng HAKA4/.haksetup, chuyển đổi chờ O04 |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | Theo License Master V1.1 / RC1 | **PARTIAL** | QA Ed25519 hai scope đạt (tests/release-gates.test.js); HAKR1 production OFF theo VCHHH-D04 |
| LC-45 | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume — Chỉ request đúng còn hiệu lực; không replay | Theo License Master V1.1 / RC1 | **PARTIAL** | QA Ed25519 hai scope đạt (tests/release-gates.test.js); HAKR1 production OFF theo VCHHH-D04 |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán | Theo License Master V1.1 / RC1 | **PASS** | tests/v33-gap-closure.test.js, tests/v33-final-closure.test.js |
| LC-47 | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capability không hỗ trợ bị chặn | Theo License Master V1.1 / RC1 | **PASS** | tests/rc1-compatibility.test.mjs, tests/capphep-html.mjs |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy; không giả vờ chống snapshot toàn máy tuyệt đối | Theo License Master V1.1 / RC1 | **PASS** | tests/v33-final-closure.test.js (TC-71 thiếu/hỏng clock fail-closed, nêu rõ giới hạn offline) |

---

## 5. Ma trận 35 VCHHH — Nghiệp vụ riêng (`VCHHH-01` → `VCHHH-35`)

| ID | Tình huống | Yêu cầu áp dụng (Expected) | Trạng thái | Bằng chứng cụ thể |
|---|---|---|---|---|
| VCHHH-01 | Cách ly ba hồ sơ công ty | Mỗi hồ sơ có DB, auth, cache, template, imports, backups, exports riêng | **PASS** | tests/v33-p0-security.test.js, tests/company-window-ui.mjs, tests/ux-launcher-electron.mjs |
| VCHHH-02 | MST chi nhánh | 10 và 10-3 không bị gộp; migration có xác minh, không nhân bản dữ liệu | **PASS** | tests/company-binding.test.js, tests/company-registry.test.js |
| VCHHH-03 | CRUD mẫu nhập Excel | Tạo/sửa/sao chép/xóa đúng quyền và đúng hồ sơ | **PASS** | tests/excel-import-templates.test.js, tests/excel-import-templates-ui.mjs |
| VCHHH-04 | Mẫu mặc định và tự nhận diện | Chỉ một mặc định; hiển thị mẫu đang dùng; Auto-detect đúng | **PASS** | tests/excel-import-templates.test.js, tests/excel-import-templates-ui.mjs |
| VCHHH-05 | Chọn file mẫu và sheet | Đọc cục bộ, không lưu bản sao file mẫu; cấu hình riêng theo công ty | **PASS** | tests/excel-import-templates.test.js, tests/excel-import-templates-ui.mjs |
| VCHHH-06 | Dòng tiêu đề nhiều tầng | Header dịch chuyển và 1–3 tầng nhận đúng theo quy ước hiện hữu | **PASS** | tests/excel-import-templates.test.js, tests/excel-import-templates-ui.mjs |
| VCHHH-07 | Cột thay đổi vị trí | Ghép theo tiêu đề chuẩn hóa; cột trùng/mơ hồ yêu cầu xác nhận | **PASS** | tests/excel-import-templates.test.js |
| VCHHH-08 | Trường phiếu cân | Số phiếu, biển số, ngày giờ, KL hàng, cân 1/2, đơn vị, kho, ghi chú theo khả năng schema | **PASS** | tests/excel-import-templates.test.js |
| VCHHH-09 | Kiểm tra mapping bắt buộc | Thiếu trường cần thiết hoặc mapping mơ hồ không commit | **PASS** | tests/excel-import-templates.test.js, tests/integration.test.js |
| VCHHH-10 | Đơn vị dự phòng | kg/tấn và cách ghi khác nhau được chuẩn hóa; không đoán khi mâu thuẫn | **PASS** | tests/excel-import-templates.test.js |
| VCHHH-11 | Đọc thử mẫu | Preview khớp fixture; không tạo phiếu khi chỉ đọc thử | **PASS** | tests/excel-import-templates.test.js, tests/excel-import-templates-ui.mjs |
| VCHHH-12 | Nhập lại phiếu cân | Không nhân đôi; kiểm soát xung đột và hoàn tác lô | **PASS** | tests/import-pending-trung.test.js, tests/integration.test.js |
| VCHHH-13 | Khối lượng hàng | Đúng | **PASS** | tests/import-weight.test.js |
| VCHHH-14 | Ngày giờ cân | Ngày/giờ Excel và lỗi ngày được xử lý đúng | **PASS** | tests/excel-import-templates.test.js |
| VCHHH-15 | Danh mục phương tiện | Biển số, hiệu lực và liên kết xe không đổi sau migration | **PASS** | tests/integration.test.js, tests/migration.test.js |
| VCHHH-16 | Danh mục tuyến | Tuyến và điều kiện chọn giá giữ nguyên | **PASS** | tests/integration.test.js |
| VCHHH-17 | Đợt vận chuyển | Không thay đổi phạm vi đợt và liên kết phiếu | **PASS** | tests/integration.test.js |
| VCHHH-18 | Hợp đồng và đối tác | MST đối tác không bị áp binding của chủ DB | **PASS** | tests/company-binding.test.js, tests/integration.test.js |
| VCHHH-19 | Bảng giá | Đúng ngày hiệu lực và ưu tiên hiện hành | **PASS** | tests/integration.test.js |
| VCHHH-20 | Tính cước | Từng phiếu khớp golden baseline, không thay công thức | **PASS** | scripts/validate-sample.js (khớp 100% V.47), tests/integration.test.js |
| VCHHH-21 | VAT và làm tròn | Trước VAT, VAT, tổng tiền khớp fixture | **PASS** | scripts/validate-sample.js, tests/v33-final-closure.test.js, tests/reconciliation.test.js |
| VCHHH-22 | Nhập nhiên liệu | Đúng đối tượng, không trùng, giữ file nguồn nghiệp vụ theo policy | **PASS** | tests/integration.test.js |
| VCHHH-23 | Chi phí xe | Phân bổ và tổng chi phí đúng baseline | **PASS** | tests/integration.test.js |
| VCHHH-24 | Bảng kê vận chuyển | Chi tiết/tổng theo đối tác, xe, tuyến khớp | **PASS** | tests/reconciliation.test.js, tests/v33-final-closure.test.js (4 bảng kê: 5.512.904.418 đ) |
| VCHHH-25 | Đối chiếu đối tác | Bảo toàn nghiệp vụ đối chiếu; không nhầm với restore khác MST | **PASS** | tests/reconciliation.test.js, tests/v33-p0-security.test.js |
| VCHHH-26 | Duyệt phiếu | NHAP không tự nhận quyền DUYET; audit đúng actor | **PASS** | tests/approval.test.js, tests/approval-scope.test.js |
| VCHHH-27 | Chốt theo đơn vị | Chỉ khóa phiếu thuộc đơn vị được chốt | **PASS** | tests/chot-dot-theo-don-vi.test.js |
| VCHHH-28 | Chốt toàn đợt | Snapshot đầy đủ; không chốt khi còn blocker | **PASS** | tests/chot-dot-theo-don-vi.test.js |
| VCHHH-29 | Mở khóa kỳ | Đúng quyền, có lý do; không sửa snapshot lịch sử | **PASS** | tests/chot-dot-theo-don-vi.test.js |
| VCHHH-30 | Báo cáo lịch sử | Đổi giá/mẫu sau chốt không làm sai snapshot | **PASS** | tests/chot-dot-theo-don-vi.test.js |
| VCHHH-31 | Xuất Excel/PDF | Số liệu, bộ lọc và định dạng khớp; không mất dòng | **PASS** | tests/integration.test.js, npm run test:ui |
| VCHHH-32 | Backup hồ sơ import | File nguồn nghiệp vụ và DB nhất quán; hash đúng | **PASS** | tests/backup-imports.test.js, tests/v33-final-closure.test.js (Manifest V2 & sha256) |
| VCHHH-33 | Restore và migration | Giữ license/auth/clock; kiểm binding, crash và rollback | **PASS** | tests/v33-p0-security.test.js, tests/v33-final-closure.test.js (Restore Journal & binding) |
| VCHHH-34 | Đổi công ty lúc có tác vụ | Lưu/Bỏ/Hủy; không ghi chéo từ callback cũ | **PASS** | tests/v33-final-closure.test.js (TC-16 drain), tests/excel-import-templates-ui.mjs |
| VCHHH-35 | Nâng cấp Setup/Portable | Đúng SHA; giữ dữ liệu, license, template, kết quả nghiệp vụ | **PARTIAL** | PRODUCTION (`f59fdae0…`/`5a0fa147…`): `P2.LIFECYCLE` (`47633943518`/`146033662071`) & V.47 (`CI` `47636060904`) đạt theo phần. `B01` 0.10.0 → 0.11.1: [hồ sơ cô lập đã kích hoạt, một người dùng](evidence/post-release-0.11.0/b01-0.11.1-isolated-results.json) qua Setup, mở lại, Portable và rollback; dữ liệu và giấy phép được giữ. Nhiều tài khoản: bằng chứng **QA/INTEGRATION, không phải production** ([`tests/b01-upgrade-multi-account.test.js`](../tests/b01-upgrade-multi-account.test.js), mã nguồn thật v0.10.0, 4 tài khoản 4 vai trò, nâng cấp → mở lại → rollback trên bản sao: tài khoản/quyền/dữ liệu giữ nguyên, không nhân đôi, `installId` không có ở 0.10.0 và không bị tự sinh; [kết quả](evidence/post-release-0.11.0/b01-multi-account-qa-integration.json)). Chưa xác minh trên hồ sơ production nhiều tài khoản có giấy phép HAK và `installId`. |

---

## 6. Ma trận 60 RC — Recovery (`RC-01` → `RC-60`)

| ID | Tình huống | Yêu cầu áp dụng (Expected) | Trạng thái | Bằng chứng cụ thể |
|---|---|---|---|---|
| RC-01 | Request hợp lệ | Parse thành công | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-02 | Response hợp lệ | Xác minh thành công | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-03 | Sai chữ ký | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-04 | Sai khóa ghim | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-05 | Sai signature domain | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-06 | Sửa purpose | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-07 | Sửa scope | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-08 | Sửa request ID | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-09 | Encoding không hợp lệ | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-10 | Payload vượt giới hạn | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-11 | Sai Product ID | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-12 | Sai Machine binding | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-13 | Sai Installation ID | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-14 | Sai Company ID | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-15 | Sai MST | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-16 | Sai Account ID | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-17 | COMPANY_ADMIN dùng cho INSTALL_ADMIN | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-19 | Response app A dùng cho app B | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-20 | HAKA4 thông thường dùng để reset | Từ chối | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-21 | Request hết hạn | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-22 | Response hết hạn | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-23 | Response phát lại | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-24 | Request cũ sau khi tạo request mới | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-25 | Hai lần submit đồng thời | Chỉ một giao dịch hợp lệ | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-26 | Lùi đồng hồ | Xử lý theo clock policy | **PASS** | tests/v33-final-closure.test.js (TC-71 clock.dat fail-closed CLOCK) |
| RC-27 | Mất file clock | Không bypass | **PASS** | tests/v33-final-closure.test.js (TC-71 clock.dat fail-closed CLOCK) |
| RC-28 | Khởi động lại trong phiên recovery | Không tự gia hạn | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-29 | Hủy recovery | Không cấp quyền | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-30 | Response cho tài khoản đã xóa | Từ chối | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-31 | Reset admin hợp lệ | Mật khẩu mới hoạt động | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-32 | Mật khẩu cũ sau reset | Không còn hoạt động | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-33 | Mật khẩu mới không hợp lệ | Không commit | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-34 | Xác nhận mật khẩu không khớp | Không commit | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-35 | Crash trước commit | Credential cũ được bảo toàn | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-36 | Crash sau commit | Không replay; credential mới giữ nguyên | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-37 | Lỗi ghi journal | Không mutation không kiểm soát | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-38 | Hết dung lượng | Rollback an toàn | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-39 | Journal hỏng | Fail closed | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-40 | Reset tài khoản A | Tài khoản B không đổi | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-41 | Verify thành công nhưng chưa đổi mật khẩu | Không vào nghiệp vụ | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-42 | Gọi IPC trực tiếp | Trusted authorization | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-43 | Renderer tự khai admin | Từ chối | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-44 | Reset khi license hết hạn | Không gia hạn hoặc bypass | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-45 | Reset khi lockout | Chỉ xóa lockout đích sau commit | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-46 | Reset thành công | Thu hồi phiên cũ của tài khoản đích | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-47 | Reset Install Admin | Không mở nghiệp vụ công ty | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-48 | Reset không đổi account mode | Mode được bảo toàn | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-49 | So sánh license trước/sau | Không thay đổi | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau | Không sai lệch | **PASS** | tests/recovery.test.js, tests/recovery-ui.mjs, tests/v33-gap-closure.test.js, electron/recovery-ipc.js |
| RC-51 | Product chưa đăng ký | Từ chối ký | **BLOCKED** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Pinned RC1 (6d93ce29) keeps HAKR1 recovery tab BLOCKED (no rqSign UI; HAKR1 belongs to RC2/O04) |
| RC-52 | Chưa xác minh quyền yêu cầu | Không phát hành | **BLOCKED** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Pinned RC1 (6d93ce29) keeps HAKR1 recovery tab BLOCKED (no rqSign UI; HAKR1 belongs to RC2/O04) |
| RC-53 | Vault chưa xác thực lại | Không phát hành | **BLOCKED** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Pinned RC1 (6d93ce29) keeps HAKR1 recovery tab BLOCKED (no rqSign UI; HAKR1 belongs to RC2/O04) |
| RC-54 | Lỗi ghi sổ phát hành | Không báo thành công | **BLOCKED** | QA/RC1 (6d93ce29…, scripts/audit-rc1-pinned.mjs, docs/evidence/post-release-0.11.0/rc1-audit-results.json): Pinned RC1 (6d93ce29) keeps HAKR1 recovery tab BLOCKED (no rqSign UI; HAKR1 belongs to RC2/O04) |
| RC-55 | Golden fixture HAK V4 | Vẫn tương thích | **PASS** | tests/rc1-compatibility.test.mjs, tests/capphep-html.mjs (Golden HAK V4) |
| RC-56 | Issuer mới, verifier chưa hỗ trợ | Capability bị chặn | **PARTIAL** | QA Ed25519 test-key đạt (tests/release-gates.test.js, tests/recovery-ipc.test.js, tests/recovery-credential.test.js); HAKR1 production OFF theo VCHHH-D04 chờ O04 |
| RC-57 | E2E License Center ↔ app | Đạt bằng khóa test | **PASS** | QA/SOURCE: tests/rc1-compatibility.test.mjs (npm run test:rc1) và tests/capphep-html.mjs (npm run test:capphep) chạy E2E License Center RC1 ↔ app bằng khóa test; không phải EXE phát hành. |
| RC-58 | Production artifact | Không bypass hoặc khóa test | **PASS** | Setup/Portable 0.11.0 ASAR_QA_COUNT=0, --qa-check=2, tests/v33-final-closure.test.js (TC-70) |
| RC-59 | Nâng cấp từ bản production trước | Credential/license/dữ liệu giữ nguyên | **PARTIAL** | PRODUCTION (`f59fdae0…`/`5a0fa147…`): `P2.LIFECYCLE` (`47633943518`/`146033662071`) giữ nguyên SHA-256 DB/license/DPAPI/`installId`. `B01` 0.10.0 → 0.11.1: [hồ sơ cô lập đã kích hoạt, một người dùng](evidence/post-release-0.11.0/b01-0.11.1-isolated-results.json) qua Setup, mở lại, Portable và rollback; dữ liệu và giấy phép được giữ. Nhiều tài khoản: bằng chứng **QA/INTEGRATION, không phải production** ([`tests/b01-upgrade-multi-account.test.js`](../tests/b01-upgrade-multi-account.test.js), mã nguồn thật v0.10.0, 4 tài khoản 4 vai trò, nâng cấp → mở lại → rollback trên bản sao: tài khoản/quyền/dữ liệu giữ nguyên, không nhân đôi, `installId` không có ở 0.10.0 và không bị tự sinh; [kết quả](evidence/post-release-0.11.0/b01-multi-account-qa-integration.json)). Chưa xác minh trên hồ sơ production nhiều tài khoản có giấy phép HAK và `installId`. |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | Bằng chứng đúng SHA | **PARTIAL** | PRODUCTION (EXE phát hành f59fdae0…/5a0fa147…): scripts/audit-released-exe.ps1, B01 & KCS subagent đã chạy; chờ ký xác nhận KCS nhân sự có thẩm quyền. |

---

## 7. Tổng hợp 215 tiêu chí

- **Tổng số ID duy nhất:** `215` (`72 TC + 48 LC + 35 VCHHH + 60 RC`)
- **PASS:** `151`
- **PARTIAL:** `52`
- **NOT_RUN:** `0`
- **BLOCKED:** `6`
- **N/A:** `6`
