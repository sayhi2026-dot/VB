'use strict'

function normalizeProtocol(raw, fallback) {
  const s = String(raw || fallback || 'HTTP').toUpperCase()
  if (s.startsWith('SOCKS')) return 'SOCKS5'
  if (s === 'HTTPS') return 'HTTPS'
  return 'HTTP'
}

function parseExpiry(raw) {
  if (!raw) return null
  let ts = Number(raw)
  if (!isNaN(ts)) {
    if (ts < 1e12) ts *= 1000
    return ts > 0 ? ts : null
  }
  const d = Date.parse(String(raw))
  return isNaN(d) ? null : d
}

function parseLine(line, fallbackProtocol) {
  let text = String(line || '').trim()
  if (!text) return null
  let protocol = normalizeProtocol(fallbackProtocol, 'HTTP')
  let user = ''
  let pass = ''
  const pm = text.match(/^(https?|socks5?):\/\//i)
  if (pm) {
    protocol = normalizeProtocol(pm[1], 'HTTP')
    text = text.slice(pm[0].length)
  }
  let host = ''
  let port = ''
  if (text.includes('@')) {
    const at = text.lastIndexOf('@')
    const auth = text.slice(0, at)
    const server = text.slice(at + 1)
    const parts = server.split(':')
    host = parts[0]
    port = parts[1] || ''
    const au = auth.split(':')
    user = au[0] || ''
    pass = au.slice(1).join(':') || ''
  } else {
    const parts = text.split(':')
    host = parts[0]
    port = parts[1] || ''
    if (parts.length >= 4) {
      user = parts[2]
      pass = parts.slice(3).join(':')
    }
  }
  if (!host || !/^\d{1,5}$/.test(port)) return null
  const p = Number(port)
  if (p < 1 || p > 65535) return null
  return { protocol, host: String(host).trim(), port: String(port), user: String(user || ''), pass: String(pass || ''), expiresAt: null }
}

function pickArray(o) {
  if (Array.isArray(o)) return o
  if (!o || typeof o !== 'object') return null
  for (const k of ['data', 'list', 'proxies', 'result', 'items', 'proxy_list']) {
    if (Array.isArray(o[k])) return o[k]
    if (o[k] && typeof o[k] === 'object') {
      const inner = pickArray(o[k])
      if (inner) return inner
    }
  }
  return null
}

function parseProxyText(text, fallbackProtocol) {
  const trimmed = String(text || '').trim()
  if (!trimmed) return []
  const out = []
  const pushUnique = p => {
    if (!p) return
    if (out.length >= 2000) return
    out.push(p)
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const obj = JSON.parse(trimmed)
      const arr = pickArray(obj)
      if (arr) {
        for (const it of arr.slice(0, 2000)) {
          if (typeof it === 'string') {
            const p = parseLine(it, fallbackProtocol)
            if (p) pushUnique(p)
            continue
          }
          if (!it || typeof it !== 'object') continue
          let host = it.ip || it.host || it.address || it.server || it.hostname || ''
          let port = it.port || it.port_number || ''
          if (typeof host === 'string' && host.includes(':') && !port) {
            const sp = host.split(':')
            host = sp[0]
            port = sp[1]
          }
          if (!host || !port) continue
          const proto = normalizeProtocol(it.protocol || it.type || it.scheme, fallbackProtocol)
          const user = it.username || it.user || it.account || it.auth_user || ''
          const pass = it.password || it.pass || it.pwd || ''
          const p = parseLine(
            `${proto.toLowerCase()}://${user ? encodeURIComponent(user) + (pass ? ':' + encodeURIComponent(pass) : '') + '@' : ''}${host}:${port}`,
            proto
          )
          if (!p) continue
          p.protocol = proto
          const expRaw = it.expire_time || it.expires_at || it.expire_at || it.expired_at || it.expire || null
          if (expRaw) p.expiresAt = parseExpiry(expRaw)
          pushUnique(p)
        }
      }
    } catch (e) {
      // fall through to line parsing
    }
  }
  if (!out.length) {
    const lines = trimmed.split(/[\r\n;]+/).map(s => s.trim()).filter(Boolean)
    for (const line of lines.slice(0, 1000)) {
      const p = parseLine(line, fallbackProtocol)
      if (p) pushUnique(p)
      if (out.length >= 2000) break
    }
  }
  return out
}

module.exports = { parseProxyText, parseLine, normalizeProtocol }
