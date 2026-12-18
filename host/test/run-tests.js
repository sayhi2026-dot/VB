'use strict'

/**
 * End-to-end checks for the VB open-source host:
 *  - legacy VirtualBrowser LevelDB import (read-only, snapshot, seeding)
 *  - HTTP bridge used by the server/worker UI (chrome.send compatibility)
 *  - data persistence across restarts and safe bootstrap acknowledgement
 *  - real Chromium launch with proxy/UA/timezone/fingerprint overrides
 *
 * Requires a Chrome/Chromium binary (CHROME path env or auto-detect) and an
 * X server only if not using headless mode. In CI we run fully headless.
 */
const fs = require('fs')
const path = require('path')
const os = require('os')
const crypto = require('crypto')
const { spawn } = require('child_process')
const assert = require('assert')

const HOST_DIR = path.join(__dirname, '..')
const { ClassicLevel } = require('classic-level')
const { Store } = require('../lib/store')
const { discoverAndImport, acknowledgeBootstrap, loadPendingBootstrap } = require('../lib/migration')
const { Launcher, findChrome } = require('../lib/launcher')
const { CDP } = require('../lib/cdp')

const CHROME = findChrome(HOST_DIR)
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-host-test-'))
let passed = 0
const children = []

function log(msg) {
  console.log(msg)
}
function ok(name) {
  passed++
  log('PASS ' + name)
}
function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}
function dirHash(root) {
  const h = crypto.createHash('sha256')
  const walk = dir => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(dir, ent.name)
      if (ent.isDirectory()) walk(p)
      else h.update(path.relative(root, p)).update(fs.readFileSync(p))
    }
  }
  walk(root)
  return h.digest('hex')
}

async function makeLegacyFixture(root) {
  const appdata = path.join(root, 'appdata')
  const levelDir = path.join(appdata, 'Default', 'Local Storage', 'leveldb')
  fs.mkdirSync(levelDir, { recursive: true })
  const db = new ClassicLevel(levelDir, { keyEncoding: 'buffer', valueEncoding: 'buffer' })
  await db.open()
  const encKey = k => Buffer.concat([Buffer.from('_file://', 'latin1'), Buffer.from([0, 1]), Buffer.from(k, 'latin1')])
  const encVal = v => Buffer.concat([Buffer.from([0]), Buffer.from(v, 'utf16le')])
  const list = {
    users: [
      {
        id: 1,
        name: '淘宝-1',
        group: '默认分组',
        os: 'Win 11',
        proxy: { mode: 2, protocol: 'HTTP', host: '127.0.0.1', port: 8080, user: '', pass: '', url: 'http://127.0.0.1:8080' },
        ua: { mode: 1, value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' },
        'ua-language': { mode: 2, language: 'zh-CN', value: 'zh-CN,zh' },
        'time-zone': { mode: 2, utc: 'Asia/Shanghai', locale: 'zh-CN', zone: 'UTC+8:00' },
        homepage: { mode: 0, value: '' },
        screen: { mode: 1, _value: '1600 x 900', width: 1600, height: 900 },
        cpu: { mode: 1, value: 8 },
        memory: { mode: 1, value: 8 },
        webgl: { mode: 1, vendor: 'Google Inc. (Intel)' },
        location: { mode: 2, enable: 1, longitude: 121.47, latitude: 31.23, precision: 100 }
      }
    ]
  }
  const entries = {
    list: JSON.stringify(list),
    group: JSON.stringify([{ id: 1, name: '默认分组' }]),
    GlobalData: JSON.stringify({ apiLink: '', theme: 'light', custom: '测试中文' }),
    size: 'mini',
    'Admin-Token': 'legacy-secret-token'
  }
  for (const [k, v] of Object.entries(entries)) {
    await db.put(encKey(k), encVal(v))
  }
  await db.close()

  // A legacy Chromium profile dir for env 1, matching how the old runtime
  // keeps per-environment data under an id-named folder.
  const profile = path.join(root, 'profiles', '1')
  fs.mkdirSync(path.join(profile, 'Default'), { recursive: true })
  fs.writeFileSync(path.join(profile, 'Default', 'Cookies'), 'legacy-cookies-fixture')
  fs.writeFileSync(path.join(profile, 'Default', 'Preferences'), '{"profile":{"name":"legacy"}}')
  fs.writeFileSync(path.join(profile, 'SingletonLock'), 'stale-lock')
  return root
}

async function startHost({ port, dataDir, legacyDir, token = 'test-token' }) {
  const args = [path.join(HOST_DIR, 'server.js'), '--no-ui', `--port=${port}`, `--data-dir=${dataDir}`]
  if (legacyDir) args.push(`--legacy-dir=${legacyDir}`)
  const child = spawn(process.execPath, args, {
    cwd: HOST_DIR,
    env: {
      ...process.env,
      VB_UI_TOKEN: token,
      VB_CHROME: CHROME,
      VB_BROWSER_HEADLESS: '1',
      VB_DISABLE_GPU: '1',
      DISPLAY: process.env.DISPLAY || ':99'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  })
  children.push(child)
  let out = ''
  child.stdout.on('data', d => (out += d.toString()))
  child.stderr.on('data', d => (out += d.toString()))
  let healthy = false
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`)
      if (r.ok) {
        healthy = true
        break
      }
    } catch (e) {
      // not up yet
    }
    await sleep(100)
  }
  if (!healthy) throw new Error('host did not start: ' + out)
  return { child, getLog: () => out }
}

async function api(port, token, name, params = [], env = '') {
  const r = await fetch(`http://127.0.0.1:${port}/api/chrome-send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-vb-token': token },
    body: JSON.stringify({ name, params, env })
  })
  return { status: r.status, body: await r.json() }
}

async function connectChrome(profileDir) {
  const portFile = path.join(profileDir, 'DevToolsActivePort')
  for (let i = 0; i < 100; i++) {
    if (fs.existsSync(portFile)) break
    await sleep(100)
  }
  const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)
  const cdp = new CDP(`ws://127.0.0.1:${lines[0]}${lines[1]}`)
  await cdp.connect()
  return cdp
}

async function evalInPage(cdp, sessionId, expression) {
  const res = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)
  if (res.exceptionDetails) throw new Error('page eval exception: ' + JSON.stringify(res.exceptionDetails))
  return res.result && res.result.value
}

async function attachToPage(cdp, matchUrl) {
  const { targetInfos = [] } = await cdp.send('Target.getTargets')
  const targets = targetInfos.filter(t => t.type === 'page')
  const target = matchUrl ? targets.find(t => t.url.includes(matchUrl)) || targets[0] : targets[0]
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
  return { sessionId, target }
}

async function testMigration() {
  const root = path.join(TMP, 'legacy')
  await makeLegacyFixture(root)
  const before = dirHash(root)
  const dataDir = path.join(TMP, 'data-migration')
  const store = new Store(dataDir)
  const summary = await discoverAndImport({ dataDir, store, extraDirs: [root] })
  assert.strictEqual(summary.found, true)
  assert.deepStrictEqual(summary.keys.sort(), ['GlobalData', 'group', 'list', 'size'])
  assert.strictEqual(store.browserList.length, 1)
  assert.strictEqual(store.browserList[0].name, '淘宝-1')
  assert.strictEqual(store.globalData.custom, '测试中文')
  assert.strictEqual(summary.profileMap['1'], path.join(root, 'profiles', '1'))
  assert.ok(fs.existsSync(summary.snapshot))
  assert.ok(loadPendingBootstrap(dataDir))
  assert.strictEqual(dirHash(root), before, 'legacy data must never be modified')
  ok('legacy LevelDB import + profile mapping + read-only source')

  // API token/session must not be imported
  const boot = loadPendingBootstrap(dataDir)
  assert.ok(!('Admin-Token' in boot))
  acknowledgeBootstrap(dataDir, store)
  assert.strictEqual(loadPendingBootstrap(dataDir), null)
  assert.strictEqual(store.state.migration.done, true)
  assert.strictEqual(store.browserList.length, 1)
  ok('bootstrap acknowledgement + snapshot safety')
}

async function testMigration24Dat() {
  // VirtualBrowser 2.4 stores data as JSON files under VirtualBrowser/User Data
  const root = path.join(TMP, 'legacy24')
  const dataDir = path.join(root, 'VirtualBrowser', 'User Data')
  fs.mkdirSync(path.join(dataDir, '1', 'Default'), { recursive: true })
  const users = [
    {
      id: 1,
      name: '2.4 环境',
      group: '电商',
      os: 'Win 11',
      proxy: { mode: 2, protocol: 'HTTP', host: '127.0.0.1', port: 8080, user: 'u', pass: 'p' },
      ua: { mode: 1, value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0' },
      'ua-language': { mode: 2, language: 'zh-CN', value: 'zh-CN,zh' },
      'time-zone': { mode: 2, utc: 'Asia/Shanghai', locale: 'zh-CN' },
      homepage: { mode: 0, value: '' }
    }
  ]
  fs.writeFileSync(path.join(dataDir, 'virtual.dat'), JSON.stringify({ users }))
  // observed 2.4 format: double-encoded JSON string
  fs.writeFileSync(
    path.join(dataDir, 'global.dat'),
    JSON.stringify(JSON.stringify({ apiLink: 'https://ipwho.is/', theme: 'dark', custom: '2.4全局' }))
  )
  fs.writeFileSync(path.join(dataDir, '1', 'Default', 'Cookies'), 'old-cookies')
  const before = dirHash(root)
  const store = new Store(path.join(TMP, 'data-24dat'))
  const summary = await discoverAndImport({ dataDir: path.join(TMP, 'data-24dat'), store, extraDirs: [root] })
  assert.strictEqual(summary.found, true)
  assert.strictEqual(store.browserList.length, 1)
  assert.strictEqual(store.browserList[0].name, '2.4 环境')
  assert.strictEqual(store.globalData.custom, '2.4全局')
  assert.strictEqual(summary.profileMap['1'], path.join(dataDir, '1'))
  const boot = loadPendingBootstrap(path.join(TMP, 'data-24dat'))
  assert.ok(boot.list.includes('2.4 环境'))
  assert.ok(boot.group.includes('电商'), 'group list derived from 2.4 items')
  assert.ok(boot.GlobalData.includes('2.4全局'))
  assert.strictEqual(dirHash(root), before, '2.4 data files must not be modified')
  ok('VirtualBrowser 2.4 virtual.dat/global.dat import + derived groups + profile copy source')
}

async function testHostApi() {
  const root = path.join(TMP, 'legacy-api')
  await makeLegacyFixture(root)
  const dataDir = path.join(TMP, 'data-api')
  const port = 17898
  let host = await startHost({ port, dataDir, legacyDir: root })
  let r = await fetch(`http://127.0.0.1:${port}/?vb_token=test-token`)
  let html = await r.text()
  assert.ok(html.includes('/vb-bridge.js'))
  assert.ok(html.includes('vb_host_bootstrap_done'))
  assert.ok(html.includes('淘宝-1'))
  const unauth = await fetch(`http://127.0.0.1:${port}/`)
  assert.strictEqual(unauth.status, 403)
  ok('host injects migration bootstrap and bridge, auth enforced')

  r = await api(port, 'test-token', 'getBrowserList')
  assert.strictEqual(r.body.ok, true)
  assert.strictEqual(r.body.data.data.users.length, 1)
  r = await api(port, 'test-token', 'getGlobalData')
  assert.strictEqual(JSON.parse(r.body.data.data).custom, '测试中文')
  r = await api(port, 'test-token', 'getRuningBrowser')
  assert.ok(Array.isArray(r.body.data))
  ok('chrome.send compatible responses (list/global/running)')

  // ack bootstrap -> pending gone, second page load has no bootstrap payload
  await fetch(`http://127.0.0.1:${port}/api/bootstrap-ack`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-vb-token': 'test-token' },
    body: '{}'
  })
  const st = await (await fetch(`http://127.0.0.1:${port}/api/migration/status?token=test-token`)).json()
  assert.strictEqual(st.data.migration.done, true)
  assert.strictEqual(st.data.pendingBootstrap, false)
  html = await (await fetch(`http://127.0.0.1:${port}/?vb_token=test-token`)).text()
  assert.ok(!html.includes('vb_host_bootstrap_done'))
  ok('bootstrap applied once and acknowledged')

  // update state and verify persistence across restart
  const newList = {
    users: [
      ...(await api(port, 'test-token', 'getBrowserList')).body.data.data.users,
      { id: 2, name: '新环境', proxy: { mode: 1 }, ua: { mode: 1, value: 'UA2' } }
    ]
  }
  r = await api(port, 'test-token', 'setBrowserList', [newList])
  assert.strictEqual(r.body.ok, true)
  r = await api(port, 'test-token', 'setGlobalData', [JSON.stringify({ apiLink: '', theme: 'dark' })])
  assert.strictEqual(r.body.ok, true)
  r = await api(port, 'test-token', 'setIpGeo', [{ ip: '1.2.3.4' }], '1')
  assert.strictEqual(r.body.ok, true)
  r = await api(port, 'test-token', 'checkProxy', ['http://127.0.0.1:1'])
  assert.strictEqual(r.body.data, false)
  const bad = await api(port, 'test-token', 'unknownMethod')
  assert.strictEqual(bad.body.ok, false)

  host.child.kill('SIGTERM')
  await sleep(400)
  host = await startHost({ port, dataDir, legacyDir: root })
  r = await api(port, 'test-token', 'getBrowserList')
  assert.strictEqual(r.body.data.data.users.length, 2)
  r = await api(port, 'test-token', 'getGlobalData')
  assert.strictEqual(JSON.parse(r.body.data.data).theme, 'dark')
  const st2 = await (await fetch(`http://127.0.0.1:${port}/api/migration/status?token=test-token`)).json()
  assert.strictEqual(st2.data.migration.done, true)
  assert.strictEqual(st2.data.pendingBootstrap, false)
  ok('state persists across restart, no duplicate migration import')

  // launch + close environment through the API
  r = await api(port, 'test-token', 'launchBrowser', ['1'])
  assert.strictEqual(r.body.ok, true)
  let running = []
  for (let i = 0; i < 80; i++) {
    r = await api(port, 'test-token', 'getRuningBrowser')
    running = r.body.data
    if (running.includes('1')) break
    await sleep(150)
  }
  assert.ok(running.includes('1'), 'browser should be reported running')
  r = await api(port, 'test-token', 'closeBrowser', ['1'])
  assert.strictEqual(r.body.ok, true)
  for (let i = 0; i < 60; i++) {
    r = await api(port, 'test-token', 'getRuningBrowser')
    if (!r.body.data.includes('1')) break
    await sleep(150)
  }
  assert.ok(!r.body.data.includes('1'), 'browser should stop after close')
  ok('launchBrowser / getRuningBrowser / closeBrowser lifecycle')

  host.child.kill('SIGTERM')
  await sleep(300)
}

async function testUiAndWorkerInChrome() {
  const root = path.join(TMP, 'legacy-ui')
  await makeLegacyFixture(root)
  const dataDir = path.join(TMP, 'data-ui')
  const port = 17897
  const host = await startHost({ port, dataDir, legacyDir: root })
  const token = 'test-token'
  const uiProfile = path.join(TMP, 'ui-chrome-profile')
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      `--user-data-dir=${uiProfile}`,
      `http://127.0.0.1:${port}/?vb_token=${token}`
    ],
    { stdio: 'ignore' }
  )
  children.push(chrome)
  const cdp = await connectChrome(uiProfile)
  let sessionId = null
  for (let i = 0; i < 40 && !sessionId; i++) {
    const { targetInfos = [] } = await cdp.send('Target.getTargets')
    const page = targetInfos.find(t => t.type === 'page')
    if (page) {
      const att = await cdp.send('Target.attachToTarget', { targetId: page.targetId, flatten: true })
      sessionId = att.sessionId
      break
    }
    await sleep(150)
  }
  await cdp.send('Page.enable', {}, sessionId).catch(() => {})
  await sleep(2500)
  const info = await evalInPage(
    cdp,
    sessionId,
    `JSON.stringify({title: document.title, keys: Object.keys(localStorage), list: localStorage.getItem('list'), group: localStorage.getItem('group'), gd: localStorage.getItem('GlobalData'), done: localStorage.getItem('vb_host_bootstrap_done'), snap: localStorage.getItem('vb_pre_upgrade_snapshot'), mig: localStorage.getItem('vb_migration_v1_done'), body: (document.body.innerText||'').slice(0,200)})`
  )
  const parsed = JSON.parse(info)
  assert.strictEqual(parsed.title, 'Virtual Browser')
  assert.ok(parsed.keys.includes('list'), 'legacy list imported into localStorage')
  assert.ok(parsed.list.includes('淘宝-1'))
  assert.ok(parsed.group.includes('默认分组'))
  assert.ok(parsed.gd.includes('测试中文'))
  assert.strictEqual(parsed.done, '1')
  assert.strictEqual(parsed.mig, '1')
  assert.ok(parsed.snap && parsed.snap.includes('淘宝-1'), 'fork pre-upgrade snapshot kept after import')
  assert.ok(parsed.body.length > 0)
  ok('control UI boots in Chromium, legacy data injected before bundle')

  // Worker page through the host bridge
  const { targetId } = await cdp.send('Target.createTarget', {
    url: `http://127.0.0.1:${port}/worker/index.html?vb_token=${token}&vb_env=1`
  })
  const att2 = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
  await sleep(1500)
  const winfo = await evalInPage(
    cdp,
    att2.sessionId,
    `JSON.stringify({bridge: !!(window.__VB_HOST__ && window.__VB_HOST__.bridge), send: typeof window.chrome.send, env: window.__VB_HOST__ && window.__VB_HOST__.env, body: (document.body.innerText||'').slice(0,120)})`
  )
  const wparsed = JSON.parse(winfo)
  assert.strictEqual(wparsed.bridge, true)
  assert.strictEqual(wparsed.send, 'function')
  assert.strictEqual(wparsed.env, '1')
  ok('worker page gets chrome.send bridge and env context')

  // migrate status acknowledged by UI
  await sleep(300)
  const st = await (await fetch(`http://127.0.0.1:17997/api/health`).catch(() => null))
  void st
  const status = await (await fetch(`http://127.0.0.1:${port}/api/migration/status?token=${token}`)).json()
  assert.strictEqual(status.data.migration.done, true)
  ok('UI acknowledged bootstrap import')

  await cdp.send('Browser.close').catch(() => {})
  cdp.close()
  host.child.kill('SIGTERM')
  await sleep(300)
}

async function testLauncherFingerprint() {
  const dataDir = path.join(TMP, 'data-launcher')
  fs.mkdirSync(dataDir, { recursive: true })
  const store = new Store(dataDir)
  const env = {
    id: 7,
    name: 'fp',
    os: 'Win 11',
    proxy: { mode: 1 },
    ua: { mode: 1, value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' },
    'ua-language': { mode: 2, language: 'zh-CN', value: 'zh-CN,zh' },
    'time-zone': { mode: 2, utc: 'Asia/Shanghai', locale: 'zh-CN' },
    screen: { mode: 1, _value: '1600 x 900', width: 1600, height: 900 },
    cpu: { mode: 1, value: 8 },
    memory: { mode: 1, value: 8 },
    webgl: { mode: 1, vendor: 'Google Inc. (Intel)' },
    location: { mode: 2, enable: 1, longitude: 121.47, latitude: 31.23, precision: 100 }
  }
  store.setBrowserList([env])
  const pageFile = path.join(TMP, 'fp-page.html')
  fs.writeFileSync(pageFile, '<!doctype html><title>fp</title><h1>fp</h1>')
  const launcher = new Launcher({ appRoot: HOST_DIR, dataDir, store })
  process.env.VB_BROWSER_HEADLESS = '1'
  process.env.VB_DISABLE_GPU = '1'
  await launcher.launchEnv({ ...env, startUrl: 'file://' + pageFile }, null)
  const entry = launcher.running.get('7')
  assert.ok(entry && entry.cdp, 'launcher started CDP')
  // find the page target and attach to evaluate
  let info = null
  for (let i = 0; i < 40; i++) {
    const { targetInfos = [] } = await entry.cdp.send('Target.getTargets')
    const page = targetInfos.find(t => t.type === 'page' && t.url.includes('fp-page.html'))
    if (page) {
      const att = await entry.cdp.send('Target.attachToTarget', { targetId: page.targetId, flatten: true })
      await sleep(300)
      const raw = await evalInPage(
        entry.cdp,
        att.sessionId,
        `JSON.stringify({ua: navigator.userAgent, plat: navigator.platform, langs: navigator.languages, hc: navigator.hardwareConcurrency, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, webdriver: navigator.webdriver, sw: screen.width, sh: screen.height})`
      )
      info = JSON.parse(raw)
      break
    }
    await sleep(200)
  }
  assert.ok(info, 'page loaded')
  assert.ok(info.ua.includes('Windows NT 10.0'), 'UA override applied: ' + info.ua)
  assert.strictEqual(info.plat, 'Win32')
  assert.deepStrictEqual(info.langs, ['zh-CN', 'zh'])
  assert.strictEqual(info.hc, 8)
  assert.strictEqual(info.tz, 'Asia/Shanghai')
  assert.strictEqual(info.webdriver, false)
  assert.strictEqual(info.sw, 1600)
  assert.strictEqual(info.sh, 900)
  ok('real Chromium launch applies UA/timezone/locale/screen/hardware overrides')
  await launcher.closeEnv('7')
  await sleep(300)
  launcher.shutdown()
}

async function main() {
  log('Chrome runtime:', CHROME)
  await testMigration()
  await testMigration24Dat()
  await testHostApi()
  await testUiAndWorkerInChrome()
  await testLauncherFingerprint()
  log(`\nALL TESTS PASSED (${passed} groups)`)
}

main()
  .catch(err => {
    console.error('TEST FAILED:', err)
    process.exitCode = 1
  })
  .finally(async () => {
    for (const c of children) {
      try {
        c.kill('SIGKILL')
      } catch (e) {
        // ignore
      }
    }
    try {
      fs.rmSync(TMP, { recursive: true, force: true })
    } catch (e) {
      // ignore
    }
    setTimeout(() => process.exit(process.exitCode || 0), 200)
  })
