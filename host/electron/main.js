// VB desktop console window (Electron). Keeps the control panel as a real
// desktop app with its own taskbar identity, like the original Virtual Browser
// Electron shell — separate from the Chromium environment windows.
const { app, BrowserWindow, shell, dialog, Tray, Menu, nativeImage } = require('electron')
const path = require('path')
const fs = require('fs')

// The console UI is served locally by the VB host; never serve a cached
// app.js from an older installed version after an upgrade.
app.commandLine.appendSwitch('disable-http-cache')

const argUrl = process.argv.find(a => a.startsWith('--vb-url='))
const url = process.env.VB_UI_URL || (argUrl ? argUrl.slice('--vb-url='.length) : '')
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

const iconPath = path.join(__dirname, 'icon.ico')
let win = null
let tray = null
let quitting = false
// Native Windows 11 backdrop material ('mica' | 'acrylic' | ''); configured
// from settings and read at console startup.
function readWindowMaterial() {
  try {
    const f = path.join(app.getPath('userData'), 'window-material.txt')
    if (fs.existsSync(f)) {
      const v = fs.readFileSync(f, 'utf8').trim()
      if (v === 'mica' || v === 'acrylic') return v
    }
  } catch (e) {
    // ignore
  }
  return ''
}
const windowMaterial = process.platform === 'win32' ? readWindowMaterial() : ''
// 'minimize' = close button minimizes to tray; 'exit' = close button quits
// the whole app (host + environment browsers); null = ask on every close.
let closeAction = null

function prefFile() {
  try {
    return path.join(app.getPath('userData'), 'close-action.json')
  } catch (e) {
    return null
  }
}

function loadCloseAction() {
  try {
    const f = prefFile()
    if (!f || !fs.existsSync(f)) return null
    const data = JSON.parse(fs.readFileSync(f, 'utf8'))
    if (data && (data.closeAction === 'minimize' || data.closeAction === 'exit')) {
      return data.closeAction
    }
  } catch (e) {
    // ignore
  }
  return null
}

function saveCloseAction(action) {
  closeAction = action
  try {
    const f = prefFile()
    if (f) fs.writeFileSync(f, JSON.stringify({ closeAction: action }))
  } catch (e) {
    // ignore
  }
  refreshTrayMenu()
}

function showWindow() {
  if (!win || win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  if (!win.isVisible()) win.show()
  win.focus()
}

function hideToTray() {
  if (!win || win.isDestroyed()) return
  win.hide()
  ensureTray()
}

function refreshTrayMenu() {
  if (!tray) return
  const menu = Menu.buildFromTemplate([
    { label: '打开控制台', click: showWindow },
    { type: 'separator' },
    {
      label: '点击关闭按钮时',
      submenu: [
        {
          label: '最小化到托盘（保持运行）',
          type: 'radio',
          checked: closeAction === 'minimize',
          click: () => saveCloseAction('minimize')
        },
        {
          label: '完全退出（不残留后台）',
          type: 'radio',
          checked: closeAction === 'exit',
          click: () => saveCloseAction('exit')
        }
      ]
    },
    { type: 'separator' },
    {
      label: '完全退出 Virtual Browser',
      click: () => {
        quitting = true
        app.quit()
      }
    }
  ])
  tray.setContextMenu(menu)
}

function ensureTray() {
  if (tray) return
  let img = nativeImage.createFromPath(iconPath)
  if (img.isEmpty()) img = nativeImage.createEmpty()
  tray = new Tray(img)
  tray.setToolTip('Virtual Browser (VB)')
  tray.on('click', showWindow)
  tray.on('double-click', showWindow)
  refreshTrayMenu()
}

function askCloseAction() {
  return dialog
    .showMessageBox(win, {
      type: 'question',
      title: '关闭 Virtual Browser',
      message: '点击关闭按钮时要怎么处理控制台？',
      detail:
        '最小化到托盘：窗口隐藏但继续运行，环境浏览器不受影响，可从托盘图标重新打开。\n完全退出：同时退出宿主与所有环境浏览器，不残留后台进程。\n\n可勾选“记住我的选择”，以后也可在托盘菜单里修改。',
      buttons: ['最小化到托盘', '完全退出', '取消'],
      defaultId: 0,
      cancelId: 2,
      checkboxLabel: '记住我的选择（之后可在托盘菜单修改）',
      checkboxChecked: false,
      noLink: true
    })
    .then(result => ({ response: result.response, remember: !!result.checkboxChecked }))
    .catch(() => ({ response: 2, remember: false }))
}

function createWindow() {
  if (!url) {
    app.quit()
    return
  }
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 980,
    minHeight: 620,
    show: false,
    backgroundColor: '#f5f6fa',
    title: 'Virtual Browser',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    ...(windowMaterial ? { backgroundMaterial: windowMaterial } : {}),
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
  win.on('close', event => {
    if (quitting) return
    if (closeAction === 'exit') {
      quitting = true
      app.quit()
      return
    }
    if (closeAction === 'minimize') {
      event.preventDefault()
      hideToTray()
      return
    }
    // Ask once (or every time until "remember" is checked).
    event.preventDefault()
    askCloseAction().then(({ response, remember }) => {
      if (response === 2 || !win || win.isDestroyed()) return
      const action = response === 0 ? 'minimize' : 'exit'
      if (remember) saveCloseAction(action)
      if (action === 'minimize') {
        hideToTray()
      } else {
        quitting = true
        app.quit()
      }
    })
  })
  win.on('closed', () => {
    win = null
  })
}

app.on('second-instance', showWindow)

app.on('before-quit', () => {
  quitting = true
})

app.whenReady().then(() => {
  closeAction = loadCloseAction()
  createWindow()
})
app.on('window-all-closed', () => {
  if (quitting) app.quit()
})
