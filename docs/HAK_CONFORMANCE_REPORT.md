# HAK CONFORMANCE REPORT — HAK_VC_HHH

## Nguồn và phạm vi

- Baseline `main` `adfe936741d74f0def1fdcfb2f0f618e2c53005c`. Bộ tiêu chuẩn tại `dfe0458dd7e3ac5540c29a03162bc7689af9b2da`.
- Nhánh `codex/v33-licensing-acceptance`, phiên bản mục tiêu **`0.11.0`** (theo quyết định `VCHHH-D01`, nâng từ `v0.10.0`). [CI và Windows của PR #57](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/57/checks).
- RC1 ghim SHA-256 `6d93ce29e4be6c5af5ca5ca3daee42f744b4da84daa7279d7de3eff1df94edd9`. SHA-256 của 32 byte khóa Ed25519 từ JWK chính thức khớp fingerprint `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a`.
- Tải lại bộ cài production v0.10.0 và kiểm bằng `sha256sum -c SHA256SUMS.txt`. Setup `8c0080bcf2dbe2414491f9fa5f8eb4f28b48e0069c0d205b194f6a11fca17f11`. Portable `06dabb2d40ea71abc59619b1ac9cbc29f2d9f87c5ebee8c7c74654a269e3b593`. [Release v0.10.0](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.10.0).

Product ID `com.hakgroup.vccost`, App ID `vn.hak.vccost` và bốn vai trò ADMIN, NHAP, DUYET, XEM. So sánh nghiệp vụ bằng `npm run validate -- tests/fixtures/sample-v47.xlsx /tmp/hak-v33-v47` đạt mọi chỉ tiêu đối chiếu.

Ma trận LC-01 đến LC-48, TC, VCHHH và RC nằm trong [HAK_ACCEPTANCE_MATRIX.md](HAK_ACCEPTANCE_MATRIX.md). Nhật ký kỹ thuật ở [HAK_PROGRESS.md](HAK_PROGRESS.md). Hồ sơ điều phối blocker B01/B02/B06: [PRODUCTION_LICENSE_REQUEST_GUIDE.md](PRODUCTION_LICENSE_REQUEST_GUIDE.md), [WINDOWS_MANUAL_ACCEPTANCE_CHECKLIST.md](WINDOWS_MANUAL_ACCEPTANCE_CHECKLIST.md), [KCS_REVIEW_PACKET.md](KCS_REVIEW_PACKET.md). Chỉ chấp nhận bằng chứng đóng gói trên đúng SHA được ghi trong workflow.

## Gate nghiệm thu

| Gate | Phạm vi | Trạng thái | Bằng chứng |
|---|---|---|---|
| G0 | Nguồn chuẩn, baseline, kiểm kê, quyền và ma trận 215 ID | **PASS** | Đã tách đủ 215 ID riêng biệt (`72 TC + 48 LC + 35 VCHHH + 60 RC`), kiểm toán cơ học `scripts/audit-matrix.js` (`0` flagged, `0` missing ref). |
| G1 | Kiểm thử bảo mật, fault injection, đa tiến trình, clock, Standard User | **PARTIAL** | `SOURCE` Linux `352 pass + 1 skip DPAPI` (`windows.yml` chạy DPAPI); hạ một số dòng thiếu behavior test (`TC-24/31/40/44..47/50/53/55/61/63/67`) và CredUI desktop tương tác chưa chạy. |
| G2 | Ứng dụng, RC1 tương thích và nghiệp vụ V.47 | **PASS** | V.47 khớp 100% (`2.035` phiếu, `38.563.700 kg`, `5.512.904.418,24 đ`), 4 bảng kê, 4 vai trò, `test:ui` 6/6, `test:rc1`, `test:capphep`. |
| G3 | Setup/Portable phát hành, QA/Production separation, nâng cấp & rollback `v0.10.0` | **PARTIAL** | `PRODUCTION` EXE `f59fdae0…`/`5a0fa147…` (`47611901956`, `47622291886`): `ASAR_QA_COUNT=0`, 5 cờ `--qa-*` exit 2, `P2.LIFECYCLE`, `P4.SU` đạt; còn **B01 license thật** mới chạy trên `3e92b2ae…`/`73fcc86c…`, chưa tái lập trên `f59fdae0…`. |
| G4 | Full CI đúng SHA, ma trận 215 ID và KCS độc lập | **PARTIAL** | Hậu kiểm `132 PASS, 56 PARTIAL, 20 NOT_RUN, 1 BLOCKED, 6 N/A`; chờ KCS nhân sự độc lập ký, quyết định B01 trên `f59fdae0…` và RC1 (`6d93ce29`) vs RC2 (`838b46fe`). |
| G5 | Gộp `main`, tag `v0.11.0`, ký và phát hành | **PASS** | Đã merge PR #57 vào `main` (`f885feed5f595ae700930a76fdddb1c687f73602`), tag `v0.11.0` và phát hành Release (`2026-12-06T05:38:12Z`, run `47614007451`). Đang hậu kiểm trên `audit/vchhh-0.11.0`. |

## Kết quả còn phụ thuộc

| Tiêu chí | Trạng thái và bằng chứng | Điều kiện cần |
|---|---|---|
| HAKR1, LC-18..24, LC-43..45 | Issuer/verifier QA dùng chữ ký Ed25519 riêng, kiểm hai scope và commit/consume thực tế. Fixture vector công khai có trong repo. | Liên thông với License Center chính thức, wire/trust policy và cutover O04. |
| Install Admin, LC-19/44 | SID riêng, đăng ký chủ sở hữu, CredUI, cấp quyền giới hạn cho mỗi thao tác, nhật ký và phục hồi bằng tệp riêng. | Nghiệm thu tương tác với tài khoản Windows thật trên máy được phép và phương thức đăng nhập thực dùng, đặc biệt môi trường chỉ dùng Hello hoặc smart card. |
| TC-08/14/58, LC-16/46, VCHHH-35 | Trên EXE phát hành (`f59fdae0…`/`5a0fa147…`): `P2.LIFECYCLE` (`0.10.0`→`0.11.0`→Repair→Uninstall→Reinstall→Rollback) bảo toàn DB/DPAPI SHA-256. Riêng **B01 có giấy phép production thật (MST `0401447476`)** mới chạy trên bộ cài `3e92b2ae…`/`73fcc86c…` (cùng mã ứng dụng), CHƯA tái lập trên `f59fdae0…`/`5a0fa147…`. | Chủ sở hữu quyết định có chạy lại B01 trên đúng EXE phát hành `f59fdae0…`/`5a0fa147…` hay chấp nhận chứng minh payload tương đương. |
| Backup/restore (LC-P11) | Đã tích hợp Manifest V2, SHA-256, kiểm Product/MST/ID, staging/journal và kiểm gián đoạn giữa tiến trình thật. | Nghiệm thu trên hệ thống tệp/máy đích và các tình huống lỗi ổ đĩa. |
| LC-P05 | Đồng hồ giả lập kiểm đủ mốc 30/15/7/3/1 theo ngày Việt Nam, theo MST đầy đủ, không lặp trong ngày và dừng khi hết hạn. | Kiểm tay banner khi app chạy qua thời điểm hết hạn. |
| G4/G5 | Phiên bản mục tiêu `0.11.0` đã được duyệt (`VCHHH-D01`); đã có KCS subagent độc lập (`SELF_REVIEW` phần người kiểm). | KCS nhân sự chỉ định đối chiếu artifact CI cuối trên đúng HEAD SHA và chủ sở hữu phê duyệt merge/tag/release. |
