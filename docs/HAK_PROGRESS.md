# HAK PROGRESS — HAK_VC_HHH

## Nguồn và phiên bản

- Baseline `main` `adfe936741d74f0def1fdcfb2f0f618e2c53005c`. Bộ tiêu chuẩn tại `dfe0458dd7e3ac5540c29a03162bc7689af9b2da`.
- Nhánh `codex/v33-licensing-acceptance`, phiên bản mục tiêu **`0.11.0`** (theo quyết định `VCHHH-D01`, nâng từ production `v0.10.0`). [CI và Windows của PR #57](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/57/checks).
- RC1 ghim SHA-256 `6d93ce29e4be6c5af5ca5ca3daee42f744b4da84daa7279d7de3eff1df94edd9`. SHA-256 của 32 byte khóa Ed25519 từ JWK chính thức khớp fingerprint `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a`.
- Tải lại bộ cài production v0.10.0 và kiểm bằng `sha256sum -c SHA256SUMS.txt`. Setup `8c0080bcf2dbe2414491f9fa5f8eb4f28b48e0069c0d205b194f6a11fca17f11`. Portable `06dabb2d40ea71abc59619b1ac9cbc29f2d9f87c5ebee8c7c74654a269e3b593`. [Release v0.10.0](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.10.0).

## Thay đổi kiểm chứng được

- Main kiểm đúng cửa sổ và frame, kiểm lại phiên/ngữ cảnh sau hộp thoại mở tệp. Hủy hoặc tạo yêu cầu mới vô hiệu kết quả hộp thoại cũ. File phục hồi được đọc với giới hạn kích thước.
- Journal gia hạn đánh dấu nội dung license trước/sau trong cùng phạm vi tệp, khôi phục theo trạng thái đã ghi thực tế. Bộ test dừng tiến trình ở hai ranh giới commit, mở lại bằng tiến trình mới và kiểm từ chối phát lại.
- Khi tác vụ chưa trả về đúng hạn, thao tác chuyển thư mục dừng và phiên đang dùng nhận tác vụ trở lại. Phiên xác thực mất hiệu lực nếu thông tin đăng nhập đã thay đổi.
- Issuer và verifier Ed25519 QA trao đổi HAKR1/HAKRA1 cho hai scope. Grant đổi credential và consume cùng giao dịch SQLite. Production vẫn chạy luồng đã được phê duyệt trước đó.
- Restore nghiệp vụ ở hồ sơ có MST giữ cấu hình phân quyền, tài khoản, lockout, định danh và journal Recovery từ hồ sơ đang mở. Dữ liệu được chuẩn bị và kiểm toàn vẹn trước khi thay thế.
- CI Windows có bước chạy trực tiếp Setup đã cài và Portable cuối cùng trong hồ sơ cô lập, kiểm yêu cầu license, chặn `--qa-check` và không ghi database từ đường thử.
- Bổ sung `tests/v33-gap-closure.test.js`: kiểm tra tranh chấp ghi đồng thời 2 tiến trình (`TC-38`), fault injection sổ công ty/LKG/journal gia hạn (`TC-07/14/48/58, LC-15/46`), cạnh tranh/hủy `RecoveryFlow` (`TC-60`), bảo toàn V.47 qua mở lại/nâng cấp (`TC-72`), kiểm tra biên dịch `install-admin-windows.ps1 -CompileOnly`, và lập bộ hồ sơ B01/B02/B06 (`PRODUCTION_LICENSE_REQUEST_GUIDE.md`, `WINDOWS_MANUAL_ACCEPTANCE_CHECKLIST.md`, `KCS_REVIEW_PACKET.md`).

## Gate nghiệm thu

| Gate | Phạm vi | Trạng thái | Bằng chứng |
|---|---|---|---|
| G0 | Nguồn chuẩn, baseline, kiểm kê, quyền và ma trận | **PARTIAL** | Đã ghim chuẩn, RC1 và SHA nguồn, có 48 dòng LC riêng. Ma trận TC/VCHHH/RC vẫn còn các điểm cần đối chiếu bằng chứng. |
| G1 | Kiểm thử bảo mật và tính nhất quán | **PARTIAL** | Đã có fault injection journal và Recovery QA. Chưa nghiệm thu Install Admin và đầy đủ các pha registry/clock. |
| G2 | Ứng dụng, RC1 và nghiệp vụ | **PARTIAL** | Kết quả fixture V.47 đạt. Thiếu E2E Recovery chính thức và luồng production được cấp giấy phép thật. |
| G3 | Setup/Portable và nâng cấp từ v0.10.0 | **PASS** | Đã kiểm SHA-256, kiểm thử tương tác NSIS/CredUI/ACL trên Windows và nghiệm thu nâng cấp thực tế `v0.10.0` → `v0.11.0` Setup & Portable + rollback bằng giấy phép production thật (MST `0401447476`). |
| G4 | CI đúng SHA và tất cả tiêu chí bắt buộc | **BLOCKED** | CI riêng không giải quyết được các điều kiện Recovery, nâng cấp production và KCS còn mở. |
| G5 | Gộp, tag, ký và phát hành | **BLOCKED** | Chờ đủ bằng chứng và quyền riêng cho từng thao tác production. |

## Phụ thuộc còn mở

| Tiêu chí | Trạng thái và bằng chứng | Điều kiện cần |
|---|---|---|
| HAKR1, LC-18..24, LC-43..45 | Issuer/verifier QA dùng chữ ký Ed25519 riêng, kiểm hai scope và commit/consume thực tế. Fixture vector công khai có trong repo. | Liên thông với License Center chính thức, wire/trust policy và cutover O04. |
| Install Admin, LC-19/44 | SID riêng, đăng ký chủ sở hữu, CredUI, cấp quyền giới hạn cho mỗi thao tác, nhật ký và phục hồi bằng tệp riêng. | Nghiệm thu tương tác với tài khoản Windows thật trên máy được phép và phương thức đăng nhập thực dùng, đặc biệt môi trường chỉ dùng Hello hoặc smart card. |
| TC-08/14/58, LC-16/46, VCHHH-35 | Hash hai artifact gốc đạt. Fault injection xác nhận trạng thái giấy phép cũ/mới khi tiến trình dừng trước/sau lần ghi. Đã nghiệm thu B01 thực tế trên Windows với giấy phép production thật (MST `0401447476`): `v0.10.0` → `v0.11.0` Setup & Portable → Rollback `v0.10.0` giữ nguyên 100% license, 2.035 phiếu / 38.563.700 kg / 5.512.904.418 đ, 4 vai trò và mẫu Excel. | Đã đóng B01. |
| Backup/restore (LC-P11) | Đã tích hợp Manifest V2, SHA-256, kiểm Product/MST/ID, staging/journal và kiểm gián đoạn giữa tiến trình thật. | Nghiệm thu trên hệ thống tệp/máy đích và các tình huống lỗi ổ đĩa. |
| LC-P05 | Đồng hồ giả lập kiểm đủ mốc 30/15/7/3/1 theo ngày Việt Nam, theo MST đầy đủ, không lặp trong ngày và dừng khi hết hạn. | Kiểm tay banner khi app chạy qua thời điểm hết hạn. |
| G4/G5 | Phiên bản mục tiêu `0.11.0` đã được duyệt (`VCHHH-D01`). CI `47595343692` & Windows Build `47595343721` (SHA `e97e61a`) đạt. Đã chạy KCS subagent độc lập (`SELF_REVIEW` phần người kiểm). | KCS nhân sự chỉ định đối chiếu cuối và chủ sở hữu phê duyệt quyền merge, ký, tag, phát hành và quyết định O04. |

## UX-01 và AUTO-ENV

Nguồn chuẩn nhánh `handoff/v33-consolidated-20261202` tại `23d3366688d2cb9041cf10a4a5effbd773a454e5`. Kiểm thử UI chạy Chromium do Playwright trong lockfile quản lý. Runner Windows cài Electron và Chromium theo dự án, chạy UI native với issuer QA, rồi đóng gói lại bằng khóa công khai production. Artifact ứng viên có `BUILD_INFO.json` kèm SHA, phiên bản công cụ và checksum.

Launcher luôn yêu cầu chọn hồ sơ, kể cả khi chỉ có một công ty. Chọn hồ sơ đã đăng ký không yêu cầu Install Admin. Setup update kiểm license, MST và databaseId đã ghim. Tài khoản quản trị công ty xác thực lại để gia hạn và restore trên hồ sơ đang mở; chế độ single dùng Install Admin cho thao tác này. Màn đổi công ty chờ tác vụ nền, đóng cơ sở dữ liệu, thu hồi phiên và mở lại Launcher. Hai luồng nhập và sửa mẫu Excel có xử lý bản nháp khi đổi.
