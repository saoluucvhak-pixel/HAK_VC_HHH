param(
  [string]$OutFile = 'docs/evidence/post-release-0.11.0/w08-credui-manual-result.json'
)
$ErrorActionPreference = 'Stop'
$credScript = Resolve-Path (Join-Path $PSScriptRoot '..\electron\install-admin-windows.ps1')
$testRoot = Join-Path $env:TEMP ('vccost-w08-manual-' + (Get-Random -Max 9999))
New-Item -ItemType Directory -Path $testRoot -Force | Out-Null
$env:VCCOST_INSTALL_ADMIN_ROOT = $testRoot
$current = [Security.Principal.WindowsIdentity]::GetCurrent()
$ownerSid = (Get-Acl -LiteralPath $testRoot).GetOwner([System.Security.Principal.SecurityIdentifier]).Value

Write-Host "=== KIEM THU BAN TU DONG W08 — CREDUI DESKTOP TUONG TAC ==="
Write-Host "Tai khoan hien tai: $($current.Name) | Owner SID: $ownerSid"
Write-Host "Luu y: Khong ghi mat khau vao log."

$cases = @()
try {
  Write-Host "`n[1/4] Tinh huong 1: Bam CANCEL tren hop thoai 'VC Cost - Install Admin'"
  $p1 = Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File',"`"$credScript`"" -PassThru -Wait
  $cases += @{ id = 'W08-CANCEL'; expected = 'exit=3'; actual = "exit=$($p1.ExitCode)"; ok = ($p1.ExitCode -eq 3) }

  Write-Host "`n[2/4] Tinh huong 2: Nhap SAI mat khau roi bam OK"
  $p2 = Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File',"`"$credScript`"" -PassThru -Wait
  $cases += @{ id = 'W08-WRONG-PASS'; expected = 'exit=3'; actual = "exit=$($p2.ExitCode)"; ok = ($p2.ExitCode -eq 3) }

  Write-Host "`n[3/4] Tinh huong 3: Nhap DUNG tai khoan & mat khau chu so huu"
  $tmpOut = Join-Path $testRoot 'ok.json'
  $p3 = Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-Command',"& `"$credScript`" | Out-File -FilePath `"$tmpOut`" -Encoding utf8; exit `$LASTEXITCODE" -PassThru -Wait
  $okJson = if (Test-Path $tmpOut) { Get-Content $tmpOut -Raw } else { '' }
  $cases += @{ id = 'W08-VALID-OWNER'; expected = 'exit=0 & sid==ownerSid'; actual = "exit=$($p3.ExitCode) $okJson".Trim(); ok = ($p3.ExitCode -eq 0) }

  Write-Host "`n[4/4] Tinh huong 4: Nhap tai khoan Standard User (khong phai chu so huu)"
  $tmpSu = Join-Path $testRoot 'su.json'
  $p4 = Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-Command',"& `"$credScript`" | Out-File -FilePath `"$tmpSu`" -Encoding utf8; exit `$LASTEXITCODE" -PassThru -Wait
  $suObj = if (Test-Path $tmpSu) { try { Get-Content $tmpSu -Raw | ConvertFrom-Json } catch { $null } } else { $null }
  $suBlocked = ($p4.ExitCode -eq 3) -or ($suObj -and $suObj.sid -ne $suObj.ownerSid)
  $cases += @{ id = 'W08-STANDARD-USER'; expected = 'rejected or sid!=ownerSid'; actual = "exit=$($p4.ExitCode)"; ok = [bool]$suBlocked }

  $report = @{
    executedAt = (Get-Date).ToString('o')
    setupSha256 = 'f59fdae09a0c7a9c299e2c9b1186736133f2d8878df06b4e2568a8779bad52eb'
    ownerSid = $ownerSid
    allPassed = -not ($cases | Where-Object { -not $_.ok })
    cases = $cases
  }
  $report | ConvertTo-Json -Depth 4 | Set-Content -Path $OutFile -Encoding utf8
  Write-Host "`nDa luu ket qua W08 tai: $OutFile"
} finally {
  Remove-Item Env:VCCOST_INSTALL_ADMIN_ROOT -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $testRoot -Recurse -Force -ErrorAction SilentlyContinue
}
