import type { Account } from '../types/shared'
import { server, session } from './config'
import { fetchJson } from '../utils/fetch'

let account: Account | undefined
export function user() {
  return account
}
export function isLoaded() {
  return !!account?.id
}

export async function refreshUserInfo() {
  if (session) {
    try {
      const profile = await fetchJson<Account>(
        server + '/api/v1/accounts/verify_credentials',
        { withCredentials: true },
      )
      if (profile?.id) account = profile
    } catch {
      // Preserve the session on transient failures. Login will retry.
    }
  }
}
