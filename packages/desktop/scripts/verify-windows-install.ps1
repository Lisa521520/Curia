# Modified for Curia; see MODIFICATIONS.md.
# Post-install / post-upgrade verification: NSIS silent installs can leave a half-install (files
# copied but registry / shortcuts skipped). Check the registry the upgrade chain reads, the
# install-ok marker written by build/installer.nsh, and optionally the payload hashes.
# The installer can be per-user (HKCU) or per-machine (HKLM, including WOW6432Node), so the
# uninstall key is looked up in every uninstall root. Without -InstallDir, an existing Curia
# registration (per-user first, then per-machine) chooses the directory; otherwise the per-user
# default is used.
# Usage: powershell -File verify-windows-install.ps1 [-InstallDir <dir>] [-Version <ver>] [-PayloadSums <file>]
param(
  [string]$InstallDir = '',
  [string]$Version = '',
  [string]$PayloadSums = ''
)
$ErrorActionPreference = 'Stop'
$fail = 0
function Check([bool]$ok, [string]$label) {
  if ($ok) { Write-Output "PASS $label" } else { Write-Output "FAIL $label"; $script:fail = 1 }
}
function Normalize-Dir([string]$dir) {
  if ($null -eq $dir) { return '' }
  return $dir.Trim().Trim('"').TrimEnd('\')
}
function Get-UninstallRoots {
  # The 32-bit view is where a WOW64 installer's per-machine key can land; HKCU is checked
  # in both views so a per-user install is found from either PowerShell bitness.
  @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKCU:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
  )
}
function Find-CuriaUninstall([string]$dir) {
  $wanted = Normalize-Dir $dir
  foreach ($root in (Get-UninstallRoots)) {
    foreach ($entry in @(Get-ChildItem $root -ErrorAction SilentlyContinue)) {
      $props = Get-ItemProperty $entry.PSPath -ErrorAction SilentlyContinue
      if ($null -eq $props -or -not $props.DisplayName -or $props.DisplayName -notmatch '^Curia') { continue }
      if ($wanted -eq '' -and -not $props.InstallLocation) { continue }
      if ($wanted -ne '' -and (Normalize-Dir $props.InstallLocation) -ine $wanted) { continue }
      return $props
    }
  }
  return $null
}

if ($InstallDir -eq '') {
  $registered = Find-CuriaUninstall ''
  if ($registered -and $registered.InstallLocation) {
    $InstallDir = "$($registered.InstallLocation)"
  } else {
    $InstallDir = Join-Path $env:LOCALAPPDATA 'Programs\Curia'
  }
}
Write-Output "InstallDir: $InstallDir"

if ($Version -eq '' -and (Test-Path -LiteralPath (Join-Path $InstallDir 'install-ok.txt'))) {
  $Version = (Get-Content -LiteralPath (Join-Path $InstallDir 'install-ok.txt') -TotalCount 1).Trim()
}
Check (Test-Path -LiteralPath (Join-Path $InstallDir 'Curia.exe')) 'Curia.exe present'
Check (Test-Path -LiteralPath (Join-Path $InstallDir 'install-ok.txt')) 'install-ok marker present'

$key = Find-CuriaUninstall $InstallDir
Check ($null -ne $key) 'uninstall registry key points at InstallDir'
if ($key) {
  Check ($key.DisplayVersion -eq $Version) "registry DisplayVersion == $Version (got $($key.DisplayVersion))"
  $uninstaller = ''
  if ($key.UninstallString) { $uninstaller = ($key.UninstallString -replace '^"([^"]+)".*$', '$1').Trim() }
  Check ($uninstaller -ne '' -and (Test-Path -LiteralPath $uninstaller)) 'uninstaller executable present'
}

if ($PayloadSums -ne '' -and (Test-Path -LiteralPath $PayloadSums)) {
  $bad = 0
  foreach ($line in Get-Content -LiteralPath $PayloadSums) {
    if ($line -match '^([0-9a-f]{64})\s+(.+)$') {
      $fp = Join-Path $InstallDir ($Matches[2] -replace '/', '\')
      if (-not (Test-Path -LiteralPath $fp)) { $bad++; continue }
      if ((Get-FileHash -LiteralPath $fp -Algorithm SHA256).Hash.ToLower() -ne $Matches[1]) { $bad++ }
    }
  }
  Check ($bad -eq 0) "payload hashes match ($bad bad)"
}

if ($fail) { Write-Output 'INSTALL VERIFICATION FAILED'; exit 1 }
Write-Output 'INSTALL VERIFICATION OK'
exit 0
