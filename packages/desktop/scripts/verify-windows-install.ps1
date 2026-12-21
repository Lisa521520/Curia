# Modified for Curia; see MODIFICATIONS.md.
# Post-install / post-upgrade verification: NSIS silent installs can leave a half-install (files
# copied but registry / shortcuts skipped). Check the registry the upgrade chain reads, the
# install-ok marker written by build/installer.nsh, and optionally the payload hashes.
# Usage: powershell -File verify-windows-install.ps1 [-InstallDir <dir>] [-Version <ver>] [-PayloadSums <file>]
param(
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\Curia'),
  [string]$Version = '',
  [string]$PayloadSums = ''
)
$ErrorActionPreference = 'Stop'
$fail = 0
function Check([bool]$ok, [string]$label) {
  if ($ok) { Write-Output "PASS $label" } else { Write-Output "FAIL $label"; $script:fail = 1 }
}

if ($Version -eq '' -and (Test-Path (Join-Path $InstallDir 'install-ok.txt'))) {
  $Version = (Get-Content (Join-Path $InstallDir 'install-ok.txt') -First 1).Trim()
}
Check (Test-Path (Join-Path $InstallDir 'Curia.exe')) 'Curia.exe present'
Check (Test-Path (Join-Path $InstallDir 'install-ok.txt')) 'install-ok marker present'

$key = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue |
  ForEach-Object { Get-ItemProperty $_.PSPath } |
  Where-Object { $_.DisplayName -match '^Curia' -and $_.InstallLocation -eq $InstallDir } |
  Select-Object -First 1
Check ($null -ne $key) 'uninstall registry key points at InstallDir'
if ($key) {
  Check ($key.DisplayVersion -eq $Version) "registry DisplayVersion == $Version (got $($key.DisplayVersion))"
  Check (Test-Path ($key.UninstallString -replace '^"([^"]+)".*$', '$1')) 'uninstaller executable present'
}

if ($PayloadSums -ne '' -and (Test-Path $PayloadSums)) {
  $bad = 0
  foreach ($line in Get-Content $PayloadSums) {
    if ($line -match '^([0-9a-f]{64})\s+(.+)$') {
      $fp = Join-Path $InstallDir ($Matches[2] -replace '/', '\')
      if (-not (Test-Path $fp)) { $bad++; continue }
      if ((Get-FileHash $fp -Algorithm SHA256).Hash.ToLower() -ne $Matches[1]) { $bad++ }
    }
  }
  Check ($bad -eq 0) "payload hashes match ($bad bad)"
}

if ($fail) { Write-Output 'INSTALL VERIFICATION FAILED'; exit 1 }
Write-Output 'INSTALL VERIFICATION OK'
exit 0
