import { getSession } from '@/utils/localAuth'

const TokenKey = 'Admin-Token'

export function getToken() {
  const session = getSession()
  return session ? session.token : null
}

export function setToken(token) {
  return localStorage.setItem(TokenKey, token)
}

export function removeToken() {
  localStorage.removeItem(TokenKey)
  localStorage.removeItem('vb_local_session')
  return null
}
