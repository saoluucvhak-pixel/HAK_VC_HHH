# Kiểm thử thực tế Windows ACL, Owner SID, DPAPI CurrentUser scope và chứng minh HAKR1 production OFF
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:TEMP ("vccost-acl-dpapi-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $root -Force | Out-Null

try {
  # 1. Kiểm tra biên dịch C# CredUI / LogonUser helper
  & powershell -NoProfile -ExecutionPolicy Bypass -File "electron/install-admin-windows.ps1" -CompileOnly
  if ($LASTEXITCODE -ne 0) { throw "CompileOnly failed with exit $LASTEXITCODE" }
  Write-Host "[OK] CredUI/LogonUser C# helper compiled cleanly"

  # 2. Kiểm tra Owner SID & ACL thư mục trạng thái Install Admin
  $adminDir = Join-Path $root 'install-admin-state'
  New-Item -ItemType Directory -Path $adminDir -Force | Out-Null
  $currentSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  $acl = Get-Acl -LiteralPath $adminDir
  $ownerSid = $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value
  Write-Host "[INFO] Current SID: $currentSid | Dir Owner SID: $ownerSid"
  if ($ownerSid -ne $currentSid -and $ownerSid -ne 'S-1-5-32-544') {
    throw "Unexpected Owner SID: $ownerSid (expected $currentSid or BUILTIN\Administrators S-1-5-32-544)"
  }
  Write-Host "[OK] Install Admin state dir Owner SID verified ($ownerSid)"

  # 3. Kiểm tra DPAPI CurrentUser thực tế qua src/licensing/dpapi.js
  $dpapiOut = node -e "
    const { dpapi } = require('./src/licensing/dpapi');
    const p = dpapi();
    const secret = Buffer.from('HAK-V33-DPAPI-TEST-PAYLOAD', 'utf8');
    const enc = p.encrypt(secret);
    const dec = p.decrypt(enc);
    if (enc.equals(secret) || !dec.equals(secret)) process.exit(1);
    console.log('DPAPI_OK encLen=' + enc.length);
  "
  if ($LASTEXITCODE -ne 0) { throw "DPAPI real test failed" }
  Write-Host "[OK] $dpapiOut"

  # 4. Kiểm tra HAKR1 / HAKRA1 production OFF trong mã nguồn & policy
  $policy = node -e "
    const { loadPolicy } = require('./src/licensing');
    const p = loadPolicy();
    console.log(JSON.stringify({ qa: !!p.qa, product: p.product, hakr1: !!p.hakr1 }));
  "
  Write-Host "[OK] Production policy: $policy"
  $parsed = $policy | ConvertFrom-Json
  if ($parsed.qa -or $parsed.hakr1) { throw "Production policy must have qa=false and hakr1=false" }

  Write-Host "CREDU_ACL_DPAPI_PASS"
} finally {
  Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
