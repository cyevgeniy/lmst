import { fetchJson } from '../utils/fetch'
import { current, save, session } from './config'

const redirect_uri =
  (import.meta.env.VITE_BASE_URL || location.origin).replace(/\/$/, '') +
  '/oauth'
const scope =
  'read write:statuses write:media write:follows write:notifications'
const pending = 'lmst-login'
function registration() {
  return JSON.parse(sessionStorage.getItem('lmst-app') || 'null')
}

export function normalize(input: string) {
  const host = input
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
  const origin = normalize(input)
  const metadata = await fetchJson(
    origin + '/.well-known/oauth-authorization-server',
    { redirect: 'error' },
  )
  if (
    !Array.isArray(metadata.code_challenge_methods_supported) ||
    !metadata.code_challenge_methods_supported.includes('S256')
  )
    throw Error()
  // Cache only the latest registration, keyed by server and redirect URI.
  const key = origin + ' ' + redirect_uri
  const cached = registration()
  const { client_id, client_secret } =
    cached?.key === key
      ? cached
      : await post(origin + '/api/v1/apps', {
          client_name: 'lmst',
          redirect_uris: redirect_uri,
          scopes: scope,
        })
  if (!client_id || !client_secret) throw Error()
  sessionStorage.setItem(
    'lmst-app',
    JSON.stringify({ key, client_id, client_secret }),
  )
  const state = random(),
    code_verifier = random()
  const hash = await crypto.subtle.digest(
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
  const raw = sessionStorage.getItem(pending)
  sessionStorage.removeItem(pending)
  const tx = JSON.parse(raw || 'null')
  const app = registration()
  const code = query.get('code')
  if (
    session ||
    !code ||
    query.has('error') ||
    !tx?.state ||
    tx.state !== query.get('state') ||
    !(tx.expires > Date.now()) ||
    tx.redirect_uri !== redirect_uri ||
    !app?.client_secret ||
    app.key !== tx.origin + ' ' + redirect_uri ||
    tx.client_id !== app.client_id ||
    !tx.code_verifier ||
    normalize(tx.origin) !== tx.origin ||
    (query.has('iss') && new URL(query.get('iss')!).origin !== tx.origin)
  )
    throw Error()
  const { origin, client_id, code_verifier } = tx
  const { access_token, token_type } = await post(origin + '/oauth/token', {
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
