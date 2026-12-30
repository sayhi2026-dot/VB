const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const AdmZip = require('adm-zip')

function extRoot(dataDir) {
  return path.join(dataDir, 'extensions')
}

function metaPath(dataDir, id) {
  return path.join(extRoot(dataDir), id, 'vb-meta.json')
}

function readMeta(dataDir, id) {
  try {
    return JSON.parse(fs.readFileSync(metaPath(dataDir, id), 'utf8'))
  } catch (e) {
    return null
  }
}

function writeMeta(dataDir, id, meta) {
  fs.mkdirSync(path.join(extRoot(dataDir), id), { recursive: true })
  fs.writeFileSync(metaPath(dataDir, id), JSON.stringify(meta, null, 2))
}

function listExtensions(dataDir) {
  const root = extRoot(dataDir)
  if (!fs.existsSync(root)) return []
  const out = []
  for (const name of fs.readdirSync(root)) {
    const m = readMeta(dataDir, name)
    if (!m) continue
    let manifest = null
    let fileCount = 0
    let totalSize = 0
    try {
      const dir = path.join(root, name)
      manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))
      const walk = d => {
        for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
          const fp = path.join(d, ent.name)
          if (ent.isDirectory()) walk(fp)
          else {
            fileCount++
            try {
              totalSize += fs.statSync(fp).size
            } catch (e) {
              // ignore
            }
          }
        }
      }
      walk(dir)
    } catch (e) {
      manifest = null
    }
    const manifestPermissions = []
    const perms = manifest && (manifest.permissions || manifest.optional_permissions)
    if (Array.isArray(perms)) {
      for (const p of perms) manifestPermissions.push(String(p))
    }
    const hostPerms = manifest && manifest.host_permissions
    if (Array.isArray(hostPerms)) {
      for (const h of hostPerms) manifestPermissions.push(String(h))
    }
    out.push({
      id: m.id || name,
      name: m.name || name,
      version: m.version || '0.0.0',
      description: m.description || '',
      enabled: m.enabled !== false,
      scope: m.scope === 'envs' ? 'envs' : m.scope === 'disabled' ? 'disabled' : 'global',
      envs: Array.isArray(m.envs) ? m.envs.map(String) : [],
      createdAt: m.createdAt || 0,
      size: totalSize || m.size || 0,
      manifestVersion: (manifest && manifest.manifest_version) || 3,
      permissions: manifestPermissions.slice(0, 12),
      fileCount,
      homepageUrl: (manifest && (manifest.homepage_url || (manifest.action && manifest.action.default_popup) || '')) || ''
    })
  }
  out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  return out
}

function installExtension(dataDir, filename, base64) {
  if (!base64 || typeof base64 !== 'string') throw new Error('缺少扩展文件内容')
  let buf = Buffer.from(base64, 'base64')
  // CRX header ("Cr24") -> strip header and use embedded ZIP.
  if (buf.slice(0, 4).toString('ascii') === 'Cr24') {
    const zipSig = buf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
    if (zipSig > 0) buf = buf.slice(zipSig)
  }
  let zip
  try {
    zip = new AdmZip(buf)
  } catch (e) {
    throw new Error('无法解析扩展文件（需为 CRX 或 ZIP）')
  }
  const entries = zip.getEntries()
  let manifestEntry =
    entries.find(e => !e.isDirectory && /^manifest\.json$/i.test(e.entryName)) ||
    entries.find(e => !e.isDirectory && /^[^/]+\/manifest\.json$/i.test(e.entryName))
  if (!manifestEntry) throw new Error('压缩包内未找到 manifest.json，不是有效的浏览器扩展')
  let manifest
  try {
    manifest = JSON.parse(zip.readAsText(manifestEntry))
  } catch (e) {
    throw new Error('manifest.json 解析失败')
  }
  const id = 'ext_' + crypto.randomBytes(6).toString('hex')
  const target = path.join(extRoot(dataDir), id)
  const prefix = manifestEntry.entryName.includes('/')
    ? manifestEntry.entryName.slice(0, manifestEntry.entryName.indexOf('/') + 1)
    : ''
  fs.mkdirSync(target, { recursive: true })
  for (const entry of entries) {
    if (entry.isDirectory) continue
    let rel = entry.entryName.replace(/\\/g, '/')
    if (prefix && rel.startsWith(prefix)) rel = rel.slice(prefix.length)
    if (!rel || rel.startsWith('/') || rel.includes('..')) continue
    const dest = path.join(target, rel)
    if (!dest.startsWith(target + path.sep)) continue
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, entry.getData())
  }
  const meta = {
    id,
    name: manifest.name || String(filename || id),
    version: manifest.version || '0.0.0',
    description: manifest.description || '',
    enabled: true,
    scope: 'global',
    envs: [],
    createdAt: Date.now(),
    size: buf.length
  }
  writeMeta(dataDir, id, meta)
  return listExtensions(dataDir).find(x => x.id === id) || meta
}

function updateExtension(dataDir, id, patch) {
  const m = readMeta(dataDir, id)
  if (!m) throw new Error('扩展不存在：' + id)
  if (patch && typeof patch === 'object') {
    if (typeof patch.enabled === 'boolean') m.enabled = patch.enabled
    if (patch.scope === 'global' || patch.scope === 'envs' || patch.scope === 'disabled') {
      m.scope = patch.scope
    }
    if (Array.isArray(patch.envs)) m.envs = patch.envs.map(String)
  }
  if (m.scope === 'disabled') m.enabled = false
  writeMeta(dataDir, id, m)
  return listExtensions(dataDir).find(x => x.id === id) || m
}

function removeExtension(dataDir, id) {
  const dir = path.join(extRoot(dataDir), id)
  if (!dir.startsWith(extRoot(dataDir))) return false
  if (!fs.existsSync(dir)) return false
  fs.rmSync(dir, { recursive: true, force: true })
  return true
}

function extensionPathsForEnv(dataDir, envId) {
  return listExtensions(dataDir)
    .filter(e => {
      if (!e.enabled || e.scope === 'disabled') return false
      if (e.scope === 'global') return true
      return e.scope === 'envs' && e.envs.map(String).includes(String(envId))
    })
    .map(e => path.join(extRoot(dataDir), e.id))
    .filter(p => fs.existsSync(path.join(p, 'manifest.json')))
}

module.exports = {
  listExtensions,
  installExtension,
  updateExtension,
  removeExtension,
  extensionPathsForEnv
}
