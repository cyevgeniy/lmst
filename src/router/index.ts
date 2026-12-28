import { getPathParameters } from './router-utils'

export interface RouteParams {
  _path: string
  [k: string]: string
}
type RouteCallback = (params: RouteParams) => { onUnmount?: () => void } | void
let routes = new Map<string, RouteCallback>()
let page: ReturnType<RouteCallback>

function render() {
  page?.onUnmount?.()
  let path = location.pathname
  for (let [route, cb] of routes) {
    let match = getPathParameters(route, path)
    if (match.matched) {
      page = cb({ ...match.params, _path: path })
      break
    }
  }
}

export let lRouter = {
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
