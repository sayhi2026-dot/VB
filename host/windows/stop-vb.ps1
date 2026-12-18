param([string]$InstallDir)
# Stops only VB processes started from its own install/data dirs (safe upgrade).
if (-not $InstallDir) { return }
$ErrorActionPreference = SilentlyContinue
Get-CimInstance Win32_Process | Where-Object {
  ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($InstallDir, [System.StringComparison]::OrdinalIgnoreCase)) -or
  ($_.CommandLine -and $_.CommandLine.IndexOf($InstallDir, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) -or
  ($_.CommandLine -and $_.CommandLine -match '\\VB\\profiles\\env-') -or
  ($_.CommandLine -and $_.CommandLine -match '\\VB\\ui-profile')
} | ForEach-Object {
  Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}
