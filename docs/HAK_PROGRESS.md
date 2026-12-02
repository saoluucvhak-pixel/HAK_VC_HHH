# HAK PROGRESS — HAK_VC_HHH

## Nguồn và phiên bản

- Baseline `main` `adfe936741d74f0def1fdcfb2f0f618e2c53005c`. Bộ tiêu chuẩn tại `dfe0458dd7e3ac5540c29a03162bc7689af9b2da`.
- Nhánh `codex/v33-licensing-acceptance`, mốc thay đổi mã nguồn `359bbe4f6bbde220b6bfbca71a8f628f495907a1`, phiên bản `0.10.0`. [CI và Windows của PR #57](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/pull/57/checks).
- RC1 ghim SHA-256 `6d93ce29e4be6c5af5ca5ca3daee42f744b4da84daa7279d7de3eff1df94edd9`. SHA-256 của 32 byte khóa Ed25519 từ JWK chính thức khớp fingerprint `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a`.
- Tải lại bộ cài production v0.10.0 và kiểm bằng `sha256sum -c SHA256SUMS.txt`. Setup `8c0080bcf2dbe2414491f9fa5f8eb4f28b48e0069c0d205b194f6a11fca17f11`. Portable `06dabb2d40ea71abc59619b1ac9cbc29f2d9f87c5ebee8c7c74654a269e3b593`. [Release v0.10.0](https://github.com/saoluucvhak-pixel/HAK_VC_HHH/releases/tag/v0.10.0).

## Thay đổi kiểm chứng được

- Main kiểm đúng cửa sổ và frame, kiểm lại phiên/ngữ cảnh sau hộp thoại mở tệp. Hủy hoặc tạo yêu cầu mới vô hiệu kết quả hộp thoại cũ. File phục hồi được đọc với giới hạn kích thước.
- Journal gia hạn đánh dấu nội dung license trước/sau trong cùng phạm vi tệp, khôi phục theo trạng thái đã ghi thực tế. Bộ test dừng tiến trình ở hai ranh giới commit, mở lại bằng tiến trình mới và kiểm từ chối phát lại.
- Khi tác vụ chưa trả về đúng hạn, thao tác chuyển thư mục dừng và phiên đang dùng nhận tác vụ trở lại. Phiên xác thực mất hiệu lực nếu thông tin đăng nhập đã thay đổi.
- Module Recovery QA nội bộ ghi và tiêu thụ grant cùng thay mật khẩu trong giao dịch SQLite. Production vẫn chạy luồng đã được phê duyệt trước đó.
- Restore nghiệp vụ ở hồ sơ có MST giữ cấu hình phân quyền, tài khoản, lockout, định danh và journal Recovery từ hồ sơ đang mở. Dữ liệu được chuẩn bị và kiểm toàn vẹn trước khi thay thế.
- CI Windows có bước chạy trực tiếp Setup đã cài và Portable cuối cùng trong hồ sơ cô lập, kiểm yêu cầu license, chặn `--qa-check` và không ghi database từ đường thử.

## Gate nghiệm thu

| Gate | Phạm vi | Trạng thái | Bằng chứng |
|---|---|---|---|
| G0 | Nguồn chuẩn, baseline, kiểm kê, quyền và ma trận | **PARTIAL** | Đã ghim chuẩn, RC1 và SHA nguồn, có 48 dòng LC riêng. Ma trận TC/VCHHH/RC vẫn còn các điểm cần đối chiếu bằng chứng. |
| G1 | Kiểm thử bảo mật và tính nhất quán | **PARTIAL** | Đã có fault injection journal và Recovery QA. Chưa nghiệm thu Install Admin và đầy đủ các pha registry/clock. |
| G2 | Ứng dụng, RC1 và nghiệp vụ | **PARTIAL** | Kết quả fixture V.47 đạt. Thiếu E2E Recovery chính thức và luồng production được cấp giấy phép thật. |
| G3 | Setup/Portable và nâng cấp từ v0.10.0 | **PARTIAL** | Đã kiểm SHA-256 bản gốc. Cần đối chiếu kiểm thử Windows, nâng cấp có giấy phép thật và bằng chứng KCS. |
| G4 | CI đúng SHA và tất cả tiêu chí bắt buộc | **BLOCKED** | CI riêng không giải quyết được các điều kiện Recovery, nâng cấp production và KCS còn mở. |
| G5 | Gộp, tag, ký và phát hành | **BLOCKED** | Chờ đủ bằng chứng và quyền riêng cho từng thao tác production. |

## Phụ thuộc còn mở

| Tiêu chí | Trạng thái và bằng chứng | Điều kiện cần |
|---|---|---|
| HAKR1, LC-18..24, LC-43..45 | Module Recovery QA kiểm phạm vi admin công ty, thời hạn, thay yêu cầu, rollback và tiêu thụ một lần trong giao dịch SQLite. Test truyền kết quả xác minh giả lập qua adapter, không chứng minh tương thích chữ ký/issuer. UI hiện hành vẫn là luồng legacy. | Hợp đồng wire và trust policy chính thức, issuer/fixture tương thích cùng kế hoạch chuyển đổi O04; chạy trên Windows và kiểm ranh giới backup. |
| Install Admin, LC-19/44 | Chưa có tài khoản bản cài độc lập. Recovery QA chỉ chấp nhận phạm vi admin công ty. | Đề xuất danh tính riêng cấp bản cài, bootstrap có xác nhận chủ sở hữu, xác thực Windows cho thao tác nhạy cảm. Chủ chính sách cần xác nhận cách khởi tạo cho bản cài một người dùng hiện hữu và luồng phục hồi riêng. |
| TC-08/14/58, LC-16/46, VCHHH-35 | Hash hai artifact gốc đạt. Fault injection xác nhận trạng thái giấy phép cũ/mới khi tiến trình dừng trước/sau lần ghi. Chưa chứng minh mọi pha ghi clock, registry hoặc nâng cấp ứng dụng với license production. | Cấp license thật cho request đúng máy bởi người có thẩm quyền, chạy hai đường nâng cấp và giữ bằng chứng trước/sau cho từng hồ sơ. |
| Backup/restore (LC-P11) | Kiểm thử hồ sơ cùng MST với databaseId khác giữ tài khoản, lockout, databaseId và Recovery của đích. | Còn thiếu manifest v2 có nguồn gốc/hash và fault injection đầy đủ lúc thay DB/thư mục imports. |
| LC-P05 | Các mốc cảnh báo trước hạn đang dùng ngưỡng cũ 14 ngày trên UI. | Còn thiếu các mốc 30/15/7/3/1 và giới hạn gửi một lần mỗi ngày cho từng hồ sơ. |
| G4/G5 | Chưa có kết quả KCS độc lập. Phiên bản ứng viên vẫn 0.10.0. | KCS kiểm đúng hash/SHA, quyết định phiên bản dự kiến 0.11.0 và quyền gộp, ký, tạo tag, phát hành khi đủ điều kiện. |
