import type { Page } from './page'

// The cache lives only for the current document/session.
let pages = new Map<string, Page>()
export function getCached(path: string, create: () => Page) {
  let page = pages.get(path)
  if (!page) pages.set(path, (page = create()))
  return page
}
