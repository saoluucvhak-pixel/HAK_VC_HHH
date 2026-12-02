# HAK_VC_HHH — Bộ bàn giao hợp nhất V3.3 (02/12/2026)

Đọc đầu tiên [Prompt hợp nhất](HAK_AGENT_MASTER_PROMPT_CONSOLIDATED.md), [Execution Master](11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md), [O04](11_ACCEPTANCE_EXECUTION/HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md). Issue [#55](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/issues/55). Master gốc, Recovery DRAFT, RC1 giữ để truy vết. Phụ lục 07_VC_HHH, checkpoint lịch sử phải refresh. Không checkout nhánh tài liệu thay code. Giữ com.hakgroup.vccost, vn.hak.vccost, ADMIN/NHAP/DUYET/XEM, MST đầy đủ; mẫu Excel CRUD/copy/delete/default/auto-detect, sheet/header/mapping/kg-t, sample chỉ local; bảo toàn giá cước/VAT/nhiên liệu/chốt đơn vị/đợt. Setup và Portable, kiểm forceDisable trên production artifact.

---
## README lịch sử

# Bàn giao nghiệm thu HAK_VC_HHH — 01/12/2026

Đọc toàn bộ 01_MASTER, 04_RECOVERY_DRAFT, 07_VC_HHH, 10_LICENSE_CENTER. 11 file nguồn chung sao từ FSC commit 203ea17ff50e43312d45e9d649f4e8a1c0915dd8, blob SHA khớp; 4 phụ lục VC_HHH đọc lại khớp nội dung nguồn. Không áp phụ lục VC_NB/DGVC. Inventory evidence/SOURCE_TREE_SNAPSHOTS.json liệt kê 253 tracked files của main tại checkpoint, không phải review nội dung hoặc kết quả test. Refresh HEAD trước khi làm và nghiệm thu. Nhánh tài liệu không thay nhánh code.

## Baseline và giới hạn
Main 5ac235da234a45b5e202ef5d99a40a7152d9355d, production v0.10.0 Setup + Portable, không PR mở tại checkpoint. Giữ Electron/SQLite schema 10 hiện hữu, Product ID com.hakgroup.vccost, App ID vn.hak.vccost, khóa ghim, HAK4/HAKA4/.haksetup, DPAPI, phiên bản và công thức nghiệp vụ. v0.11.0 chỉ là đề xuất, chưa duyệt. Không tự thay protocol hoặc bật HAKR1 production. Không đưa khóa riêng, vault, mật khẩu, token, dữ liệu công ty/phiếu cân thật lên repo. Không sửa repo VC_NB.

## Hồ sơ triển khai
Duy trì HAK_PROGRESS.md, HAK_IMPLEMENTATION_MANIFEST.json, HAK_CONFORMANCE_REPORT.md, HAK_ACCEPTANCE_MATRIX.md hoặc tương đương; migration/rollback, bảo mật, hồi quy nghiệp vụ, Windows installer, user guide, CHANGELOG (Unreleased). Kiểm kê hồ sơ hiện hữu trước tạo, không trùng chức năng. Hoàn thiện 7 nhóm: inventory toàn cây kèm SHA; review toàn code; đối chiếu từng PR/base/head/merge SHA/diff/dependency/CI; ma trận tiêu chuẩn; tương thích RC1; gap list; nghiệm thu và điều kiện phát hành.

## Ưu tiên kỹ thuật
- P0 registry/binding: src/licensing/registry.js, binding.js đang dùng mstCore 10 số ở baseline; kiểm migration sang canonical MST đầy đủ, không tự gộp/tách chi nhánh. Registry v2, databaseId, LKG/tombstone, journal, path/lock, preflight chỉ đọc; thiếu bằng chứng nhận diện thì BLOCKED/RECOVERY_REQUIRED, không fallback kho trắng.
- P0 auth: giữ ADMIN/NHAP/DUYET/XEM; DUYET không gộp vào NHAP. Install Admin độc lập, phương thức xác thực cần phê duyệt nếu chưa xác định. Default deny ở Main, trusted context/session, last-admin, durable lockout, step-up. Kiểm forceDisable/VCCOST_RESET_AUTH có reachable ở artifact production hay không; chỉ kết luận dựa trên bằng chứng. Không tự đổi quyền chốt/mở kỳ.
- P0 license/clock/recovery: giữ V4 và khóa ghim; kiểm high-water clock, journal renewal, expiry policy. HAKR1 là DRAFT, chưa có đặc tả chính thức; không triển khai production, không coi activation thường là quyền recovery mới. Chuyển tiếp legacy an toàn, không tự xóa đường khôi phục duy nhất.
- P0 backup/migration: VACUUM INTO, integrity/hash, owner/databaseId/schema, import sidecars, staging/rollback/journal, fault injection; bảo toàn auth/license/clock, không restore khác MST, không xóa nguồn. Switch A→B→C→A có task drain, Lưu/Bỏ/Hủy, đóng DB/relaunch, không callback cũ ghi chéo.
- Nghiệp vụ: Cài đặt → Mẫu nhập Excel CRUD/copy/delete/default/Auto-detect, hiển thị active; mở mẫu cục bộ, chọn sheet/header, header 1–3 tầng, mapping review, fallback kg/t, preview không commit. Chỉ lưu cấu hình, không lưu file mẫu; file nguồn lô nhập nghiệp vụ khác file mẫu, giữ theo policy. Mapping số phiếu, biển số, ngày giờ cân, KL, cân 1/2, đơn vị, kho, ghi chú theo schema thực tế; nếu thiếu schema báo gap, không tự đổi semantics. Giữ xe/tuyến/đợt/hợp đồng/đối tác/giá/nhiên liệu/VAT/làm tròn/duyệt/đối chiếu, chốt theo đơn vị và toàn đợt, snapshot lịch sử, báo cáo Excel/PDF. Golden trước/sau từng phiếu và tổng.

## Gate nghiệm thu
- G0: baseline, phạm vi/quyền, inventory, mapping TC72/LC48/VCHHH35/RC60 draft (215 lượt đối chiếu, không phải PASS).
- G1: unit/integration, security/permissions/context, crypto/negative, data integrity, concurrency/fault injection. Kiểm npm test, test:ui, test:capphep, validate/integrity theo package thực tế.
- G2: E2E app thật ba công ty, MST chi nhánh, role, switch, expiry/renew, backup/restore, 35 VCHHH. RC1 ↔ verifier thật bằng test key: kích hoạt/gia hạn, sai product/device/MST/key/signature, hết hạn, vault cũ, sổ phát hành; Recovery production BLOCKED.
- G3: Windows sạch, production liền trước v0.10.0 tại checkpoint → candidate, Setup và Portable; install/update/repair/uninstall/reinstall theo policy; giữ license, auth, DB, template, import sources, số liệu; QA/production tách biệt, hash/scan artifact.
- G4: full CI đúng HEAD, không blocker P0/P1 áp dụng, tài liệu rollback và acceptance đầy đủ. PASS có SHA, lệnh, fixture, OS/runtime, expected/actual, log/run/job/artifact. N/A giải trình, DEFERRED cần phê duyệt; không bỏ test để xanh.
- G5: người thực hiện báo SẴN SÀNG KIỂM đúng SHA, người kiểm độc lập và chủ repo phê duyệt; merge chỉ khi G0–G4 đạt và có quyền, kiểm main sau merge. Release/tag/sign/publish là quyền riêng. Không tự tăng phiên bản, không force-push hoặc sửa gate để vượt kiểm. Khi thiếu chứng cứ ghi PARTIAL/BLOCKED/NOT_RUN.

Tài liệu đã bàn giao không phải chứng nhận app đạt V3.3. Không merge nhánh tài liệu chỉ để đủ hồ sơ.

## Revision chung 02/12/2026 — chống tắc nghẽn
Áp dụng 01_MASTER đã cập nhật và mục 8 Execution Master. O01/O02/O04/O06 chỉ chặn đúng phần phụ thuộc; chủ động xử lý phần độc lập, Windows CI, QA khóa thử, fault injection, kiểm thử và cập nhật bằng chứng đúng SHA. Không tự thêm gate hoặc yêu cầu duyệt từng việc kỹ thuật đã được giao quyền. Authenticode chỉ bắt buộc theo policy áp dụng. Không coi tự rà soát là KCS độc lập, QA là production, hay fault injection là mất điện vật lý. Giữ nguyên quyền merge/release và phê duyệt wire/trust/production. Hoàn thiện draft đến mức có thể, không treo toàn dự án. Nguồn chung: https://github.com/saoluucvhak-pixel/HAK_APP_FSC/tree/cdeefe804464283d5982b0a02530e4d671cd50f2 .
