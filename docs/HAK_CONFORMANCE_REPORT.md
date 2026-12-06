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
| G1 | Kiểm thử bảo mật, fault injection, đa tiến trình, clock, Standard User | **PARTIAL** | `SOURCE` toàn bộ test hành vi (`tests/v33-*.test.js`, `windows.yml` DPAPI) & `W08` ACL/LogonUser đạt; còn CredUI desktop tương tác (`W08`) bàn giao KCS desktop. |
| G2 | Ứng dụng, RC1 tương thích và nghiệp vụ V.47 | **PASS** | V.47 khớp 100% (`2.035` phiếu, `38.563.700 kg`, `5.512.904.418,24 đ`), 4 bảng kê, 4 vai trò, `test:ui` 6/6, `test:rc1`, `test:capphep`, `scripts/audit-rc1-pinned.mjs` (`RC1 6d93ce29`). |
| G3 | Setup/Portable phát hành, QA/Production separation, nâng cấp & rollback `v0.10.0` | **PARTIAL** | `PRODUCTION` EXE `f59fdae0…`/`5a0fa147…`: `P1/P2/P3`, `ASAR_QA_COUNT=0`, 5 cờ `--qa-*` exit 2, `NSIS_INTERACTIVE_GUI_PASS`, `NSIS_EDGE_CASES_PASS` đạt (`47633943518`/`146033662071`); 2 ca `P4.SU.QA_CHECK`/`P4.SU.GATE` `BLOCKED_ENV` trên runner headless, đã đạt trên Windows cô lập (`su-two-cases-results.json`). `B01` còn `PARTIAL` do thiếu `run/job`, `installId` và `licenseRequired: false` sau mở lại trên hồ sơ đã kích hoạt. |
| G4 | Full CI đúng SHA, ma trận 215 ID và KCS độc lập | **PARTIAL** | Hậu kiểm `151 PASS, 52 PARTIAL, 0 NOT_RUN, 6 BLOCKED, 6 N/A` (`0 flagged`); chờ KCS nhân sự độc lập ký, kiểm CredUI desktop `W08` và đối chiếu `B01` trên hồ sơ đã kích hoạt qua kênh QA riêng. |
| G5 | Gộp `main`, tag `v0.11.0`, ký và phát hành | **PASS** | Đã merge PR #57 vào `main` (`f885feed5f595ae700930a76fdddb1c687f73602`), tag `v0.11.0` và phát hành Release (`2026-12-06T05:38:12Z`, run `47614007451`). Đang hậu kiểm trên `audit/vchhh-0.11.0`. |

## Kết quả còn phụ thuộc

| Tiêu chí | Trạng thái và bằng chứng | Điều kiện cần |
|---|---|---|
| HAKR1, LC-18..24, LC-43..45 | Issuer/verifier QA dùng chữ ký Ed25519 riêng, kiểm hai scope và commit/consume thực tế. Fixture vector công khai có trong repo. | Liên thông với License Center chính thức, wire/trust policy và cutover O04. |
| Install Admin, LC-19/44 | SID riêng, đăng ký chủ sở hữu, CredUI, cấp quyền giới hạn cho mỗi thao tác, nhật ký và phục hồi bằng tệp riêng. | Nghiệm thu tương tác với tài khoản Windows thật trên máy được phép và phương thức đăng nhập thực dùng, đặc biệt môi trường chỉ dùng Hello hoặc smart card. |
| TC-08/30/66, LC-16, VCHHH-35, RC-59 | `P2.LIFECYCLE` (`47633943518`/`146033662071`) giữ SHA-256 DB/license/DPAPI/`installId` & giải mã DPAPI; V.47 (`2.035` phiếu, `38.563.700 kg`, `5.512.904.418,24 đ`, 4 vai trò) đạt tại `CI` (`47636060904`); `b01-release-exe-results.json` ghi nhận MST `0401447476` nhưng chưa gắn `run/job`, `installId` và kiểm chứng `licenseRequired: false` sau mở lại. | **PARTIAL**: Cần đối chiếu nâng cấp `v0.10.0 → v0.11.0` trên hồ sơ đã kích hoạt qua kênh QA riêng (kèm `run/job`, `installId`, `licenseRequired: false` sau mở lại). |
| Backup/restore (LC-P11) | Đã tích hợp Manifest V2, SHA-256, kiểm Product/MST/ID, staging/journal và kiểm gián đoạn giữa tiến trình thật. | Nghiệm thu trên hệ thống tệp/máy đích và các tình huống lỗi ổ đĩa. |
| LC-P05 | Đồng hồ giả lập kiểm đủ mốc 30/15/7/3/1 theo ngày Việt Nam, theo MST đầy đủ, không lặp trong ngày và dừng khi hết hạn. | Kiểm tay banner khi app chạy qua thời điểm hết hạn. |
| G4/G5 | Phiên bản mục tiêu `0.11.0` đã được duyệt (`VCHHH-D01`); đã có KCS subagent độc lập (`SELF_REVIEW` phần người kiểm). | KCS nhân sự chỉ định đối chiếu artifact CI cuối trên đúng HEAD SHA và chủ sở hữu phê duyệt merge/tag/release. |
