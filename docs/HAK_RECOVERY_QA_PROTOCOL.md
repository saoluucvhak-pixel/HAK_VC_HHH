# HAKR1/HAKRA1 — Đề xuất hợp đồng chung cho QA

Tệp này ghi đề xuất liên thông dùng cho issuer và verifier thử nghiệm. O04 và đặc tả do License Center quản lý sẽ quyết định wire, khóa tin cậy và cutover production. Giữ HAK V4 đang phát hành. Bộ chuyển đổi trong `tools/recovery/protocol.js` nằm ngoài cấu hình đóng gói Electron.

- Request `HAKR1.<payload>`. Response `HAKRA1.<payload>.<signature>`. Phần dữ liệu và chữ ký dùng base64url không padding. Toàn mã tối đa 8192 ký tự.
- Dữ liệu UTF-8 JSON theo thứ tự tên trường ASCII tăng dần, không khoảng trắng thừa. Verifier đối chiếu lại byte canonical để từ chối trường lặp và encoding khác. Schema chỉ nhận các trường đã xác định.
- Chữ ký Ed25519 trên chuỗi byte `HAK-RECOVERY-QA-V1` + NUL + payload canonical. Verifier nhận khóa công khai từ cấu hình tin cậy của QA.
- Request ràng buộc purpose `RESET_ADMIN_PASSWORD`, scope, product, installation ID, machine ID, account ID, request ID ngẫu nhiên và MST đầy đủ, company ID, database ID cho `COMPANY_ADMIN`. `INSTALL_ADMIN` để các trường công ty là null. Mốc UTC tính bằng mili giây.
- Response ràng buộc toàn bộ request, SHA-256 của wire request, response ID ngẫu nhiên và thời hạn. Pending 24 giờ, response 15 phút, grant tối đa 5 phút, clock skew 60 giây. Issuer kiểm quyền qua adapter được tin cậy, tự kiểm chữ ký, ghi sổ trước khi trả mã.
- Company Admin thay mật khẩu và consume grant trong cùng giao dịch SQLite. Hủy phiên khi hash đổi. Install Admin production phục hồi bằng mã ngẫu nhiên riêng của bản cài và xác thực lại qua Windows. HAKR1 không đặt lại mật khẩu Windows.

`tests/release-gates.test.js` và `tests/recovery-credential.test.js` chạy vòng issuer/verifier bằng khóa sinh trong test, ca sai khóa, sai bản cài, hết hạn, sai scope, replay, rollback lỗi ghi và đăng nhập lại. Bộ vector công khai nằm trong `tests/fixtures/hak-recovery-qa-vectors.json`. Các triển khai khác cần kiểm với bộ vector chung trước khi đổi wire hoặc trust policy production.
