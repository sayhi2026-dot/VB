/**
 * Local authentication for VB.
 *
 * Credentials and sessions live only in this browser's localStorage.
 * No request is ever sent to an external or author-operated server.
 */

const USER_KEY = 'vb_local_user'
const SESSION_KEY = 'Admin-Token'
const SESSION_INFO_KEY = 'vb_local_session'
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000 // 7 days

function toHex(bytes) {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}

function randomHex(length = 32) {
  const bytes = new Uint8Array(length)
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  return toHex(bytes)
}

/* ------------------------------------------------------------------ */
/* Pure JS SHA-256 fallback (used when WebCrypto is unavailable)      */
/* ------------------------------------------------------------------ */
function sha256HexFallback(input) {
  const utf8 = unescape(encodeURIComponent(input))
  const bytes = []
  for (let i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i))
  const bitLen = bytes.length * 8
  bytes.push(0x80)
  while (bytes.length % 64 !== 56) bytes.push(0)
  for (let i = 7; i >= 0; i--) bytes.push((bitLen / Math.pow(2, 8 * i)) & 0xff)

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]

  let h0 = 0x6a09e667
  let h1 = 0xbb67ae85
  let h2 = 0x3c6ef372
  let h3 = 0xa54ff53a
  let h4 = 0x510e527f
  let h5 = 0x9b05688c
  let h6 = 0x1f83d9ab
  let h7 = 0x5be0cd19

  const rotr = (x, n) => (x >>> n) | (x << (32 - n))

  for (let off = 0; off < bytes.length; off += 64) {
    const w = new Array(64)
    for (let i = 0; i < 16; i++) {
      w[i] =
        ((bytes[off + i * 4] << 24) |
          (bytes[off + i * 4 + 1] << 16) |
          (bytes[off + i * 4 + 2] << 8) |
          bytes[off + i * 4 + 3]) >>>
        0
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }
    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    let f = h5
    let g = h6
    let h = h7
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0
      h = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }
    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map(x => x.toString(16).padStart(8, '0')).join('')
}

async function deriveHash(password, salt) {
  if (window.crypto && window.crypto.subtle && window.TextEncoder) {
    try {
      const enc = new TextEncoder()
      const keyMaterial = await window.crypto.subtle.importKey(
        'raw',
        enc.encode(password),
        'PBKDF2',
        false,
        ['deriveBits']
      )
      const bits = await window.crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: enc.encode(salt),
          iterations: 150000,
          hash: 'SHA-256'
        },
        keyMaterial,
        256
      )
      return 'pbkdf2$' + toHex(new Uint8Array(bits))
    } catch (e) {
      // fall through to JS fallback
    }
  }
  let digest = sha256HexFallback(salt + ':' + password)
  for (let i = 0; i < 20000; i++) {
    digest = sha256HexFallback(salt + ':' + digest)
  }
  return 'fallback$' + digest
}

export function hasLocalUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return false
    const user = JSON.parse(raw)
    return !!(user && user.username && user.hash && user.salt)
  } catch (e) {
    return false
  }
}

export function getLocalUsername() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || '{}').username || ''
  } catch (e) {
    return ''
  }
}

export async function setupLocalUser(username, password) {
  if (hasLocalUser()) throw new Error('本地账户已存在')
  const name = (username || '').trim()
  if (!name) throw new Error('请输入用户名')
  if (!password || password.length < 6) throw new Error('密码至少需要 6 位')
  const salt = randomHex(16)
  const hash = await deriveHash(password, salt)
  localStorage.setItem(
    USER_KEY,
    JSON.stringify({
      username: name,
      salt,
      hash,
      createdAt: new Date().toISOString()
    })
  )
  return true
}

export async function verifyLocalUser(username, password) {
  if (!hasLocalUser()) throw new Error('本地账户尚未设置')
  const user = JSON.parse(localStorage.getItem(USER_KEY))
  if (username !== user.username) throw new Error('用户名或密码错误')
  const hash = await deriveHash(password, user.salt)
  if (hash !== user.hash) throw new Error('用户名或密码错误')
  return true
}

export async function changeLocalPassword(oldPassword, newPassword) {
  if (!hasLocalUser()) throw new Error('本地账户尚未设置')
  const user = JSON.parse(localStorage.getItem(USER_KEY))
  const oldHash = await deriveHash(oldPassword, user.salt)
  if (oldHash !== user.hash) throw new Error('原密码错误')
  if (!newPassword || newPassword.length < 6) throw new Error('新密码至少需要 6 位')
  const salt = randomHex(16)
  const hash = await deriveHash(newPassword, salt)
  localStorage.setItem(
    USER_KEY,
    JSON.stringify({
      username: user.username,
      salt,
      hash,
      createdAt: user.createdAt,
      updatedAt: new Date().toISOString()
    })
  )
  return true
}

export function createSession(username) {
  const token = 'local-' + randomHex(24)
  const expiresAt = Date.now() + SESSION_TTL
  localStorage.setItem(SESSION_KEY, token)
  localStorage.setItem(SESSION_INFO_KEY, JSON.stringify({ token, username, expiresAt }))
  return token
}

export function getSession() {
  try {
    const token = localStorage.getItem(SESSION_KEY)
    if (!token) return null
    const info = JSON.parse(localStorage.getItem(SESSION_INFO_KEY) || 'null')
    if (!info || info.token !== token) return null
    if (!info.expiresAt || info.expiresAt < Date.now()) {
      clearSession()
      return null
    }
    return info
  } catch (e) {
    return null
  }
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
  localStorage.removeItem(SESSION_INFO_KEY)
}

export async function loginLocal(username, password) {
  await verifyLocalUser((username || '').trim(), password)
  const token = createSession(username)
  return {
    token,
    username,
    roles: ['admin'],
    name: username,
    introduction: '本地管理员',
    avatar: ''
  }
}

export async function getLocalInfo(token) {
  const session = getSession()
  if (!session || (token && session.token !== token)) {
    throw new Error('登录已过期，请重新登录')
  }
  return {
    roles: ['admin'],
    name: session.username,
    avatar: '',
    introduction: '本地管理员'
  }
}
