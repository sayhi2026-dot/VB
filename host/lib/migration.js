'use strict'

const fs = require('fs')
const path = require('path')
const os = require('os')

const SENSITIVE_KEY = /^(Admin-Token|vb_local.*|vb_onedrive.*|vb_gdrive.*|vb-backup-config|vb_pre_upgrade_snapshot|vb_last_restore_backup|vb_host_bootstrap_done|vb_migration_v1_done)$/i
const SENSITIVE_CONTAINS = /(token|password|passwd|secret|cookie|session)/i
const MAX_VALUE_BYTES = 4 * 1024 * 1024

function uniqueExistingDirs(dirs) {
  const out = []
  const seen = new Set()
  for (const d of dirs) {
    if (!d) continue
    let p = d
    try {
      p = path.resolve(d)
      if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) continue
      const real = fs.realpathSync(p)
      if (seen.has(real)) continue
      seen.add(real)
      out.push(real)
    } catch (e) {
      // ignore
    }
  }
  return out
}

/**
 * Places where the original (proprietary) VirtualBrowser app keeps its
 * Electron user data on each platform. We only ever read from these paths.
 */
function legacyCandidateDirs(extraDirs) {
  const list = []
  const home = os.homedir()
  const env = process.env
  if (extraDirs) list.push(...extraDirs)

  if (env.VB_LEGACY_DIR) list.push(env.VB_LEGACY_DIR)

  if (process.platform === 'win32') {
    const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming')
    const localAppData = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local')
    const pf = env.ProgramFiles || env.PROGRAMFILES || 'C:\\Program Files'
    const pf86 = env['ProgramFiles(x86)'] || env.PROGRAMFILES_X86 || 'C:\\Program Files (x86)'
    list.push(
      path.join(appData, 'VirtualBrowser'),
      path.join(appData, 'VirtualBrowser', 'User Data'),
      path.join(appData, 'virtual-browser'),
      path.join(localAppData, 'VirtualBrowser'),
      path.join(localAppData, 'VirtualBrowser', 'User Data'),
      path.join(localAppData, 'VirtualBrowser', 'UserData'),
      path.join(localAppData, 'virtual-browser'),
      path.join(localAppData, 'Programs', 'VirtualBrowser'),
      path.join(pf, 'VirtualBrowser'),
      path.join(pf, 'VirtualBrowser', '.user-data'),
      path.join(pf, 'VirtualBrowser', 'resources'),
      path.join(pf86, 'VirtualBrowser'),
      path.join(pf86, 'VirtualBrowser', '.user-data')
    )
  } else if (process.platform === 'darwin') {
    list.push(
      path.join(home, 'Library', 'Application Support', 'VirtualBrowser'),
      path.join(home, 'Library', 'Application Support', 'VirtualBrowser', 'User Data'),
      path.join(home, 'Library', 'Application Support', 'virtual-browser'),
      '/Applications/VirtualBrowser.app/Contents/Resources'
    )
  } else {
    const config = env.XDG_CONFIG_HOME || path.join(home, '.config')
    const data = env.XDG_DATA_HOME || path.join(home, '.local', 'share')
    list.push(
      path.join(config, 'VirtualBrowser'),
      path.join(config, 'VirtualBrowser', 'User Data'),
      path.join(config, 'virtual-browser'),
      path.join(data, 'VirtualBrowser'),
      path.join(data, 'VirtualBrowser', 'User Data'),
      '/opt/VirtualBrowser',
      '/opt/VirtualBrowser/.user-data'
    )
  }
  return uniqueExistingDirs(list)
}

function walkDirs(root, maxDepth, visit) {
  const queue = [{ dir: root, depth: 0 }]
  const seen = new Set()
  while (queue.length) {
    const { dir, depth } = queue.shift()
    let real
    try {
      real = fs.realpathSync(dir)
    } catch (e) {
      continue
    }
    if (seen.has(real)) continue
    seen.add(real)
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch (e) {
      continue
    }
    visit(dir, entries)
    if (depth >= maxDepth) continue
    for (const ent of entries) {
      if (!ent.isDirectory()) continue
      const name = ent.name
      if (name === 'node_modules' || name === '.git' || name === 'Cache' || name === 'Code Cache') continue
      queue.push({ dir: path.join(dir, name), depth: depth + 1 })
    }
  }
}

function findLocalStorageLevelDbs(root) {
  const found = []
  walkDirs(root, 5, (dir, entries) => {
    const base = path.basename(dir)
    if (base === 'leveldb') {
      const parent = path.basename(path.dirname(dir))
      if (parent.toLowerCase() === 'local storage') found.push(dir)
    } else if (base.toLowerCase() === 'local storage') {
      for (const ent of entries) {
        if (ent.isDirectory() && ent.name === 'leveldb') found.push(path.join(dir, ent.name))
      }
    }
  })
  return [...new Set(found)]
}

function decodeStorageValue(buf) {
  if (!buf || !buf.length) return ''
  const tag = buf[0]
  const body = buf.subarray(1)
  if (tag === 0) return body.toString('utf16le')
  if (tag === 1) return body.toString('latin1')
  try {
    return buf.toString('utf8')
  } catch (e) {
    return ''
  }
}

function decodeStorageKey(keyBuf) {
  const key = keyBuf.toString('latin1')
  if (!key.startsWith('_')) return null
  const rest = key.slice(1)
  const sep = rest.indexOf('\u0000\u0001')
  if (sep < 0) return null
  return { origin: rest.slice(0, sep), key: rest.slice(sep + 2) }
}

async function readLevelDb(levelDir, tempRoot) {
  let ClassicLevel
  try {
    ClassicLevel = require('classic-level').ClassicLevel
  } catch (e) {
    throw new Error('缺少 classic-level 依赖（请在 host 目录执行 npm install）')
  }
  fs.mkdirSync(tempRoot, { recursive: true })
  const tempDir = path.join(tempRoot, 'copy-' + Date.now() + '-' + Math.random().toString(16).slice(2))
  fs.cpSync(levelDir, tempDir, { recursive: true })
  // Never let a stale LOCK from the old app block our read.
  try {
    fs.rmSync(path.join(tempDir, 'LOCK'), { force: true })
  } catch (e) {
    // ignore
  }
  const db = new ClassicLevel(tempDir, {
    keyEncoding: 'buffer',
    valueEncoding: 'buffer',
    readOnly: true
  })
  const entries = []
  try {
    for await (const [k, v] of db.iterator()) {
      const decoded = decodeStorageKey(Buffer.from(k))
      if (!decoded) continue
      entries.push({
        origin: decoded.origin,
        key: decoded.key,
        value: decodeStorageValue(Buffer.from(v))
      })
    }
  } finally {
    try {
      await db.close()
    } catch (e) {
      // ignore
    }
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch (e) {
      // ignore
    }
  }
  return entries
}

function pickBestOrigin(entries) {
  const byOrigin = new Map()
  for (const ent of entries) {
    if (!ent.key) continue
    if (!byOrigin.has(ent.origin)) byOrigin.set(ent.origin, {})
    byOrigin.get(ent.origin)[ent.key] = ent.value
  }
  let best = null
  let bestScore = -1
  for (const [origin, kv] of byOrigin) {
    let score = 0
    if (kv.list) score += 4
    if (kv.group) score += 2
    if (kv.GlobalData) score += 4
    score += Math.min(Object.keys(kv).length, 20) / 100
    if (/^file:\/\//.test(origin)) score += 1
    if (score > bestScore) {
      bestScore = score
      best = { origin, kv }
    }
  }
  return best
}

function sanitizeLegacyKv(kv) {
  const out = {}
  for (const [key, value] of Object.entries(kv || {})) {
    if (typeof value !== 'string') continue
    if (SENSITIVE_KEY.test(key)) continue
    if (/^vb_/.test(key)) continue
    if (SENSITIVE_CONTAINS.test(key)) continue
    if (Buffer.byteLength(value, 'utf8') > MAX_VALUE_BYTES) continue
    out[key] = value
  }
  return out
}

function parseListValue(kv) {
  if (!kv || !kv.list) return null
  try {
    const parsed = JSON.parse(kv.list)
    if (parsed && Array.isArray(parsed.users)) return parsed.users
    if (Array.isArray(parsed)) return parsed
  } catch (e) {
    // ignore
  }
  return null
}

function parseGlobalDataValue(kv) {
  if (!kv || !kv.GlobalData) return null
  try {
    const parsed = JSON.parse(kv.GlobalData)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
  } catch (e) {
    // ignore
  }
  return null
}

/**
 * Locate Chromium profile directories from the legacy app and try to map them
 * to environment ids by folder name (e.g. "1", "env-1", "profile-1") or name.
 */
function findLegacyProfiles(roots, envList) {
  const map = {}
  const envs = Array.isArray(envList) ? envList : []
  if (!envs.length) return map

  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, '')
  const wanted = new Map()
  for (const env of envs) {
    const id = String(env.id)
    const names = [id, `env-${id}`, `env_${id}`, `profile-${id}`, `profile_${id}`, `browser-${id}`, `browser_${id}`, `user-${id}`]
    names.forEach(n => wanted.set(n.toLowerCase(), id))
    if (env.name) {
      const n = norm(env.name)
      if (n && !wanted.has('name:' + n)) wanted.set('name:' + n, id)
    }
  }

  const foundRoots = []
  for (const root of roots) {
    walkDirs(root, 5, (dir, entries) => {
      const files = new Set(entries.filter(ent => ent.isFile()).map(ent => ent.name))
      if (!files.has('Cookies') && !files.has('Network Persistent State')) return
      const base = path.basename(dir)
      if (base === 'Network' && path.basename(path.dirname(dir)) === 'Default') {
        foundRoots.push(path.dirname(path.dirname(dir)))
      } else if (base === 'Default') {
        foundRoots.push(path.dirname(dir))
      } else if (entries.some(ent => ent.isDirectory() && ent.name === 'Default')) {
        foundRoots.push(dir)
      } else {
        // profile folder itself contains Cookies/History directly
        foundRoots.push(dir)
      }
    })
  }

  for (const profileRoot of [...new Set(foundRoots)]) {
    const base = path.basename(profileRoot).toLowerCase()
    let id = wanted.get(base)
    if (!id) {
      const cleaned = base.replace(/^profile[-_]?/, '').replace(/^env[-_]?/, '')
      if (wanted.has(cleaned)) id = wanted.get(cleaned)
    }
    if (!id) {
      const n = norm(path.basename(profileRoot))
      if (wanted.has('name:' + n)) id = wanted.get('name:' + n)
    }
    if (!id) continue
    if (map[id]) continue
    map[id] = profileRoot
  }
  return map
}

function readJsonIfExists(file) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    // ignore
  }
  return null
}

function parseLooseJson(text) {
  let value = JSON.parse(text)
  if (typeof value === 'string') value = JSON.parse(value)
  return value
}

/**
 * VirtualBrowser 2.4 moved environment data from the UI's localStorage to
 * plain JSON files in `<appData>/VirtualBrowser/User Data/`:
 *   virtual.dat -> {"users":[...]}   (same item schema the UI uses)
 *   global.dat  -> JSON string containing the GlobalData object
 * Groups are not stored separately in 2.4 (each item carries `group`), so we
 * derive a group list from the environments for the fork's group page.
 */
function scanLegacyDatFiles(root) {
  const dirs = new Map()
  walkDirs(root, 6, (dir, entries) => {
    for (const ent of entries) {
      if (!ent.isFile()) continue
      if (ent.name === 'virtual.dat' || ent.name === 'global.dat') {
        if (!dirs.has(dir)) dirs.set(dir, {})
        dirs.get(dir)[ent.name] = path.join(dir, ent.name)
      }
    }
  })
  const results = []
  for (const [dir, files] of dirs) {
    const kv = {}
    let users = null
    let globalData = null
    try {
      if (files['virtual.dat']) {
        const parsed = parseLooseJson(fs.readFileSync(files['virtual.dat'], 'utf8'))
        if (parsed && Array.isArray(parsed.users)) users = parsed.users
        else if (Array.isArray(parsed)) users = parsed
        if (users) kv.list = JSON.stringify({ users })
      }
    } catch (e) {
      // unreadable/corrupt virtual.dat: leave it untouched and skip
    }
    try {
      if (files['global.dat']) {
        const parsed = parseLooseJson(fs.readFileSync(files['global.dat'], 'utf8'))
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          globalData = parsed
          kv.GlobalData = JSON.stringify(parsed)
        }
      }
    } catch (e) {
      // ignore
    }
    if (Object.keys(kv).length === 0) continue
    if (users && !kv.group) {
      const names = []
      for (const item of users) {
        const g = item && typeof item.group === 'string' ? item.group.trim() : ''
        if (g && !names.includes(g)) names.push(g)
      }
      if (names.length) kv.group = JSON.stringify(names.map((name, i) => ({ id: i + 1, name })))
    }
    results.push({ type: 'dat', root, dbDir: dir, origin: 'dat', kv })
  }
  return results
}

/**
 * Scan for legacy VirtualBrowser data and import it (read-only on the legacy
 * files). Returns a summary. The imported localStorage keys stay in
 * `<dataDir>/migration/bootstrap.json` until the UI acknowledges them.
 */
async function discoverAndImport({ dataDir, store, extraDirs }) {
  const migrationDir = path.join(dataDir, 'migration')
  fs.mkdirSync(migrationDir, { recursive: true })
  const summary = {
    found: false,
    sources: [],
    origin: '',
    keys: [],
    browserCount: 0,
    profileCount: 0,
    snapshot: '',
    pendingBootstrap: null
  }

  const roots = legacyCandidateDirs(extraDirs)
  const stores = []
  for (const root of roots) {
    for (const dbDir of findLocalStorageLevelDbs(root)) {
      try {
        const entries = await readLevelDb(dbDir, path.join(migrationDir, 'tmp'))
        const best = pickBestOrigin(entries)
        if (best) stores.push({ root, dbDir, ...best })
      } catch (e) {
        summary.sources.push({ dbDir, error: String(e && e.message ? e.message : e) })
      }
    }
    // VirtualBrowser 2.4+: plain JSON files under VirtualBrowser/User Data/
    for (const dat of scanLegacyDatFiles(root)) stores.push(dat)
  }

  let bestStore = null
  let bestScore = -1
  for (const st of stores) {
    const kv = st.kv || {}
    let score = 0
    if (kv.list) score += 4
    if (kv.group) score += 2
    if (kv.GlobalData) score += 4
    score += Math.min(Object.keys(kv).length, 30) / 100
    if (score > bestScore) {
      bestScore = score
      bestStore = st
    }
  }

  if (!bestStore) {
    store.state.migration = {
      ...store.state.migration,
      done: true,
      scanned: true,
      imported: false,
      at: new Date().toISOString()
    }
    store.save()
    summary.scannedDirs = roots.length
    return summary
  }

  const kv = bestStore.kv || {}
  const legacyList = parseListValue(kv)
  const legacyGlobal = parseGlobalDataValue(kv)
  const sanitized = sanitizeLegacyKv(kv)

  summary.found = true
  summary.origin = bestStore.origin
  summary.keys = Object.keys(sanitized)
  summary.browserCount = legacyList ? legacyList.length : 0
  summary.snapshot = path.join(migrationDir, `legacy-snapshot-${Date.now()}.json`)
  fs.writeFileSync(
    summary.snapshot,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        sourceRoot: bestStore.root,
        leveldb: bestStore.dbDir,
        origin: bestStore.origin,
        localStorage: kv
      },
      null,
      2
    )
  )

  // Seed host state from the legacy snapshot when host state is still empty.
  if (legacyList && store.browserList.length === 0) {
    store.state.browserList = legacyList
  }
  if (legacyGlobal && Object.keys(store.globalData).length === 0) {
    store.state.globalData = legacyGlobal
  }

  const profileMap = findLegacyProfiles(roots, store.browserList)
  summary.profileCount = Object.keys(profileMap).length
  summary.profileMap = profileMap

  fs.writeFileSync(
    path.join(migrationDir, 'bootstrap.json'),
    JSON.stringify({ createdAt: new Date().toISOString(), localStorage: sanitized }, null, 2)
  )

  store.state.migration = {
    done: false,
    scanned: true,
    imported: true,
    at: new Date().toISOString(),
    source: bestStore.dbDir,
    root: bestStore.root,
    origin: bestStore.origin,
    keys: summary.keys,
    snapshot: summary.snapshot,
    profileMap
  }
  store.save()
  summary.pendingBootstrap = sanitized
  return summary
}

function loadPendingBootstrap(dataDir) {
  const file = path.join(dataDir, 'migration', 'bootstrap.json')
  const data = readJsonIfExists(file)
  if (!data || !data.localStorage || typeof data.localStorage !== 'object') return null
  return data.localStorage
}

function acknowledgeBootstrap(dataDir, store) {
  const file = path.join(dataDir, 'migration', 'bootstrap.json')
  try {
    if (fs.existsSync(file)) fs.rmSync(file, { force: true })
  } catch (e) {
    // ignore
  }
  store.state.migration = {
    ...store.state.migration,
    done: true,
    scanned: true,
    imported: true,
    ackedAt: new Date().toISOString()
  }
  store.save()
}

/**
 * Copy a legacy Chromium profile into our own profile dir, never touching the
 * source. Lock/singleton files are excluded so Chrome starts cleanly.
 */
const PROFILE_SKIP_BASENAMES = new Set([
  'SingletonLock',
  'SingletonCookie',
  'SingletonSocket',
  'lockfile',
  'DevToolsActivePort',
  'LOCK',
  // Never carry over the original profile's UI prefs/theme/new-tab data.
  'Preferences',
  'Secure Preferences',
  'Top Sites',
  'Top Sites-journal',
  'Shortcuts',
  'Shortcuts-journal'
])
const PROFILE_SKIP_DIRS = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'DawnCache',
  'DawnGraphiteCache',
  'DawnWebGPUCache',
  'ShaderCache',
  'GrShaderCache',
  'Crashpad',
  'BrowserMetrics',
  'component_crx_cache',
  'CacheStorage',
  'OptimizationGuidePredictionModels'
])
function skipProfileEntry(source, root) {
  const base = path.basename(source)
  if (PROFILE_SKIP_BASENAMES.has(base)) return false
  if (source !== root && PROFILE_SKIP_DIRS.has(base)) return false
  return true
}

function copyLegacyProfile(src, dst) {
  if (!src || !fs.existsSync(src)) return false
  if (fs.existsSync(dst) && fs.readdirSync(dst).length > 0) return false
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.cpSync(src, dst, {
    recursive: true,
    force: false,
    errorOnExist: false,
    filter: source => skipProfileEntry(source, src)
  })
  for (const f of ['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'lockfile', 'DevToolsActivePort']) {
    try {
      fs.rmSync(path.join(dst, f), { force: true })
    } catch (e) {
      // ignore
    }
  }
  return true
}

/**
 * Async version used by the launcher so a large legacy profile copy never
 * blocks the host event loop (SSE / control-panel requests stay responsive).
 */
async function copyLegacyProfileAsync(src, dst) {
  if (!src || !fs.existsSync(src)) return false
  if (fs.existsSync(dst) && fs.readdirSync(dst).length > 0) return false
  await fs.promises.mkdir(path.dirname(dst), { recursive: true })
  await fs.promises.cp(src, dst, {
    recursive: true,
    force: false,
    errorOnExist: false,
    filter: source => skipProfileEntry(source, src)
  })
  for (const f of ['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'lockfile', 'DevToolsActivePort']) {
    try {
      await fs.promises.rm(path.join(dst, f), { force: true })
    } catch (e) {
      // ignore
    }
  }
  return true
}

module.exports = {
  legacyCandidateDirs,
  findLocalStorageLevelDbs,
  readLevelDb,
  decodeStorageKey,
  decodeStorageValue,
  discoverAndImport,
  loadPendingBootstrap,
  acknowledgeBootstrap,
  copyLegacyProfile,
  copyLegacyProfileAsync,
  findLegacyProfiles,
  sanitizeLegacyKv
}
