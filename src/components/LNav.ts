import { div, getIcon, h } from '../utils/dom'
import { user } from '../core/user'
import { session } from '../core/config'
import { LNavLink } from './LNavLink'
import { globalNavigation } from '../core/globalNavigation'

export function LNav() {
  const u = user()
  function link(text: string, link: string, icon?: string) {
    return LNavLink({
      text,
      link,
      icon: icon ? getIcon('icon-' + icon) : undefined,
    }).el
  }
  return {
    el: div('navBar', [
      link('Lmst', '/', 'logo'),
      u ? link('Compose', '/compose', 'pen') : undefined,
      u ? link('Search', '/search', 'search') : undefined,
      u ? link('Notifications', '/notifications', 'bell') : undefined,
      div('navBar-rightItems', [
        u
          ? link(
              u.display_name || u.acct,
              '/profile/' + encodeURIComponent(u.acct) + '/',
            )
          : h(
              'div',
              { className: 'navBar-link', onClick: globalNavigation.login },
              session ? 'Retry' : 'Login',
            ),
        session
          ? LNavLink({
              text: 'Logout',
              link: '#',
              icon: getIcon('icon-logout'),
              onClick(e) {
                e.preventDefault()
                globalNavigation.logout()
              },
            }).el
          : undefined,
      ]),
    ]),
  }
}
