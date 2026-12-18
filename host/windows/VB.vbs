' Starts the VB open-source host without a console window.
' The node process writes its stdout/stderr to %LOCALAPPDATA%\VB\host.log;
' if it exits with an error, show a message box so problems are not silent.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
nodeExe = fso.BuildPath(appDir, "runtime\node.exe")
serverJs = fso.BuildPath(appDir, "server.js")

If Not fso.FileExists(nodeExe) Then
  MsgBox "Missing runtime\node.exe. Please reinstall VB.", 16, "VB"
  WScript.Quit 1
End If

dataDir = fso.BuildPath(sh.ExpandEnvironmentStrings("%LOCALAPPDATA%"), "VB")
If Not fso.FolderExists(dataDir) Then fso.CreateFolder(dataDir) End If
logFile = fso.BuildPath(dataDir, "host.log")

sh.CurrentDirectory = appDir
cmd = "cmd.exe /c """"" & nodeExe & """ """ & serverJs & """ >> """ & logFile & """ 2>&1"""
rc = sh.Run(cmd, 0, True)
If rc <> 0 Then
  MsgBox "VB failed to start (exit code " & rc & ")." & vbCrLf & _
         "Check " & logFile & " for details." & vbCrLf & _
         "The console port (17888) may already be in use.", 16, "VB"
End If
