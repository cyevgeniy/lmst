import { fetchJson } from '../utils/fetch'
import { current, save, session } from './config'

let redirect_uri =
  (import.meta.env.VITE_BASE_URL || location.origin).replace(/\/$/, '') +
  '/oauth'
let scope = 'read write:statuses write:media write:follows write:notifications'
let pending = 'lmst-login'

function registrationKey(origin: string) {
  return 'lmst-app:' + origin + ' ' + redirect_uri
}

function registration(origin: string) {
  try {
    let app = JSON.parse(
      localStorage.getItem(registrationKey(origin)) || 'null',
    )
    if (app?.scope === scope && app.client_id && app.client_secret) return app
  } catch {
    // A corrupt registration can be replaced at the next login.
  }
}

async function registerApp(origin: string) {
  let cached = registration(origin)
  if (cached) return cached

  let { client_id, client_secret } = await post(origin + '/api/v1/apps', {
    client_name: 'lmst',
    redirect_uris: redirect_uri,
    scopes: scope,
  })
  if (!client_id || !client_secret) throw Error()

  // Another tab may have registered while the request was in flight.
  cached = registration(origin)
  if (cached) return cached
  let app = { client_id, client_secret, scope }
  localStorage.setItem(registrationKey(origin), JSON.stringify(app))
  return app
}

export function normalize(input: string) {
  let host = input
    .trim()
    .replace(/^https:\/\//i, '')
    .replace(/\/$/, '')
  if (!host || /[\s\\/?#@]/.test(host)) throw Error()
  return new URL('https://' + host).origin
}

// Both inputs are 32 bytes, so their base64 encoding ends with one padding character.
function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .slice(0, -1)
}
function random() {
  return encode(crypto.getRandomValues(new Uint8Array(32)))
}

function post(url: string, params: Record<string, string>) {
  return fetchJson(url, {
    method: 'POST',
    redirect: 'error',
    body: new URLSearchParams(params),
  })
}

export async function authorizationUrl(input: string) {
  if (new URL(redirect_uri).origin !== location.origin) throw Error()
  let origin = normalize(input)
  let metadata = await fetchJson(
    origin + '/.well-known/oauth-authorization-server',
    { redirect: 'error' },
  )
  if (
    !Array.isArray(metadata.code_challenge_methods_supported) ||
    !metadata.code_challenge_methods_supported.includes('S256')
  )
    throw Error()
  let { client_id } = await registerApp(origin)
  let state = random(),
    code_verifier = random()
  let hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(code_verifier),
  )
  sessionStorage.setItem(
    pending,
    JSON.stringify({
      origin,
      redirect_uri,
      client_id,
      state,
      code_verifier,
      expires: Date.now() + 600000,
    }),
  )
  return (
    origin +
    '/oauth/authorize?' +
    new URLSearchParams({
      response_type: 'code',
      client_id,
      redirect_uri,
      scope,
      state,
      code_challenge_method: 'S256',
      code_challenge: encode(new Uint8Array(hash)),
    })
  )
}

export async function exchange(query: URLSearchParams) {
  let raw = sessionStorage.getItem(pending)
  sessionStorage.removeItem(pending)
  let tx = JSON.parse(raw || 'null')
  let code = query.get('code')
  if (
    session ||
    !code ||
    query.has('error') ||
    !tx?.state ||
    tx.state !== query.get('state') ||
    !(tx.expires > Date.now()) ||
    tx.redirect_uri !== redirect_uri ||
    !tx.code_verifier ||
    normalize(tx.origin) !== tx.origin ||
    (query.has('iss') && new URL(query.get('iss')!).origin !== tx.origin)
  )
    throw Error()
  let { origin, client_id, code_verifier } = tx
  let app = registration(origin)
  if (!app || app.client_id !== client_id) throw Error()
  let { access_token, token_type } = await post(origin + '/oauth/token', {
    grant_type: 'authorization_code',
    code,
    client_id,
    client_secret: app.client_secret,
    redirect_uri,
    code_verifier,
  })
  if (
    typeof access_token !== 'string' ||
    !access_token.trim() ||
    token_type?.toLowerCase() !== 'bearer' ||
    !current()
  )
    throw Error()
  save(origin, access_token)
}
