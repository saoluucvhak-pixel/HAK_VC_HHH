# Nghiệm thu vòng đời artifact với hồ sơ cô lập. Giấy phép thật chỉ chạy trên máy đích đã cấp phép.
param([string]$DistDir = 'dist', [string]$Work = $env:RUNNER_TEMP, [string]$BaselineTag = '')
$ErrorActionPreference = 'Stop'
$root = Join-Path $Work 'vccost-production-upgrade'
$previous = Join-Path $root 'baseline'
$install = Join-Path $root 'setup'
$portable = Join-Path $root 'portable'
New-Item -ItemType Directory -Path $previous, $portable | Out-Null
$repo = 'saoluucvhak-pixel/HAK_VC_HHH'
# Mốc nâng cấp lấy từ scripts/release-baseline.json (một nguồn cho mọi workflow); có thể ép bằng -BaselineTag.
$baselineConfig = Get-Content (Join-Path $PSScriptRoot 'release-baseline.json') -Raw | ConvertFrom-Json
if (-not $BaselineTag) { $BaselineTag = $baselineConfig.current }
$baseline = $baselineConfig.releases.$BaselineTag
if (-not $baseline) { throw "Chưa khai SHA-256 cho mốc $BaselineTag trong release-baseline.json" }
gh release download $BaselineTag -R $repo -D $previous -p '*.exe' -p SHA256SUMS.txt
if ($LASTEXITCODE -ne 0) { throw "Không tải được bộ cài chính thức $BaselineTag (Release còn trên GitHub không?)" }
$setupName = $baseline.setup.name
$portableName = $baseline.portable.name
$expected = @{
  $setupName = $baseline.setup.sha256
  $portableName = $baseline.portable.sha256
}
$checksums = Get-Content (Join-Path $previous 'SHA256SUMS.txt')
foreach ($name in $expected.Keys) {
  $actual = (Get-FileHash (Join-Path $previous $name)).Hash.ToLowerInvariant()
  if ($actual -ne $expected[$name] -or $checksums -notcontains "$actual  $name") { throw "Sai SHA-256 của $name" }
}
$candidateSetup = (Get-ChildItem $DistDir -Filter '*-Setup.exe').FullName
$candidatePortable = (Get-ChildItem $DistDir -Filter '*-Portable.exe').FullName
if (!$candidateSetup -or !$candidatePortable) { throw 'Thiếu bộ cài ứng viên' }
$candidateAsar = Join-Path $DistDir 'win-unpacked\resources\app.asar'
$candidatePayloadHash = (Get-FileHash $candidateAsar).Hash
$installedAsar = Join-Path $install 'resources\app.asar'

function Invoke-Installer([string]$Exe, [string[]]$Options) {
  $p = Start-Process -FilePath $Exe -ArgumentList $Options -WindowStyle Hidden -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "Cài hoặc gỡ thất bại với mã $($p.ExitCode)" }
}
function Assert-Blocked([string]$Exe, [string]$Profile, [string]$Case) {
  $out = Join-Path $Work "smoke-production-upgrade-$Case.json"
  $env:VCCOST_SMOKE = '1'
  $env:VCCOST_DATA_DIR = $Profile
  $env:VCCOST_SMOKE_OUT = $out
  try {
    $p = Start-Process -FilePath $Exe -WindowStyle Hidden -Wait -PassThru
    $result = Get-Content $out -Raw | ConvertFrom-Json
    if ($p.ExitCode -eq 0 -or !$result.licenseRequired -or $result.ok) { throw "Cổng giấy phép không chặn $Case" }
  } finally {
    Remove-Item Env:VCCOST_SMOKE, Env:VCCOST_DATA_DIR, Env:VCCOST_SMOKE_OUT -ErrorAction SilentlyContinue
  }
}
function Add-Fixture([string]$Profile) {
  $database = Join-Path $Profile 'data\app.db'
  node --no-warnings scripts/make-old-db.js $database 10
  if ($LASTEXITCODE -ne 0 -or !(Test-Path $database)) { throw 'Không tạo được CSDL kiểm thử' }
  return (Get-FileHash $database).Hash
}
function Assert-Fixture([string]$Profile, [string]$Hash) {
  if ((Get-FileHash (Join-Path $Profile 'data\app.db')).Hash -ne $Hash) { throw 'CSDL fixture bị thay đổi' }
}

$profile = Join-Path $root 'setup-data'
$exe = Join-Path $install 'VC Cost.exe'
Invoke-Installer (Join-Path $previous $setupName) @('/S', "/D=$install")
if ((Get-FileHash $installedAsar).Hash -eq $candidatePayloadHash) { throw 'Không tìm thấy payload riêng của bộ cài gốc' }
Assert-Blocked $exe $profile 'setup-baseline'
$fixture = Add-Fixture $profile | Select-Object -Last 1
Invoke-Installer $candidateSetup @('/S', "/D=$install")
if ((Get-FileHash $installedAsar).Hash -ne $candidatePayloadHash) { throw 'Setup không thay đúng payload khi nâng cấp' }
Assert-Blocked $exe $profile 'setup-upgraded'
Assert-Fixture $profile $fixture
$uninstaller = (Get-ChildItem -LiteralPath $install -Filter 'Uninstall*.exe' | Select-Object -First 1).FullName
if (!$uninstaller) { throw 'Không tìm thấy chương trình gỡ cài đặt' }
Invoke-Installer $uninstaller @('/S')
if (Test-Path $exe) { throw 'Gỡ cài đặt chưa xóa app' }
Assert-Fixture $profile $fixture
Invoke-Installer $candidateSetup @('/S', "/D=$install")
if ((Get-FileHash $installedAsar).Hash -ne $candidatePayloadHash) { throw 'Setup cài lại không có đúng payload' }
Assert-Blocked $exe $profile 'setup-reinstalled'
Assert-Fixture $profile $fixture

$portableExe = Join-Path $portable $portableName
$portableProfile = Join-Path $portable 'VCCost-data'
Copy-Item (Join-Path $previous $portableName) $portableExe
Assert-Blocked $portableExe $portableProfile 'portable-baseline'
$portableFixture = Add-Fixture $portableProfile | Select-Object -Last 1
Copy-Item $candidatePortable $portableExe -Force
Assert-Blocked $portableExe $portableProfile 'portable-replaced'
Assert-Fixture $portableProfile $portableFixture
Remove-Item $portableExe
Copy-Item $candidatePortable $portableExe
Assert-Blocked $portableExe $portableProfile 'portable-restored'
Assert-Fixture $portableProfile $portableFixture
@{ baseline = $BaselineTag; hashesVerified = $true; setup = 'install,upgrade,uninstall,reinstall'; portable = 'install,replace,remove,reinstall';
   fixtureUnchanged = $true; productionLicense = 'NOT_RUN'; result = 'PASS' } | ConvertTo-Json -Compress |
  Set-Content (Join-Path $Work 'smoke-production-upgrade-summary.json')
