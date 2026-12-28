/// <reference types="node" />
import { webcrypto } from 'node:crypto'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'

const origin = 'https://social.example'
const token = { access_token: 'test-token', token_type: 'Bearer' }
const key = 'lmst-session'
const request = vi.fn()
const replace = vi.fn()
const json = (value: unknown, status = 200) => ({
  ok: status === 200,
  status,
  json: async () => value,
})
beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  sessionStorage.clear()
  vi.stubEnv('VITE_BASE_URL', location.origin)
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('fetch', request)
  request.mockImplementation(async (url: string) => {
    if (url.endsWith('/apps'))
      return json({ client_id: 'client', client_secret: 'secret' })
    if (url.endsWith('/token')) return json(token)
    return json({ code_challenge_methods_supported: ['S256'] })
  })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})
async function begin() {
  const auth = await import('./auth')
  const url = new URL(await auth.authorizationUrl(origin))
  const query = new URLSearchParams({
    state: url.searchParams.get('state')!,
    code: 'sample',
  })
  return { ...auth, url, query }
}

it('normalizes HTTPS origins and rejects non-origin inputs', async () => {
  const { normalize } = await import('./auth')
  expect(normalize(' SOCIAL.example:443/ ')).toBe(origin)
  expect(normalize('https://social.example:8443')).toBe(origin + ':8443')
  for (const input of [
    '',
    'http://social.example',
    'user@host',
    'host/path',
    'host?x',
    'host#y',
    'host/../',
  ])
    expect(() => normalize(input)).toThrow()
})

it('binds state and S256 to one authorization and posts the verifier privately', async () => {
  const { url, query, exchange } = await begin()
  expect(url.searchParams.get('code_challenge_method')).toBe('S256')
  expect(url.searchParams.get('scope')).not.toContain('push')
  expect(url.searchParams.get('scope')).toBe(
    request.mock.calls[1][1].body.get('scopes'),
  )
  await exchange(query)
  const [endpoint, options] = request.mock.calls[2]
  expect(endpoint).toBe(origin + '/oauth/token')
  expect(options).toMatchObject({ redirect: 'error', method: 'POST' })
  expect(options.body.get('client_secret')).toBe('secret')
  expect(options.body.get('code')).toBe('sample')
  const verifier = options.body.get('code_verifier')
  expect(verifier).toHaveLength(43)
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  )
  expect(url.searchParams.get('code_challenge')).toBe(
    btoa(String.fromCharCode(...new Uint8Array(digest)))
      .slice(0, -1)
      .replace(/\+/g, '-')
      .replace(/\//g, '_'),
  )
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({
    origin,
    token: token.access_token,
  })
  await expect(exchange(query)).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(3)
})

it('separates registrations and creates new state on retry', async () => {
  const { url, authorizationUrl } = await begin()
  const retry = new URL(await authorizationUrl(origin))
  expect(retry.searchParams.get('state')).not.toBe(
    url.searchParams.get('state'),
  )
  await authorizationUrl('other.example')
  expect(
    request.mock.calls
      .filter(([url]) => url.endsWith('/apps'))
      .map(([url]) => url),
  ).toEqual([origin + '/api/v1/apps', 'https://other.example/api/v1/apps'])
})

it('does not downgrade PKCE', async () => {
  const { authorizationUrl } = await import('./auth')
  request.mockResolvedValueOnce(json({}))
  await expect(authorizationUrl(origin)).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(1)
})

it.each([
  'state',
  'expired',
  'verifier',
  'redirect',
  'issuer',
  'denied',
  'missing',
])('rejects %s callbacks before sending a code', async (reason) => {
  const { query, exchange } = await begin()
  const tx = JSON.parse(sessionStorage.getItem('lmst-login')!)
  if (reason === 'state') query.delete('state')
  if (reason === 'expired') tx.expires = 1
  if (reason === 'verifier') delete tx.code_verifier
  if (reason === 'redirect') tx.redirect_uri = 'https://other.example/oauth'
  if (reason === 'issuer') query.set('iss', 'https://other.example')
  if (reason === 'denied') query.set('error', 'access_denied')
  if (reason === 'missing') query.delete('code')
  sessionStorage.setItem('lmst-login', JSON.stringify(tx))
  await expect(exchange(query)).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(2)
  expect(sessionStorage.getItem('lmst-login')).toBeNull()
})

it.each([
  json(token, 400),
  json({}),
  json({ ...token, access_token: ' ' }),
  json({ ...token, token_type: 'other' }),
])('never saves failed or malformed exchanges', async (response) => {
  const { query, exchange } = await begin()
  request.mockResolvedValueOnce(response)
  await expect(exchange(query)).rejects.toThrow()
  expect(localStorage.getItem(key)).toBeNull()
})

async function signedIn() {
  localStorage.setItem(key, JSON.stringify({ origin, token: 'example' }))
  return (await import('../utils/fetch')).fetchJson
}

it('restricts authorization to the session origin and rejects stale responses', async () => {
  const fetchJson = await signedIn()
  const options = { withCredentials: true }
  await expect(fetchJson(origin + '.other.example/', options)).rejects.toThrow()
  expect(request).not.toHaveBeenCalled()
  await fetchJson('https://other.example/')
  expect(request.mock.calls[0][1].headers).toBeUndefined()
  const pending = fetchJson(origin, options)
  expect(request.mock.calls[1][1]).toMatchObject({
    headers: { Authorization: 'Bearer example' },
    redirect: 'error',
  })
  localStorage.removeItem(key)
  await expect(pending).rejects.toThrow()
  await expect(fetchJson(origin, options)).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(2)
})

it('keeps sessions on temporary errors and clears them on authenticated 401', async () => {
  const fetchJson = await signedIn()
  vi.stubGlobal('location', { replace })
  request
    .mockResolvedValueOnce(json({}, 503))
    .mockResolvedValueOnce(json({}, 401))
  await expect(fetchJson(origin, { withCredentials: true })).rejects.toThrow()
  expect(localStorage.getItem(key)).toBeTruthy()
  await expect(fetchJson(origin, { withCredentials: true })).rejects.toThrow()
  expect(localStorage.getItem(key)).toBeNull()
  expect(replace).toHaveBeenCalledWith('/')
})

it('rejects a pending transaction after a registration change', async () => {
  const { exchange, query } = await begin()
  sessionStorage.removeItem('lmst-app')
  await expect(exchange(query)).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(2)
})

it('removes callback parameters before exchange and offers retry on denial', async () => {
  const { query } = await begin()
  query.set('error', 'access_denied')
  history.replaceState(null, '', '/oauth?' + query)
  const alert = vi.fn()
  vi.stubGlobal('alert', alert)
  const { createOAuthPage } = await import('../pages/oauth')
  const reset = vi
    .spyOn(await import('./config'), 'reset')
    .mockImplementation(() => {})
  await createOAuthPage()
  expect(location.search).toBe('')
  expect(alert).toHaveBeenCalled()
  expect(reset).toHaveBeenCalled()
  reset.mockRestore()
  history.replaceState(null, '', '/')
})

it('makes threads fetched from a different server read-only', async () => {
  await signedIn()
  const { refreshUserInfo } = await import('./user')
  request.mockResolvedValueOnce(json({ id: '1', acct: 'me' }))
  await refreshUserInfo()
  const status = {
    id: '123',
    created_at: '2026-01-01T10:00',
    account: { acct: 'friend' },
    content: '<p>Test</p>',
    media_attachments: [],
  }
  request
    .mockResolvedValueOnce(json(status))
    .mockResolvedValueOnce(json({ descendants: [status] }))
  const { createStatusPage } = await import('../pages/status')
  const { el, onUnmount } = createStatusPage(document.createElement('div'), {
    server: 'remote.example',
    id: '123',
  })
  await vi.waitFor(() => expect(el.querySelectorAll('.status')).toHaveLength(2))
  expect(el.querySelector('button,textarea')).toBeNull()
  for (const [, options] of request.mock.calls.slice(1))
    expect(options?.headers).toBeUndefined()
  onUnmount()
})

it('discards legacy credentials and resets the document when another tab signs out', async () => {
  await signedIn()
  vi.stubGlobal('location', { replace })
  const { watchSession } = await import('./config')
  localStorage.setItem('lmst-token', 'legacy')
  sessionStorage.setItem('lmst-login', 'pending')
  watchSession()
  expect(localStorage.getItem('lmst-token')).toBeNull()
  document.body.append(document.createElement('textarea'))
  localStorage.removeItem(key)
  dispatchEvent(new Event('storage'))
  expect(document.body.children).toHaveLength(0)
  expect(sessionStorage.getItem('lmst-login')).toBeNull()
  expect(replace).toHaveBeenCalledWith('/')
})
