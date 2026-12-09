# Kiểm thử GUI NSIS Wizard tương tác thật trên Windows (B02 / P0-01)
# Có watchdog timeout, heartbeat, log tiến trình, không treo vô hạn.
param(
  [string]$SetupExe = '',
  [string]$ExpectedVersion = '',
  [int]$TimeoutSec = 180
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Win32Nsis {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr hWnd, uint Msg, IntPtr wParam, string lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, System.Text.StringBuilder lpClassName, int nMaxCount);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  public static void Click(int hwnd) {
    if (hwnd != 0) PostMessage(new IntPtr(hwnd), 0x00F5, IntPtr.Zero, IntPtr.Zero);
  }
  public static void NextPage(int dialogHwnd) {
    if (dialogHwnd != 0) PostMessage(new IntPtr(dialogHwnd), 0x0111, new IntPtr(1), IntPtr.Zero);
  }
  public static void SetText(int hwnd, string text) {
    if (hwnd != 0) SendMessage(new IntPtr(hwnd), 0x000C, IntPtr.Zero, text);
  }
  public static string ClassOf(int hwnd) {
    if (hwnd == 0) return "";
    var sb = new System.Text.StringBuilder(128);
    GetClassName(new IntPtr(hwnd), sb, sb.Capacity);
    return sb.ToString();
  }
}
'@

$packageVersion = (Get-Content -LiteralPath (Join-Path $PSScriptRoot '..\package.json') -Raw | ConvertFrom-Json).version
if (-not $SetupExe) {
  $fileVersion = if ($ExpectedVersion) { $ExpectedVersion } else { $packageVersion }
  $SetupExe = "dist\VC-Cost-$fileVersion-Setup.exe"
}
$setupPath = (Resolve-Path -LiteralPath $SetupExe).Path
if (-not $ExpectedVersion) {
  if ($setupPath -match 'VC-Cost-(\d+\.\d+\.\d+)-Setup\.exe') { $ExpectedVersion = $Matches[1] }
  else { $ExpectedVersion = $packageVersion }
}
$work = Join-Path $env:TEMP ("vccost-nsis-gui-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
$customDir = Join-Path $work 'CustomInstallDir'
New-Item -ItemType Directory -Path $work -Force | Out-Null
$logFile = Join-Path $work 'nsis-interactive.log'

function Log([string]$msg) {
  $line = "$(Get-Date -Format 'HH:mm:ss') $msg"
  Write-Host $line
  Add-Content -Path $logFile -Value $line
}

function Find-Window([string]$titleLike, [int]$pidFilter = 0, [int]$waitSec = 15) {
  $deadline = (Get-Date).AddSeconds($waitSec)
  $root = [System.Windows.Automation.AutomationElement]::RootElement
  while ((Get-Date) -lt $deadline) {
    $wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
    foreach ($w in $wins) {
      if ($w.Current.Name -like $titleLike -and ($pidFilter -eq 0 -or $w.Current.ProcessId -eq $pidFilter)) {
        return $w
      }
    }
    Start-Sleep -Milliseconds 300
  }
  return $null
}

function Find-ByName([System.Windows.Automation.AutomationElement]$win, [string]$pattern) {
  $all = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($el in $all) {
    if ($el.Current.Name -like $pattern -and $el.Current.IsEnabled) { return $el }
  }
  return $null
}

function Click-Control([System.Windows.Automation.AutomationElement]$win, [string]$pattern) {
  $el = Find-ByName $win $pattern
  if (-not $el) { return $false }
  [void][Win32Nsis]::SetForegroundWindow([IntPtr]$win.Current.NativeWindowHandle)
  [Win32Nsis]::Click($el.Current.NativeWindowHandle)
  return $true
}

function Find-Edit([System.Windows.Automation.AutomationElement]$win) {
  $all = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($el in $all) {
    if ([Win32Nsis]::ClassOf($el.Current.NativeWindowHandle) -eq 'Edit') { return $el }
  }
  return $null
}

try {
  # Ca 1: Mở Wizard tương tác → Kiểm tra trang chọn Cài mới / Cập nhật ($ExpectedVersion) → Bấm Cancel
  Log "[Ca 1] Khởi chạy Wizard tương tác để kiểm tra Cancel..."
  $p1 = Start-Process -FilePath $setupPath -PassThru
  $w1 = Find-Window "*VC Cost*" $p1.Id 20
  if (-not $w1) { throw "Không tìm thấy cửa sổ NSIS Wizard (Ca 1)" }
  if (-not (Find-ByName $w1 "*Cài mới*")) { throw "Không thấy lựa chọn Cài mới trên trang NSIS" }
  if (-not (Find-ByName $w1 "*VC Cost $ExpectedVersion*")) { throw "Không thấy tiêu đề VC Cost $ExpectedVersion trên Wizard" }
  Log "[Ca 1] Thấy trang chọn Cài mới / Cập nhật (VC Cost $ExpectedVersion). Bấm Cancel..."
  if (-not (Click-Control $w1 "*Cancel*") -and -not (Click-Control $w1 "*Hủy*")) { throw "Không bấm được Cancel" }
  $confirm = Find-Window "*VC Cost*" $p1.Id 5
  if ($confirm) { [void]((Click-Control $confirm "*Yes*") -or (Click-Control $confirm "*Có*") -or (Click-Control $confirm "*OK*")) }
  if (-not $p1.WaitForExit(15000)) {
    Stop-Process -Id $p1.Id -Force -ErrorAction SilentlyContinue
    throw "Wizard không thoát sau khi Cancel"
  }
  if (Test-Path (Join-Path $customDir 'VC Cost.exe')) { throw "Cancel nhưng vẫn cài file" }
  Log "[Ca 1 PASS] Hủy Wizard hoạt động sạch (exit $($p1.ExitCode))"

  # Ca 2: Cài mới vào thư mục tùy chỉnh bằng Wizard tương tác (Next -> Set Path -> Install)
  Log "[Ca 2] Khởi chạy Wizard cài mới vào thư mục tùy chỉnh: $customDir"
  $p2 = Start-Process -FilePath $setupPath -PassThru
  $w2 = Find-Window "*VC Cost*" $p2.Id 20
  if (-not $w2) { throw "Không tìm thấy cửa sổ NSIS Wizard (Ca 2)" }
  [void](Click-Control $w2 "*Cài mới*")
  Start-Sleep -Milliseconds 200
  if (-not (Click-Control $w2 "*Next*") -and -not (Click-Control $w2 "*Tiếp*")) { throw "Không bấm được Next ở trang Mode" }
  Start-Sleep -Milliseconds 600
  # Nếu có trang Choose Installation Options (perUser/allUsers) thì bấm Next tiếp
  if (Find-ByName $w2 "*Choose Installation Options*") {
    Log "[Ca 2] Qua trang Choose Installation Options (Only for me)..."
    [void](Click-Control $w2 "*Next*")
    Start-Sleep -Milliseconds 600
  }

  $edit = $null
  for ($i = 0; $i -lt 20 -and -not $edit; $i++) {
    Start-Sleep -Milliseconds 300
    $edit = Find-Edit $w2
  }
  if (-not $edit) { throw "Không thấy ô nhập đường dẫn cài đặt trên Wizard" }
  try {
    $valPat = $edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
    $valPat.SetValue($customDir)
  } catch {
    [Win32Nsis]::SetText($edit.Current.NativeWindowHandle, $customDir)
  }
  Start-Sleep -Milliseconds 300
  Log "[Ca 2] Đã nhập thư mục tùy chỉnh ($customDir). Bấm Install..."
  if (-not (Click-Control $w2 "*Install*") -and -not (Click-Control $w2 "*Cài đặt*")) { throw "Không bấm được Install" }

  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  $lastBeat = Get-Date
  $actualInstDir = $customDir
  while ((Get-Date) -lt $deadline) {
    $enrolledProc = Get-Process -Name "VC Cost" -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$work*" } | Select-Object -First 1
    if ($enrolledProc) {
      $actualInstDir = Split-Path $enrolledProc.Path -Parent
      Log "[Ca 2] Đã thấy VC Cost.exe khởi chạy bước --enroll-install tại $actualInstDir (PID $($enrolledProc.Id)). Đóng gọn cửa sổ kích hoạt để tiếp tục..."
      Start-Sleep -Seconds 2
      Stop-Process -Id $enrolledProc.Id -Force -ErrorAction SilentlyContinue
      break
    }
    if ($p2.HasExited) { break }
    if (((Get-Date) - $lastBeat).TotalSeconds -ge 10) {
      Log "[Ca 2] Đang cài đặt (heartbeat)..."
      $lastBeat = Get-Date
    }
    Start-Sleep -Milliseconds 500
  }
  $warnWin = Find-Window "*VC Cost*" $p2.Id 8
  if ($warnWin) { [void](Click-Control $warnWin "*OK*") }
  $finishWin = Find-Window "*VC Cost*" $p2.Id 10
  if ($finishWin) { [void](Click-Control $finishWin "*Finish*" -or Click-Control $finishWin "*Hoàn*" -or Click-Control $finishWin "*Close*") }
  if (-not $p2.WaitForExit(15000)) { Stop-Process -Id $p2.Id -Force -ErrorAction SilentlyContinue }
  if (-not (Test-Path (Join-Path $actualInstDir 'VC Cost.exe'))) { throw "Không thấy VC Cost.exe trong $actualInstDir sau cài đặt" }
  Log "[Ca 2 PASS] Wizard cài mới vào thư mục tùy chỉnh thành công ($actualInstDir)"

  # Ca 3: Gỡ cài đặt
  $uninst = (Get-ChildItem $actualInstDir -Filter 'Uninstall*.exe' | Select-Object -First 1).FullName
  if (-not $uninst) { throw "Không tìm thấy Uninstaller trong $actualInstDir" }
  $u = Start-Process -FilePath $uninst -ArgumentList '/S' -PassThru -Wait
  if ($u.ExitCode -ne 0) { throw "Gỡ cài đặt thất bại: $($u.ExitCode)" }
  Log "[Ca 3 PASS] Gỡ cài đặt thành công (exit 0)"

  Write-Host "NSIS_INTERACTIVE_GUI_PASS"
} finally {
  foreach ($proc in @($p1, $p2)) {
    if ($proc -and -not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
  }
  Get-Process -Name "VC Cost" -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$work*" } | Stop-Process -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}
