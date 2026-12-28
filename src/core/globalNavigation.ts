import { authorizationUrl } from './auth'
import { logout, session } from './config'

export const globalNavigation = {
  logout,
  async login() {
    if (session) return location.reload()
    const input = prompt('Enter server:')
    if (!input) return
    try {
      location.replace(await authorizationUrl(input))
    } catch {
      alert(
        'Check the server address and connection. Login requires Mastodon 4.3+ with S256 PKCE.',
      )
    }
  },
}
