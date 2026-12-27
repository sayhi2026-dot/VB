param([string]$InstallDir)
# Stops VB processes (console Electron, host node, environment Chromium) started
# from this install or using VB's own data directories. Never touches the
# original VirtualBrowser install or unrelated Chrome/Node/Electron processes.
$ErrorActionPreference = 'SilentlyContinue'
if (-not $InstallDir) { $InstallDir = Join-Path $env:LOCALAPPDATA 'Programs\VB' }
$dataDir = Join-Path $env:LOCALAPPDATA 'VB'
$install = $InstallDir.TrimEnd('\')
$data = $dataDir.TrimEnd('\')

Get-CimInstance Win32_Process | ForEach-Object {
  $p = $_
  if ($p.ProcessId -eq $PID) { return }
  $exe = [string]$p.ExecutablePath
  $cmd = [string]$p.CommandLine
  $hit = $false
  if ($exe -and ($exe.StartsWith($install, [System.StringComparison]::OrdinalIgnoreCase) -or $exe.StartsWith($data, [System.StringComparison]::OrdinalIgnoreCase))) { $hit = $true }
  if ($cmd) {
    if ($cmd.IndexOf($install, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { $hit = $true }
    if ($cmd.IndexOf($data + '\', [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { $hit = $true }
    if ($cmd -match '\\VB\\(profiles|ui-profile|ui-window|ui-url)') { $hit = $true }
  }
  if ($hit -and $p.ProcessId -ne 0) {
    & taskkill.exe /PID $p.ProcessId /T /F 2>$null | Out-Null
  }
}
Start-Sleep -Milliseconds 500
# Second pass for anything that spawned while the first pass was running.
Get-CimInstance Win32_Process | Where-Object {
  $_.ProcessId -ne $PID -and (
    ($_.ExecutablePath -and ($_.ExecutablePath.StartsWith($install, [System.StringComparison]::OrdinalIgnoreCase) -or $_.ExecutablePath.StartsWith($data, [System.StringComparison]::OrdinalIgnoreCase))) -or
    ($_.CommandLine -and ($_.CommandLine.IndexOf($install, [System.StringComparison]::OrdinalIgnoreCase) -ge 0 -or $_.CommandLine.IndexOf($data + '\', [System.StringComparison]::OrdinalIgnoreCase) -ge 0))
  )
} | ForEach-Object { & taskkill.exe /PID $_.ProcessId /T /F 2>$null | Out-Null }
