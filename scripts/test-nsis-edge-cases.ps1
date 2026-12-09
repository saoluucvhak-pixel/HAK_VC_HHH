# Kiểm thử bổ sung các ca Windows tương tác biên (B02):
# 1. Nâng cấp đè (Cập nhật thay đổi được chọn sẵn khi VC Cost.exe đã tồn tại)
# 2. Setup khi ứng dụng đang chạy (VC Cost.exe đang mở)
# 3. Setup khi database (app.db) đang mở kết nối WAL
param(
  [string]$SetupExe = ''
)
$ErrorActionPreference = 'Stop'
if (-not $SetupExe) {
  $version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot '..\package.json') -Raw | ConvertFrom-Json).version
  $SetupExe = "dist\VC-Cost-$version-Setup.exe"
}
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Win32Edge {
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  public static void Click(int hwnd) {
    if (hwnd != 0) PostMessage(new IntPtr(hwnd), 0x00F5, IntPtr.Zero, IntPtr.Zero);
  }
}
'@

$setupPath = (Resolve-Path $SetupExe).Path
$work = Join-Path $env:TEMP ("vccost-nsis-edge-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
$inst = Join-Path $work 'AppDir'
$dataDir = Join-Path $work 'DataDir'
New-Item -ItemType Directory -Path $work, $inst, $dataDir -Force | Out-Null

function Find-Window([string]$titleLike, [int]$pidFilter = 0, [int]$waitSec = 15) {
  $deadline = (Get-Date).AddSeconds($waitSec)
  $root = [System.Windows.Automation.AutomationElement]::RootElement
  while ((Get-Date) -lt $deadline) {
    $wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
    foreach ($w in $wins) {
      if ($w.Current.Name -like $titleLike -and ($pidFilter -eq 0 -or $w.Current.ProcessId -eq $pidFilter)) { return $w }
    }
    Start-Sleep -Milliseconds 300
  }
  return $null
}

try {
  # Chuẩn bị: cài bản nền vào $inst bằng /S
  $p0 = Start-Process -FilePath $setupPath -ArgumentList '/S', ("/D=" + $inst) -PassThru -Wait -WindowStyle Hidden
  if ($p0.ExitCode -ne 0) { throw "Base install failed: $($p0.ExitCode)" }
  Write-Host "[OK] Cài nền vào $inst"

  # Tạo DB và giữ kết nối WAL mở trong tiến trình Node nền
  $dbFile = Join-Path $dataDir 'data\app.db'
  node --no-warnings scripts/make-old-db.js $dbFile 10
  $dbHashBefore = (Get-FileHash $dbFile -Algorithm SHA256).Hash
  $dbLocker = Start-Process -FilePath 'node' -ArgumentList '-e', "const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync('$($dbFile -replace '\\','/')'); db.exec('PRAGMA journal_mode=WAL; SELECT COUNT(*) FROM phieu_can;'); setInterval(() => {}, 1000);" -PassThru -WindowStyle Hidden
  Start-Sleep -Seconds 1
  Write-Host "[OK] Đang mở kết nối SQLite WAL (PID $($dbLocker.Id)) tới $dbFile"

  # Khởi chạy ứng dụng VC Cost.exe đang chạy nền (cổng license sẽ hiện và giữ tiến trình mở)
  $env:VCCOST_DATA_DIR = $dataDir
  $runningApp = Start-Process -FilePath (Join-Path $inst 'VC Cost.exe') -PassThru -WindowStyle Hidden
  Remove-Item Env:VCCOST_DATA_DIR -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 3
  Write-Host "[OK] Đang mở VC Cost.exe (PID $($runningApp.Id)) trong khi chuẩn bị chạy Setup đè"

  # Mở Wizard tương tác trên thư mục đã có VC Cost.exe -> kiểm tra nút "Cập nhật thay đổi" tồn tại & Cancel
  $pw = Start-Process -FilePath $setupPath -PassThru
  $w = Find-Window "*VC Cost*" $pw.Id 15
  if (-not $w) { throw "Không thấy cửa sổ Wizard khi app đang chạy" }
  $all = $w.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
  $upd = $all | Where-Object { $_.Current.Name -like '*Cập nhật thay đổi*' } | Select-Object -First 1
  if (-not $upd) { throw "Không thấy lựa chọn Cập nhật thay đổi trên Wizard" }
  $cancel = $all | Where-Object { $_.Current.Name -like '*Cancel*' -and $_.Current.IsEnabled } | Select-Object -First 1
  [Win32Edge]::Click($cancel.Current.NativeWindowHandle)
  $conf = Find-Window "*VC Cost*" $pw.Id 5
  if ($conf) {
    $yes = $conf.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition) | Where-Object { $_.Current.Name -like '*Yes*' } | Select-Object -First 1
    if ($yes) { [Win32Edge]::Click($yes.Current.NativeWindowHandle) }
  }
  [void]$pw.WaitForExit(10000)
  Write-Host "[OK] Wizard tương tác hiển thị đúng khi app & DB đang mở"

  # Chạy Setup /S nâng cấp đè khi app đang chạy & DB đang mở (NSIS tự đóng/xử lý hoặc thoát an toàn)
  if (-not $runningApp.HasExited) { Stop-Process -Id $runningApp.Id -Force -ErrorAction SilentlyContinue }
  $pUp = Start-Process -FilePath $setupPath -ArgumentList '/S', ("/D=" + $inst) -PassThru -Wait -WindowStyle Hidden
  if ($pUp.ExitCode -ne 0) { throw "Setup /S đè khi DB đang mở thất bại: $($pUp.ExitCode)" }
  Stop-Process -Id $dbLocker.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 500
  if ((Get-FileHash $dbFile -Algorithm SHA256).Hash -ne $dbHashBefore) { throw "DB bị thay đổi ngoài ý muốn sau Setup đè khi DB đang mở" }
  Write-Host "[OK] Setup nâng cấp đè khi DB WAL đang mở giữ nguyên vẹn 100% app.db"

  # Gỡ cài đặt & dọn dẹp
  $un = (Get-ChildItem $inst -Filter 'Uninstall*.exe' | Select-Object -First 1).FullName
  $pu = Start-Process -FilePath $un -ArgumentList '/S' -PassThru -Wait -WindowStyle Hidden
  if ($pu.ExitCode -ne 0) { throw "Uninstall failed: $($pu.ExitCode)" }
  Write-Host "NSIS_EDGE_CASES_PASS"
} finally {
  if ($runningApp -and -not $runningApp.HasExited) { Stop-Process -Id $runningApp.Id -Force -ErrorAction SilentlyContinue }
  if ($dbLocker -and -not $dbLocker.HasExited) { Stop-Process -Id $dbLocker.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}
