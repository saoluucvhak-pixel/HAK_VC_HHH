# Cấp phép offline HAK v4 — VC Cost

| Mục | Giá trị |
|---|---|
| Repo | https://github.com/saoluucvhak-pixel/HAK_VC_HHH |
| Tên hiển thị (`build.productName`) | **VC Cost** |
| Mã app (cố định, không đổi giữa các phiên bản) | **`com.hakgroup.vccost`** |
| Nền tảng | Windows x64, Electron (JavaScript), bộ cài NSIS (electron-builder, `installer/installer.nsh`) + Portable |
| Giao thức | `HAK4.` / `HAKA4.` / `.haksetup` định dạng `haksetup-ed25519-v4` — giống Báo cáo ngày |

## Cài mới / Cập nhật và đối chiếu mã số thuế (MST)
Lần đầu dùng giấy phép trên một bộ dữ liệu, MST của công ty trong giấy phép được ghi vào CSDL (`settings.company_binding`, đi theo bản sao lưu, giao diện không sửa được). Từ đó:

| Tình huống | Quy tắc |
|---|---|
| **Cài mới** | Nhận giấy phép của công ty nào cũng được; app hiển thị đúng công ty theo giấy phép. Máy chưa có dữ liệu: dùng ngay. Nếu thư mục dữ liệu hiện có thuộc **MST khác**, lần mở đầu app hỏi; chọn “Dùng dữ liệu mới” thì thư mục dữ liệu cũ được **đổi tên và giữ nguyên (không xóa)** (`<thư mục>-MST<MST cũ>-<ngày giờ>`), app tạo dữ liệu mới cho công ty theo giấy phép. |
| **Cập nhật thay đổi** (Setup chọn *Cập nhật*, nút *Đề nghị cập nhật từ giấy phép* trong app, hoặc kích hoạt lại khi giấy phép hết hạn) | Giấy phép mới phải **cùng MST** (so 10 số đầu, bỏ mã chi nhánh `-NNN`) với dữ liệu hiện có. Khác MST bị từ chối **trước khi lưu** (giấy phép cũ giữ nguyên), thông báo nêu cả hai MST và hướng dẫn chọn *Cài mới*. |
| **Lần đầu dùng giấy phép trên dữ liệu cũ nhập tay** (trước khi có giấy phép) | Nếu dữ liệu có thông tin công ty nhập tay với MST (10 số đầu) **khác** MST giấy phép, app **cảnh báo lúc khởi động** và nêu cả hai MST: **Thoát** / **Dùng dữ liệu mới** (đổi tên thư mục dữ liệu cũ, giữ nguyên) / **Vẫn dùng giấy phép này** (khi MST nhập tay cũ bị sai: dữ liệu được gắn MST của giấy phép, thông tin pháp lý lấy từ giấy phép). Cùng MST thì mở bình thường và gắn dữ liệu. |
| **Phục hồi mật khẩu quản trị** | File `.haksetup` phải mang công ty với MST hợp lệ và **cùng MST** với dữ liệu; khác MST hoặc thiếu công ty bị từ chối, không cấp quyền đặt lại. Dữ liệu chưa ràng buộc (chưa từng mở bằng bản có cấp phép) thì không có gì để đối chiếu. |

MST là trường **bắt buộc** của giấy phép (10 hoặc 13 số, tự bỏ khoảng trắng/dấu chấm). Hạn chế đã biết: khôi phục bản sao lưu của công ty khác vào app đang mở chưa bị chặn tự động (lần mở kế tiếp mới bị phát hiện).

Khi chuyển giấy phép sang máy mới, máy cũ đang offline có thể tiếp tục dùng giấy phép cũ đến hạn. Việc cấp lại không thu hồi ngay giấy phép trên máy cũ.

## Nhiều công ty trên một máy (sổ công ty)
- Mỗi công ty (10 số đầu của MST) có **một thư mục dữ liệu riêng** và **một bản giấy phép riêng**. Khi kích hoạt xong, đường dẫn dữ liệu được ghi vào `vccost-companies.json` (cạnh `vccost-location.json`: `%APPDATA%\VCCost` hoặc thư mục Portable) và bản giấy phép vào `%LOCALAPPDATA%\HAK\VCCost\licenses\<MST>.haklic` (DPAPI).
- **Mở app**: máy có từ 2 công ty → màn “Chọn công ty” (chọn sẵn công ty mở gần nhất). Chọn công ty khác thì dùng giấy phép đã lưu của công ty đó (kiểm tra lại chữ ký, máy, hạn) — không cần HAK cấp lại; giấy phép hết hạn thì công ty đó không mở được cho tới khi cấp lại (“Thêm công ty / cấp lại giấy phép…”). Thư mục dữ liệu không còn (USB…) thì không tạo dữ liệu trắng.
- **Nhập giấy phép khác công ty của dữ liệu hiện có** (hoặc “Cài mới”): màn **Tạo dữ liệu mới** hiện đúng thông tin công ty trong giấy phép và cho chọn thư mục lưu (chỉ nhận thư mục chưa có dữ liệu VC Cost, ghi được, không lồng/trùng thư mục của công ty khác). Dữ liệu cũ không bị sửa, đổi tên hay xóa; vẫn mở lại được ở màn chọn công ty. Hủy thì giấy phép mới chưa được dùng.
- Mỗi dòng công ty có **Cấp lại giấy phép…** (chỉ nhận giấy phép đúng MST của dòng đó) và **Xóa khỏi danh sách** (bấm hai lần; chỉ bỏ dòng và giấy phép đã lưu, không xóa thư mục dữ liệu; không xóa được công ty đang dùng giấy phép). Màn **Tạo dữ liệu mới** có ô xác nhận đúng tên + MST công ty.
- Không đọc được serial phần cứng ≥ 3 lần liên tiếp: app báo rõ (bộ đếm `hwstate.json` cạnh giấy phép, `src/licensing/hwhealth.js`); đọc lại được thì bộ đếm về 0.
- Giấy phép của một công ty đã có trong sổ (gia hạn, đổi thông tin trong cùng MST) tự vào đúng thư mục của công ty đó. Cập nhật giấy phép khi đang dùng app (“Cấp lại”) vẫn bắt buộc cùng MST với dữ liệu đang mở.
- Dữ liệu từ bản cũ (đã gắn MST nhưng chưa có trong sổ) được tự ghi vào sổ ở lần mở đầu. `VCCOST_DATA_DIR` vẫn cố định thư mục và bỏ qua sổ công ty (dùng cho kiểm thử).
- Cài đặt app: Setup có trang chọn thư mục cài (`allowToChangeInstallationDirectory`); thư mục dữ liệu chọn theo từng công ty như trên.
- File: `src/licensing/registry.js`, `electron/company-window.js`, `electron/company-preload.js`, `renderer/company.{html,js,css}`; test: `tests/company-registry.test.js`, `tests/license-gate-company.test.js`, `tests/company-window-ui.mjs`; CI Windows: nhóm 11 của `scripts/qa-licensing.js` (lệnh `--qa-companies`, `--qa-switch`; `VCCOST_REGISTRY_DIR`/`VCCOST_QA_NEWDIR` chỉ có ở bản kiểm thử).

## Thông tin công ty nằm trong giấy phép
Thông tin công ty (Bên A trên Bảng kê/chứng từ) **do HAK chọn ở HTML quản trị và nằm trong file `.haksetup`**, không nhập tay trong app:
- Tải trọng của giấy phép (mã hóa + ký) là đối tượng phẳng `{ TenCty, DiaChi, MST, SDT }`; trường khác (Google Sheets…) VC Cost bỏ qua. **`TenCty`, `MST`, `DiaChi`, `SDT` đều bắt buộc** (khớp HTML chuẩn): giấy phép thiếu bất kỳ mục nào (ví dụ `{}` cấp bởi HTML cũ chỉ có `Báo cáo ngày`) bị từ chối, thông báo nêu đúng mục thiếu với thông báo "Nhờ HAK chọn công ty rồi cấp lại mã và file".
- App tự điền 4 trường: Tên (`ten`), MST (`ma_so_thue`), Địa chỉ (`dia_chi`), Điện thoại (`dien_thoai`). Trong **Cài đặt → Thông tin công ty** có **2 mục**: **Thông tin pháp lý (từ giấy phép HAK)** hiển thị 4 trường này kèm dấu `*`, **không có ô sửa** (máy chủ cũng bỏ qua mọi lần sửa), có nút **Đề nghị cập nhật từ giấy phép**; **Thông tin khác (sửa tay)**: người ký, chức danh, kế toán, xưng hô, email, nơi ký — nhập và lưu tay như bình thường. Bản chưa có giấy phép (dev/thử) vẫn hiện đủ mọi trường để nhập tay.
- **Đổi công ty = HAK cấp lại mã `HAKA4` + file `.haksetup`** (yêu cầu mới) rồi người dùng bấm **Cài đặt → Thông tin công ty → Đề nghị cập nhật từ giấy phép** (khi bật tài khoản: chỉ quản trị). Giấy phép đang dùng giữ nguyên tới khi nạp xong; thất bại thì giữ cũ.
- **Công ty nào HAK chọn cũng mở được app**: app không có danh sách công ty cho phép, chỉ yêu cầu chữ ký HAK hợp lệ + đúng máy + đúng app + còn hạn + có tên công ty.
- Tên công ty hiện ở thanh bên; còn ≤ 14 ngày thì có cảnh báo "Giấy phép còn N ngày" (thanh bên và thẻ Giấy phép).

## HTML quản trị CHUẨN (`docs/hak-capphep/HAK-CapPhep-MoiApp.html`)
Công cụ cấp phép chuẩn là bản gốc `desktop-app/licensing/HAK-CapPhep-MoiApp.html` trong repo HAK_BAOCAONGAY; **`docs/hak-capphep/HAK-CapPhep-MoiApp.html` là bản sao ghim nguyên văn** (nguồn và SHA-256 trong `docs/hak-capphep/capphep-nguon.json`, `tests/capphep-nguon.test.js` kiểm; không sửa tại đây). Chạy offline trên máy quản trị HAK, cấp thông tin công ty trong `.haksetup` cho các app trong danh mục được cấp phép (có `com.hakgroup.vccost`). Từ 20/12/2026 thay bản cũ SHA-256 `7f4510dc…79c6` (cấp cho mọi mã `com.hakgroup.*`). Bản cũ đó dựng từ bản HAK gửi (`HAK-CapPhep-MoiApp.html`, SHA-256 `c6137861d324f33d7cc4b610c54c9a33425e1809606ad4d01a90dd3649f94713`) với các thay đổi: (1) **Nhà máy tùy chọn cho mọi app**; (2) **Số điện thoại** phải có ít nhất 8 chữ số; (3) hướng dẫn trong trang nêu rõ mục bắt buộc và “đổi công ty = tạo lại mã và file”; (4) thông báo sau khi cấp nêu **công ty, MST, ngày hết hạn** để người cấp đối chiếu.

Quy tắc của bản chuẩn khi cấp:
- **Bắt buộc với mọi app:** Tên công ty, Địa chỉ công ty, Mã số thuế, Số điện thoại (thiếu hoặc chỉ khoảng trắng đều bị chặn). MST phải 10 số, 10 số-3 số hoặc 13 số liền và được chuẩn hóa về dạng `0401447476-001`; app đối chiếu MST theo 10 số đầu. **Nhà máy tùy chọn.**
- **Báo cáo ngày** (`com.hakgroup.baocaongay`): thêm Địa chỉ thu mua, Mã HS (10 số), link Google Sheets Phiếu cân + Đề nghị thanh toán. **Quản lý xuất hàng** (`com.hakgroup.xuathang`): thêm Mã HS.
- Giới hạn độ dài (tên 200, địa chỉ 300, MST/SĐT 40) bằng giới hạn của app. Ô nhập tự cắt ở giới hạn này, nên tên dài hơn 200 ký tự bị cắt khi dán.
- Khi cấp cho VC Cost: đối chiếu dòng “Ứng dụng com.hakgroup.vccost · Máy …” và dòng “Đã cấp cho <công ty> (MST …), hết hạn …” trước khi gửi.

Kiểm thử: `npm run test:capphep` (cần Chromium) chạy file này trong Chromium thật với **khóa thử** (không dùng khóa thật) và đưa file cấp ra vào bộ xác minh của app: VC Cost đọc đủ 4 trường; thiếu Tên/Địa chỉ/MST/SĐT, MST sai, SĐT sai đều bị chặn; MST 13 số liền chuẩn hóa đúng; Báo cáo ngày và Quản lý xuất hàng vẫn bắt Mã HS/Google Sheets như cũ và cấp được khi để trống Nhà máy.

Đối chiếu mã nguồn các app khác (chỉ đọc, chưa chạy): **VC Cost** không dùng Nhà máy; **Quản lý xuất hàng** (repo `HAK_XUATHANG_APP`) chỉ dùng giấy phép để phục hồi mật khẩu và **không giải mã tải trọng công ty** nên không đọc Nhà máy; **Báo cáo ngày** (repo `HAK_BAOCAONGAY`) đọc `NhaMay` nhưng **không bắt buộc** (`Program.cs` và `main.js` chỉ bắt Tên công ty và 2 link Phiếu cân/Đề nghị thanh toán). Với Báo cáo ngày, để trống Nhà máy thì cột “Nhà máy” trong bảng kê BKLS chi tiết để trống, app vẫn chạy; HAK có thể điền Nhà máy khi cấp nếu muốn cột đó có giá trị.

## Khóa công khai
Ed25519 dùng chung, lấy từ `HAK_AI_AGENT_CONTROL_CENTER/config/licensing/HAK-PublicKey.jwk`, nhúng trong `src/licensing/policy.js`
(`x = aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E`). Mỗi lần nạp, app tính SHA-256 của 32 byte khóa và so với
`d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a`; lệch là không chạy. Khóa riêng và file `.hakkey`/mật khẩu chỉ nằm trên máy quản trị HAK, không có trong repo.

## Luồng người dùng
1. **Setup** (NSIS do electron-builder dựng, tùy biến ở `installer/installer.nsh`): trang đầu hỏi **Cài mới** hay **Cập nhật thay đổi (giữ dữ liệu)** (mặc định *Cập nhật* nếu đã có bản cài). Chép file xong, Setup chạy `VC Cost.exe --enroll-install --mode=new|update`: màn kích hoạt hiện tên app, mã yêu cầu `HAK4.…` kèm nút **Sao chép mã**; người cài gửi HAK, **giữ cửa sổ mở**, dán mã `HAKA4.…`, bấm **Kiểm tra mã**, rồi **Nạp file HAK…**. Mỗi lần cài luôn tạo yêu cầu mới. Chưa kích hoạt xong thì Setup vẫn hoàn tất nhưng app khóa tới khi kích hoạt ở lần mở đầu.
   Cài im lặng (`/S`, dùng cho nghiệm thu CI) bỏ qua bước này. (`installer/make-setup.py` là đường dựng thủ công cũ, cũng gọi `--enroll-install --mode=update`.)
2. **App chính / Portable / mở trực tiếp `.exe`**: trước khi mở CSDL và cửa sổ làm việc, `electron/main.js` gọi cổng cấp phép (`electron/license-gate.js`). Chưa có hoặc giấy phép không hợp lệ → màn kích hoạt như trên; đóng màn kích hoạt là thoát.
3. Mỗi yêu cầu mới tạo nonce 16 byte (`crypto.randomBytes`) và cặp X25519 mới; khóa riêng chỉ nằm trong bộ nhớ tiến trình cho tới khi nạp xong (sau đó lưu cùng giấy phép trong vùng bảo vệ). Mã yêu cầu của phiên chỉ dùng một lần: phản hồi của yêu cầu cũ bị từ chối.

## Cơ chế (khớp mã tham chiếu `LicenseProtocol.cs`, installer-v2.6.0-16.1)
- Mã yêu cầu: `HAK4.` + Base64URL(không đệm) của JSON UTF-8 `{product, machine, nonce, key}` (`machine`, `nonce` 16 byte; `key` 32 byte X25519). Cả chuỗi `HAK4.…` là đầu vào ký/đối chiếu.
- Mã trả lời `HAKA4.` + Base64URL(chữ ký Ed25519 64 byte trên UTF-8 `"hak-unlock-v4\n" + mã HAK4.`).
- File `.haksetup`: `{format:"haksetup-ed25519-v4", body, signature}`; chữ ký trên UTF-8 `"hak-setup-v4\n" + body` (body Base64URL gốc). Giới hạn 32 KB.
- Kiểm tra: chữ ký → `request` trùng đúng mã yêu cầu đang chờ → mã app → mã máy → `issuedAt ≤ now < expiresAt` → X25519 + HKDF-SHA256 (salt = mã `HAK4.` đầy đủ, info `hak-company-v4`) + AES-256-GCM (AAD = mã `HAK4.` đầy đủ). Tải trọng phải là đối tượng JSON (`{}`).
- Mã máy: `SHA-256("hak-device-v1\n" + MachineGuid + "\n" + serial)[0..16]` (serial: bo mạch → UUID hệ thống → ổ đĩa 0; bỏ giá trị giả của nhà sản xuất) — cùng công thức với Báo cáo ngày.
- Lưu: `%LOCALAPPDATA%\HAK\VCCost\license.haklic`, mã hóa bằng DPAPI phạm vi người dùng Windows (`src/licensing/dpapi.js`, entropy = mã app; không dùng `safeStorage` vì khóa của nó không bền khi tiến trình thoát bằng `app.exit`). **Mỗi lần chạy** kiểm tra lại chữ ký, mã yêu cầu đã lưu, mã app, mã máy hiện tại và hạn dùng; trong lúc chạy, kênh IPC của app dừng nếu giấy phép hết hạn. Chống lùi đồng hồ: mỗi lần chạy (và ít nhất mỗi giờ) ghi mốc `lastSeen`; đồng hồ chậm hơn mốc > 36 giờ → khóa với mã `CLOCK`. Dung sai serial: lưu kèm `ids` lúc kích hoạt; nếu lần sau không đọc được serial nhưng MachineGuid khớp thì thử lại bằng serial đã lưu (vẫn kiểm chữ ký/mã máy). Gỡ cài đặt không xóa giấy phép (cài lại vẫn phải xin phê duyệt mới).

## Các file
| Việc | File |
|---|---|
| Giao thức (HAK4/HAKA4/haksetup, X25519, HKDF, AES-GCM, Ed25519) | `src/licensing/protocol.js` |
| Khóa công khai + đối chiếu SHA-256; khóa thử chỉ khi có `policy.qa.json` | `src/licensing/policy.js` |
| Mã máy | `src/licensing/machine.js` |
| Lưu bảo vệ DPAPI (Windows) | `src/licensing/dpapi.js` |
| Lưu bảo vệ + kiểm tra mỗi lần chạy | `src/licensing/guard.js`, `src/licensing/index.js` |
| Cổng khởi động, cửa sổ kích hoạt, chế độ Setup, lệnh kiểm thử | `electron/license-gate.js`, `electron/license-preload.js`, `electron/main.js` |
| Màn kích hoạt | `renderer/activation.html`, `.css`, `.js` |
| Bộ cài NSIS (electron-builder): trang Cài mới/Cập nhật + gọi kích hoạt | `installer/installer.nsh`, `package.json` (`build.nsis.include`); đường thủ công: `installer/make-setup.py` |
| Test tự động (khóa thử) | `tests/licensing.test.js`, `tests/license-gate.test.js`, `tests/activation-ui.mjs`, `tests/helpers/test-issuer.js` |
| Công cụ/nghiệm thu trên bản đóng gói (khóa thử) | `tools/qa-license.js`, `scripts/qa-licensing.js`, `scripts/qa-enroll.js`, `.github/workflows/windows.yml` |

## Quên mật khẩu quản trị — phục hồi bằng giấy phép
Khi phân quyền bật và quên mật khẩu quản trị, màn đăng nhập có nút **Quên mật khẩu quản trị**:
1. App tạo yêu cầu `HAK4.…` mới (nonce + X25519 mới) và hiện mã để gửi HAK. **Giữ cửa sổ mở**; đóng cửa sổ là yêu cầu mất hiệu lực.
2. HAK cấp `HAKA4…` và `.haksetup` trên HTML quản trị như kích hoạt (không cần sửa HTML; vẫn là mã app `com.hakgroup.vccost`). Người dùng dán mã, bấm *Kiểm tra mã*, rồi *Nạp file HAK…*.
3. App kiểm bằng đúng bộ xác minh của kích hoạt (chữ ký HAK trên cả hai phần, yêu cầu đang chờ, mã app, mã máy, hạn, giải mã). Hợp lệ thì cho chọn tài khoản quản trị và đặt mật khẩu mới (≥ 8 ký tự, nhập hai lần). Mật khẩu của tài khoản khác, dữ liệu nghiệp vụ và giấy phép đang dùng **không đổi**; bộ đếm khóa do nhập sai của tài khoản đó được xóa; phiên đăng nhập bị hủy; nhật ký ghi `AUTH_RESET_BY_LICENSE` (tên tài khoản, hạn của phản hồi, 8 ký tự đầu của băm mã yêu cầu — không có mật khẩu hay mã yêu cầu đầy đủ).

An toàn: quyền đặt lại chỉ nằm trong bộ nhớ tiến trình chính, **dùng một lần**, hết hạn sau 10 phút, mất khi bắt đầu phiên mới, tối đa 5 lần nhập mật khẩu sai trước khi hủy. Các kênh `recover.*` là kênh IPC riêng chỉ nhận từ cửa sổ chính, **không** đi qua kênh `api`/`dispatch`; `AuthService.resetAdminByRecovery` đòi bằng chứng (`Symbol`) chỉ `RecoveryFlow` có. Chỉ hoạt động khi phân quyền đang bật. Biến `VCCOST_RESET_AUTH=1` chỉ phục vụ bản QA. Electron production từ chối đường reset này.
Lưu ý cho HAK: yêu cầu phục hồi giống yêu cầu kích hoạt trong HTML quản trị, nên cần xác minh người xin qua kênh khác trước khi cấp.

Luồng trên là phục hồi legacy của admin công ty và cần giấy phép đang hợp lệ. HAKR1 đang chờ hợp đồng wire, khóa tin cậy và điều kiện chuyển đổi O04. Credential Recovery trong bộ kiểm thử là phần nội bộ và hiện không có thao tác dành cho người dùng. Install Admin độc lập chưa có luồng phục hồi production.

File: `src/licensing/recovery.js`, `src/services/AuthService.js` (`resetAdminByRecovery`), `electron/recovery-ipc.js`, `electron/preload.js`, `renderer/views/recovery.js`, nút ở `renderer/app.js`; test: `tests/recovery.test.js`, `tests/recovery-ipc.test.js`, `tests/recovery-ui.mjs`.

## Chạy kiểm thử
```bash
npm ci --ignore-scripts
npm test                      # gồm licensing.test.js và license-gate.test.js
node tests/activation-ui.mjs  # màn kích hoạt (cần Chromium; CHROMIUM_PATH nếu khác mặc định)
```
Trên Windows CI (`.github/workflows/windows.yml`): dựng **bản kiểm thử** (khóa thử, `src/licensing/policy.qa.json` do `tools/qa-license.js init` tạo, không commit), chạy `scripts/qa-licensing.js` trên `VC Cost.exe` thật (khóa khi chưa kích hoạt; kích hoạt rồi mở lại ở tiến trình mới; máy khác; mã app khác; yêu cầu cũ; hết hạn; sửa file/mã/giấy phép đã lưu; nhóm 8–10: cấp lại cùng/khác MST, phục hồi mật khẩu cùng/khác MST qua lệnh `--qa-auth-enable/--qa-login/--qa-recover-start/--qa-recover-apply`, cài mới khác MST), nghiệm thu bộ cài bằng bản kiểm thử, rồi **dựng lại bản phát hành không có khóa thử** và kiểm: không còn `policy.qa.json`/bộ cấp phép thử trong `app.asar`, từ chối lệnh `--qa-*`, và khóa app khi chỉ có giấy phép của khóa thử.
Bản phát hành chỉ tin khóa chính thức; không có biến môi trường nào đổi khóa hay bỏ qua kiểm tra.

## Chưa được kiểm chứng ở đây — cần HAK xác nhận trên máy thật
- Chưa chạy được Electron/NSIS/Windows trong môi trường phát triển Linux: phần Windows (mã máy từ `MachineGuid`/WMI, `safeStorage` DPAPI, màn kích hoạt Electron, NSIS gọi `--enroll-install`) chỉ được kiểm bằng CI Windows của PR này; cần HAK thử tay một vòng đầy đủ.
- Cấp phép bằng **HAK-CapPhep.html thật** với khóa thật của HAK: giao thức đã đối chiếu bằng cách chạy chính hàm `createSetup` của HTML (bản installer-v2.6.0-16.1) vào bộ xác minh, nhưng chưa dùng `.hakkey` thật.
- Phục hồi mật khẩu bằng giấy phép: logic và giao diện đã có test tự động (khóa thử, mật mã thật), ca nghiệm thu trên `VC Cost.exe` thật chạy trong CI Windows (nhóm 8–10); cần HAK thử tay một vòng với HTML quản trị thật.
- Khi dán mã yêu cầu của VC Cost vào HTML quản trị, kiểm tra dòng "Ứng dụng com.hakgroup.vccost · Máy …" hiện đúng.
