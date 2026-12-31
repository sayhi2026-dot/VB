'use strict'

// Windows Defender Firewall shows a "Windows Security Alert" dialog when a
// Chromium executable binds a listening socket (historically mDNS UDP 5353).
// The dialog's taskbar button uses a magnifier-like icon and lingers after the
// environment window is closed, which users perceive as a stuck VB icon.
// New launches disable mDNS, but alerts left over from older versions (or any
// other firewall prompt for our browser executable) are closed automatically:
// only dialogs that mention VirtualBrowser / vb-browser are touched, and the
// Cancel button is clicked so no firewall permission is ever granted.

const { spawn } = require('child_process')

function buildScript(parentPid) {
  return `
$code = @'
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class VbAlertCleaner {
  private delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent, EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] private static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr LoadImage(IntPtr hinst, string name, uint type, int cx, int cy, uint flags);
  private static string g_iconPath = "";
  private static IntPtr g_big = IntPtr.Zero;
  private static IntPtr g_small = IntPtr.Zero;

  public static void Init(string iconPath) {
    g_iconPath = iconPath ?? "";
  }

  private static bool IsOurWindowProcess(uint pid) {
    try {
      Process p = Process.GetProcessById((int)pid);
      string f = p.MainModule.FileName;
      if (string.IsNullOrEmpty(f)) return false;
      string lower = f.ToLowerInvariant();
      return lower.IndexOf("\\\\programs\\\\vb\\\\", StringComparison.OrdinalIgnoreCase) >= 0;
    } catch { return false; }
  }

  private static void FixWindowIcons() {
    if (string.IsNullOrEmpty(g_iconPath) || !File.Exists(g_iconPath)) return;
    if (g_big == IntPtr.Zero) g_big = LoadImage(IntPtr.Zero, g_iconPath, 1, 0, 0, 0x10);
    if (g_small == IntPtr.Zero) g_small = LoadImage(IntPtr.Zero, g_iconPath, 1, 32, 32, 0x10);
    if (g_big == IntPtr.Zero && g_small == IntPtr.Zero) return;
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h)) return true;
      StringBuilder cn = new StringBuilder(128);
      GetClassName(h, cn, cn.Capacity);
      if (cn.ToString().IndexOf("Chrome_WidgetWin_", StringComparison.OrdinalIgnoreCase) != 0) return true;
      uint pid;
      GetWindowThreadProcessId(h, out pid);
      if (!IsOurWindowProcess(pid)) return true;
      if (g_small != IntPtr.Zero) SendMessage(h, 0x0080, IntPtr.Zero, g_small);
      if (g_big != IntPtr.Zero) SendMessage(h, 0x0080, (IntPtr)1, g_big);
      return true;
    }, IntPtr.Zero);
  }

  private static bool MentionsOurApp(string text) {
    if (string.IsNullOrEmpty(text)) return false;
    return text.IndexOf("VirtualBrowser", StringComparison.OrdinalIgnoreCase) >= 0
        || text.IndexOf("Virtual Browser", StringComparison.OrdinalIgnoreCase) >= 0
        || text.IndexOf("vb-browser", StringComparison.OrdinalIgnoreCase) >= 0;
  }

  private static void CloseAlerts() {
    EnumWindows(delegate(IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h)) return true;
      StringBuilder tb = new StringBuilder(512);
      GetWindowText(h, tb, tb.Capacity);
      string title = tb.ToString();
      bool alertTitle = title.IndexOf("Security Alert", StringComparison.OrdinalIgnoreCase) >= 0
        || title.IndexOf("安全中心警报", StringComparison.OrdinalIgnoreCase) >= 0
        || title.IndexOf("安全警报", StringComparison.OrdinalIgnoreCase) >= 0
        || title.IndexOf("Firewall", StringComparison.OrdinalIgnoreCase) >= 0;
      if (!alertTitle) return true;

      StringBuilder all = new StringBuilder();
      EnumChildWindows(h, delegate(IntPtr c, IntPtr l2) {
        StringBuilder t = new StringBuilder(2048);
        GetWindowText(c, t, t.Capacity);
        all.Append(t.ToString()).Append("|");
        return true;
      }, IntPtr.Zero);
      if (!MentionsOurApp(all.ToString())) return true;

      bool clicked = false;
      EnumChildWindows(h, delegate(IntPtr c, IntPtr l2) {
        StringBuilder cn = new StringBuilder(128);
        GetClassName(c, cn, cn.Capacity);
        if (string.Equals(cn.ToString(), "Button", StringComparison.OrdinalIgnoreCase)) {
          StringBuilder t = new StringBuilder(256);
          GetWindowText(c, t, t.Capacity);
          string s = t.ToString();
          if (s.IndexOf("取消", StringComparison.OrdinalIgnoreCase) >= 0
              || s.IndexOf("Cancel", StringComparison.OrdinalIgnoreCase) >= 0) {
            PostMessage(c, 0x00F5, IntPtr.Zero, IntPtr.Zero); // BM_CLICK
            clicked = true;
          }
        }
        return true;
      }, IntPtr.Zero);
      if (!clicked) PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero); // WM_CLOSE
      return true;
    }, IntPtr.Zero);
  }

  public static void Watch(int parentPid) {
    while (true) {
      try { Process.GetProcessById(parentPid); }
      catch { return; }
      try { CloseAlerts(); } catch { }
      try { FixWindowIcons(); } catch { }
      Thread.Sleep(1000);
    }
  }
}
'@
Add-Type -TypeDefinition $code -Language CSharp
[VbAlertCleaner]::Init($env:VB_ICON_PATH)
[VbAlertCleaner]::Watch(${Number(parentPid)})
`
}

function start(parentPid, iconPath) {
  if (process.platform !== 'win32') return null
  if (process.env.VB_DISABLE_ALERT_CLEANER === '1') return null
  try {
    const script = buildScript(parentPid)
    const encoded = Buffer.from(script, 'utf16le').toString('base64')
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true, stdio: 'ignore', env: { ...process.env, VB_ICON_PATH: iconPath || '' } }
    )
    child.on('error', () => {})
    if (typeof child.unref === 'function') child.unref()
    return child
  } catch (e) {
    return null
  }
}

module.exports = { start, buildScript }
