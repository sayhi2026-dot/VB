import { loginLocal, getLocalInfo, clearSession } from '@/utils/localAuth'

/**
 * Local-only auth API. Nothing here contacts a remote server.
 */
export function login(data) {
  return loginLocal(data.username, data.password).then(info => ({
    code: 20000,
    data: { token: info.token }
  }))
}

export function getInfo(token) {
  return getLocalInfo(token).then(info => ({
    code: 20000,
    data: info
  }))
}

export function logout() {
  clearSession()
  return Promise.resolve({ code: 20000, data: 'success' })
}
