#!/usr/bin/env node
'use strict'

const http = require('http')
const fs = require('fs')
const path = require('path')
const os = require('os')
const net = require('net')
const crypto = require('crypto')
const { execFile } = require('child_process')
const { URL } = require('url')

const { Store } = require('./lib/store')
const {
  discoverAndImport,
  loadPendingBootstrap,
  acknowledgeBootstrap
} = require('./lib/migration')
const { Launcher } = require('./lib/launcher')
const { start: startWinFirewallAlertCleaner } = require('./lib/winFirewallAlert')
const { parseProxyText } = require('./lib/proxyExtractor')
const {
  listExtensions,
  installExtension,
  updateExtension,
  removeExtension
} = require('./lib/extensions')

const APP_ROOT = __dirname
const HOST_VERSION = '0.25.0'

async function fetchTextUrl(url, timeoutMs = 12000) {
  const u = String(url || '').trim()
  if (!/^https?:\/\//i.test(u)) throw new Error('代理提取链接必须以 http:// 或 https:// 开头')
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), timeoutMs)
  try {
    const resp = await fetch(u, { signal: ac.signal, redirect: 'follow' })
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    const text = await resp.text()
    if (text.length > 2 * 1024 * 1024) throw new Error('响应内容过大')
    return text
  } finally {
    clearTimeout(timer)
  }
}

function parseArgs(argv) {
  const out = {}
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--no-ui') out.noUi = true
    else if (a === '--import-legacy') out.importLegacy = true
    else if (a.startsWith('--data-dir=')) out.dataDir = a.slice('--data-dir='.length)
    else if (a === '--data-dir') out.dataDir = argv[++i]
    else if (a.startsWith('--legacy-dir=')) out.legacyDirs = [a.slice('--legacy-dir='.length)]
    else if (a === '--legacy-dir') out.legacyDirs = [argv[++i]]
    else if (a.startsWith('--port=')) out.port = Number(a.slice('--port='.length))
    else if (a === '--port') out.port = Number(argv[++i])
  }
  return out
}

function defaultDataDir() {
  if (process.env.VB_DATA_DIR) return path.resolve(process.env.VB_DATA_DIR)
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
    return path.join(base, 'VB')
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'VB')
  }
  const base = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share')
  return path.join(base, 'VB')
}

function firstExistingDir(candidates) {
  for (const c of candidates) {
    if (!c) continue
    try {
      if (fs.existsSync(c) && fs.statSync(c).isDirectory()) return c
    } catch (e) {
      // ignore
    }
  }
  return null
}

const SERVER_DIST = firstExistingDir([
  process.env.VB_SERVER_DIST,
  path.join(APP_ROOT, 'ui', 'server'),
  path.join(APP_ROOT, '..', 'server', 'dist', 'server')
])
const WORKER_DIST = firstExistingDir([
  process.env.VB_WORKER_DIST,
  path.join(APP_ROOT, 'ui', 'worker'),
  path.join(APP_ROOT, '..', 'worker', 'dist', 'worker')
])

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.map': 'application/json; charset=utf-8'
}

function tcpReachable(host, port, timeoutMs) {
  return new Promise(resolve => {
    const socket = new net.Socket()
    let done = false
    const finish = ok => {
      if (done) return
      done = true
      try {
        socket.destroy()
      } catch (e) {
        // ignore
      }
      resolve(ok)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
    try {
      socket.connect(port, host)
    } catch (e) {
      finish(false)
    }
  })
}

async function checkProxy(url) {
  if (!url || typeof url !== 'string') return false
  let text = url.trim()
  if (!text) return false
  if (!/^[a-z0-9+.-]+:\/\//i.test(text)) text = 'http://' + text
  let parsed
  try {
    parsed = new URL(text.replace(/@socks/i, ''))
  } catch (e) {
    return false
  }
  const host = parsed.hostname
  if (!host) return false
  const defaultPort = parsed.protocol.startsWith('socks') ? 1080 : 80
  const port = Number(parsed.port || defaultPort)
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return false
  return tcpReachable(host, port, 8000)
}

function readJsonBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', chunk => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('请求体过大'))
        try {
          req.destroy()
        } catch (e) {
          // ignore
        }
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? JSON.parse(text) : {})
      } catch (e) {
        reject(new Error('JSON 解析失败'))
      }
    })
    req.on('error', reject)
  })
}

async function main() {
  const args = parseArgs(process.argv)
  const dataDir = args.dataDir ? path.resolve(args.dataDir) : defaultDataDir()
  fs.mkdirSync(dataDir, { recursive: true })
  const port = args.port || Number(process.env.VB_PORT) || 17888

  if (!SERVER_DIST) {
    console.error('未找到控制台 UI 构建产物（server/dist/server）。请先执行：cd server && npm install && npm run build')
    process.exit(1)
  }
  if (!WORKER_DIST) {
    console.error('未找到 worker UI 构建产物（worker/dist/worker）。请先执行：cd worker && npm install && npm run build')
    process.exit(1)
  }

  const store = new Store(dataDir)

  if (args.importLegacy || !store.state.migration || !store.state.migration.done) {
    const summary = await discoverAndImport({ dataDir, store, extraDirs: args.legacyDirs || [] })
    if (summary.found) {
      console.log(`[migration] 检测到原版 VirtualBrowser 数据：${summary.snapshot}`)
      console.log(`[migration] 环境 ${summary.browserCount} 个，已导入键：${summary.keys.join(', ')}`)
      if (summary.profileCount) console.log(`[migration] 已匹配 ${summary.profileCount} 个原版浏览器配置目录`)
    } else {
      console.log('[migration] 未检测到原版数据，按全新安装运行')
    }
  }

  let pendingBootstrap = null
  if (!store.state.migration.done || args.importLegacy) {
    pendingBootstrap = loadPendingBootstrap(dataDir)
  }
  if (store.state.migration && store.state.migration.done && fs.existsSync(path.join(dataDir, 'migration', 'bootstrap.json'))) {
    // Leftover from a previous run where the UI already applied it; keep but don't re-inject.
    pendingBootstrap = null
  }

  const launcher = new Launcher({ appRoot: APP_ROOT, dataDir, store })
  // Close leftover Windows Firewall "Security Alert" dialogs for our browser
  // executable (their taskbar button looks like a search magnifier).
  try {
    startWinFirewallAlertCleaner(process.pid, path.join(APP_ROOT, 'electron', 'icon.ico'))
  } catch (e) {
    // non-fatal
  }
  const token = process.env.VB_UI_TOKEN || crypto.randomBytes(18).toString('hex')
  const sseClients = new Set()

  function broadcast(msg) {
    const payload = `data: ${JSON.stringify(msg)}\n\n`
    for (const res of sseClients) {
      try {
        res.write(payload)
      } catch (e) {
        sseClients.delete(res)
      }
    }
  }

  launcher.on('state', payload => broadcast({ type: 'state', running: payload.running }))
  launcher.on('log', msg => console.log('[host]', msg))

  let autoExtractBusy = false
  async function runAutoProxyResources() {
    if (autoExtractBusy) return
    autoExtractBusy = true
    try {
      const gd = JSON.parse(JSON.stringify(store.globalData || {}))
      const resources = Array.isArray(gd.proxyResources) ? gd.proxyResources : []
      if (!resources.length) return
      const proxies = Array.isArray(gd.proxies) ? gd.proxies : []
      const now = Date.now()
      const keyOf = p =>
        `${String(p.protocol || 'HTTP').toUpperCase()}|${String(p.host || '').toLowerCase()}|${p.port}|${p.user || ''}`
      const keys = new Set(proxies.map(keyOf))
      let changed = false
      let anySuccess = false
      let anyFail = false
      const notes = []
      for (const r of resources) {
        const intervalMin = Number(r.autoIntervalMin || 0)
        if (!(intervalMin > 0) || !r.url) continue
        const lastAttempt = Number(r.lastAttempt || 0)
        const lastExtract = Number(r.lastExtract || 0)
        const last = Math.max(lastAttempt, lastExtract)
        if (last && now - last < intervalMin * 60000) continue
        try {
          const text = await fetchTextUrl(r.url, 15000)
          const items = parseProxyText(text, r.protocol || 'HTTP')
          let added = 0
          for (const it of items) {
            if (added >= 500) break
            const p = { protocol: it.protocol || 'HTTP', host: it.host, port: String(it.port), user: it.user || '' }
            const k = keyOf(p)
            if (keys.has(k)) continue
            keys.add(k)
            proxies.push({
              id: 'p_auto_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
              name: `自动提取 ${added + 1}`,
              source: r.name || 'API 自动提取',
              protocol: p.protocol,
              host: p.host,
              port: p.port,
              user: p.user,
              pass: it.pass || '',
              remark: '',
              status: '',
              latency: 0,
              expiresAt: it.expiresAt || null,
              lastTest: 0
            })
            added++
          }
          r.lastAttempt = Date.now()
          r.lastExtract = Date.now()
          delete r.lastError
          anySuccess = true
          changed = true
          notes.push(`「${r.name || '未命名'}」新增 ${added} 个`)
          console.log(`[host] 代理资源「${r.name || '未命名'}」自动提取：新增 ${added} 个`)
        } catch (e) {
          r.lastAttempt = Date.now()
          r.lastError = e.message || String(e)
          anyFail = true
          changed = true
          notes.push(`「${r.name || '未命名'}」失败：${r.lastError}`)
          console.log(`[host] 代理资源「${r.name || '未命名'}」自动提取失败：${r.lastError}`)
        }
      }
      if (changed) {
        gd.proxies = proxies
        gd.proxyResources = resources
        store.setGlobalData(gd)
        broadcast({
          type: 'toast',
          title: '代理自动提取',
          message: notes.join('；'),
          level: anySuccess ? 'success' : anyFail ? 'warning' : 'info'
        })
        broadcast({ type: 'proxies-updated' })
      }
    } catch (e) {
      console.log('[host] 代理自动提取异常：', e.message)
    } finally {
      autoExtractBusy = false
    }
  }
  const autoProxyTimer = setInterval(() => {
    runAutoProxyResources().catch(() => {})
  }, 60000)
  setTimeout(() => {
    runAutoProxyResources().catch(() => {})
  }, 6000)
  launcher.on('ui-exit', info => {
    console.log('[host] 控制台窗口已关闭，正在退出…', info && info.code)
    setTimeout(() => shutdown(0), 300)
  })

  let serverRef = null
  let shuttingDown = false
  function shutdown(code) {
    if (shuttingDown) return
    shuttingDown = true
    clearInterval(autoProxyTimer)
    launcher.shutdown()
    for (const res of sseClients) {
      try {
        res.end()
      } catch (e) {
        // ignore
      }
    }
    sseClients.clear()
    if (serverRef) {
      serverRef.close(() => process.exit(code || 0))
      setTimeout(() => process.exit(code || 0), 1500)
    } else {
      process.exit(code || 0)
    }
  }

  function workerUrlFor(envId) {
    return `http://127.0.0.1:${port}/worker/index.html?vb_token=${encodeURIComponent(token)}&vb_env=${encodeURIComponent(envId)}`
  }

  function startUrlFor(env) {
    const homepage = env && env.homepage
    if (homepage && Number(homepage.mode) === 1 && homepage.value) {
      let v = String(homepage.value).trim()
      if (v && !/^[a-z][a-z0-9+.-]*:\/\//i.test(v) && v !== 'about:blank') v = 'https://' + v
      if (v) return v
    }
    if (!homepage || Number(homepage.mode) !== 1) {
      const gd = store.globalData || {}
      if (gd.startupPage === 'blank') return 'about:blank'
    }
    return workerUrlFor(env.id)
  }

  function authOk(req, url) {
    const qToken = url.searchParams.get('vb_token')
    if (qToken && qToken === token) return true
    const cookie = req.headers.cookie || ''
    return cookie.split(/;\s*/).some(part => part === `vb_ui_token=${token}`)
  }

  function sendJson(res, status, obj) {
    const body = JSON.stringify(obj)
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    })
    res.end(body)
  }

  async function handleChromeSend(body, req) {
    const name = String(body.name || '')
    const params = Array.isArray(body.params) ? body.params : []
    const envId = body.env ? String(body.env) : ''
    switch (name) {
      case 'getBrowserList':
        return { data: { users: store.browserList } }
      case 'getEnvLogs':
        return { data: launcher.getEnvLogs(params[0]) }
      case 'clearEnvLogs':
        return { data: launcher.clearEnvLogs(params[0]) }
      case 'setBrowserList': {
        const payload = params[0]
        let users = null
        if (payload && Array.isArray(payload.users)) users = payload.users
        else if (Array.isArray(payload)) users = payload
        if (!users) throw new Error('setBrowserList: 数据格式无效')
        store.setBrowserList(users)
        return { data: { users } }
      }
      case 'getGlobalData':
        return { data: JSON.stringify(store.globalData) }
      case 'setGlobalData': {
        let payload = params[0]
        if (typeof payload === 'string') payload = JSON.parse(payload)
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          throw new Error('setGlobalData: 数据格式无效')
        }
        store.setGlobalData(payload)
        return { data: 'ok' }
      }
      case 'deleteBrowser': {
        store.removeBrowser(params[0])
        return { data: true }
      }
      case 'getRuningBrowser':
        return launcher.runningIds()
      case 'getBrowserVersion':
        return { data: '145.0.0.0' }
      case 'launchBrowser': {
        const id = String(params[0])
        const env = store.getBrowser(id)
        if (!env) throw new Error('未找到浏览器环境：' + id)
        if (launcher.runningIds().includes(id)) return { data: true }
        const geo = (store.state.geoByEnv && store.state.geoByEnv[id]) || null
        const envForLaunch = { ...env, startUrl: startUrlFor(env), __startUrl: startUrlFor(env) }
        launcher.launchEnv(envForLaunch, geo).catch(err => {
          console.log('[host] 启动环境失败：', err.message)
          broadcast({
            type: 'launch-error',
            envId: id,
            error: err.message || String(err),
            running: launcher.runningIds()
          })
        })
        return { data: true }
      }
      case 'closeBrowser': {
        const ok = await launcher.closeEnv(params[0])
        return { data: ok }
      }
      case 'arrangeGrid': {
        const ids = Array.isArray(params[0]) ? params[0] : []
        const screen = params[1] || {}
        return { data: await launcher.arrangeGrid(ids, screen) }
      }
      case 'launchGrid': {
        const ids = Array.isArray(params[0]) ? params[0].map(String) : []
        const screen = params[1] || {}
        const envs = []
        for (const id of ids) {
          const env = store.getBrowser(id)
          if (!env) continue
          if (launcher.runningIds().includes(id)) continue
          const geo = (store.state.geoByEnv && store.state.geoByEnv[id]) || null
          envs.push({
            ...env,
            startUrl: startUrlFor(env),
            __startUrl: startUrlFor(env),
            __geo: geo
          })
        }
        return { data: await launcher.launchGrid(envs, ids, screen) }
      }
      case 'openDataDir': {
        try {
          const opener =
            process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
          const child = require('child_process').spawn(opener, [dataDir], {
            detached: true,
            stdio: 'ignore'
          })
          child.unref()
          return { data: true }
        } catch (e) {
          return { data: false }
        }
      }
      case 'checkProxy': {
        const ok = await checkProxy(params[0])
        return ok
      }
      case 'listExtensions': {
        return { data: listExtensions(dataDir) }
      }
      case 'installExtension': {
        return { data: installExtension(dataDir, params[0], params[1]) }
      }
      case 'updateExtension': {
        return { data: updateExtension(dataDir, params[0], params[1]) }
      }
      case 'removeExtension': {
        return { data: removeExtension(dataDir, params[0]) }
      }
      case 'getApiKey': {
        return { data: getOrCreateApiKey() }
      }
      case 'getAutoStart': {
        return { data: await getAutoStart() }
      }
      case 'setAutoStart': {
        return { data: await setAutoStart(!!params[0]) }
      }
      case 'fetchProxyApi': {
        const url = String(params[0] || '').trim()
        const text = await fetchTextUrl(url, 12000)
        return { data: text }
      }
      case 'getWindowMaterial': {
        let v = 'none'
        try {
          const f = path.join(dataDir, 'ui-window', 'window-material.txt')
          if (fs.existsSync(f)) {
            const raw = fs.readFileSync(f, 'utf8').trim()
            if (raw === 'mica' || raw === 'acrylic') v = raw
          }
        } catch (e) {
          // ignore
        }
        return { data: v }
      }
      case 'setWindowMaterial': {
        const v = ['none', 'mica', 'acrylic'].includes(params[0]) ? params[0] : 'none'
        try {
          const dir = path.join(dataDir, 'ui-window')
          fs.mkdirSync(dir, { recursive: true })
          fs.writeFileSync(path.join(dir, 'window-material.txt'), v === 'none' ? '' : v)
        } catch (e) {
          return { data: false }
        }
        return { data: true }
      }
      case 'getCloseAction': {
        let v = 'ask'
        try {
          const f = path.join(dataDir, 'ui-window', 'close-action.json')
          if (fs.existsSync(f)) {
            const d = JSON.parse(fs.readFileSync(f, 'utf8'))
            if (d && (d.closeAction === 'minimize' || d.closeAction === 'exit')) v = d.closeAction
          }
        } catch (e) {
          // ignore
        }
        return { data: v }
      }
      case 'setCloseAction': {
        const v = ['ask', 'minimize', 'exit'].includes(params[0]) ? params[0] : 'ask'
        try {
          const dir = path.join(dataDir, 'ui-window')
          fs.mkdirSync(dir, { recursive: true })
          fs.writeFileSync(path.join(dir, 'close-action.json'), JSON.stringify({ closeAction: v }))
        } catch (e) {
          return { data: false }
        }
        return { data: true }
      }
      case 'rotateApiKey': {
        const key = 'vb_' + crypto.randomBytes(20).toString('hex')
        fs.writeFileSync(apiKeyFile(), key)
        return { data: key }
      }
      case 'setIpGeo': {
        const geo = params[0]
        if (geo && typeof geo === 'object' && !Array.isArray(geo)) {
          store.setGeo(envId || 'default', geo)
        }
        return { data: true }
      }
      case 'hostInfo':
        return {
          data: {
            version: HOST_VERSION,
            dataDir,
            migration: store.state.migration,
            running: launcher.runningIds()
          }
        }
      default:
        throw new Error('未实现的宿主接口：' + name)
    }
  }

  function injectHtml(html, { isWorker, envId, url }) {
    const vb = { token, env: undefined }
    if (isWorker) vb.env = envId || url.searchParams.get('vb_env') || ''
    const pieces = []
    pieces.push(`<script>window.__VB__=${JSON.stringify(vb)};</script>`)
    if (!isWorker && pendingBootstrap) {
      // Runs synchronously before the app bundle, so the fork's own snapshot
      // logic sees the imported data and keeps its safety copy.
      pieces.push(
        `<script>(function(){try{if(localStorage.getItem('vb_host_bootstrap_done'))return;var b=${JSON.stringify(
          pendingBootstrap
        )};Object.keys(b).forEach(function(k){if(localStorage.getItem(k)===null)localStorage.setItem(k,b[k]);});localStorage.setItem('vb_host_bootstrap_done','1');fetch('/api/bootstrap-ack',{method:'POST',headers:{'content-type':'application/json','x-vb-token':${JSON.stringify(
          token
        )}},body:'{}'}).catch(function(){});}catch(e){}})();</script>`
      )
    }
    pieces.push('<script src="/vb-bridge.js"></script>')
    const inject = pieces.join('')
    if (/<head[^>]*>/i.test(html)) {
      return html.replace(/<head[^>]*>/i, m => m + inject)
    }
    return inject + html
  }

  function serveFile(res, file, reqUrl, { isWorker, envId }) {
    let stat
    try {
      stat = fs.statSync(file)
    } catch (e) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('Not Found')
      return
    }
    if (stat.isDirectory()) {
      return serveFile(res, path.join(file, 'index.html'), reqUrl, { isWorker, envId })
    }
    const ext = path.extname(file).toLowerCase()
    const type = MIME[ext] || 'application/octet-stream'
    let data = fs.readFileSync(file)
    if (ext === '.html') {
      data = Buffer.from(injectHtml(data.toString('utf8'), { isWorker, envId, url: reqUrl }), 'utf8')
    }
    res.writeHead(200, {
      'content-type': type,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    })
    res.end(data)
  }

  function vbLauncherVbs() {
    const candidates = [path.join(APP_ROOT, 'VB.vbs'), path.join(APP_ROOT, 'windows', 'VB.vbs')]
    for (const f of candidates) {
      if (fs.existsSync(f)) return f
    }
    return null
  }
  function getAutoStart() {
    return new Promise(resolve => {
      if (process.platform !== 'win32') return resolve(false)
      try {
        execFile(
          'reg.exe',
          ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'VBConsole'],
          { windowsHide: true },
          (err, stdout) => resolve(!err && /VBConsole/i.test(String(stdout || '')))
        )
      } catch (e) {
        resolve(false)
      }
    })
  }
  function setAutoStart(enabled) {
    return new Promise(resolve => {
      if (process.platform !== 'win32') return resolve(false)
      const vbs = vbLauncherVbs()
      const wscript = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'wscript.exe')
      try {
        if (enabled) {
          if (!vbs) return resolve(false)
          execFile(
            'reg.exe',
            [
              'add',
              'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
              '/v',
              'VBConsole',
              '/t',
              'REG_SZ',
              '/d',
              `"${wscript}" "${vbs}"`,
              '/f'
            ],
            { windowsHide: true },
            err => resolve(!err)
          )
        } else {
          execFile(
            'reg.exe',
            ['delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'VBConsole', '/f'],
            { windowsHide: true },
            () => resolve(false)
          )
        }
      } catch (e) {
        resolve(false)
      }
    })
  }

  function apiKeyFile() {
    return path.join(dataDir, 'api-key.txt')
  }
  function getOrCreateApiKey() {
    try {
      const f = apiKeyFile()
      if (fs.existsSync(f)) {
        const k = fs.readFileSync(f, 'utf8').trim()
        if (k) return k
      }
    } catch (e) {
      // ignore
    }
    const key = 'vb_' + crypto.randomBytes(20).toString('hex')
    try {
      fs.writeFileSync(apiKeyFile(), key)
    } catch (e) {
      // ignore
    }
    return key
  }
  function handleApiV1(req, res, url, pathname) {
    const send = (status, obj) => {
      const body = JSON.stringify(obj)
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(body)
    }
    const key = getOrCreateApiKey()
    const provided = req.headers['x-api-key'] || url.searchParams.get('api_key') || ''
    if (provided !== key) {
      send(401, { ok: false, error: 'invalid api key' })
      return
    }
    if (pathname === '/api/v1/ping') {
      send(200, { ok: true, data: { app: 'vb-host', time: new Date().toISOString() } })
      return
    }
    if (pathname === '/api/v1/environments' && req.method === 'GET') {
      send(200, { ok: true, data: store.browserList })
      return
    }
    if (pathname === '/api/v1/running' && req.method === 'GET') {
      send(200, { ok: true, data: launcher.runningIds() })
      return
    }
    const m = pathname.match(/^\/api\/v1\/environments\/([^/]+)(?:\/(launch|close))?$/)
    if (m) {
      const id = decodeURIComponent(m[1])
      const action = m[2]
      const env = store.getBrowser(id)
      if (!env) {
        send(404, { ok: false, error: 'environment not found' })
        return
      }
      if (!action && req.method === 'GET') {
        send(200, { ok: true, data: env })
        return
      }
      if (action === 'launch' && req.method === 'POST') {
        if (launcher.runningIds().includes(String(env.id))) {
          send(200, { ok: true, data: { alreadyRunning: true } })
          return
        }
        const geo = (store.state.geoByEnv && store.state.geoByEnv[String(env.id)]) || null
        launcher
          .launchEnv({ ...env, startUrl: startUrlFor(env), __startUrl: startUrlFor(env) }, geo)
          .catch(err => console.log('[host] API 启动环境失败：', err.message))
        send(202, { ok: true, data: { launching: true, id: String(env.id) } })
        return
      }
      if (action === 'close' && req.method === 'POST') {
        const closed = launcher.closeEnv(env.id)
        send(200, { ok: true, data: { closed: !!closed } })
        return
      }
    }
    send(404, { ok: false, error: 'not found' })
  }

  const server = http.createServer(async (req, res) => {
    let url
    try {
      url = new URL(req.url, `http://127.0.0.1:${port}`)
    } catch (e) {
      res.writeHead(400)
      res.end('Bad Request')
      return
    }
    const pathname = decodeURIComponent(url.pathname)

    if (pathname === '/vb-bridge.js' && req.method === 'GET') {
      const bridge = path.join(APP_ROOT, 'public', 'vb-bridge.js')
      res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' })
      res.end(fs.readFileSync(bridge))
      return
    }

    if (pathname === '/api/health') {
      sendJson(res, 200, { ok: true, app: 'vb-host', version: HOST_VERSION, dataDir })
      return
    }

    if (pathname.startsWith('/api/v1/')) {
      handleApiV1(req, res, url, pathname)
      return
    }

    if (pathname === '/api/events' && req.method === 'GET') {
      if (url.searchParams.get('token') !== token) {
        sendJson(res, 403, { ok: false, error: 'forbidden' })
        return
      }
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
        'x-accel-buffering': 'no'
      })
      res.write(`data: ${JSON.stringify({ type: 'state', running: launcher.runningIds() })}\n\n`)
      sseClients.add(res)
      req.on('close', () => sseClients.delete(res))
      return
    }

    if (pathname.startsWith('/api/')) {
      const headerToken = req.headers['x-vb-token']
      const cookieOk = (req.headers.cookie || '').split(/;\s*/).some(p => p === `vb_ui_token=${token}`)
      const qOk = url.searchParams.get('token') === token
      const authed = headerToken === token || qOk || cookieOk
      if (!authed) {
        sendJson(res, 403, { ok: false, error: 'forbidden' })
        return
      }
      try {
        if (pathname === '/api/chrome-send' && req.method === 'POST') {
          const body = await readJsonBody(req)
          try {
            const data = await handleChromeSend(body, req)
            sendJson(res, 200, { ok: true, data })
          } catch (err) {
            sendJson(res, 200, { ok: false, error: err.message, data: null })
          }
          return
        }
        if (pathname === '/api/bootstrap-ack' && req.method === 'POST') {
          acknowledgeBootstrap(dataDir, store)
          pendingBootstrap = null
          sendJson(res, 200, { ok: true })
          return
        }
        if (pathname === '/api/migration/status') {
          sendJson(res, 200, {
            ok: true,
            data: {
              migration: store.state.migration,
              pendingBootstrap: !!pendingBootstrap,
              pendingKeys: pendingBootstrap ? Object.keys(pendingBootstrap) : []
            }
          })
          return
        }
        sendJson(res, 404, { ok: false, error: 'not found' })
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err.message })
      }
      return
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405)
      res.end('Method Not Allowed')
      return
    }

    // UI pages & assets require the per-run token (query or cookie).
    if (!authOk(req, url)) {
      res.writeHead(403, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<html><body><h3>VB 控制台需要从 VB 启动器打开</h3></body></html>')
      return
    }
    if (url.searchParams.get('vb_token') === token) {
      res.setHeader(
        'Set-Cookie',
        `vb_ui_token=${token}; Path=/; HttpOnly; SameSite=Lax`
      )
    }

    const isWorker = pathname === '/worker' || pathname.startsWith('/worker/')
    const baseDir = isWorker ? WORKER_DIST : SERVER_DIST
    let rel = isWorker ? pathname.replace(/^\/worker/, '') : pathname
    if (!rel || rel === '/') rel = '/index.html'
    const safeRel = path.normalize(rel).replace(/^(\.\.[/\\])+/, '')
    const file = path.join(baseDir, safeRel)
    if (!file.startsWith(baseDir)) {
      res.writeHead(403)
      res.end('Forbidden')
      return
    }
    serveFile(res, file, url, { isWorker, envId: url.searchParams.get('vb_env') || '' })
  })

  serverRef = server

  server.on('error', async err => {
    if (err && err.code === 'EADDRINUSE') {
      // Already running: restore/focus the existing control panel instead of
      // spawning a new browser window or failing with a message box.
      try {
        const existing = fs.readFileSync(path.join(dataDir, 'ui-url.txt'), 'utf8').trim()
        if (existing && !(args.noUi || process.env.VB_NO_UI === '1')) {
          const focused = launcher.usesElectronUi()
            ? false
            : await launcher.focusUi().catch(() => false)
          if (focused) {
            console.log('[host] VB 已在运行，已恢复现有控制台窗口')
            setTimeout(() => process.exit(0), 200)
            return
          }
          console.log(`[host] VB 已在运行，重新打开控制台：${existing}`)
          launcher.launchUi(existing)
          setTimeout(() => process.exit(0), 800)
          return
        }
      } catch (e) {
        // ignore
      }
      console.error(`端口 ${port} 已被占用。请关闭已运行的 VB 实例，或设置 VB_PORT 使用其他端口。`)
      process.exit(2)
    }
    console.error('宿主服务出错：', err)
    process.exit(1)
  })

  server.listen(port, '127.0.0.1', () => {
    const uiUrl = `http://localhost:${port}/?vb_token=${encodeURIComponent(token)}`
    console.log(`[host] VB 宿主已启动：${uiUrl}`)
    console.log(`[host] 数据目录：${dataDir}`)
    try {
      fs.writeFileSync(path.join(dataDir, 'ui-url.txt'), uiUrl)
    } catch (e) {
      // ignore
    }
    if (args.noUi || process.env.VB_NO_UI === '1') {
      // Headless / test mode: caller drives the HTTP API directly.
      console.log('[host] VB_NO_UI / --no-ui，未自动打开控制台窗口')
      return
    }
    launcher.launchUi(uiUrl)
  })

  process.on('SIGINT', () => shutdown(0))
  process.on('SIGTERM', () => shutdown(0))
}

main().catch(err => {
  console.error('启动失败：', err)
  process.exit(1)
})
