# Removes the VB program. User data in %LOCALAPPDATA%\VB is kept on purpose.
$ErrorActionPreference = "SilentlyContinue"
$installDir = Join-Path $env:LOCALAPPDATA "Programs\VB"
$desktop = [Environment]::GetFolderPath("Desktop")
$startMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"

# Stop running VB host/browser processes started from this folder only.
Get-CimInstance Win32_Process | Where-Object {
  $_.CommandLine -and ($_.CommandLine -like "*$installDir*" -or $_.CommandLine -like "*\VB\profiles\env-*" -or $_.CommandLine -like "*\VB\ui-profile*")
} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

Start-Sleep -Milliseconds 500
Remove-Item (Join-Path $desktop "VB.lnk") -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $startMenu "VB.lnk") -Force -ErrorAction SilentlyContinue
Remove-Item "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\VB" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item $installDir -Recurse -Force -ErrorAction SilentlyContinue

Write-Host "VB removed. Your data in $env:LOCALAPPDATA\VB was kept."
