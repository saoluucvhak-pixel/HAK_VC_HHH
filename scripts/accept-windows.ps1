# Nghiệm thu bộ cài Windows (chạy trên CI hoặc máy Windows): cài mới (Setup), thư mục dữ liệu mặc định, nâng từ bản cũ,
# thư mục dữ liệu tùy chỉnh, Portable. Mỗi ca khởi động THẬT bản đã cài/đóng gói ở chế độ smoke (VCCOST_SMOKE) và đọc kết quả JSON.
param([string]$DistDir = 'dist', [string]$Work = $env:RUNNER_TEMP)
$ErrorActionPreference = 'Stop'
$results = @()
$appdataDir = [IO.Path]::GetFullPath((Join-Path $env:APPDATA 'VCCost'))
if (Test-Path -LiteralPath $appdataDir) { throw "Thu muc $appdataDir da ton tai. Dung nghiem thu de bao toan du lieu hien co." }

function Invoke-Smoke([string]$Exe, [hashtable]$EnvVars, [string]$Name) {
  $out = Join-Path $Work "smoke-$Name.json"
  if (Test-Path $out) { Remove-Item $out -Force }
  $set = @{ VCCOST_SMOKE = '1'; VCCOST_SMOKE_OUT = $out } + $EnvVars
  foreach ($k in $set.Keys) { Set-Item -Path "Env:$k" -Value $set[$k] }
  try { $p = Start-Process -FilePath $Exe -WindowStyle Hidden -PassThru -Wait } finally { foreach ($k in $set.Keys) { Remove-Item -Path "Env:$k" -ErrorAction SilentlyContinue } }
  if (-not (Test-Path $out)) { throw "[$Name] không có file kết quả smoke (exit $($p.ExitCode))" }
  $raw = Get-Content $out -Raw; Write-Host "[$Name] $raw"
  $r = $raw | ConvertFrom-Json
  if ($p.ExitCode -ne 0 -or -not $r.ok) { throw "[$Name] smoke không đạt: $($r.problems -join '; ')$($r.error)" }
  $script:results += [pscustomobject]@{ Ca = $Name; DuLieu = $r.acc.dataDir; Schema = $r.schema; Phieu = $r.counts.phieu; GhiChu = ($r.acc.migration | ConvertTo-Json -Compress) }
  return $r
}
function Assert-True([bool]$Cond, [string]$Msg) { if (-not $Cond) { throw $Msg } }
function Remove-Data([string]$Dir) {
  Get-Process -Name 'VC Cost' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  for ($i = 0; $i -lt 5; $i++) { try { Remove-Item -LiteralPath $Dir -Recurse -Force -ErrorAction Stop; return } catch { Start-Sleep -Seconds 2 } }
  Remove-Item -LiteralPath $Dir -Recurse -Force
}

$setup = (Get-ChildItem $DistDir -Filter 'VC-Cost-*-Setup.exe' | Select-Object -First 1).FullName
$portable = (Get-ChildItem $DistDir -Filter 'VC-Cost-*-Portable.exe' | Select-Object -First 1).FullName
Assert-True ($setup -and $portable) 'Thiếu bộ cài Setup hoặc Portable trong dist'

# Cài mới (silent, không quyền quản trị: perMachine=false)
$inst = Join-Path $Work 'vc-install'
$sp = Start-Process -FilePath $setup -ArgumentList '/S', "/D=$inst" -WindowStyle Hidden -PassThru -Wait
Assert-True ($sp.ExitCode -eq 0) "Cài Setup thất bại, exit $($sp.ExitCode)"
$exe = Join-Path $inst 'VC Cost.exe'
Assert-True (Test-Path $exe) "Cài Setup xong nhưng không thấy $exe"
Write-Host "Đã cài Setup vào $inst"


# Ca 1: cài mới → thư mục dữ liệu MẶC ĐỊNH của Setup (%APPDATA%\VCCost), nạp dữ liệu mẫu, nhập trùng, Excel/PDF, chốt kỳ, sao lưu/khôi phục, toàn vẹn
$r = Invoke-Smoke $exe @{} 'cai-moi-mac-dinh'
Assert-True (Test-Path (Join-Path $appdataDir 'data\app.db')) 'Setup không tạo DB ở %APPDATA%\VCCost\data'
Assert-True ($r.counts.phieu -eq 2035) "Cài mới phải có 2035 phiếu mẫu, thực tế $($r.counts.phieu)"
# Điểm vào tương tác mà NSIS gọi phải giữ giới hạn và thoát ngay khi hồ sơ đã có giấy phép hợp lệ.
$env:VCCOST_DATA_DIR = $appdataDir
try {
  $update = Start-Process -FilePath $exe -ArgumentList '--enroll-install','--mode=update' -WindowStyle Hidden -PassThru
  if (!$update.WaitForExit(20000)) {
    $update.Kill()
    throw 'Luồng cập nhật vẫn mở cửa sổ yêu cầu giấy phép dù hồ sơ hợp lệ'
  }
  Assert-True ($update.ExitCode -eq 0) 'Không giữ được giấy phép hợp lệ qua điểm vào Setup update'
  @{ result = 'PASS'; scope = 'packaged-setup-update-entry'; qaLicense = $true; interactiveNsisWizard = 'NOT_RUN' } |
    ConvertTo-Json -Compress | Set-Content (Join-Path $Work 'smoke-ux01-update-entry.json')
} finally { Remove-Item Env:VCCOST_DATA_DIR -ErrorAction SilentlyContinue }


# Ca 2: nâng từ bản cũ (DB schema 4 có dữ liệu + WAL) ở thư mục mặc định → migrate lên bản mới, có PRE_MIGRATION, giữ dữ liệu
Remove-Data $appdataDir
$old = node --no-warnings scripts/make-old-db.js (Join-Path $appdataDir 'data\app.db') 4
Write-Host "DB cũ: $old"
$r = Invoke-Smoke $exe @{ VCCOST_EXPECT_UPGRADE_FROM = '4'; VCCOST_EXPECT_PHIEU = '3' } 'nang-cap-tu-v4'
Assert-True ($r.schema -eq 10) "Sau nâng cấp schema phải = 10, thực tế $($r.schema)"
Assert-True (@(Get-ChildItem (Join-Path $appdataDir 'backups') -Filter '*_PRE_MIGRATION.db').Count -ge 1) 'Thiếu file PRE_MIGRATION trong %APPDATA%\VCCost\backups'

# Nâng DB của bản 0.7.1 (schema 6) lên schema hiện hành (10), giữ dữ liệu cũ.
Remove-Data $appdataDir
$old = node --no-warnings scripts/make-old-db.js (Join-Path $appdataDir 'data\app.db') 6
Write-Host "DB schema 6: $old"
$r = Invoke-Smoke $exe @{ VCCOST_EXPECT_UPGRADE_FROM = '6'; VCCOST_EXPECT_PHIEU = '3' } 'nang-cap-tu-v6'
Assert-True ($r.schema -eq 10) "Sau nâng cấp từ v6 phải có schema 10, thực tế $($r.schema)"

# Nâng DB của bản 0.8.0/0.8.1 (schema 7: có duyệt phiếu) lên schema 10, giữ dữ liệu và có PRE_MIGRATION.
Remove-Data $appdataDir
$old = node --no-warnings scripts/make-old-db.js (Join-Path $appdataDir 'data\app.db') 7
Write-Host "DB schema 7: $old"
$r = Invoke-Smoke $exe @{ VCCOST_EXPECT_UPGRADE_FROM = '7'; VCCOST_EXPECT_PHIEU = '3' } 'nang-cap-tu-v7'
Assert-True ($r.schema -eq 10) "Sau nâng cấp từ v7 phải có schema 10, thực tế $($r.schema)"
Assert-True (@(Get-ChildItem (Join-Path $appdataDir 'backups') -Filter '*_PRE_MIGRATION.db').Count -ge 1) 'Nâng từ v7: thiếu file PRE_MIGRATION'

# Nâng cấp trực tiếp từ 0.8.4 (schema 8).
Remove-Data $appdataDir
$old = node --no-warnings scripts/make-old-db.js (Join-Path $appdataDir 'data\app.db') 8
Write-Host "DB schema 8: $old"
$r = Invoke-Smoke $exe @{ VCCOST_EXPECT_UPGRADE_FROM = '8'; VCCOST_EXPECT_PHIEU = '3' } 'nang-cap-tu-v8'
Assert-True ($r.schema -eq 10) "Sau nâng cấp từ v8 phải có schema 10, thực tế $($r.schema)"
Assert-True (@(Get-ChildItem (Join-Path $appdataDir 'backups') -Filter '*_PRE_MIGRATION.db').Count -ge 1) 'Nâng từ v8: thiếu file PRE_MIGRATION'

# Nâng từ schema 9 của bản phát hành v0.8.11.
Remove-Data $appdataDir
$old = node --no-warnings scripts/make-old-db.js (Join-Path $appdataDir 'data\app.db') 9
Write-Host "DB schema 9: $old"
$r = Invoke-Smoke $exe @{ VCCOST_EXPECT_UPGRADE_FROM = '9'; VCCOST_EXPECT_PHIEU = '3' } 'nang-cap-tu-v9'
Assert-True ($r.schema -eq 10) "Sau nâng cấp từ v9 phải có schema 10, thực tế $($r.schema)"
Assert-True (@(Get-ChildItem (Join-Path $appdataDir 'backups') -Filter '*_PRE_MIGRATION.db').Count -ge 1) 'Nâng từ v9: thiếu file PRE_MIGRATION'

# Ca 3: thư mục dữ liệu TÙY CHỈNH (VCCOST_DATA_DIR) — không đụng thư mục mặc định
Remove-Data $appdataDir
$custom = Join-Path $Work 'du-lieu-tuy-chinh'
$r = Invoke-Smoke $exe @{ VCCOST_DATA_DIR = $custom } 'thu-muc-tuy-chinh'
Assert-True (Test-Path (Join-Path $custom 'data\app.db')) 'Không tạo DB ở thư mục tùy chỉnh'
Assert-True (-not (Test-Path (Join-Path $appdataDir 'data\app.db'))) 'Thư mục tùy chỉnh nhưng vẫn ghi vào %APPDATA%\VCCost'

# Ca 4: Portable — dữ liệu nằm cạnh file .exe (VCCost-data)
$pdir = Join-Path $Work 'portable-test'; New-Item -ItemType Directory -Force $pdir | Out-Null
$pexe = Join-Path $pdir (Split-Path $portable -Leaf); Copy-Item $portable $pexe
$r = Invoke-Smoke $pexe @{} 'portable-mac-dinh'
Assert-True (Test-Path (Join-Path $pdir 'VCCost-data\data\app.db')) 'Portable không tạo VCCost-data cạnh file .exe'

Write-Host "`n=== KẾT QUẢ NGHIỆM THU BỘ CÀI ==="
$results | Format-Table -AutoSize | Out-String | Write-Host
if ($env:GITHUB_STEP_SUMMARY) { "### Nghiệm thu bộ cài Windows`n" + (($results | ForEach-Object { "- ✅ $($_.Ca): schema $($_.Schema), $($_.Phieu) phiếu, dữ liệu tại ``$($_.DuLieu)``" }) -join "`n") | Add-Content $env:GITHUB_STEP_SUMMARY }
