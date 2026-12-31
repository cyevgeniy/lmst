import '../assets/css/main.css'
import { lRouter } from './router'
import { createTimelinePage } from './pages/timeline'
import { createNotificationsPage } from './pages/notifications'
import { createProfilePage } from './pages/profile'
import { createTagsPage } from './pages/tags'
import { createOAuthPage } from './pages/oauth'
import { createComposePage } from './pages/compose'
import { createStatusPage } from './pages/status'
import { createMainPage, Page } from './utils/page'
import { getCached } from './utils/pageHistory'
import { createSearchPage } from './pages/search'
import { refreshUserInfo } from './core/user'
import { watchSession } from './core/config'

watchSession()
if (/^\/oauth(\/|$)/.test(location.pathname)) createOAuthPage()
else refreshUserInfo().then(start)

function start() {
  function cacheAndNavigate(
    path: string,
    mountpoint: HTMLElement,
    cb: () => Page,
  ): void {
    let page = getCached(path, cb)

    mountpoint.replaceChildren(page.el)
  }

  let mainPage = createMainPage()

  lRouter.on('/', (params) => {
    cacheAndNavigate(params._path, mainPage.middle, () =>
      createTimelinePage(mainPage.middle),
    )
  })
  lRouter.on('/profile/:webfinger', (params) =>
    cacheAndNavigate(params._path, mainPage.middle, () =>
      createProfilePage(mainPage.middle, { params }),
    ),
  )
  lRouter.on('/notifications', () => createNotificationsPage(mainPage.middle))

  lRouter.on('/compose', () => createComposePage(mainPage.middle))
  lRouter.on('/search', (params) => {
    cacheAndNavigate(params._path, mainPage.middle, () =>
      createSearchPage(mainPage.middle),
    )
  })
  lRouter.on('/tags/:tag', (params) => {
    cacheAndNavigate(params._path, mainPage.middle, () =>
      createTagsPage(mainPage.middle, params),
    )
  })
  lRouter.on('/status/:server/:webfinger/:id', (params) =>
    createStatusPage(mainPage.middle, params),
  )

  lRouter.start()
}
