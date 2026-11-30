; Tùy biến bộ cài electron-builder (NSIS) cho VC Cost — cấp phép HAK v4.
;  - Trang chọn "Cài mới" / "Cập nhật (giữ dữ liệu)" (trước trang thư mục cài).
;  - Sau khi chép file: chạy `VC Cost.exe --enroll-install --mode=new|update` để kích hoạt (mã yêu cầu mới + mã HAKA4 + file .haksetup).
;      new    : công ty theo đúng giấy phép HAK mới (dữ liệu cũ khác MST được giữ riêng, app hỏi ở lần mở đầu).
;      update : giữ dữ liệu; giấy phép phải CÙNG mã số thuế với dữ liệu hiện có.
; Cài im lặng (/S, dùng cho nghiệm thu CI) bỏ qua kích hoạt; app vẫn bị khóa tới khi kích hoạt ở lần mở đầu.
; Lưu ý: file này phải là UTF-8 CÓ BOM (NSIS Unicode).

!include nsDialogs.nsh
!include LogicLib.nsh

!ifndef BUILD_UNINSTALLER
Var VcInstallMode
Var VcRadioNew
Var VcRadioUpdate

!macro customWelcomePage
  Function VcModePageCreate
    ${If} ${Silent}
      Abort
    ${EndIf}
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}
    ${NSD_CreateLabel} 0 0 100% 28u "Chọn cách cài VC Cost (bước kế tiếp: chọn thư mục cài ứng dụng; thư mục dữ liệu của công ty chọn khi kích hoạt giấy phép):"
    Pop $0
    ${NSD_CreateRadioButton} 0 30u 100% 34u "Cài mới: dùng đúng công ty trong giấy phép HAK mới. Nếu máy đang có dữ liệu của công ty khác, dữ liệu cũ được giữ riêng (không xóa) và VC Cost tạo dữ liệu mới."
    Pop $VcRadioNew
    ${NSD_CreateRadioButton} 0 70u 100% 34u "Cập nhật thay đổi: giữ dữ liệu hiện có. Giấy phép HAK phải cùng mã số thuế với dữ liệu đang dùng."
    Pop $VcRadioUpdate
    ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ${NSD_Check} $VcRadioUpdate
    ${Else}
      ${NSD_Check} $VcRadioNew
    ${EndIf}
    nsDialogs::Show
  FunctionEnd

  Function VcModePageLeave
    ${NSD_GetState} $VcRadioUpdate $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $VcInstallMode "update"
    ${Else}
      StrCpy $VcInstallMode "new"
    ${EndIf}
  FunctionEnd

  Page custom VcModePageCreate VcModePageLeave
!macroend
!endif

!macro customInstall
  ${IfNot} ${Silent}
    ${If} $VcInstallMode == ""
      StrCpy $VcInstallMode "update"
    ${EndIf}
    ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --enroll-install --mode=$VcInstallMode' $0
    ${If} $0 != 0
      MessageBox MB_OK|MB_ICONEXCLAMATION "VC Cost chưa được HAK kích hoạt. VC Cost sẽ yêu cầu kích hoạt khi mở; hãy gửi mã yêu cầu cho HAK."
    ${EndIf}
  ${EndIf}
!macroend
