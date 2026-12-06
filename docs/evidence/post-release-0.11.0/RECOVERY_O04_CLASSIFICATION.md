# BẢNG PHÂN LOẠI NHÓM RECOVERY O04 (`VCHHH-D04` PRODUCTION OFF)

**Chính sách áp dụng (`VCHHH-D04`):** Giữ `HAKR1`/`HAKRA1` **production OFF** (`policy.qa=false`, `hakr1=false`). Không bật Recovery production trong đợt `v0.11.0`.

## 1. Bảng phân loại tổng hợp theo phạm vi (không đánh đồng production OFF với lỗi sản phẩm)

| Nhóm ID | Hành vi `SOURCE` đã đạt | Hành vi `QA` test-key đã đạt | Phạm vi `PRODUCTION` (`VCHHH-D04`) | Khoảng trống kỹ thuật thực sự |
|---|---|---|---|---|
| **LC-18..24, LC-44, LC-45** (`9` mục `PARTIAL`) | `RecoveryFlow` legacy (`HAKA4` + `.haksetup`), `AuthService`, `electron/recovery-ipc.js` | `tests/release-gates.test.js` (Ed25519 hai scope `COMPANY_ADMIN`/`INSTALL_ADMIN`, commit/consume, replay block) | **OFF** theo `VCHHH-D04` | Không có khoảng trống mã ứng dụng `VC_HHH`; chờ quyết định O04 cutover |
| **LC-43** (`1` mục `BLOCKED`) | `RecoveryFlow` tách riêng purpose; legacy dùng `HAKA4/.haksetup` | `tests/release-gates.test.js` từ chối dùng mã kích hoạt thường để reset | **OFF** theo `VCHHH-D04` (RC1 không phát `HAKR1`) | Phụ thuộc quyết định O04 cutover |
| **RC-01..19, RC-21..25, RC-30, RC-47, RC-56** (`27` mục `PARTIAL`) | `src/licensing/recovery.js`, `src/licensing/recovery-credential.js`, `electron/recovery-ipc.js` | `tests/release-gates.test.js`, `tests/recovery-ipc.test.js`, `tests/recovery-credential.test.js`, `tests/recovery-ui.mjs` | **OFF** theo `VCHHH-D04` | Không có khoảng trống mã ứng dụng `VC_HHH`; chờ quyết định O04 cutover |
| **RC-51..54** (`4` mục `BLOCKED` ở RC1) | Không thuộc mã ứng dụng `VC_HHH` | `RC2_RECOVERY_QA.html` có UI QA ở `HAK_APP_FSC` | `RC1` (`6d93ce29`) giữ tab Recovery ở trạng thái `BLOCKED` | Phụ thuộc nâng cấp License Center dùng chung + O04 cutover |
| **RC-20, RC-26..29, RC-31..46, RC-48..50, RC-55, RC-57..59** (`28` mục `PASS`) | Đã kiểm đầy đủ qua `tests/recovery*.test.js`, `tests/v33-*.test.js` | `tests/rc1-compatibility.test.mjs`, `tests/capphep-html.mjs` | `RC-58` (`ASAR_QA_COUNT=0`, `--qa-check=2`), `RC-59` (`B01` trên `f59fdae0…`) **PASS** | Đã hoàn tất |
| **RC-60** (`1` mục `PARTIAL`) | Đã chạy toàn bộ test suite trên Linux & Windows | `npm run test:rc1`, `test:capphep` | Đã chạy `scripts/audit-released-exe.ps1` & `B01` trên `f59fdae0…` | Chờ ký xác nhận KCS nhân sự có thẩm quyền |

## 2. Kết luận ngoại lệ O04
- Toàn bộ **37 mục** phụ thuộc O04 (`LC-18..24`, `LC-43..45`, `RC-01..19`, `RC-21..25`, `RC-30`, `RC-47`, `RC-56`) thuộc đúng phạm vi ngoại lệ `VCHHH-D04` đã được Chủ sở hữu phê duyệt; **không phát sinh ngoại lệ O04 mới**.
