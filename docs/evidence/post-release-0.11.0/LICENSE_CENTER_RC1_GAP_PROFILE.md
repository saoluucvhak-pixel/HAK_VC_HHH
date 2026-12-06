# HỒ SƠ KHOẢNG TRỐNG LICENSE CENTER RC1 (NHÓM DÙNG CHUNG)

**Bản RC1 đã ghim trong `HAK_VC_HHH`:** `HAK_LICENSE_CENTER_V2.0_RC1.html` (SHA-256: `6d93ce29e4be6c5af5ca5ca3daee42f744b4da84daa7279d7de3eff1df94edd9`)  
**Script kiểm định trực tiếp trên RC1:** `scripts/audit-rc1-pinned.mjs` (`docs/evidence/post-release-0.11.0/rc1-audit-results.json`)  
**Phạm vi:** Nhóm chức năng của **License Center dùng chung** (không thuộc mã nguồn ứng dụng `VC_HHH`, không phát triển lại trong `VC_HHH`, không tự nâng `RC1` lên `RC2`).

---

## 1. Kết quả kiểm thử thực tế trên `RC1` (`6d93ce29…`) vs Khoảng trống cần bổ sung ở License Center dùng chung

| ID | Tiêu chí | Kết quả trên `RC1` (`6d93ce29…`) | Bằng chứng `RC2` bổ trợ (`HAK_APP_FSC` `838b46fe…`) | Chức năng thực sự cần bổ sung ở License Center dùng chung |
|---|---|---|---|---|
| **LC-06** | Migration v1 trùng MST khác tên | **PARTIAL** | Chưa có wizard gộp trùng MST v1 | Bổ sung luồng migration/xử lý bản ghi trùng MST khác tên khi import danh mục cũ |
| **LC-07** | Cách ly MST sai hoặc xung đột | **PARTIAL** | RC1 kiểm định dạng MST trên form/import | Bổ sung hàng đợi cách ly riêng cho bản ghi MST xung đột khi import hàng loạt |
| **LC-25** | Tự khóa, khóa tay, reload cần xác thực lại | **PARTIAL** | RC1 xóa mật khẩu sau mỗi lần ký & reload; thiếu nút khóa tay và timer tự khóa | Bổ sung nút *Khóa Vault ngay* và bộ đếm tự khóa theo thời gian không hoạt động |
| **LC-26** | Re-auth cho reset/export/đổi MK/batch | **PARTIAL** | RC1 yêu cầu nhập lại MK khi xuất `.hakkey`; thiếu batch/rotation | Bổ sung luồng cấp phép hàng loạt (batch) & đổi MK kho kèm re-auth |
| **LC-27** | Đổi mật khẩu Vault giữ fingerprint | **BLOCKED** | Chưa có nút đổi mật khẩu kho trong RC1 | Triển khai chức năng đổi mật khẩu kho mã hóa `.hakkey` giữ nguyên khóa Ed25519 |
| **LC-33** | Bảo mật log/export, không lộ token | **PARTIAL** | RC1 CSV đã escape công thức & bỏ note; `RC2` bổ sung chặn/ẩn `HAKA4.` trong ghi chú | Đưa bộ lọc chặn/ẩn `HAKA4.`/`HAKR1.` trong ghi chú từ `RC2` về bản phát hành License Center chính thức |
| **RC-51..54** | Issuer Recovery (`HAKR1` vault/ledger) | **BLOCKED** | `RC2_RECOVERY_QA.html` đã có UI QA (`#rqSign`) chạy khóa thử | Chỉ mở sau khi Chủ sở hữu phê duyệt chuyển đổi chính thức lên License Center hỗ trợ `HAKR1` (O04 cutover) |

## 2. Các tiêu chí License Center RC1 đã đạt **PASS** trên `6d93ce29…`
- **LC-08**, **LC-09**, **LC-28**, **LC-29**, **LC-30**, **LC-31**, **LC-32**, **LC-34**: Đều đã chạy trực tiếp bằng Playwright Chromium trên đúng `RC1` (`6d93ce29…`) và đạt **PASS** (`scripts/audit-rc1-pinned.mjs`).
