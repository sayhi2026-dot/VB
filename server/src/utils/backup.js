/**
 * Data backup / restore for VB.
 *
 * All providers are user-configured and called directly from this browser.
 * No author-operated server is involved.
 *
 * Supported providers:
 *  - WebDAV (generic, Basic auth)
 *  - OneDrive (Microsoft Graph, OAuth2 PKCE, app folder)
 *  - Google Drive (Drive API, appDataFolder, GIS token flow)
 *  - Local JSON file export/import
 */
import { chromeSend } from '@/api/native'

export const BACKUP_CONFIG_KEY = 'vb-backup-config'
export const BACKUP_FILE_NAME = 'vb-backup.json'
const ONEDRIVE_TOKEN_KEY = 'vb_onedrive_token'
const ONEDRIVE_PENDING_KEY = 'vb_onedrive_pending'
const GDRIVE_TOKEN_KEY = 'vb_gdrive_token'

const EXCLUDED_LOCAL_KEYS = new Set([
  'Admin-Token',
  'vb_local_session',
  'vb_local_user',
  'vb-backup-config',
  'vb_onedrive_token',
  'vb_onedrive_pending',
  'vb_gdrive_token',
  'vb_last_restore_backup',
  'vb_pre_upgrade_snapshot',
  'vb_migration_v1_done',
  'vb_host_bootstrap_done'
])

const DEFAULT_CONFIG = {
  provider: 'webdav',
  autoBackup: false,
  intervalHours: 24,
  webdav: { url: '', username: '', password: '' },
  onedrive: { clientId: '', tenant: 'common' },
  gdrive: { clientId: '' },
  lastBackupAt: '',
  lastError: ''
}

export function getBackupConfig() {
  try {
    const stored = JSON.parse(localStorage.getItem(BACKUP_CONFIG_KEY) || '{}')
    return {
      ...DEFAULT_CONFIG,
      ...stored,
      webdav: { ...DEFAULT_CONFIG.webdav, ...(stored.webdav || {}) },
      onedrive: { ...DEFAULT_CONFIG.onedrive, ...(stored.onedrive || {}) },
      gdrive: { ...DEFAULT_CONFIG.gdrive, ...(stored.gdrive || {}) }
    }
  } catch (e) {
    return { ...DEFAULT_CONFIG }
  }
}

export function saveBackupConfig(config) {
  const merged = {
    ...getBackupConfig(),
    ...config,
    webdav: { ...getBackupConfig().webdav, ...(config.webdav || {}) },
    onedrive: { ...getBackupConfig().onedrive, ...(config.onedrive || {}) },
    gdrive: { ...getBackupConfig().gdrive, ...(config.gdrive || {}) }
  }
  localStorage.setItem(BACKUP_CONFIG_KEY, JSON.stringify(merged))
  return merged
}

function setLastBackupResult({ at, error }) {
  const cfg = getBackupConfig()
  if (at) cfg.lastBackupAt = at
  if (error !== undefined) cfg.lastError = error || ''
  localStorage.setItem(BACKUP_CONFIG_KEY, JSON.stringify(cfg))
}

export function hasNativeBridge() {
  return !!(window.chrome && typeof window.chrome.send === 'function')
}

/* ------------------------------------------------------------------ */
/* Data collection / restore                                           */
/* ------------------------------------------------------------------ */
export async function collectData() {
  const data = {
    format: 'vb-backup',
    version: 1,
    app: 'VB',
    createdAt: new Date().toISOString(),
    localStorage: {},
    native: null
  }

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key || EXCLUDED_LOCAL_KEYS.has(key)) continue
    data.localStorage[key] = localStorage.getItem(key)
  }

  if (hasNativeBridge()) {
    const native = {}
    try {
      const list = await chromeSend('getBrowserList')
      if (list && list.data !== undefined) native.browserList = list.data
    } catch (e) {
      // ignore
    }
    try {
      const globalData = await chromeSend('getGlobalData')
      if (globalData && globalData.data !== undefined) native.globalData = globalData.data
    } catch (e) {
      // ignore
    }
    if (Object.keys(native).length) data.native = native
  }

  return data
}

export function validateBackup(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('备份文件格式无效')
  if (payload.format !== 'vb-backup') throw new Error('不是 VB 备份文件')
  if (!payload.localStorage || typeof payload.localStorage !== 'object') {
    throw new Error('备份文件缺少本地数据')
  }
}

export async function applyData(payload) {
  validateBackup(payload)

  // Safety snapshot of current data before overwriting (recoverable locally).
  try {
    const previous = {}
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || EXCLUDED_LOCAL_KEYS.has(key)) continue
      previous[key] = localStorage.getItem(key)
    }
    localStorage.setItem(
      'vb_last_restore_backup',
      JSON.stringify({
        createdAt: new Date().toISOString(),
        localStorage: previous
      })
    )
  } catch (e) {
    // ignore snapshot failure
  }

  Object.keys(payload.localStorage).forEach(key => {
    if (EXCLUDED_LOCAL_KEYS.has(key)) return
    const value = payload.localStorage[key]
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
  })

  if (payload.native && hasNativeBridge()) {
    if (payload.native.browserList !== undefined) {
      try {
        await chromeSend('setBrowserList', payload.native.browserList)
      } catch (e) {
        // ignore
      }
    }
    if (payload.native.globalData !== undefined) {
      try {
        await chromeSend('setGlobalData', payload.native.globalData)
      } catch (e) {
        // ignore
      }
    }
  }

  return {
    keys: Object.keys(payload.localStorage).length,
    createdAt: payload.createdAt || '',
    hasNative: !!payload.native
  }
}

export function backupToJSONString(payload) {
  return JSON.stringify(payload, null, 2)
}

/**
 * On first run of VB, keep a copy of existing upstream data (same storage
 * keys, never modified in place) so an upgrade can always be rolled back.
 */
export function ensureMigrationSnapshot() {
  try {
    if (localStorage.getItem('vb_migration_v1_done')) return
    const previous = {}
    let hasData = false
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || EXCLUDED_LOCAL_KEYS.has(key)) continue
      previous[key] = localStorage.getItem(key)
      hasData = true
    }
    if (hasData) {
      localStorage.setItem(
        'vb_pre_upgrade_snapshot',
        JSON.stringify({ createdAt: new Date().toISOString(), localStorage: previous })
      )
    }
    localStorage.setItem('vb_migration_v1_done', '1')
  } catch (e) {
    // ignore
  }
}

export function hasPreUpgradeSnapshot() {
  return !!localStorage.getItem('vb_pre_upgrade_snapshot')
}

export async function restorePreUpgradeSnapshot() {
  const raw = localStorage.getItem('vb_pre_upgrade_snapshot')
  if (!raw) throw new Error('没有升级前快照')
  let snapshot
  try {
    snapshot = JSON.parse(raw)
  } catch (e) {
    throw new Error('升级前快照已损坏')
  }
  return applyData({ format: 'vb-backup', version: 1, ...snapshot, native: null })
}

export async function importFromJSONString(text) {
  let payload
  try {
    payload = JSON.parse(text)
  } catch (e) {
    throw new Error('无法解析备份文件（JSON 格式错误）')
  }
  return applyData(payload)
}

/* ------------------------------------------------------------------ */
/* WebDAV                                                              */
/* ------------------------------------------------------------------ */
function webdavBase(cfg) {
  const url = (cfg.url || '').trim()
  if (!url) throw new Error('请填写 WebDAV 地址')
  return url.replace(/\/+$/, '')
}

function webdavHeaders(cfg, extra) {
  const headers = { ...(extra || {}) }
  if (cfg.username || cfg.password) {
    headers.Authorization =
      'Basic ' + btoa(unescape(encodeURIComponent(`${cfg.username || ''}:${cfg.password || ''}`)))
  }
  return headers
}

async function webdavFetch(cfg, url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: webdavHeaders(cfg, options.headers)
  })
  if (!res.ok) throw new Error(`WebDAV 请求失败：HTTP ${res.status}`)
  return res
}

export async function webdavTest(cfg) {
  const base = webdavBase(cfg)
  const testUrl = `${base}/.vb-connection-test`
  await webdavFetch(cfg, testUrl, { method: 'PUT', body: 'ok' })
  try {
    await webdavFetch(cfg, testUrl, { method: 'DELETE' })
  } catch (e) {
    // ignore delete failure
  }
  return true
}

async function webdavUpload(cfg, body) {
  const base = webdavBase(cfg)
  await webdavFetch(cfg, `${base}/${BACKUP_FILE_NAME}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body
  })
}

async function webdavDownload(cfg) {
  const base = webdavBase(cfg)
  const res = await webdavFetch(cfg, `${base}/${BACKUP_FILE_NAME}`, { method: 'GET' })
  return res.text()
}

/* ------------------------------------------------------------------ */
/* OneDrive (Microsoft Graph, OAuth2 PKCE)                             */
/* ------------------------------------------------------------------ */
function randomString(length) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'
  const bytes = new Uint8Array(length)
  if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes)
  else for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256)
  let out = ''
  for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length]
  return out
}

async function pkceChallenge(verifier) {
  if (!window.crypto || !window.crypto.subtle || !window.TextEncoder) {
    throw new Error('当前环境不支持 WebCrypto，无法完成 OAuth PKCE')
  }
  const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  let binary = ''
  new Uint8Array(digest).forEach(b => {
    binary += String.fromCharCode(b)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function oneDriveRedirectUri() {
  return window.location.origin + window.location.pathname
}

export async function connectOneDrive(clientId, tenant) {
  if (!clientId) throw new Error('请填写 OneDrive 应用客户端 ID')
  const tenantId = (tenant || 'common').trim()
  const redirectUri = oneDriveRedirectUri()
  const verifier = randomString(64)
  const challenge = await pkceChallenge(verifier)
  const state = randomString(24)
  localStorage.setItem(
    ONEDRIVE_PENDING_KEY,
    JSON.stringify({ verifier, state, clientId, tenant: tenantId, redirectUri, ts: Date.now() })
  )
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    response_mode: 'query',
    scope: 'Files.ReadWrite.AppFolder offline_access',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256'
  })
  window.location.href = `https://login.microsoftonline.com/${encodeURIComponent(
    tenantId
  )}/oauth2/v2.0/authorize?${params.toString()}`
}

export async function handleOAuthCallback() {
  const search = new URLSearchParams(window.location.search)
  const code = search.get('code')
  const state = search.get('state')
  const error = search.get('error')
  if (!code && !error) return null
  if (!state) return null
  const pendingRaw = localStorage.getItem(ONEDRIVE_PENDING_KEY)
  if (!pendingRaw) return null
  let pending
  try {
    pending = JSON.parse(pendingRaw)
  } catch (e) {
    return null
  }
  if (pending.state !== state) return null

  const cleanUrl = () => {
    const url = window.location.pathname + window.location.hash
    window.history.replaceState({}, document.title, url)
  }

  if (error) {
    localStorage.removeItem(ONEDRIVE_PENDING_KEY)
    cleanUrl()
    throw new Error('OneDrive 授权失败：' + (search.get('error_description') || error))
  }

  const body = new URLSearchParams({
    client_id: pending.clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: pending.redirectUri,
    code_verifier: pending.verifier,
    scope: 'Files.ReadWrite.AppFolder offline_access'
  })
  const res = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(
      pending.tenant || 'common'
    )}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    }
  )
  const json = await res.json()
  localStorage.removeItem(ONEDRIVE_PENDING_KEY)
  cleanUrl()
  if (!res.ok || !json.access_token) {
    throw new Error(
      'OneDrive 令牌获取失败：' + (json.error_description || json.error || res.status)
    )
  }
  const token = {
    access_token: json.access_token,
    refresh_token: json.refresh_token,
    expires_at: Date.now() + (Number(json.expires_in) || 3600) * 1000,
    clientId: pending.clientId,
    tenant: pending.tenant || 'common'
  }
  localStorage.setItem(ONEDRIVE_TOKEN_KEY, JSON.stringify(token))
  return { provider: 'onedrive', ok: true }
}

export function isOneDriveConnected() {
  try {
    const token = JSON.parse(localStorage.getItem(ONEDRIVE_TOKEN_KEY) || 'null')
    return !!(token && (token.access_token || token.refresh_token))
  } catch (e) {
    return false
  }
}

export function disconnectOneDrive() {
  localStorage.removeItem(ONEDRIVE_TOKEN_KEY)
  localStorage.removeItem(ONEDRIVE_PENDING_KEY)
}

async function getOneDriveToken() {
  const token = JSON.parse(localStorage.getItem(ONEDRIVE_TOKEN_KEY) || 'null')
  if (!token) throw new Error('尚未连接 OneDrive')
  if (token.access_token && token.expires_at > Date.now() + 60000) return token.access_token
  if (!token.refresh_token) throw new Error('OneDrive 登录已过期，请重新连接')
  const cfg = getBackupConfig()
  const clientId = token.clientId || cfg.onedrive.clientId
  const tenant = token.tenant || cfg.onedrive.tenant || 'common'
  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'refresh_token',
    refresh_token: token.refresh_token,
    scope: 'Files.ReadWrite.AppFolder offline_access'
  })
  const res = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    }
  )
  const json = await res.json()
  if (!res.ok || !json.access_token) {
    throw new Error(
      'OneDrive 刷新令牌失败：' + (json.error_description || json.error || res.status)
    )
  }
  const next = {
    ...token,
    access_token: json.access_token,
    refresh_token: json.refresh_token || token.refresh_token,
    expires_at: Date.now() + (Number(json.expires_in) || 3600) * 1000
  }
  localStorage.setItem(ONEDRIVE_TOKEN_KEY, JSON.stringify(next))
  return next.access_token
}

function oneDriveFilePath() {
  return `/me/drive/special/approot:/${BACKUP_FILE_NAME}:/content`
}

export async function oneDriveTest() {
  const token = await getOneDriveToken()
  const res = await fetch('https://graph.microsoft.com/v1.0/me/drive/special/approot', {
    headers: { Authorization: `Bearer ${token}` }
  })
  if (!res.ok) throw new Error(`OneDrive 请求失败：HTTP ${res.status}`)
  return true
}

async function oneDriveUpload(body) {
  const token = await getOneDriveToken()
  const res = await fetch(`https://graph.microsoft.com/v1.0${oneDriveFilePath()}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body
  })
  if (!res.ok) throw new Error(`OneDrive 上传失败：HTTP ${res.status}`)
}

async function oneDriveDownload() {
  const token = await getOneDriveToken()
  const res = await fetch(`https://graph.microsoft.com/v1.0${oneDriveFilePath()}`, {
    headers: { Authorization: `Bearer ${token}` }
  })
  if (!res.ok) throw new Error(`OneDrive 下载失败：HTTP ${res.status}（尚无备份文件？）`)
  return res.text()
}

/* ------------------------------------------------------------------ */
/* Google Drive (appDataFolder, GIS token model)                       */
/* ------------------------------------------------------------------ */
function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`)
    if (existing) return resolve()
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('无法加载 Google 登录脚本'))
    document.head.appendChild(script)
  })
}

function getGoogleDriveToken() {
  try {
    const token = JSON.parse(localStorage.getItem(GDRIVE_TOKEN_KEY) || 'null')
    if (!token || !token.access_token) return null
    if (token.expires_at && token.expires_at < Date.now() + 30000) return null
    return token
  } catch (e) {
    return null
  }
}

export function isGoogleDriveConnected() {
  return !!getGoogleDriveToken()
}

export function disconnectGoogleDrive() {
  localStorage.removeItem(GDRIVE_TOKEN_KEY)
}

export async function connectGoogleDrive(clientId) {
  if (!clientId) throw new Error('请填写 Google OAuth 客户端 ID')
  await loadScriptOnce('https://accounts.google.com/gsi/client')
  if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
    throw new Error('Google 登录组件不可用')
  }
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'https://www.googleapis.com/auth/drive.appdata',
      callback: resp => {
        if (resp.error) {
          reject(new Error('Google Drive 授权失败：' + (resp.error_description || resp.error)))
          return
        }
        const token = {
          access_token: resp.access_token,
          expires_at: Date.now() + (Number(resp.expires_in) || 3600) * 1000,
          clientId
        }
        localStorage.setItem(GDRIVE_TOKEN_KEY, JSON.stringify(token))
        resolve(token)
      }
    })
    try {
      client.requestAccessToken({ prompt: 'consent' })
    } catch (e) {
      reject(e)
    }
  })
}

async function gdriveRequest(token, url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) }
  })
  if (res.status === 401) {
    localStorage.removeItem(GDRIVE_TOKEN_KEY)
    throw new Error('Google Drive 登录已过期，请重新连接')
  }
  if (!res.ok) throw new Error(`Google Drive 请求失败：HTTP ${res.status}`)
  return res
}

async function gdriveFindFile(token) {
  const q = encodeURIComponent(`name='${BACKUP_FILE_NAME}' and trashed=false`)
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appData&q=${q}&fields=${encodeURIComponent(
    'files(id,name,modifiedTime)'
  )}&pageSize=10`
  const res = await gdriveRequest(token, url)
  const json = await res.json()
  return (json.files && json.files[0]) || null
}

export async function googleDriveTest() {
  const token = getGoogleDriveToken()
  if (!token) throw new Error('尚未连接 Google Drive')
  await gdriveFindFile(token.access_token)
  return true
}

async function googleDriveUpload(body) {
  const token = getGoogleDriveToken()
  if (!token) throw new Error('尚未连接 Google Drive')
  const accessToken = token.access_token
  let file = await gdriveFindFile(accessToken)
  if (!file) {
    const createRes = await gdriveRequest(
      accessToken,
      'https://www.googleapis.com/drive/v3/files',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: BACKUP_FILE_NAME, parents: ['appDataFolder'] })
      }
    )
    file = await createRes.json()
  }
  const uploadRes = await gdriveRequest(
    accessToken,
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
      file.id
    )}?uploadType=media`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body
    }
  )
  return uploadRes.json().catch(() => ({}))
}

async function googleDriveDownload() {
  const token = getGoogleDriveToken()
  if (!token) throw new Error('尚未连接 Google Drive')
  const file = await gdriveFindFile(token.access_token)
  if (!file) throw new Error('Google Drive 中没有备份文件')
  const res = await gdriveRequest(
    token.access_token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`
  )
  return res.text()
}

/* ------------------------------------------------------------------ */
/* Orchestration                                                       */
/* ------------------------------------------------------------------ */
export async function runCloudBackup() {
  const cfg = getBackupConfig()
  const provider = cfg.provider
  if (provider === 'local') throw new Error('本地导出不使用云端接口')
  try {
    const payload = await collectData()
    const body = JSON.stringify(payload)
    if (provider === 'webdav') await webdavUpload(cfg.webdav, body)
    else if (provider === 'onedrive') await oneDriveUpload(body)
    else if (provider === 'gdrive') await googleDriveUpload(body)
    else throw new Error('未知的备份服务：' + provider)
    const at = new Date().toISOString()
    setLastBackupResult({ at, error: '' })
    return { at, size: body.length, fileName: BACKUP_FILE_NAME }
  } catch (e) {
    setLastBackupResult({ error: e.message || String(e) })
    throw e
  }
}

export async function runCloudRestore() {
  const cfg = getBackupConfig()
  const provider = cfg.provider
  let text
  if (provider === 'webdav') text = await webdavDownload(cfg.webdav)
  else if (provider === 'onedrive') text = await oneDriveDownload()
  else if (provider === 'gdrive') text = await googleDriveDownload()
  else throw new Error('未知的备份服务：' + provider)
  const result = await importFromJSONString(text)
  return result
}

export async function testCloudConnection() {
  const cfg = getBackupConfig()
  if (cfg.provider === 'webdav') return webdavTest(cfg.webdav)
  if (cfg.provider === 'onedrive') return oneDriveTest()
  if (cfg.provider === 'gdrive') return googleDriveTest()
  throw new Error('请选择云端备份服务')
}

/* ------------------------------------------------------------------ */
/* Auto backup                                                         */
/* ------------------------------------------------------------------ */
let autoTimer = null

async function checkAutoBackup() {
  const cfg = getBackupConfig()
  if (!cfg.autoBackup) return
  if (!cfg.provider || cfg.provider === 'local') return
  const intervalMs = Math.max(1, Number(cfg.intervalHours) || 24) * 60 * 60 * 1000
  const last = cfg.lastBackupAt ? Date.parse(cfg.lastBackupAt) : 0
  if (last && Date.now() - last < intervalMs) return
  try {
    await runCloudBackup()
  } catch (e) {
    // error stored in config.lastError
  }
}

export function initAutoBackup() {
  if (autoTimer) return
  setTimeout(checkAutoBackup, 15000)
  autoTimer = setInterval(checkAutoBackup, 5 * 60 * 1000)
}
