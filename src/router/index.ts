import { getPathParameters } from './router-utils'

export interface RouteParams {
  _path: string
  [k: string]: string
}
type RouteCallback = (params: RouteParams) => { onUnmount?: () => void } | void
const routes = new Map<string, RouteCallback>()
let page: ReturnType<RouteCallback>

function render() {
  page?.onUnmount?.()
  const path = location.pathname
  for (const [route, cb] of routes) {
    const match = getPathParameters(route, path)
    if (match.matched) {
      page = cb({ ...match.params, _path: path })
      break
    }
  }
}

export const lRouter = {
  on(path: string, cb: RouteCallback) {
    routes.set(path, cb)
  },
  start() {
    addEventListener('popstate', render)
    render()
  },
  navigateTo(path: string) {
    history.pushState({}, '', path)
    render()
  },
}
