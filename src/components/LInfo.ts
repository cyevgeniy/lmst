import { server } from '../core/config'
import { a, div, h, span } from '../utils/dom'

export function LInfo() {
  const repo = import.meta.env.VITE_REPOSITORY_URL

  let serverInfo = a('', server, server),
    el = div('infoblock', [
      h('h2', null, 'Client Info'),
      div('', [span('', 'Server: '), serverInfo]),

      div('', [span('', 'Repository: '), a('', repo, repo)]),
    ])

  return {
    el,
  }
}
