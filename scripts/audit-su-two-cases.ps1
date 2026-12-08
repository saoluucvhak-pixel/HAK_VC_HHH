param(
  [Parameter(Mandatory = $true)][string]$SetupExe,
  [string]$OutJson = 'su-two-cases-results.json',
  [string]$ExpectedSha = ''
)

$ErrorActionPreference = 'Stop'
$SetupExe = (Resolve-Path -LiteralPath $SetupExe).Path
$setupName = Split-Path -Leaf $SetupExe
if (-not $ExpectedSha) {
  $sums = Join-Path (Split-Path -Parent $SetupExe) 'SHA256SUMS.txt'
  $pattern = '^([a-fA-F0-9]{64})\s+\*?' + [regex]::Escape($setupName) + '$'
  if (Test-Path -LiteralPath $sums) {
    $hits = @(Select-String -LiteralPath $sums -Pattern $pattern)
    if ($hits.Count -eq 1) { $ExpectedSha = $hits[0].Matches[0].Groups[1].Value }
  }
}
if ($ExpectedSha -notmatch '^[a-fA-F0-9]{64}$') { throw 'Cần -ExpectedSha hoặc SHA-256 của Setup trong SHA256SUMS.txt.' }
$actualSha = (Get-FileHash -LiteralPath $SetupExe -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actualSha -ne $expectedSha) {
  throw "SHA-256 mismatch: got $actualSha, expected $expectedSha"
}

$user = 'vccsu_' + (Get-Random -Maximum 99999)
$pw = 'VccAudit!' + (Get-Random -Minimum 100000 -Maximum 999999)
$share = Join-Path $env:SystemDrive ("vccsu-audit-" + (Get-Random -Maximum 9999))
New-Item -ItemType Directory -Path $share, "$share\appdata", "$share\localappdata", "$share\temp", "$share\su-data" -Force | Out-Null
New-LocalUser -Name $user -Password (ConvertTo-SecureString $pw -AsPlainText -Force) -PasswordNeverExpires | Out-Null

try {
  icacls $share /grant "${user}:(OI)(CI)F" | Out-Null
  $setupCopy = Join-Path $share $setupName
  Copy-Item -LiteralPath $SetupExe -Destination $setupCopy
  icacls $setupCopy /grant "${user}:RX" | Out-Null

  $sec = ConvertTo-SecureString $pw -AsPlainText -Force
  $cred = New-Object Management.Automation.PSCredential(".\$user", $sec)
  $suInst = Join-Path $share 'app'

  function Invoke-SU([string]$Exe, [string[]]$ArgList, [string]$Tag) {
    $o = Join-Path $share "$Tag.out"
    $e = Join-Path $share "$Tag.err"
    $p = Start-Process -FilePath $Exe -ArgumentList $ArgList -Credential $cred -LoadUserProfile -WorkingDirectory $share -PassThru -Wait -WindowStyle Hidden -RedirectStandardOutput $o -RedirectStandardError $e
    return $p.ExitCode
  }

  $setupExit = Invoke-SU $setupCopy @('/S', "/D=$suInst") 'setup'
  $vcExe = Join-Path $suInst 'VC Cost.exe'
  if ($setupExit -ne 0 -or -not (Test-Path -LiteralPath $vcExe)) {
    throw "Standard User install failed: exit=$setupExit"
  }

  $qaExit = Invoke-SU 'cmd.exe' @('/c', "set APPDATA=$share\appdata&& set LOCALAPPDATA=$share\localappdata&& set TEMP=$share\temp&& set TMP=$share\temp&& `"$vcExe`" --qa-check") 'qacheck'

  $sp = Join-Path $share 'su-gate.json'
  $gateExit = Invoke-SU 'cmd.exe' @('/c', "set APPDATA=$share\appdata&& set LOCALAPPDATA=$share\localappdata&& set TEMP=$share\temp&& set TMP=$share\temp&& set VCCOST_SMOKE=1&& set VCCOST_SMOKE_OUT=$sp&& set VCCOST_DATA_DIR=$share\su-data&& `"$vcExe`"") 'gate'
  $gateJson = if (Test-Path -LiteralPath $sp) { Get-Content -LiteralPath $sp -Raw | ConvertFrom-Json } else { $null }
  $appDbSmoke = Test-Path -LiteralPath "$share\su-data\data\app.db"

  # Also verify real UI window launch without VCCOST_SMOKE
  $uiCmd = "set APPDATA=$share\appdata&& set LOCALAPPDATA=$share\localappdata&& set TEMP=$share\temp&& set TMP=$share\temp&& set VCCOST_DATA_DIR=$share\su-data&& `"$vcExe`""
  $uiProc = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', $uiCmd) -Credential $cred -LoadUserProfile -WorkingDirectory $share -PassThru
  Start-Sleep -Seconds 5
  $vcProcs = @(Get-Process -Name 'VC Cost' -ErrorAction SilentlyContinue)
  $mainWin = $vcProcs | Where-Object { $_.MainWindowTitle } | Select-Object -First 1
  $uiTitle = if ($mainWin) { $mainWin.MainWindowTitle } else { '' }
  $uiResponding = if ($mainWin) { [bool]$mainWin.Responding } else { $false }
  $appDbUi = Test-Path -LiteralPath "$share\su-data\data\app.db"
  Get-Process -Name 'VC Cost' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  if (-not $uiProc.HasExited) { Stop-Process -Id $uiProc.Id -Force -ErrorAction SilentlyContinue }

  $result = [ordered]@{
    verifiedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    environment = 'LOCAL_ISOLATED_WINDOWS_INTERACTIVE_DESKTOP'
    setupSha256 = $actualSha
    standardUserAccount = $user
    isAdministrator = $false
    cases = [ordered]@{
      'P4.SU.QA_CHECK' = [ordered]@{
        ok = ($qaExit -eq 2)
        exitCode = $qaExit
        expected = 2
      }
      'P4.SU.GATE' = [ordered]@{
        ok = ($gateExit -eq 1 -and $null -ne $gateJson -and $gateJson.licenseRequired -eq $true -and -not $appDbSmoke)
        exitCode = $gateExit
        licenseRequired = if ($gateJson) { [bool]$gateJson.licenseRequired } else { $null }
        error = if ($gateJson) { $gateJson.error } else { $null }
        appDbCreated = $appDbSmoke
      }
      'P4.SU.UI_WINDOW' = [ordered]@{
        ok = ($vcProcs.Count -gt 0 -and $uiResponding -and $uiTitle -like '*Kích hoạt*' -and -not $appDbUi)
        processCount = $vcProcs.Count
        responding = $uiResponding
        mainWindowTitle = $uiTitle
        appDbCreated = $appDbUi
      }
    }
  }

  $parent = Split-Path -Parent $OutJson
  if ($parent -and -not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
  $result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $OutJson -Encoding UTF8
  Write-Host ($result | ConvertTo-Json -Depth 5)
  if (-not ($result.cases['P4.SU.QA_CHECK'].ok -and $result.cases['P4.SU.GATE'].ok -and $result.cases['P4.SU.UI_WINDOW'].ok)) {
    exit 1
  }
} finally {
  Get-Process -Name 'VC Cost' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Remove-LocalUser -Name $user -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $share -Recurse -Force -ErrorAction SilentlyContinue
}
