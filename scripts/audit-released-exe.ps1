# Hậu kiểm bộ cài PHÁT HÀNH (VC Cost) trên Windows. KHÔNG build EXE thay thế; chỉ chạy đúng tệp đã tải từ Release.
# Mỗi pha ghi {id, ok, detail} vào $OutDir\audit-released-exe.json; một pha lỗi không dừng các pha khác. Thoát 1 nếu có pha lỗi.
param(
  [Parameter(Mandatory)][string]$ReleaseDir,      # chứa VC-Cost-<version>-{Setup,Portable}.exe
  [Parameter(Mandatory)][string]$BaselineDir,     # chứa VC-Cost-<BaselineVersion>-{Setup,Portable}.exe
  [string]$BaselineVersion = '0.10.0',
  [Parameter(Mandatory)][string]$OutDir,
  [string]$Work = $env:RUNNER_TEMP,
  [string]$Version = ''
)
$ErrorActionPreference = 'Stop'
if (-not $Version) {
  $setup = @(Get-ChildItem -LiteralPath $ReleaseDir -Filter 'VC-Cost-*-Setup.exe' -File)
  if ($setup.Count -eq 1 -and $setup[0].Name -match '^VC-Cost-(\d+\.\d+\.\d+)-Setup\.exe$') {
    $Version = $Matches[1]
  } elseif ($setup.Count -gt 1) { throw 'ReleaseDir có nhiều Setup. Hãy chỉ định -Version.' }
  else { $Version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot '..\package.json') -Raw | ConvertFrom-Json).version }
}
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$script:R = New-Object System.Collections.ArrayList
function Add-R([string]$Id, [bool]$Ok, [string]$Detail) {
  [void]$script:R.Add([pscustomobject]@{ id = $Id; ok = $Ok; detail = $Detail })
  Write-Host ("{0}  {1}  {2}" -f ($(if ($Ok) { 'PASS' } else { 'FAIL' })), $Id, $Detail)
}
function Phase([string]$Id, [scriptblock]$Body) {
  try { & $Body } catch { Add-R $Id $false ("EXCEPTION: " + $_.Exception.Message) }
}
function Sha([string]$f) { (Get-FileHash -LiteralPath $f -Algorithm SHA256).Hash.ToLowerInvariant() }
function Run-Installer([string]$Exe, [string[]]$ArgList) {
  $p = Start-Process -FilePath $Exe -ArgumentList $ArgList -WindowStyle Hidden -PassThru -Wait
  return $p.ExitCode
}
function Kill-App { Get-Process -Name 'VC Cost' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue }
function Tree-Hash([string]$Dir) {   # băm toàn bộ cây dữ liệu: đường dẫn tương đối + SHA-256 từng tệp
  if (!(Test-Path -LiteralPath $Dir)) { return @{} }
  $h = @{}
  Get-ChildItem -LiteralPath $Dir -Recurse -File -Force | ForEach-Object { $h[$_.FullName.Substring($Dir.Length)] = Sha $_.FullName }
  return $h
}
function Tree-Equal($A, $B) { ($A.Count -eq $B.Count) -and (-not ($A.Keys | Where-Object { $B[$_] -ne $A[$_] })) }
function Smoke-Gate([string]$Exe, [string]$Profile, [string]$Name) {   # app phát hành, chưa có giấy phép production: phải bị chặn, không mở/ghi dữ liệu
  $out = Join-Path $Work "gate-$Name.json"
  Remove-Item $out -ErrorAction SilentlyContinue
  $env:VCCOST_SMOKE = '1'; $env:VCCOST_SMOKE_OUT = $out; $env:VCCOST_DATA_DIR = $Profile
  try { $p = Start-Process -FilePath $Exe -WindowStyle Hidden -PassThru -Wait } finally { Remove-Item Env:VCCOST_SMOKE, Env:VCCOST_SMOKE_OUT, Env:VCCOST_DATA_DIR -ErrorAction SilentlyContinue }
  $r = if (Test-Path $out) { Get-Content $out -Raw | ConvertFrom-Json } else { $null }
  return [pscustomobject]@{ exit = $p.ExitCode; result = $r }
}

$SetupNew = Join-Path $ReleaseDir "VC-Cost-$Version-Setup.exe"
$PortNew = Join-Path $ReleaseDir "VC-Cost-$Version-Portable.exe"
$SetupOld = Join-Path $BaselineDir "VC-Cost-$BaselineVersion-Setup.exe"
$PortOld = Join-Path $BaselineDir "VC-Cost-$BaselineVersion-Portable.exe"
$root = Join-Path $Work 'audit-released'
Remove-Item $root -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $root | Out-Null
$appData = [IO.Path]::GetFullPath((Join-Path $env:APPDATA 'VCCost'))
$licDir = Join-Path $env:LOCALAPPDATA 'HAK\VCCost'
if ((Test-Path $appData) -or (Test-Path $licDir)) { throw "Hồ sơ dữ liệu mặc định đã tồn tại ($appData | $licDir); dừng để bảo toàn dữ liệu hiện có." }

# ───── Pha 1: cài mới Setup phát hành, quét asar, QA bypass, cổng giấy phép ─────
$inst = Join-Path $root 'setup'
$exe = Join-Path $inst 'VC Cost.exe'
$asarIn = Join-Path $inst 'resources\app.asar'
$refAsar = Join-Path $root 'ref-app.asar'
Phase 'P1.NEW.SETUP' {
  $code = Run-Installer $SetupNew @('/S', "/D=$inst")
  Add-R 'P1.NEW.SETUP.EXIT' ($code -eq 0 -and (Test-Path $exe)) "exit=$code"
  $list = node -e "console.log(require('@electron/asar').listPackage(process.argv[1]).filter(f=>/policy\.qa\.json|test-issuer|qa-license/i.test(f)).length)" $asarIn
  Add-R 'P1.ASAR_QA_COUNT' ($list.Trim() -eq '0') "ASAR_QA_COUNT=$($list.Trim())"
  Copy-Item $asarIn $refAsar   # Setup sau gỡ/cài đè thư mục khác sẽ dọn bản cũ → giữ bản tham chiếu
  node scripts/audit-asar-manifest.js $refAsar (Join-Path $OutDir 'asar-manifest-setup.json')
  Add-R 'P1.ASAR.MANIFEST' ($LASTEXITCODE -eq 0) "asar manifest exit=$LASTEXITCODE"
}
Phase 'P1.QA.BYPASS' {
  $prof = Join-Path $root 'qa-profile'
  foreach ($flag in @('--qa-check', '--qa-auth-enable', '--qa-recover-start', '--qa-recover-apply', '--qa-login')) {
    $env:VCCOST_DATA_DIR = $prof
    try { $p = Start-Process -FilePath $exe -ArgumentList $flag -WindowStyle Hidden -PassThru -Wait } finally { Remove-Item Env:VCCOST_DATA_DIR -ErrorAction SilentlyContinue }
    Add-R "P1.QA.$flag" ($p.ExitCode -eq 2) "exit=$($p.ExitCode) (kỳ vọng 2)"
  }
  Add-R 'P1.QA.NO_DB_WRITTEN' (!(Test-Path (Join-Path $prof 'data\app.db'))) 'không tạo app.db khi gọi cờ QA'
}
Phase 'P1.GATE' {
  $g = Smoke-Gate $exe (Join-Path $root 'gate-profile') 'setup-new'
  Add-R 'P1.GATE.SETUP' ($g.exit -ne 0 -and $g.result -and $g.result.licenseRequired -and -not $g.result.ok) "exit=$($g.exit) licenseRequired=$($g.result.licenseRequired)"
  Add-R 'P1.GATE.NO_DB' (!(Test-Path (Join-Path $root 'gate-profile\data\app.db'))) 'chưa có giấy phép → không mở/tạo dữ liệu'
}
Kill-App

# ───── Pha 2: nâng cấp từ bản production mốc ($BaselineVersion), repair, gỡ, cài lại, rollback — bảo toàn dữ liệu/DPAPI/installId ─────
$inst2 = Join-Path $root 'lifecycle'
$exe2 = Join-Path $inst2 'VC Cost.exe'
Phase 'P2.LIFECYCLE' {
  $c = Run-Installer $SetupOld @('/S', "/D=$inst2")
  Add-R 'P2.OLD.INSTALL' ($c -eq 0 -and (Test-Path $exe2)) "v$BaselineVersion exit=$c"
  # Hồ sơ mô phỏng bản cũ ở vị trí mặc định thật: CSDL schema 10 + WAL, tệp trạng thái license/installId/clock + blob DPAPI thật (CurrentUser)
  New-Item -ItemType Directory -Force -Path (Join-Path $appData 'data'), $licDir | Out-Null
  node --no-warnings scripts/make-old-db.js (Join-Path $appData 'data\app.db') 10 | Out-Null
  $dp = node -e "const {dpapi}=require('./src/licensing/dpapi');const p=dpapi();const enc=p.encrypt(Buffer.from('AUDIT-DPAPI-'+process.argv[1]));require('fs').writeFileSync(process.argv[2],enc);console.log(enc.length)" ([guid]::NewGuid().ToString('N')) (Join-Path $licDir 'audit-dpapi.blob')
  [IO.File]::WriteAllBytes((Join-Path $licDir 'audit-install-id.bin'), [Text.Encoding]::UTF8.GetBytes([guid]::NewGuid().ToString('N')))
  [IO.File]::WriteAllBytes((Join-Path $licDir 'license.haklic'), [byte[]](1..200 | ForEach-Object { Get-Random -Max 256 }))
  $base = Tree-Hash $appData; $baseLic = Tree-Hash $licDir
  Add-R 'P2.SEED' ($base.Count -ge 1 -and $baseLic.Count -ge 3) "dữ liệu=$($base.Count) tệp, trạng thái license=$($baseLic.Count) tệp, DPAPI blob=$dp byte"
  function Assert-Preserved([string]$Step) {
    $a = Tree-Equal (Tree-Hash $appData) $base; $b = Tree-Equal (Tree-Hash $licDir) $baseLic
    Add-R "P2.PRESERVE.$Step.DATA" $a 'cây dữ liệu (app.db, WAL…) bất biến theo SHA-256'
    Add-R "P2.PRESERVE.$Step.LICENSE_DPAPI_INSTALLID" $b 'license/DPAPI/installId bất biến theo SHA-256'
  }
  $dpDec = { node -e "const {dpapi}=require('./src/licensing/dpapi');const b=require('fs').readFileSync(process.argv[1]);console.log(dpapi().decrypt(b).toString('utf8').startsWith('AUDIT-DPAPI-'))" (Join-Path $licDir 'audit-dpapi.blob') }
  # nâng cấp
  $c = Run-Installer $SetupNew @('/S', "/D=$inst2")
  Add-R 'P2.UPGRADE.EXIT' ($c -eq 0) "exit=$c"
  Add-R 'P2.UPGRADE.PAYLOAD' ((Sha (Join-Path $inst2 'resources\app.asar')) -eq (Sha $refAsar)) 'app.asar sau nâng cấp == app.asar cài mới'
  $g = Smoke-Gate $exe2 $appData 'upgrade'
  Add-R 'P2.UPGRADE.GATE' ($g.exit -ne 0 -and $g.result.licenseRequired) 'sau nâng cấp, cổng giấy phép production vẫn chặn khi chưa có license hợp lệ'
  Kill-App; Assert-Preserved 'UPGRADE'
  Add-R 'P2.UPGRADE.DPAPI_DECRYPT' ((& $dpDec) -eq 'True') 'blob DPAPI giải mã được sau nâng cấp'
  # repair (chạy lại cùng Setup đè lên bản đã cài)
  $c = Run-Installer $SetupNew @('/S', "/D=$inst2")
  Add-R 'P2.REPAIR.EXIT' ($c -eq 0 -and (Sha (Join-Path $inst2 'resources\app.asar')) -eq (Sha $refAsar)) "exit=$c"
  Assert-Preserved 'REPAIR'
  # gỡ
  $un = (Get-ChildItem -LiteralPath $inst2 -Filter 'Uninstall*.exe' | Select-Object -First 1).FullName
  $c = Run-Installer $un @('/S'); Start-Sleep 3
  Add-R 'P2.UNINSTALL.EXIT' ($c -eq 0 -and !(Test-Path $exe2)) "exit=$c app đã xóa=$(!(Test-Path $exe2))"
  Assert-Preserved 'UNINSTALL'
  # cài lại
  $c = Run-Installer $SetupNew @('/S', "/D=$inst2")
  Add-R 'P2.REINSTALL.EXIT' ($c -eq 0 -and (Sha (Join-Path $inst2 'resources\app.asar')) -eq (Sha $refAsar)) "exit=$c"
  Assert-Preserved 'REINSTALL'
  # rollback về bản mốc
  Kill-App
  $un = (Get-ChildItem -LiteralPath $inst2 -Filter 'Uninstall*.exe' | Select-Object -First 1).FullName
  [void](Run-Installer $un @('/S')); Start-Sleep 3
  $c = Run-Installer $SetupOld @('/S', "/D=$inst2")
  Add-R 'P2.ROLLBACK.EXIT' ($c -eq 0 -and (Test-Path $exe2)) "rollback về v$BaselineVersion exit=$c"
  Assert-Preserved 'ROLLBACK'
  Add-R 'P2.ROLLBACK.DPAPI_DECRYPT' ((& $dpDec) -eq 'True') 'blob DPAPI giải mã được sau rollback'
  [void](Run-Installer (Get-ChildItem -LiteralPath $inst2 -Filter 'Uninstall*.exe' | Select-Object -First 1).FullName @('/S'))
}
Kill-App

# ───── Pha 3: Portable phát hành ─────
Phase 'P3.PORTABLE' {
  $pd = Join-Path $root 'portable'; New-Item -ItemType Directory -Force -Path $pd | Out-Null
  $pe = Join-Path $pd (Split-Path $PortNew -Leaf); Copy-Item $PortNew $pe
  $profile = Join-Path $pd 'VCCost-data'
  $g = Smoke-Gate $pe $profile 'portable'
  Add-R 'P3.PORTABLE.GATE' ($g.exit -ne 0 -and $g.result.licenseRequired -and !(Test-Path (Join-Path $profile 'data\app.db'))) "exit=$($g.exit) licenseRequired=$($g.result.licenseRequired)"
  foreach ($flag in @('--qa-check', '--qa-auth-enable', '--qa-login')) {
    $p = Start-Process -FilePath $pe -ArgumentList $flag -WindowStyle Hidden -PassThru -Wait
    Add-R "P3.PORTABLE.QA.$flag" ($p.ExitCode -eq 2) "exit=$($p.ExitCode)"
  }
  Remove-Item Env:VCCOST_DATA_DIR -ErrorAction SilentlyContinue
}

# ───── Pha 4: Windows Standard User thật (W11-SU & W08 ACL/LogonUser) ─────
Phase 'P4.STANDARD_USER' {
  $user = 'vccaudit' + (Get-Random -Max 9999); $pw = ('Aa1!' + [guid]::NewGuid().ToString('N').Substring(0,16))
  $account = New-LocalUser -Name $user -Password (ConvertTo-SecureString $pw -AsPlainText -Force) -PasswordNeverExpires
  $script:auditBatchRight = $false
  Add-LocalGroupMember -Group 'Users' -Member $user -ErrorAction SilentlyContinue
  Add-R 'P4.SU.CREATE' ([bool](Get-LocalUser -Name $user)) "tạo $user"
  $isAdmin = (net localgroup Administrators) -match [regex]::Escape($user)
  Add-R 'P4.SU.NOT_ADMIN' (-not $isAdmin) 'tài khoản không thuộc BUILTIN\Administrators'
  $share = Join-Path $env:PUBLIC ('vccost-audit-su-' + (Get-Random -Max 9999))
  $adminRoot = Join-Path $env:PUBLIC ('vccost-audit-admin-' + (Get-Random -Max 9999))
  New-Item -ItemType Directory -Force -Path $share, "$share\appdata", "$share\localappdata", "$share\temp", $adminRoot | Out-Null
  try {
    icacls $share /grant "${user}:(OI)(CI)F" | Out-Null
    $acl = Get-Acl -LiteralPath $adminRoot
    $acl.SetAccessRuleProtection($true, $false)
    $acl.AddAccessRule((New-Object System.Security.AccessControl.FileSystemAccessRule('BUILTIN\Administrators', 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')))
    $acl.AddAccessRule((New-Object System.Security.AccessControl.FileSystemAccessRule('NT AUTHORITY\SYSTEM', 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')))
    Set-Acl -LiteralPath $adminRoot -AclObject $acl
    Set-Content -Path (Join-Path $adminRoot 'owner-state.txt') -Value 'ADMIN_ONLY' -Encoding ascii

    Copy-Item $SetupNew (Join-Path $share 'Setup.exe'); icacls (Join-Path $share 'Setup.exe') /grant "${user}:RX" | Out-Null
    $sec = ConvertTo-SecureString $pw -AsPlainText -Force; $cred = New-Object Management.Automation.PSCredential(".\$user", $sec)
    function Run-SU([string]$Exe, [string[]]$ArgList, [string]$Tag) {
      $o = Join-Path $share "$Tag.out"; $e = Join-Path $share "$Tag.err"
      $p = Start-Process -FilePath $Exe -ArgumentList $ArgList -Credential $cred -LoadUserProfile -WorkingDirectory $share -PassThru -Wait -WindowStyle Hidden -RedirectStandardOutput $o -RedirectStandardError $e
      return $p.ExitCode
    }
    $probe = Join-Path $share 'probe.ps1'
    Set-Content $probe @"
`$pf = Join-Path `$env:ProgramFiles 'vccaudit-probe'
try { New-Item -ItemType Directory -Path `$pf -ErrorAction Stop | Out-Null; 'WRITE_PF=ALLOWED' } catch { 'WRITE_PF=DENIED' }
try { Get-Content -LiteralPath '$adminRoot\owner-state.txt' -ErrorAction Stop | Out-Null; 'READ_ADMIN_ACL=ALLOWED' } catch { 'READ_ADMIN_ACL=DENIED' }
`$tok = [Security.Principal.WindowsIdentity]::GetCurrent()
'ADMIN_ROLE=' + ([Security.Principal.WindowsPrincipal]`$tok).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
'USER=' + `$tok.Name
"@
    icacls $probe /grant "${user}:R" | Out-Null
    $c = Run-SU 'powershell.exe' @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $probe) 'probe'
    $txt = (Get-Content (Join-Path $share 'probe.out') -Raw -ErrorAction SilentlyContinue)
    Add-R 'P4.SU.PROGRAMFILES_DENIED' ($txt -match 'WRITE_PF=DENIED' -and $txt -match 'ADMIN_ROLE=False') ($txt -replace '\s+', ' ')
    Add-R 'P4.W08.ACL_DENIED' ($txt -match 'READ_ADMIN_ACL=DENIED') ($txt -replace '\s+', ' ')

    $taskAccount = "$env:COMPUTERNAME\$user"
    function Run-BatchSU([string]$Mode) {
      if (-not $script:auditBatchRight) {
        Add-Type -Path (Join-Path $PSScriptRoot 'audit-batch-logon.cs')
        [AuditBatchLogon]::Set($account.SID.Value, $true)
        $script:auditBatchRight = $true
      }
      $tn = 'VCCAuditSU_' + [guid]::NewGuid().ToString('N')
      $scriptFile = Join-Path $share 'batch.ps1'
      $marker = Join-Path $share "batch-$Mode.txt"
      Set-Content -LiteralPath $scriptFile -Encoding UTF8 @'
param([string]$Mode, [string]$ExpectedSid, [string]$AdminRoot)
$ErrorActionPreference = 'Stop'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if ($identity.User.Value -ne $ExpectedSid -or $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 80 }
$pf = Join-Path $env:ProgramFiles ("vccaudit-" + [guid]::NewGuid().ToString('N'))
try {
  New-Item -ItemType Directory -Path $pf -ErrorAction Stop | Out-Null
  Remove-Item -LiteralPath $pf -ErrorAction SilentlyContinue
  exit 81
} catch [UnauthorizedAccessException] {}
try {
  Get-Content -LiteralPath (Join-Path $AdminRoot 'owner-state.txt') -ErrorAction Stop | Out-Null
  exit 82
} catch [UnauthorizedAccessException] {}
Set-Content -LiteralPath (Join-Path $PSScriptRoot "batch-$Mode.txt") -Value 'ADMIN_ROLE=False WRITE_PF=DENIED READ_ADMIN_ACL=DENIED'
$env:APPDATA = Join-Path $PSScriptRoot 'appdata'
$env:LOCALAPPDATA = Join-Path $PSScriptRoot 'localappdata'
$env:TEMP = $env:TMP = Join-Path $PSScriptRoot 'temp'
$opts = @{
  FilePath = Join-Path $PSScriptRoot 'app\VC Cost.exe'
  WorkingDirectory = $PSScriptRoot
  PassThru = $true
  Wait = $true
  RedirectStandardError = Join-Path $PSScriptRoot "batch-$Mode.err"
}
if ($Mode -eq 'gate') {
  $env:VCCOST_SMOKE = '1'
  $env:VCCOST_SMOKE_OUT = Join-Path $PSScriptRoot 'su-gate.json'
  $env:VCCOST_DATA_DIR = Join-Path $PSScriptRoot 'su-data'
} else { $opts.ArgumentList = '--qa-check' }
exit ((Start-Process @opts).ExitCode)
'@
      $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$scriptFile`" $Mode $($account.SID.Value) `"$adminRoot`"" -WorkingDirectory $share
      $principal = New-ScheduledTaskPrincipal -UserId $taskAccount -LogonType Password -RunLevel Limited
      $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
      $definition = New-ScheduledTask -Action $action -Principal $principal -Settings $settings
      $code = $null
      try {
        Register-ScheduledTask -TaskName $tn -InputObject $definition -User $taskAccount -Password $pw | Out-Null
        $initial = (Get-ScheduledTaskInfo -TaskName $tn).LastRunTime
        Start-ScheduledTask -TaskName $tn
        $deadline = (Get-Date).AddSeconds(75)
        do {
          Start-Sleep -Milliseconds 500
          $state = (Get-ScheduledTask -TaskName $tn).State
          $info = Get-ScheduledTaskInfo -TaskName $tn
          if ($info.LastRunTime -ne $initial -and $state -ne 'Running' -and $state -ne 'Queued') {
            $code = $info.LastTaskResult
            break
          }
        } while ((Get-Date) -lt $deadline)
      } finally {
        Stop-ScheduledTask -TaskName $tn -ErrorAction SilentlyContinue
        Unregister-ScheduledTask -TaskName $tn -Confirm:$false -ErrorAction SilentlyContinue
      }
      $proof = Test-Path -LiteralPath $marker
      Write-Host "Standard User $Mode mechanism=Password/Limited code=$code tokenVerified=$proof"
      if ($null -eq $code) { throw "BLOCKED_ENV: ScheduledTask $Mode did not complete" }
      if (-not $proof) { throw "BLOCKED_ENV: ScheduledTask $Mode did not prove Standard User token (exit=$code)" }
      return $code
    }

    $suInst = Join-Path $share 'app'
    $c = Run-SU (Join-Path $share 'Setup.exe') @('/S', "/D=$suInst") 'setup'
    $suExe = Join-Path $suInst 'VC Cost.exe'
    Add-R 'P4.SU.SETUP.EXIT' ($c -eq 0 -and (Test-Path $suExe)) "cài vào thư mục người dùng exit=$c"
    if (Test-Path $suExe) {
      $suEnv = "set APPDATA=$share\appdata&& set LOCALAPPDATA=$share\localappdata&& set TEMP=$share\temp&& set TMP=$share\temp"
      Phase 'P4.SU.QA_CHECK' {
        $code = Run-SU 'cmd.exe' @('/c', "$suEnv&& `"$suExe`" --qa-check") 'qacheck'
        $mechanism = 'Credential'
        if ($code -eq -2147483645) { $code = Run-BatchSU 'qacheck'; $mechanism = 'Password/Limited' }
        Add-R 'P4.SU.QA_CHECK' ($code -eq 2) "mechanism=$mechanism exit=$code expected=2"
      }
      Phase 'P4.SU.GATE' {
        $sp = Join-Path $share 'su-gate.json'
        $code = Run-SU 'cmd.exe' @('/c', "$suEnv&& set VCCOST_SMOKE=1&& set VCCOST_SMOKE_OUT=$sp&& set VCCOST_DATA_DIR=$share\su-data&& `"$suExe`"") 'gate'
        $mechanism = 'Credential'
        if ($code -eq -2147483645 -and -not (Test-Path $sp)) { $code = Run-BatchSU 'gate'; $mechanism = 'Password/Limited' }
        $gr = if (Test-Path $sp) { Get-Content $sp -Raw | ConvertFrom-Json } else { $null }
        $dbCreated = Test-Path "$share\su-data\data\app.db"
        Add-R 'P4.SU.GATE' ($code -eq 1 -and $gr -and $gr.licenseRequired -eq $true -and -not $dbCreated) "mechanism=$mechanism exit=$code licenseRequired=$($gr.licenseRequired) appDbCreated=$dbCreated"
      }
      Copy-Item "$share\*.err" $OutDir -ErrorAction SilentlyContinue
      $un = (Get-ChildItem -LiteralPath $suInst -Filter 'Uninstall*.exe' | Select-Object -First 1).FullName
      $c = Run-SU $un @('/S') 'uninstall'; Start-Sleep 3
      Add-R 'P4.SU.UNINSTALL' ($c -eq 0) "exit=$c"
    }

    # W08 LogonUser: sai mật khẩu bị chặn + SID Standard User không phải owner bị chặn
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Security.Principal;
public static class AuditW08Logon {
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool LogonUser(string u, string d, string p, int lt, int lp, out IntPtr tok);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  public static string TryLogon(string u, string p) {
    IntPtr t = IntPtr.Zero;
    if (!LogonUser(u, ".", p, 2, 0, out t)) return null;
    try { using (var id = new WindowsIdentity(t)) return id.User.Value; }
    finally { if (t != IntPtr.Zero) CloseHandle(t); }
  }
}
'@
    $wrongSid = [AuditW08Logon]::TryLogon($user, 'WrongPass!999')
    $stdSid = [AuditW08Logon]::TryLogon($user, $pw)
    $ownerSid = (Get-Acl -LiteralPath $adminRoot).GetOwner([System.Security.Principal.SecurityIdentifier]).Value
    Add-R 'P4.W08.WRONG_PASS_DENIED' ($null -eq $wrongSid) "wrongPassRejected=$($null -eq $wrongSid)"
    Add-R 'P4.W08.NON_OWNER_DENIED' ($null -ne $stdSid -and $stdSid -ne $ownerSid) "stdSid=$stdSid ownerSid=$ownerSid"
  } finally {
    try {
      if ($script:auditBatchRight) { [AuditBatchLogon]::Set($account.SID.Value, $false) }
    } finally {
      Remove-LocalUser -Name $user -ErrorAction SilentlyContinue
    }
    Remove-Item -LiteralPath $share, $adminRoot -Recurse -Force -ErrorAction SilentlyContinue
  }
}

Kill-App
Remove-Item -LiteralPath $appData, $licDir -Recurse -Force -ErrorAction SilentlyContinue   # hồ sơ này do script tạo (đã chặn nếu có sẵn từ trước)
$ok = -not ($script:R | Where-Object { -not $_.ok })
@{ version = $Version; ok = $ok; setupSha = (Sha $SetupNew); portableSha = (Sha $PortNew); results = $script:R } | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $OutDir 'audit-released-exe.json') -Encoding utf8
Write-Host ("TỔNG: {0} pha, {1} FAIL" -f $script:R.Count, @($script:R | Where-Object { -not $_.ok }).Count)
exit $(if ($ok) { 0 } else { 1 })
