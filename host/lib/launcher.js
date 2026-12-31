'use strict'

const fs = require('fs')
const path = require('path')
const os = require('os')
const { spawn } = require('child_process')
const { EventEmitter } = require('events')
const { CDP, PipeCDP } = require('./cdp')
const { copyLegacyProfileAsync } = require('./migration')
const { extensionPathsForEnv } = require('./extensions')

const WEBGL_FALLBACK = {
  Intel: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0)',
  NVIDIA: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Direct3D11 vs_5_0 ps_5_0)',
  AMD: 'ANGLE (AMD, AMD Radeon RX 550 Direct3D11 vs_5_0 ps_5_0)',
  ATI: 'ANGLE (AMD, AMD Radeon RX 550 Direct3D11 vs_5_0 ps_5_0)',
  Google: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
  Microsoft: 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)'
}

const PLATFORM_MAP = {
  'Win 7': 'Win32',
  'Win 8': 'Win32',
  'Win 10': 'Win32',
  'Win 11': 'Win32',
  mac: 'MacIntel',
  linux: 'Linux x86_64'
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * Keep the browser's new-tab page clean: no shortcut tiles (VB pages /
 * original-author site / Chrome Web Store), no copied custom beach theme.
 * Applied to our own profile dirs only.
 */
function prepareProfile(profileDir) {
  try {
    const def = path.join(profileDir, 'Default')
    fs.mkdirSync(def, { recursive: true })
    const marker = path.join(profileDir, '.vb-profile-clean-v2')
    const firstClean = !fs.existsSync(marker)
    for (const f of ['Top Sites', 'Top Sites-journal', 'Shortcuts', 'Shortcuts-journal']) {
      try {
        fs.rmSync(path.join(def, f), { force: true })
      } catch (e) {
        // ignore
      }
    }
    // One-time reset of a copied legacy profile: drops the author's theme /
    // beach background / search-engine / shortcut prefs while keeping
    // cookies, Login Data and Local Storage intact.
    if (firstClean) {
      for (const f of ['Preferences', 'Secure Preferences']) {
        try {
          fs.rmSync(path.join(def, f), { force: true })
        } catch (e) {
          // ignore
        }
      }
    }
    const pf = path.join(def, 'Preferences')
    let prefs = {}
    try {
      prefs = JSON.parse(fs.readFileSync(pf, 'utf8')) || {}
    } catch (e) {
      prefs = {}
    }
    prefs.ntp = {
      shortcust_visible: false,
      shortcuts_visible: false,
      custom_links_visible: false,
      enterprise_shortcuts_visible: false,
      personal_shortcuts_visible: false,
      use_most_visited_tiles: false,
      show_all_most_visited_tiles: false
    }
    if (prefs.extensions && typeof prefs.extensions === 'object') delete prefs.extensions.theme
    if (prefs.browser && typeof prefs.browser === 'object') delete prefs.browser.theme
    // Clean blank new-tab page instead of Google shortcuts/search background.
    prefs.newtab_page_location_override = 'about:blank'
    // Hide Chromium's tab-search / Google Lens toolbar button (magnifying glass);
    // the original app's environment windows don't show it. Keep any user-pinned
    // extension actions, just never pin tab-search.
    try {
      if (!prefs.toolbar || typeof prefs.toolbar !== 'object') prefs.toolbar = {}
      const pinned = Array.isArray(prefs.toolbar.pinned_actions) ? prefs.toolbar.pinned_actions : []
      prefs.toolbar.pinned_actions = pinned.filter(id => {
        const s = String(id || '').toLowerCase()
        return s !== 'tab-search' && s !== 'glic' && s !== 'lens'
      })
      prefs.toolbar.tab_search_migration_complete = true
      prefs.toolbar.pinned_cast_migration_complete = true
      prefs.toolbar.pinned_chrome_labs_migration_complete = true
      if ('pinned_search_companion_migration_complete' in prefs.toolbar) {
        prefs.toolbar.pinned_search_companion_migration_complete = true
      }
      // Chrome 146+ moved tab search to a tab-strip button controlled by
      // tab_search.pinned_to_tabstrip; unpin it (right-click -> Unpin) so the
      // magnifying glass never appears in environment windows.
      if (!prefs.tab_search || typeof prefs.tab_search !== 'object') prefs.tab_search = {}
      prefs.tab_search.pinned_to_tabstrip = false
      prefs.tab_search.pinned_to_tabstrip_migration_complete = true
      if ('is_right_aligned' in prefs.tab_search) prefs.tab_search.is_right_aligned = false
      // Avoid the "Chromium didn't shut down correctly" restore bubble.
      if (!prefs.profile || typeof prefs.profile !== 'object') prefs.profile = {}
      prefs.profile.exit_type = 'Normal'
      prefs.profile.exited_cleanly = true
    } catch (e) {
      // non-fatal
    }
    fs.writeFileSync(pf, JSON.stringify(prefs))
    fs.writeFileSync(marker, new Date().toISOString())
  } catch (e) {
    // non-fatal: browser still launches, just with default new-tab page
  }
}

function findElectron(appRoot) {
  const runtime = path.join(appRoot, 'runtime', 'electron')
  const c = []
  if (process.env.VB_ELECTRON) c.push(process.env.VB_ELECTRON)
  if (process.platform === 'win32') c.push(path.join(runtime, 'electron.exe'))
  else if (process.platform === 'darwin') c.push(path.join(runtime, 'Electron.app', 'Contents', 'MacOS', 'Electron'))
  else c.push(path.join(runtime, 'electron'))
  for (const f of c) {
    try {
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return f
    } catch (e) {
      // ignore
    }
  }
  return null
}

function findChrome(appRoot) {
  const candidates = []
  if (process.env.VB_CHROME) candidates.push(process.env.VB_CHROME)
  const runtime = path.join(appRoot, 'runtime')
  if (process.platform === 'win32') {
    // Prefer the versioned vb-browser-<ver>.exe copy (rcedit-patched VB icon).
    // The version in the file name also gives Windows a fresh icon-cache
    // entry after an in-place upgrade, so the environment taskbar button
    // never keeps Chrome for Testing's magnifier icon.
    for (const dirname of ['chrome-win64', 'chrome-win']) {
      try {
        const dir = path.join(runtime, dirname)
        const files = fs.readdirSync(dir)
        const versioned = files
          .filter(f => /^vb-browser-.+\.exe$/i.test(f))
          .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
        if (versioned.length) candidates.push(path.join(dir, versioned[0]))
        if (files.some(f => /^vb-browser\.exe$/i.test(f))) {
          candidates.push(path.join(dir, 'vb-browser.exe'))
        }
      } catch (e) {
        // ignore missing runtime dir
      }
    }
    candidates.push(
      path.join(runtime, 'chrome-win', 'chrome.exe'),
      path.join(runtime, 'chrome-win64', 'chrome.exe'),
      path.join(process.env.PROGRAMFILES || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    )
  } else if (process.platform === 'darwin') {
    candidates.push(
      path.join(runtime, 'chrome-mac', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
      path.join(runtime, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    )
  } else {
    candidates.push(
      path.join(runtime, 'chrome-linux64', 'chrome'),
      path.join(runtime, 'chrome-linux', 'chrome'),
      '/root/.hermes/tools/chromium-1208/chrome-linux64/chrome'
    )
  }
  for (const c of candidates) {
    if (!c) continue
    try {
      if (fs.existsSync(c) && fs.statSync(c).isFile()) return c
    } catch (e) {
      // ignore
    }
  }
  throw new Error(
    '未找到开源 Chromium 运行时。请把 Chrome for Testing 放到 host/runtime 下，或设置环境变量 VB_CHROME 指向 chrome 可执行文件。'
  )
}

function proxyArgsFor(env) {
  const proxy = (env && env.proxy) || {}
  const out = { args: [], auth: null, server: '' }
  if (Number(proxy.mode) === 1) {
    out.args.push('--no-proxy-server')
    return out
  }
  if (Number(proxy.mode) !== 2 || !proxy.host) return out
  const proto = String(proxy.protocol || 'HTTP').toUpperCase()
  const scheme = proto === 'SOCKS5' || proto === 'SOCKS' ? 'socks5' : 'http'
  const host = String(proxy.host).trim()
  const port = String(proxy.port || '').trim()
  const server = `${scheme}://${host}${port ? ':' + port : ''}`
  out.server = server
  out.args.push(`--proxy-server=${server}`, '--proxy-bypass-list=localhost;127.0.0.1;[::1]')
  if (proxy.user) {
    out.auth = { username: String(proxy.user), password: String(proxy.pass || '') }
  }
  return out
}

function resolveScreen(env) {
  const screen = (env && env.screen) || {}
  if (Number(screen.mode) === 1) {
    const m = String(screen._value || '').match(/(\d+)\s*x\s*(\d+)/i)
    if (m) return { width: Number(m[1]), height: Number(m[2]) }
    if (screen.width && screen.height) return { width: Number(screen.width), height: Number(screen.height) }
  }
  return null
}

function resolveTimezone(env, geo) {
  const tz = (env && env['time-zone']) || {}
  if (Number(tz.mode) === 2 && geo && geo['time-zone'] && geo['time-zone'].utc) {
    return geo['time-zone'].utc
  }
  const candidate = tz.utc || (typeof tz.value === 'string' && tz.value.includes('/') ? tz.value : '')
  return candidate && candidate.includes('/') ? candidate : null
}

function buildConfig(env, geo) {
  const proxy = proxyArgsFor(env)
  const uaBlock = (env && env.ua) || {}
  const userAgent = Number(uaBlock.mode) === 1 && uaBlock.value ? String(uaBlock.value) : ''
  const langBlock = (env && env['ua-language']) || {}
  let acceptLanguage = String(langBlock.value || '').trim()
  if (!acceptLanguage && langBlock.language) acceptLanguage = String(langBlock.language)
  if (!acceptLanguage) acceptLanguage = 'zh-CN,zh,en'
  const primaryLang = acceptLanguage.split(',')[0].trim() || 'zh-CN'
  const locale = String(langBlock.language || primaryLang).trim()
  const timezone = resolveTimezone(env, geo)

  let geolocation = null
  const loc = (env && env.location) || {}
  if (Number(loc.enable) !== 2) {
    let longitude = Number(loc.longitude)
    let latitude = Number(loc.latitude)
    if ((!Number.isFinite(longitude) || !Number.isFinite(latitude)) && geo && geo.location) {
      longitude = Number(geo.location.longitude)
      latitude = Number(geo.location.latitude)
    }
    if (Number.isFinite(longitude) && Number.isFinite(latitude) && (longitude !== 0 || latitude !== 0)) {
      geolocation = { longitude, latitude, accuracy: Number(loc.precision) || 100 }
    }
  }

  let screen = resolveScreen(env)
  if (!screen) screen = { width: 1920, height: 1080 }

  let hardwareConcurrency = null
  if (env && env.cpu && Number(env.cpu.mode) === 1) {
    const n = Number(env.cpu.value)
    if (Number.isFinite(n) && n > 0) hardwareConcurrency = Math.round(n)
  }
  let deviceMemory = null
  if (env && env.memory && Number(env.memory.mode) === 1) {
    const n = Number(env.memory.value)
    if (Number.isFinite(n) && n > 0) deviceMemory = Math.round(n)
  }

  let webglVendor = ''
  let webglRenderer = ''
  const webgl = (env && env.webgl) || {}
  if (Number(webgl.mode) === 1 && webgl.vendor) {
    webglVendor = String(webgl.vendor)
    const m = webglVendor.match(/\((.+?)\)/)
    const brand = m ? m[1] : ''
    webglRenderer = webgl.render || WEBGL_FALLBACK[brand] || WEBGL_FALLBACK[brand.split(' ')[0]] || ''
  }

  return {
    proxyServer: proxy.server,
    proxyAuth: proxy.auth,
    proxyArgs: proxy.args,
    userAgent,
    acceptLanguage,
    primaryLang,
    locale,
    timezone,
    geolocation,
    screen,
    hardwareConcurrency,
    deviceMemory,
    webglVendor,
    webglRenderer,
    platform: PLATFORM_MAP[(env && env.os) || 'Win 10'] || 'Win32'
  }
}

function fingerprintScript(cfg) {
  const clean = JSON.stringify({
    languages: cfg.acceptLanguage ? cfg.acceptLanguage.split(',').map(s => s.trim()).filter(Boolean) : undefined,
    hardwareConcurrency: cfg.hardwareConcurrency || undefined,
    deviceMemory: cfg.deviceMemory || undefined,
    screen: cfg.screen || undefined,
    webglVendor: cfg.webglVendor || undefined,
    webglRenderer: cfg.webglRenderer || undefined,
    platform: cfg.platform || undefined
  })
  return `(() => {
  const cfg = ${clean};
  const define = (obj, prop, value) => {
    try { Object.defineProperty(obj, prop, { get: () => value, configurable: true }); } catch (e) {}
  };
  define(navigator, 'webdriver', false);
  if (cfg.platform) define(navigator, 'platform', cfg.platform);
  if (cfg.languages && cfg.languages.length) define(navigator, 'languages', cfg.languages);
  if (cfg.hardwareConcurrency) define(navigator, 'hardwareConcurrency', cfg.hardwareConcurrency);
  if (cfg.deviceMemory) define(navigator, 'deviceMemory', cfg.deviceMemory);
  if (cfg.screen) {
    const s = cfg.screen;
    try {
      Object.defineProperty(Screen.prototype, 'width', { get: () => s.width, configurable: true });
      Object.defineProperty(Screen.prototype, 'height', { get: () => s.height, configurable: true });
      Object.defineProperty(Screen.prototype, 'availWidth', { get: () => s.width, configurable: true });
      Object.defineProperty(Screen.prototype, 'availHeight', { get: () => s.height - 40, configurable: true });
      Object.defineProperty(Screen.prototype, 'colorDepth', { get: () => 24, configurable: true });
      Object.defineProperty(Screen.prototype, 'pixelDepth', { get: () => 24, configurable: true });
    } catch (e) {}
  }
  try {
    const nativeToString = Function.prototype.toString;
    const patched = new WeakMap();
    const mark = (fn, name) => { patched.set(fn, 'function ' + name + '() { [native code] }'); return fn; };
    Object.defineProperty(Function.prototype, 'toString', {
      value: mark(function toString() { const s = patched.get(this); return s !== undefined ? s : nativeToString.call(this); }, 'toString'),
      writable: true, configurable: true
    });
    const patch = proto => {
      if (!proto || typeof proto.getParameter !== 'function') return;
      const orig = proto.getParameter;
      const fake = mark(function getParameter(p) {
        if (p === 37445 && cfg.webglVendor) return cfg.webglVendor;
        if (p === 37446 && cfg.webglRenderer) return cfg.webglRenderer;
        return orig.apply(this, arguments);
      }, 'getParameter');
      try { Object.defineProperty(proto, 'getParameter', { value: fake, writable: true, configurable: true }); } catch (e) {}
    };
    if (typeof WebGLRenderingContext !== 'undefined') patch(WebGLRenderingContext.prototype);
    if (typeof WebGL2RenderingContext !== 'undefined') patch(WebGL2RenderingContext.prototype);
  } catch (e) {}
})();`
}

class Launcher extends EventEmitter {
  constructor({ appRoot, dataDir, store }) {
    super()
    this.appRoot = appRoot
    this.dataDir = dataDir
    this.store = store
    this.running = new Map() // id -> { child, cdp, profileDir }
    this.envLogs = new Map() // id -> [{ t, msg }]
    this.uiChild = null
    this.shuttingDown = false
    this.chromePath = null
  }

  logFile(id) {
    return path.join(this.dataDir, 'logs', `env-${String(id).replace(/[^a-zA-Z0-9_-]/g, '_')}.log`)
  }

  logEnv(id, msg) {
    const key = String(id)
    if (!key) return
    const t = Date.now()
    try {
      const arr = this.envLogs.get(key) || []
      arr.push({ t, msg: String(msg) })
      if (arr.length > 200) arr.splice(0, arr.length - 200)
      this.envLogs.set(key, arr)
      try {
        const f = this.logFile(key)
        fs.mkdirSync(path.dirname(f), { recursive: true })
        try {
          if (fs.statSync(f).size > 2 * 1024 * 1024) {
            fs.renameSync(f, f + '.old')
          }
        } catch (e) {
          // file may not exist yet
        }
        fs.appendFileSync(f, `${new Date(t).toISOString()} ${String(msg)}\n`)
      } catch (e) {
        // disk log is best-effort
      }
    } catch (e) {
      // ignore
    }
    this.emit('log', `环境 ${key}：${msg}`)
  }

  loadEnvLogsFromDisk(id) {
    const key = String(id)
    const out = []
    try {
      const f = this.logFile(key)
      if (!fs.existsSync(f)) return out
      const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/).filter(Boolean)
      for (const line of lines.slice(-200)) {
        const sp = line.indexOf(' ')
        if (sp > 0 && /^\d{4}-\d{2}-\d{2}T/.test(line)) {
          const t = Date.parse(line.slice(0, sp))
          if (!isNaN(t)) {
            out.push({ t, msg: line.slice(sp + 1) })
            continue
          }
        }
        out.push({ t: 0, msg: line })
      }
    } catch (e) {
      // ignore
    }
    return out
  }

  clearEnvLogs(id) {
    const key = String(id)
    this.envLogs.delete(key)
    try {
      const f = this.logFile(key)
      if (fs.existsSync(f)) fs.writeFileSync(f, '')
    } catch (e) {
      // ignore
    }
    return true
  }

  getEnvLogs(id) {
    const key = String(id)
    const entry = this.running.get(key)
    if (!this.envLogs.has(key)) {
      const disk = this.loadEnvLogsFromDisk(key)
      if (disk.length) this.envLogs.set(key, disk)
    }
    const logs = this.envLogs.get(key) || []
    const info = {
      id: key,
      running: !!entry,
      pid: entry && entry.child ? entry.child.pid || 0 : 0,
      profileDir: entry ? entry.profileDir : '',
      startedAt: entry ? entry.startedAt || 0 : 0,
      cdpReadyAt: entry ? entry.cdpReadyAt || 0 : 0,
      launchMs: entry && entry.startedAt && entry.cdpReadyAt ? entry.cdpReadyAt - entry.startedAt : 0,
      lastExitAt: this.lastExitAt && this.lastExitAt[key] ? this.lastExitAt[key] : 0,
      logFile: this.logFile(key),
      stderrTail: entry && entry.stderrTail ? entry.stderrTail.slice(-1200) : ''
    }
    return { info, logs }
  }

  chrome() {
    if (!this.chromePath) this.chromePath = findChrome(this.appRoot)
    return this.chromePath
  }

  baseArgs(profileDir) {
    const args = [
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-mode',
      '--disable-session-crashed-bubble',
      // Chrome for Testing runs Chromium's fieldtrial_testing_config.json,
      // which enables OmniboxEverywhere on Windows/macOS. That "search from
      // desktop" feature adds a magnifying-glass status-tray icon in the
      // Windows notification area for every running browser instance (the
      // bottom-right taskbar magnifier users saw). Turn it off explicitly;
      // other fingerprint browsers (and stable Chrome) don't run this test
      // config. Also keep mDNS off: its UDP 5353 bind triggers the Windows
      // Defender Firewall Security Alert (the other magnifier-like icon).
      '--disable-features=Translate,MediaRouter,OptimizationHints,TabSearch,TabSearchComboButton,OmniboxEverywhere,IPH_OmniboxEverywhereLensPromo,WebRtcHideLocalIpsWithMdns',
      // Chromium's mDNS socket binds UDP 5353 on 0.0.0.0 for WebRTC host
      // candidates. Windows Defender Firewall then pops its Security Alert
      // (whose taskbar button looks like a magnifier) whenever a new browser
      // executable runs, and the hidden alert persists after closing the
      // environment. Disable the mDNS resolver and use the no-leak WebRTC IP
      // policy instead (no local/LAN IP candidates sent to pages).
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
      // For Chrome for Testing: skips the "Chrome for Testing is only for
      // automated testing" infobar and the unsupported-command-line-flag
      // infobar. navigator.webdriver is cleared by our injected script.
      '--test-type=gpu'
    ]
    if (process.platform === 'linux' && typeof process.getuid === 'function' && process.getuid() === 0) {
      args.push('--no-sandbox')
    }
    if (process.env.VB_NO_SANDBOX === '1') args.push('--no-sandbox')
    args.push('--disable-dev-shm-usage')
    if (process.env.VB_DISABLE_GPU === '1') args.push('--disable-gpu')
    return args
  }

  runningIds() {
    return [...this.running.keys()].map(String)
  }

  emitState() {
    this.emit('state', { running: this.runningIds() })
  }

  usesElectronUi() {
    try {
      return !!findElectron(this.appRoot)
    } catch (e) {
      return false
    }
  }

  _launchElectronUi(electronExe, mainJs, url, attempt = 0) {
    let child
    const retryable = err =>
      err && (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EAGAIN' || err.code === 'UNKNOWN')
    const scheduleRetry = err => {
      if (attempt < 5 && retryable(err) && !this.shuttingDown) {
        const wait = 400 * (attempt + 1)
        this.emit('log', `控制台启动被系统占用（${err.code}），${wait}ms 后重试（${attempt + 1}/5）…`)
        setTimeout(() => {
          if (this.shuttingDown) return
          const next = this._launchElectronUi(electronExe, mainJs, url, attempt + 1)
          if (next) this.uiChild = next
        }, wait)
        return null
      }
      this.emit('log', `控制台窗口启动失败：${(err && (err.message || err.code)) || err}`)
      this.emit('ui-error', err)
      this.emit('ui-exit', { code: 1, error: err })
      return null
    }
    try {
      child = spawn(electronExe, [mainJs, `--vb-url=${url}`], {
        stdio: ['ignore', 'ignore', 'pipe'],
        env: {
          ...process.env,
          VB_UI_URL: url,
          VB_UI_DATA_DIR: path.join(this.dataDir, 'ui-window')
        }
      })
    } catch (err) {
      // Windows can throw spawn EBUSY right after a silent upgrade while the
      // freshly copied electron.exe is still being scanned/locked.
      return scheduleRetry(err)
    }
    this.uiChild = child
    child.on('error', err => {
      if (!child.pid) {
        if (this.uiChild === child) this.uiChild = null
        scheduleRetry(err)
        return
      }
      this.emit('ui-error', err)
    })
    child.on('exit', code => {
      if (this.uiChild === child) this.uiChild = null
      if (!this.shuttingDown) this.emit('ui-exit', { code })
    })
    return child
  }

  launchUi(url) {
    if (process.env.VB_NO_UI === '1') return null
    const electronExe = findElectron(this.appRoot)
    if (electronExe) {
      // Real desktop window (own taskbar icon/identity), like the original
      // Virtual Browser Electron console; environment browsers stay separate.
      const mainJs = path.join(this.appRoot, 'electron', 'main.js')
      return this._launchElectronUi(electronExe, mainJs, url, 0)
    }
    const profileDir = path.join(this.dataDir, 'ui-profile')
    fs.mkdirSync(profileDir, { recursive: true })
    prepareProfile(profileDir)
    try {
      fs.rmSync(path.join(profileDir, 'DevToolsActivePort'), { force: true })
    } catch (e) {
      // ignore
    }
    const args = [
      ...this.baseArgs(profileDir),
      '--remote-debugging-port=0',
      `--app=${url}`,
      '--window-size=1400,900',
      '--lang=zh-CN'
    ]
    if (process.env.VB_HEADLESS === '1') args.push('--headless=new', '--disable-gpu')
    if (process.env.VB_NO_UI === '1') return null
    const child = spawn(this.chrome(), args, { stdio: ['ignore', 'ignore', 'pipe'] })
    this.uiChild = child
    let errTail = ''
    if (child.stderr) {
      child.stderr.on('data', d => {
        errTail = (errTail + d.toString()).slice(-2000)
      })
    }
    child.on('exit', () => {
      this.uiChild = null
      if (!this.shuttingDown) this.emit('ui-exit', { code: child.exitCode, stderr: errTail })
    })
    child.on('error', err => this.emit('ui-error', err))
    return child
  }

  async launchEnv(env, geo) {
    const id = String(env.id)
    if (this.running.has(id)) {
      return { alreadyRunning: true }
    }
    this.logEnv(id, '开始启动环境')
    const profileDir = path.join(this.dataDir, 'profiles', `env-${id}`)
    const legacyMap = (this.store.state.migration && this.store.state.migration.profileMap) || {}
    if (!fs.existsSync(profileDir) && legacyMap[id]) {
      try {
        this.emit('log', `正在从原版复制环境 ${id} 的浏览器数据（只读源目录，跳过缓存）…`)
        this.logEnv(id, '正在从原版复制浏览器数据（只读源目录，跳过缓存）')
        const copied = await copyLegacyProfileAsync(legacyMap[id], profileDir)
        if (copied) {
          this.emit('log', `已从原版复制环境 ${id} 的浏览器数据（只读源目录，未修改原数据）`)
          this.logEnv(id, '已从原版复制浏览器数据（只读源目录，未修改原数据）')
        }
      } catch (e) {
        this.emit('log', `复制原版环境 ${id} 数据失败：${e.message}`)
        this.logEnv(id, `复制原版数据失败：${e.message}`)
      }
    }
    fs.mkdirSync(profileDir, { recursive: true })
    prepareProfile(profileDir)

    const cfg = buildConfig(env, geo)
    let gd = {}
    try {
      gd = this.store.globalData || {}
      if (gd.useSystemProxy === false && Number((env.proxy && env.proxy.mode) || 0) === 0) {
        cfg.proxyArgs = ['--no-proxy-server']
        cfg.proxyServer = ''
        cfg.proxyAuth = null
      }
      if (gd.clearCacheOnLaunch === true) {
        for (const rel of ['Cache', 'Code Cache', 'GPUCache', 'GrShaderCache']) {
          try {
            fs.rmSync(path.join(profileDir, 'Default', rel), { recursive: true, force: true })
          } catch (e) {
            // ignore
          }
        }
      }
    } catch (e) {
      // ignore
    }
    const args = [
      ...this.baseArgs(profileDir),
      '--remote-debugging-pipe',
      ...cfg.proxyArgs,
      `--window-size=${Math.min(cfg.screen.width, 1920)},${Math.min(cfg.screen.height, 1080)}`,
      `--lang=${cfg.primaryLang}`,
      `--accept-lang=${cfg.acceptLanguage}`,
      '--homepage=about:blank',
      'about:blank'
    ]
    if (cfg.userAgent) args.push(`--user-agent=${cfg.userAgent}`)
    try {
      if (gd && gd.dnsMode && gd.dnsMode !== 'system') {
        const tpl =
          gd.dnsMode === 'cloudflare'
            ? 'https://cloudflare-dns.com/dns-query'
            : gd.dnsMode === 'google'
              ? 'https://dns.google/dns-query'
              : String(gd.dnsTemplate || '').trim()
        if (/^https:\/\//i.test(tpl)) {
          args.push('--dns-over-https-mode=secure', `--dns-over-https-templates=${tpl}`)
        }
      }
    } catch (e) {
      // ignore
    }
    try {
      const extPaths = extensionPathsForEnv(this.dataDir, id)
      if (extPaths.length) {
        args.push(`--load-extension=${extPaths.join(',')}`)
        args.push(`--disable-extensions-except=${extPaths.join(',')}`)
      }
    } catch (e) {
      // ignore extension loading errors
    }
    if (process.env.VB_BROWSER_HEADLESS === '1') args.push('--headless=new', '--disable-gpu')

    const child = spawn(this.chrome(), args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] })
    const entry = { child, cdp: null, profileDir, env, cfg, startedAt: Date.now(), cdpReadyAt: 0, stderrTail: '' }
    this.running.set(id, entry)
    this.emitState()

    let stderrTail = ''
    if (child.stderr) {
      child.stderr.on('data', d => {
        stderrTail = (stderrTail + d.toString()).slice(-3000)
        entry.stderrTail = stderrTail
      })
    }
    child.on('error', err => {
      this.emit('log', `环境 ${id} 启动出错：${err.message}`)
      this.logEnv(id, `启动出错：${err.message}`)
    })
    child.on('exit', () => {
      if (!this.lastExitAt) this.lastExitAt = {}
      this.lastExitAt[id] = Date.now()
      this.logEnv(id, `环境进程已退出（退出码 ${child.exitCode}）`)
      if (this.running.get(id) === entry) {
        this.running.delete(id)
        if (entry.cdp) entry.cdp.close()
        this.emitState()
      }
    })

    try {
      // CDP over pipes: no local TCP listener (avoids Windows firewall prompt)
      // and no DevToolsActivePort race. Chrome reads fd 3 / writes fd 4.
      const cdp = new PipeCDP(child.stdio[3], child.stdio[4])
      await cdp.connect()
      entry.cdp = cdp
      entry.cdpReadyAt = Date.now()
      this.logEnv(id, `CDP 管道已连接（PID ${child.pid || 0}）`)
      await this._configureBrowser(cdp, entry, env.startUrl || env.__startUrl)
      this.logEnv(id, `指纹与启动配置已应用，启动耗时 ${entry.cdpReadyAt - entry.startedAt} ms`)
      this.emitState()
      return { started: true }
    } catch (err) {
      this.emit('log', `环境 ${id} 启动失败：${err.message}`)
      this.logEnv(id, `启动失败：${err.message}`)
      try {
        child.kill()
      } catch (e) {
        // ignore
      }
      if (this.running.get(id) === entry) this.running.delete(id)
      this.emitState()
      throw err
    }
  }

  async _configureBrowser(cdp, entry, startUrl) {
    const cfg = entry.cfg

    const configureSession = async (sessionId, targetInfo) => {
      const type = targetInfo && targetInfo.type
      try {
        if (cfg.timezone) await cdp.send('Emulation.setTimezoneOverride', { timezoneId: cfg.timezone }, sessionId).catch(() => {})
        if (cfg.locale) await cdp.send('Emulation.setLocaleOverride', { locale: cfg.locale }, sessionId).catch(() => {})
        if (type === 'page' || type === 'iframe') {
          if (cfg.userAgent) {
            await cdp
              .send(
                'Network.setUserAgentOverride',
                { userAgent: cfg.userAgent, acceptLanguage: cfg.acceptLanguage, platform: cfg.platform },
                sessionId
              )
              .catch(() => {})
          }
          if (cfg.geolocation) {
            await cdp
              .send(
                'Emulation.setGeolocationOverride',
                { latitude: cfg.geolocation.latitude, longitude: cfg.geolocation.longitude, accuracy: cfg.geolocation.accuracy },
                sessionId
              )
              .catch(() => {})
          }
          if (cfg.hardwareConcurrency) {
            await cdp
              .send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: cfg.hardwareConcurrency }, sessionId)
              .catch(() => {})
          }
          await cdp.send('Page.enable', {}, sessionId).catch(() => {})
          await cdp
            .send('Page.addScriptToEvaluateOnNewDocument', { source: fingerprintScript(cfg) }, sessionId)
            .catch(() => {})
          if (cfg.proxyAuth) {
            await cdp.send('Fetch.enable', { handleAuthRequests: true }, sessionId).catch(() => {})
          }
        }
      } catch (e) {
        // keep going: a partial override is better than failing the launch
      }
    }

    // Future tabs/popups created by the user also get the environment's
    // fingerprint/locale/timezone applied before their first script runs.
    cdp.on('Target.attachedToTarget', async params => {
      const { sessionId, targetInfo, waitingForDebugger } = params || {}
      if (!sessionId) return
      try {
        const type = targetInfo && targetInfo.type
        if (type === 'page' || type === 'iframe') {
          await configureSession(sessionId, targetInfo)
        }
      } finally {
        if (waitingForDebugger) await cdp.send('Runtime.runIfWaitingForDebugger', {}, sessionId).catch(() => {})
      }
    })

    // our CDP wrapper emits (params, sessionId); reply to proxy auth challenges
    cdp.on('event', msg => {
      if (msg.method !== 'Fetch.authRequired' || !cfg.proxyAuth) return
      const p = msg.params || {}
      cdp
        .send(
          'Fetch.continueWithAuth',
          {
            requestId: p.requestId,
            authChallengeResponse: {
              response: 'ProvideCredentials',
              username: cfg.proxyAuth.username,
              password: cfg.proxyAuth.password
            }
          },
          msg.sessionId
        )
        .catch(() => {})
    })

    await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true })

    // Attach to the already open (about:blank) tab, apply overrides, then
    // navigate so the very first document already has them.
    const { targetInfos = [] } = await cdp.send('Target.getTargets')
    const pageTarget = targetInfos.find(t => t.type === 'page')
    let sessionId = null
    if (pageTarget) {
      const attached = await cdp.send('Target.attachToTarget', { targetId: pageTarget.targetId, flatten: true })
      sessionId = attached.sessionId
      await configureSession(sessionId, pageTarget)
    }
    if (sessionId && startUrl) {
      await cdp.send('Page.navigate', { url: startUrl }, sessionId).catch(err => {
        this.emit('log', `打开起始页失败：${err.message}`)
      })
    }
  }

  async focusUi() {
    // Restore and activate the existing control-panel Chrome app window via
    // its DevTools endpoint instead of spawning a new browser window.
    const profileDir = path.join(this.dataDir, 'ui-profile')
    const portFile = path.join(profileDir, 'DevToolsActivePort')
    if (!fs.existsSync(portFile)) return false
    const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)
    if (!lines[0] || !lines[1]) return false
    const cdp = new CDP(`ws://127.0.0.1:${lines[0]}${lines[1]}`)
    try {
      await cdp.connect()
      const { targetInfos = [] } = await cdp.send('Target.getTargets')
      const page = targetInfos.find(t => t.type === 'page')
      if (!page) return false
      const { windowId } = await cdp.send('Browser.getWindowForTarget', {
        targetId: page.targetId
      })
      await cdp
        .send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } })
        .catch(() => {})
      await cdp.send('Target.activateTarget', { targetId: page.targetId }).catch(() => {})
      return true
    } catch (e) {
      return false
    } finally {
      try {
        cdp.close()
      } catch (e) {
        // ignore
      }
    }
  }

  async arrangeGrid(ids, screen) {
    const list = (Array.isArray(ids) ? ids : []).map(String).filter(id => this.running.has(id))
    if (!list.length) return { arranged: 0, total: 0 }
    const cols = Math.ceil(Math.sqrt(list.length))
    const rows = Math.ceil(list.length / cols)
    const availW = Math.max(640, Number(screen && screen.width) || 1920)
    const availH = Math.max(480, Number(screen && screen.height) || 1080)
    const w = Math.floor(availW / cols)
    const h = Math.floor(availH / rows)
    let arranged = 0
    for (let i = 0; i < list.length; i++) {
      const entry = this.running.get(list[i])
      if (!entry || !entry.cdp) continue
      try {
        const { targetInfos = [] } = await entry.cdp.send('Target.getTargets')
        const page = targetInfos.find(t => t.type === 'page')
        if (!page) continue
        const { windowId } = await entry.cdp.send('Browser.getWindowForTarget', {
          targetId: page.targetId
        })
        const bounds = {
          left: (i % cols) * w,
          top: Math.floor(i / cols) * h,
          width: w,
          height: h,
          windowState: 'normal'
        }
        await entry.cdp
          .send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } })
          .catch(() => {})
        await entry.cdp.send('Browser.setWindowBounds', { windowId, bounds }).catch(() => {})
        await entry.cdp.send('Target.activateTarget', { targetId: page.targetId }).catch(() => {})
        arranged++
      } catch (e) {
        // skip this window
      }
    }
    return { arranged, total: list.length }
  }

  async launchGrid(envs, allIds, screen) {
    const list = Array.isArray(envs) ? envs : []
    await Promise.all(
      list.map(env =>
        this.launchEnv(env, env.__geo || null).catch(err => {
          this.emit('log', `同步器启动环境 ${env.id} 失败：${err.message}`)
        })
      )
    )
    await sleep(400)
    return this.arrangeGrid(allIds, screen)
  }

  async closeEnv(id) {
    const key = String(id)
    const entry = this.running.get(key)
    if (!entry) return false
    this.logEnv(key, '正在关闭环境进程')
    // Remove from the running map before returning so getRuningBrowser is
    // consistent immediately (the child 'exit' event is asynchronous).
    this.running.delete(key)
    try {
      if (entry.cdp) entry.cdp.close()
    } catch (e) {
      // ignore
    }
    try {
      entry.child.kill()
    } catch (e) {
      // ignore
    }
    this.emitState()
    return true
  }

  shutdown() {
    this.shuttingDown = true
    for (const entry of this.running.values()) {
      try {
        entry.child.kill()
      } catch (e) {
        // ignore
      }
    }
    this.running.clear()
    if (this.uiChild) {
      try {
        this.uiChild.kill()
      } catch (e) {
        // ignore
      }
    }
  }
}

module.exports = { Launcher, buildConfig, findChrome, findElectron, fingerprintScript, resolveScreen, resolveTimezone, proxyArgsFor, prepareProfile }
