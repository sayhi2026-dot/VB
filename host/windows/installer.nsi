Unicode true
!include "MUI2.nsh"

!ifndef SRC
  !define SRC "dist\VB"
!endif
!ifndef OUT
  !define OUT "dist\VB-Setup.exe"
!endif
!ifndef HERE
  !define HERE "."
!endif
!ifndef VERSION
  !define VERSION "0.25.0"
!endif

!define APPNAME "Virtual Browser"
!define MUI_ICON "${SRC}\ui\server\favicon.ico"
!define MUI_UNICON "${SRC}\ui\server\favicon.ico"
Name "${APPNAME}"
Caption "${APPNAME} 安装"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\VB"
InstallDirRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\VB" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUnInstDetails show

!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"

Section "Virtual Browser" SecMain
  SectionIn RO
  InitPluginsDir
  File /oname=$PLUGINSDIR\stop-vb.ps1 "${HERE}\stop-vb.ps1"
  DetailPrint "正在关闭正在运行的 VB..."
  nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PLUGINSDIR\stop-vb.ps1" "$INSTDIR"'
  Sleep 800
  Delete "$LOCALAPPDATA\VB\ui-url.txt"

  ; Remove previous vb-browser executables so stale copies/icon cache
  ; entries aren't picked after an in-place upgrade.
  SetOutPath "$INSTDIR\runtime\chrome-win64"
  Delete "$INSTDIR\runtime\chrome-win64\vb-browser*.exe"

  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"

  CreateDirectory "$SMPROGRAMS"
  CreateShortCut "$DESKTOP\VB.lnk" "$WINDIR\System32\wscript.exe" '"$INSTDIR\VB.vbs"' "$INSTDIR\ui\server\favicon.ico"
  CreateShortCut "$SMPROGRAMS\VB.lnk" "$WINDIR\System32\wscript.exe" '"$INSTDIR\VB.vbs"' "$INSTDIR\ui\server\favicon.ico"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  ; Refresh Explorer's icon cache so the new environment-browser taskbar icon
  ; shows immediately after an upgrade.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  IfFileExists "$WINDIR\System32\ie4uinit.exe" 0 iconRefreshDone
  nsExec::ExecToLog '"$WINDIR\System32\ie4uinit.exe" -show'
  iconRefreshDone:

  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\VB" "DisplayName" "${APPNAME} (VB)"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\VB" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\VB" "Publisher" "VB open-source"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\VB" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\VB" "DisplayIcon" "$INSTDIR\ui\server\favicon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\VB" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\VB" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\VB" "NoRepair" 1
SectionEnd

Section "Uninstall"
  InitPluginsDir
  File /oname=$PLUGINSDIR\stop-vb.ps1 "${HERE}\stop-vb.ps1"
  nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PLUGINSDIR\stop-vb.ps1" "$INSTDIR"'
  Sleep 500
  Delete "$DESKTOP\VB.lnk"
  Delete "$SMPROGRAMS\VB.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\VB"
  RMDir /r "$INSTDIR"
  ; %LOCALAPPDATA%\VB (user data) and original VirtualBrowser data are kept.
SectionEnd
