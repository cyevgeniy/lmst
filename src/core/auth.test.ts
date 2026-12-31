/// <reference types="node" />
import { webcrypto } from 'node:crypto'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'

let origin = 'https://social.example'
let token = { access_token: 'test-token', token_type: 'Bearer' }
let key = 'lmst-session'
let callback = location.origin + '/oauth/social.example'
let appKey = 'lmst-app:' + origin + ' ' + callback
let metadata = {
  issuer: origin + '/',
  code_challenge_methods_supported: ['S256'],
}
let request = vi.fn()
let replace = vi.fn()
let json = (value: unknown, status = 200) => ({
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
    return json({ ...metadata, issuer: new URL(url).origin + '/' })
  })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
  vi.resetAllMocks()
})
async function begin() {
  let auth = await import('./auth')
  let url = new URL(await auth.authorizationUrl(origin))
  history.replaceState(null, '', url.searchParams.get('redirect_uri')!)
  let query = new URLSearchParams({
    state: url.searchParams.get('state')!,
    code: 'sample',
  })
  return { ...auth, url, query }
}

it('normalizes HTTPS origins and rejects non-origin inputs', async () => {
  let { normalize } = await import('./auth')
  expect(normalize(' SOCIAL.example:443/ ')).toBe(origin)
  expect(normalize('https://social.example:8443')).toBe(origin + ':8443')
  for (let input of [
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
  let { url, query, exchange } = await begin()
  expect(request.mock.calls[1][1].body.get('redirect_uris')).toBe(callback)
  expect(url.searchParams.get('redirect_uri')).toBe(callback)
  expect(url.searchParams.get('code_challenge_method')).toBe('S256')
  expect(url.searchParams.get('scope')).not.toContain('push')
  expect(url.searchParams.get('scope')).toBe(
    request.mock.calls[1][1].body.get('scopes'),
  )
  await exchange(query)
  let [endpoint, options] = request.mock.calls[2]
  expect(endpoint).toBe(origin + '/oauth/token')
  expect(options).toMatchObject({ redirect: 'error', method: 'POST' })
  expect(options.body.get('client_secret')).toBe('secret')
  expect(options.body.get('code')).toBe('sample')
  expect(options.body.get('redirect_uri')).toBe(callback)
  let verifier = options.body.get('code_verifier')
  expect(verifier).toHaveLength(43)
  let digest = await crypto.subtle.digest(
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
  let { url, authorizationUrl } = await begin()
  let retry = new URL(await authorizationUrl(origin))
  expect(retry.searchParams.get('state')).not.toBe(
    url.searchParams.get('state'),
  )
  let other = new URL(await authorizationUrl('other.example'))
  expect(other.searchParams.get('redirect_uri')).toBe(
    location.origin + '/oauth/other.example',
  )
  await authorizationUrl('SOCIAL.example:443/')
  expect(
    request.mock.calls
      .filter(([url]) => url.endsWith('/apps'))
      .map(([url]) => url),
  ).toEqual([origin + '/api/v1/apps', 'https://other.example/api/v1/apps'])
})

it('reuses the registration after logout and a new browser session', async () => {
  let { exchange, query } = await begin()
  await exchange(query)
  let app = localStorage.getItem(appKey)
  expect(JSON.parse(app!)).toMatchObject({
    client_id: 'client',
    client_secret: 'secret',
  })
  expect(sessionStorage.getItem('lmst-app')).toBeNull()
  expect(localStorage.getItem('lmst-login')).toBeNull()
  vi.resetModules()
  let { logout } = await import('./config')
  vi.stubGlobal('location', { origin: location.origin, replace })
  logout()
  expect(localStorage.getItem(key)).toBeNull()
  expect(localStorage.getItem(appKey)).toBe(app)
  sessionStorage.clear()
  vi.resetModules()
  await begin()
  expect(
    request.mock.calls.filter(([url]) => url.endsWith('/apps')),
  ).toHaveLength(1)
})

it('keeps separate registrations for distinct redirect URIs', async () => {
  await begin()
  vi.stubEnv('VITE_BASE_URL', location.origin + '/second')
  vi.resetModules()
  await begin()
  expect(localStorage.getItem(appKey)).toBeTruthy()
  expect(
    localStorage.getItem(appKey.replace('/oauth', '/second/oauth')),
  ).toBeTruthy()
  expect(
    request.mock.calls.filter(([url]) => url.endsWith('/apps')),
  ).toHaveLength(2)
})

it('keeps the registration saved by another tab during a request', async () => {
  request
    .mockResolvedValueOnce(json(metadata))
    .mockImplementationOnce(async (_url, options) => {
      localStorage.setItem(
        appKey,
        JSON.stringify({
          client_id: 'other',
          client_secret: 'shared',
          scope: options.body.get('scopes'),
        }),
      )
      return json({ client_id: 'late', client_secret: 'unused' })
    })
  let { url, exchange, query } = await begin()
  expect(url.searchParams.get('client_id')).toBe('other')
  await exchange(query)
  expect(request.mock.calls[2][1].body.get('client_secret')).toBe('shared')
})

it('does not downgrade PKCE', async () => {
  let { authorizationUrl } = await import('./auth')
  request.mockResolvedValueOnce(json({ issuer: origin }))
  await expect(authorizationUrl(origin)).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(1)
})

it.each([
  undefined,
  'http://social.example',
  'https://other.example',
  origin + '/other',
])('rejects discovery issuer %s before registration', async (issuer) => {
  request.mockResolvedValueOnce(json({ ...metadata, issuer }))
  await expect(begin()).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(1)
})

it.each([origin, origin + '/'])(
  'accepts the exact advertised issuer %s',
  async (issuer) => {
    request.mockResolvedValueOnce(
      json({
        ...metadata,
        issuer,
        authorization_response_iss_parameter_supported: true,
      }),
    )
    let { exchange, query } = await begin()
    query.set('iss', issuer)
    await exchange(query)
    expect(localStorage.getItem(key)).toBeTruthy()
  },
)

it.each(['missing', 'different spelling', 'duplicate', 'empty'])(
  'rejects %s issuer before token exchange',
  async (reason) => {
    request.mockResolvedValueOnce(
      json({
        ...metadata,
        authorization_response_iss_parameter_supported: true,
      }),
    )
    let { exchange, query } = await begin()
    if (reason === 'different spelling') query.set('iss', origin)
    if (reason === 'empty') query.set('iss', '')
    if (reason === 'duplicate') {
      query.append('iss', metadata.issuer)
      query.append('iss', metadata.issuer)
    }
    await expect(exchange(query)).rejects.toThrow()
    expect(request).toHaveBeenCalledTimes(2)
  },
)

it.each(['/oauth', '/oauth/other.example', '/oauth/social.example/'])(
  'rejects the wrong callback path %s even with matching state and issuer',
  async (path) => {
    let { exchange, query } = await begin()
    query.set('iss', metadata.issuer)
    history.replaceState(null, '', path)
    await expect(exchange(query)).rejects.toThrow()
    expect(request).toHaveBeenCalledTimes(2)
  },
)

it('distinguishes servers on different ports', async () => {
  let { authorizationUrl } = await import('./auth')
  let url = new URL(await authorizationUrl('social.example:8443'))
  expect(url.searchParams.get('redirect_uri')).toBe(callback + '%3A8443')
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
  let { query, exchange } = await begin()
  let tx = JSON.parse(sessionStorage.getItem('lmst-login')!)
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
  let { query, exchange } = await begin()
  request.mockResolvedValueOnce(response)
  await expect(exchange(query)).rejects.toThrow()
  expect(localStorage.getItem(key)).toBeNull()
})

async function signedIn() {
  localStorage.setItem(key, JSON.stringify({ origin, token: 'example' }))
  return (await import('../utils/fetch')).fetchJson
}

it('restricts authorization to the session origin and rejects stale responses', async () => {
  let fetchJson = await signedIn()
  let options = { withCredentials: true }
  await expect(fetchJson(origin + '.other.example/', options)).rejects.toThrow()
  expect(request).not.toHaveBeenCalled()
  await fetchJson('https://other.example/')
  expect(request.mock.calls[0][1].headers).toBeUndefined()
  let pending = fetchJson(origin, options)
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
  let fetchJson = await signedIn()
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
  let { exchange, query } = await begin()
  localStorage.removeItem(appKey)
  await expect(exchange(query)).rejects.toThrow()
  expect(request).toHaveBeenCalledTimes(2)
})

it('removes callback parameters before exchange and offers retry on denial', async () => {
  let { query } = await begin()
  query.set('error', 'access_denied')
  history.replaceState(null, '', callback + '?' + query)
  let alert = vi.fn()
  vi.stubGlobal('alert', alert)
  let { createOAuthPage } = await import('../pages/oauth')
  let reset = vi
    .spyOn(await import('./config'), 'reset')
    .mockImplementation(() => {})
  await createOAuthPage()
  expect(location.search).toBe('')
  expect(location.pathname).toBe('/oauth/social.example')
  expect(alert).toHaveBeenCalled()
  expect(reset).toHaveBeenCalled()
  reset.mockRestore()
  history.replaceState(null, '', '/')
})

it('makes threads fetched from a different server read-only', async () => {
  await signedIn()
  let { refreshUserInfo } = await import('./user')
  request.mockResolvedValueOnce(json({ id: '1', acct: 'me' }))
  await refreshUserInfo()
  let status = {
    id: '123',
    created_at: '2026-01-01T10:00',
    account: { acct: 'friend' },
    content: '<p>Test</p>',
    media_attachments: [],
  }
  request
    .mockResolvedValueOnce(json(status))
    .mockResolvedValueOnce(json({ descendants: [status] }))
  let { createStatusPage } = await import('../pages/status')
  let { el, onUnmount } = createStatusPage(document.createElement('div'), {
    server: 'remote.example',
    id: '123',
  })
  await vi.waitFor(() => expect(el.querySelectorAll('.status')).toHaveLength(2))
  expect(el.querySelector('button,textarea')).toBeNull()
  for (let [, options] of request.mock.calls.slice(1))
    expect(options?.headers).toBeUndefined()
  onUnmount()
})

it('discards legacy credentials and resets the document when another tab signs out', async () => {
  await signedIn()
  vi.stubGlobal('location', { replace })
  let { watchSession } = await import('./config')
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
