# HAK PROGRESS — HAK_VC_HHH

## Hậu kiểm v0.11.1 · Issue #55

- [NSIS Wizard](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47746494116/job/146389378375) và [NSIS Edge](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47746494116/job/146389378075) PASS trên Setup v0.11.1 phát hành, cùng SHA-256 công bố. W08 CredUI desktop giữ kết quả 4/4 trong phạm vi helper với tài khoản QA.
- B01 desktop dùng EXE giữ dữ liệu và giấy phép qua các pha trên hồ sơ một người. Run [47749559484](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47749559484) đạt bốn tài khoản trong SOURCE/QA. Windows QA cách ly có desktop đã xác minh SHA-256 của cả ba EXE phát hành. Setup v0.10.0 xác minh mã và ghi tệp giấy phép sau khi thử lại. Mở EXE đã cài gặp `spawnSync powershell.exe ETIMEDOUT` tại cổng giấy phép. B01 dừng ở mốc hồ sơ `BLOCKED_ENV`; các pha nghiệp vụ vẫn `NOT_RUN`.
- Đã tải lại Setup v0.10.0, Setup v0.11.1 và Portable v0.11.1 từ Releases. Tính SHA-256 độc lập trên Linux, cả ba tệp khớp mốc. Bước này kiểm tệp phát hành trước khi cài trên Windows.
- Phép thử DPAPI CurrentUser với dữ liệu tổng hợp hoàn tất trong 38,76 giây trên VM QEMU TCG. EXE đặt giới hạn 30 giây cho từng tiến trình PowerShell. Phép đo bổ sung trên cùng tài khoản Windows đọc được tệp giấy phép đã lưu (exit 0). PowerShell tối thiểu mất 22,92 giây; toàn lệnh đọc và giải mã mất 25,22 giây, riêng DPAPI mất 247 ms. Đây là chẩn đoán môi trường QA, chưa xác nhận tái hiện trên Windows có tăng tốc phần cứng.
- KCS agent đã đối chiếu hồ sơ đúng phạm vi. Ma trận giữ 151 PASS / 52 PARTIAL / 6 BLOCKED / 6 N/A. G3 và G4 giữ PARTIAL, chữ ký nhân sự để trống. [Bằng chứng hậu kiểm](evidence/post-release-0.11.0/b01-0.11.1-multi-account-checkpoint.json).

### KCS kỹ thuật theo năm tiêu chí

Đã đối chiếu độc lập TC-44, TC-50, TC-67, LC-42 và RC-60. Chạy lại hai bộ kiểm SOURCE trên đúng mốc `9ed5714`: 10/10 đạt. Giữ cả năm ở PARTIAL theo phạm vi bằng chứng; chữ ký nhân sự chờ xác nhận. [Hồ sơ KCS](evidence/post-release-0.11.0/kcs-v0.11.1-focused-review.json).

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
| G0 | Nguồn chuẩn, baseline, kiểm kê, quyền và ma trận 215 ID | **PASS** | Đã tách đủ 215 ID riêng biệt (`72 TC + 48 LC + 35 VCHHH + 60 RC`), kiểm toán cơ học `scripts/audit-matrix.js` (`0` flagged, `0` missing ref). |
| G1 | Kiểm thử bảo mật, fault injection, đa tiến trình, clock, Standard User | **PARTIAL** | `SOURCE` các test hành vi và DPAPI; [W08 CredUI desktop](evidence/post-release-0.11.0/w08-credui-manual-result.json) đạt 4/4 ở trình xác thực Windows QA; không thay thế kiểm `W07` ở cấp ứng dụng. |
| G2 | Ứng dụng, RC1 tương thích và nghiệp vụ V.47 | **PASS** | V.47 khớp 100% (`2.035` phiếu, `38.563.700 kg`, `5.512.904.418,24 đ`), 4 bảng kê, 4 vai trò; `test:ui` 6/6, `test:rc1`, `test:capphep`. B01 theo dõi riêng ở G3. |
| G3 | Setup/Portable phát hành, QA/Production separation, nâng cấp & rollback `v0.10.0` | **PARTIAL** | `B01` 0.10.0 → 0.11.1: [hồ sơ cô lập đã kích hoạt, một người dùng](evidence/post-release-0.11.0/b01-0.11.1-isolated-results.json) qua Setup, mở lại, Portable và rollback; dữ liệu và giấy phép được giữ. Chưa xác minh nhiều tài khoản và `installId` (`null` trong hồ sơ thử). [Audit #13](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/actions/runs/47723166227) kiểm EXE 0.11.0; không dùng kết quả đó để đánh giá EXE 0.11.1. |
| G4 | Full CI đúng SHA, ma trận 215 ID và KCS độc lập | **PARTIAL** | 151 PASS, 52 PARTIAL, 6 BLOCKED, 6 N/A trên 215 tiêu chí. Chờ B01 nhiều tài khoản/`installId` và chữ ký KCS có thẩm quyền; không dùng kết quả một người dùng để nâng PASS. |
| G5 | Trạng thái phát hành | **PASS** | Release [0.11.1](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.11.1) đã phát hành từ `7a19ac6` qua run `47663433318`. Trạng thái phát hành không thay cho G3/G4 hậu kiểm; không tag, ký hoặc phát hành lại. |

## Phụ thuộc còn mở

| Tiêu chí | Trạng thái và bằng chứng | Điều kiện cần |
|---|---|---|
| HAKR1, LC-18..24, LC-43..45 | Issuer/verifier QA dùng chữ ký Ed25519 riêng, kiểm hai scope và commit/consume thực tế. Fixture vector công khai có trong repo. | Liên thông với License Center chính thức, wire/trust policy và cutover O04. |
| Install Admin, LC-19/44 | SID riêng, đăng ký chủ sở hữu, CredUI, cấp quyền giới hạn cho mỗi thao tác, nhật ký và phục hồi bằng tệp riêng. | Nghiệm thu tương tác với tài khoản Windows thật trên máy được phép và phương thức đăng nhập thực dùng, đặc biệt môi trường chỉ dùng Hello hoặc smart card. |
| TC-08/30/66, LC-16, VCHHH-35, RC-59 | `B01` 0.10.0 → 0.11.1: [hồ sơ cô lập đã kích hoạt, một người dùng](evidence/post-release-0.11.0/b01-0.11.1-isolated-results.json) qua Setup, mở lại, Portable và rollback; dữ liệu và giấy phép được giữ. Chưa xác minh nhiều tài khoản và `installId` (`null` trong hồ sơ thử). | **PARTIAL**: Kiểm hồ sơ nhiều tài khoản đã kích hoạt bằng đúng EXE 0.11.1, xác nhận tài khoản/quyền, dữ liệu, giấy phép và `installId` trước/sau; ghi run/job hoặc hồ sơ kiểm độc lập. |
| Backup/restore (LC-P11) | Đã tích hợp Manifest V2, SHA-256, kiểm Product/MST/ID, staging/journal và kiểm gián đoạn giữa tiến trình thật. | Nghiệm thu trên hệ thống tệp/máy đích và các tình huống lỗi ổ đĩa. |
| LC-P05 | Đồng hồ giả lập kiểm đủ mốc 30/15/7/3/1 theo ngày Việt Nam, theo MST đầy đủ, không lặp trong ngày và dừng khi hết hạn. | Kiểm tay banner khi app chạy qua thời điểm hết hạn. |
| G4/G5 | Release v0.11.1 đã phát hành; PR #61 chỉ cập nhật hậu kiểm. | KCS có thẩm quyền đối chiếu, ký xác nhận; không yêu cầu phát hành lại. |

## UX-01 và AUTO-ENV

Nguồn chuẩn nhánh `handoff/v33-consolidated-20261202` tại `23d3366688d2cb9041cf10a4a5effbd773a454e5`. Kiểm thử UI chạy Chromium do Playwright trong lockfile quản lý. Runner Windows cài Electron và Chromium theo dự án, chạy UI native với issuer QA, rồi đóng gói lại bằng khóa công khai production. Artifact ứng viên có `BUILD_INFO.json` kèm SHA, phiên bản công cụ và checksum.

Launcher luôn yêu cầu chọn hồ sơ, kể cả khi chỉ có một công ty. Chọn hồ sơ đã đăng ký không yêu cầu Install Admin. Setup update kiểm license, MST và databaseId đã ghim. Tài khoản quản trị công ty xác thực lại để gia hạn và restore trên hồ sơ đang mở; chế độ single dùng Install Admin cho thao tác này. Màn đổi công ty chờ tác vụ nền, đóng cơ sở dữ liệu, thu hồi phiên và mở lại Launcher. Hai luồng nhập và sửa mẫu Excel có xử lý bản nháp khi đổi.
