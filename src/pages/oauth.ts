import { exchange } from '../core/auth'
import { reset } from '../core/config'

export async function createOAuthPage() {
  let query = new URLSearchParams(location.search)
  history.replaceState(null, '', location.pathname)
  try {
    await exchange(query)
  } catch {
    alert('Sign-in failed or expired. Choose Login to retry.')
  }
  reset()
}
