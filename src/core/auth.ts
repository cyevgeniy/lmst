import { fetchJson } from '../utils/fetch'
import { current, save, session } from './config'

let base = (import.meta.env.VITE_BASE_URL || location.origin).replace(/\/$/, '')

function redirectUri(origin: string) {
  return base + '/oauth/' + encodeURIComponent(new URL(origin).host)
}

// Mastodon discovery can spell the root issuer with or without a slash.
// Preserve the exact published spelling for the authorization response.
function validIssuer(origin: string, issuer: string) {
  return issuer === origin || issuer === origin + '/'
}
let scope = 'read write:statuses write:media write:follows write:notifications'
let pending = 'lmst-login'

function registrationKey(origin: string) {
  return 'lmst-app:' + origin + ' ' + redirectUri(origin)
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
    redirect_uris: redirectUri(origin),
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
  let origin = normalize(input)
  let redirect_uri = redirectUri(origin)
  if (new URL(redirect_uri).origin !== location.origin) throw Error()
  let metadata = await fetchJson(
    origin + '/.well-known/oauth-authorization-server',
    { redirect: 'error' },
  )
  if (
    !validIssuer(origin, metadata.issuer) ||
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
      issuer: metadata.issuer,
      requireIss:
        metadata.authorization_response_iss_parameter_supported === true,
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
  let issuers = query.getAll('iss')
  if (
    session ||
    !code ||
    query.has('error') ||
    !tx?.state ||
    tx.state !== query.get('state') ||
    !(tx.expires > Date.now()) ||
    !tx.code_verifier ||
    normalize(tx.origin) !== tx.origin ||
    tx.redirect_uri !== redirectUri(tx.origin) ||
    tx.redirect_uri !== location.origin + location.pathname ||
    !validIssuer(tx.origin, tx.issuer) ||
    issuers.length > 1 ||
    ((tx.requireIss || issuers.length) && issuers[0] !== tx.issuer)
  )
    throw Error()
  let { origin, client_id, code_verifier, redirect_uri } = tx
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
