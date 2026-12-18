# Installs VB for the current user without touching an existing VirtualBrowser
# installation or its data. Existing VirtualBrowser data is imported by VB on
# first launch (read-only on the old data).
$ErrorActionPreference = "Stop"

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$installDir = Join-Path $env:LOCALAPPDATA "Programs\VB"

Write-Host "Installing VB to $installDir ..."
New-Item -ItemType Directory -Force -Path $installDir | Out-Null
Copy-Item -Path (Join-Path $here "*") -Destination $installDir -Recurse -Force

# Remove stale install markers if any
$vbs = Join-Path $installDir "VB.vbs"
if (-not (Test-Path $vbs)) { throw "VB.vbs missing after copy" }

function New-Shortcut($path, $target, $arguments, $icon) {
  $shell = New-Object -ComObject WScript.Shell
  $sc = $shell.CreateShortcut($path)
  $sc.TargetPath = $target
  $sc.Arguments = $arguments
  $sc.WorkingDirectory = $installDir
  if ($icon) { $sc.IconLocation = $icon }
  $sc.Save()
}

$wscript = Join-Path $env:WINDIR "System32\wscript.exe"
$desktop = [Environment]::GetFolderPath("Desktop")
$startMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
New-Shortcut (Join-Path $desktop "VB.lnk") $wscript "`"$vbs`"" (Join-Path $installDir "ui\server\favicon.ico")
New-Shortcut (Join-Path $startMenu "VB.lnk") $wscript "`"$vbs`"" (Join-Path $installDir "ui\server\favicon.ico")

# Per-user uninstall entry
$regPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\VB"
New-Item -Path $regPath -Force | Out-Null
Set-ItemProperty -Path $regPath -Name "DisplayName" -Value "VB"
Set-ItemProperty -Path $regPath -Name "InstallLocation" -Value $installDir
Set-ItemProperty -Path $regPath -Name "DisplayIcon" -Value (Join-Path $installDir "ui\server\favicon.ico")
Set-ItemProperty -Path $regPath -Name "UninstallString" -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$installDir\uninstall.ps1`""
Set-ItemProperty -Path $regPath -Name "NoModify" -Value 1 -Type DWord
Set-ItemProperty -Path $regPath -Name "NoRepair" -Value 1 -Type DWord

Write-Host ""
Write-Host "VB installed."
Write-Host "Your original VirtualBrowser data is left untouched; VB imports it on first launch."
Write-Host "Data directory: $env:LOCALAPPDATA\VB"
Write-Host "Launch VB from the desktop shortcut."
