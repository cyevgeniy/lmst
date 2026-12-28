// One immutable session per document. A change discards the whole UI, including
// cached pages, file inputs and subscriptions, before another account is used.
const key = 'lmst-session'
const snapshot = localStorage.getItem(key)
interface Session {
  origin: string
  token: string
}
function read(): Session | undefined {
  try {
    const value = JSON.parse(snapshot || 'null')
    if (
      typeof value?.token === 'string' &&
      value.token.trim() &&
      value.origin.startsWith('https://') &&
      new URL(value.origin).origin === value.origin
    )
      return value
  } catch {
    /* Treat corrupt storage as signed out. */
  }
}
export const session = read()
export const server = session?.origin ?? 'https://mstdn.social'

export function current() {
  return snapshot === localStorage.getItem(key)
}

export function reset() {
  sessionStorage.removeItem('lmst-login')
  sessionStorage.removeItem('lmst-app')
  document.body.replaceChildren()
  location.replace('/')
}

export function logout() {
  if (current()) localStorage.removeItem(key)
  reset()
}

export function save(origin: string, token: string) {
  if (current()) localStorage.setItem(key, JSON.stringify({ origin, token }))
}

export function watchSession() {
  for (const name of ['token', 'appInfo', 'server', 'user'])
    localStorage.removeItem('lmst-' + name)
  function check() {
    if (!current()) reset()
  }
  addEventListener('storage', check)
  addEventListener('pageshow', check)
  check()
}
