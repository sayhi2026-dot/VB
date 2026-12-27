// VB desktop console window (Electron). Keeps the control panel as a real
// desktop app with its own taskbar identity, like the original Virtual Browser
// Electron shell — separate from the Chromium environment windows.
const { app, BrowserWindow, shell } = require('electron')
const path = require('path')
const fs = require('fs')

const argUrl = process.argv.find(a => a.startsWith('--vb-url='))
const url = process.env.VB_UI_URL || (argUrl ? argUrl.slice('--vb-url='.length) : '')
try {
  app.setAppUserModelId('VB.DesktopConsole')
} catch (e) {
  // ignore
}
if (process.env.VB_UI_DATA_DIR) {
  try {
    app.setPath('userData', process.env.VB_UI_DATA_DIR)
  } catch (e) {
    // ignore
  }
}

// One console window per user: a second launch (desktop shortcut while
// minimized) restores and focuses the existing window instead of opening a
// new browser window.
if (!app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}

let win = null
function createWindow() {
  if (!url) {
    app.quit()
    return
  }
  const iconPath = path.join(__dirname, 'icon.ico')
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 980,
    minHeight: 620,
    show: false,
    backgroundColor: '#f5f6fa',
    title: 'Virtual Browser',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })
  win.setMenuBarVisibility(false)
  win.once('ready-to-show', () => win.show())
  win.loadURL(url)
  // External links (e.g. 检查更新 / start-page links) open in the default
  // browser, never inside the console window.
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:\/\//i.test(target)) shell.openExternal(target)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, target) => {
    try {
      const cur = new URL(win.webContents.getURL())
      const next = new URL(target)
      if (next.origin !== cur.origin) {
        event.preventDefault()
        if (/^https?:\/\//i.test(target)) shell.openExternal(target)
      }
    } catch (e) {
      // ignore
    }
  })
  win.on('closed', () => {
    win = null
  })
}

app.on('second-instance', () => {
  if (!win || win.isDestroyed()) {
    createWindow()
    return
  }
  if (win.isMinimized()) win.restore()
  if (!win.isVisible()) win.show()
  win.focus()
})

app.whenReady().then(createWindow)
app.on('window-all-closed', () => app.quit())
