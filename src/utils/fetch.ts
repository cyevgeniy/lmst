import { current, logout, session } from '../core/config'

export async function fetchJson<T = any>(
  url: string,
  opts: RequestInit & { withCredentials?: boolean } = {},
): Promise<T> {
  const { withCredentials, ...init } = opts
  if (withCredentials) {
    if (!session || !current() || new URL(url).origin !== session.origin)
      throw Error()
    init.headers = { Authorization: 'Bearer ' + session.token }
    init.redirect = 'error'
  }
  const res = await fetch(url, init)
  if (withCredentials && res.status === 401) logout()
  if (!res.ok) throw Error('HTTP ' + res.status)
  const data = await res.json()
  if (!current()) throw Error()
  return data
}
