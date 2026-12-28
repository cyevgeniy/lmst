import type { Status } from '../types/shared'
import { div, a, h } from './dom'

export function webUrl(value: string) {
  return typeof value === 'string' && /^https?:\/\//i.test(value) ? value : ''
}

// Parse in an inert template. Only fresh elements and text nodes enter the
// document. Never adopt source nodes, attributes or serialized markup.
export function content(
  html: string,
  mentions: Status['mentions'] = [],
  className = 'content',
) {
  const source = h('template')
  source.innerHTML = html
  const root = div(className)
  function copy(parent: Node, target: HTMLElement) {
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        target.append(node.textContent || '')
        continue
      }
      if (!(node instanceof HTMLElement)) continue
      const tag = node.localName
      if (tag === 'a') {
        const url = webUrl(node.getAttribute('href') || '')
        const text = node.textContent || ''
        const acct = mentions.find((m) => m.url === url)?.acct
        if (acct)
          target.append(
            h(
              'a',
              { attrs: { href: '/profile/' + encodeURIComponent(acct) + '/' } },
              text,
            ),
          )
        else if (
          node.classList.contains('hashtag') &&
          /^#[\p{L}\p{M}\p{N}_]+$/u.test(text)
        )
          target.append(
            h(
              'a',
              { attrs: { href: '/tags/' + encodeURIComponent(text.slice(1)) } },
              text,
            ),
          )
        else if (url) target.append(a('', url, text))
        else target.append(text)
      } else if (['p', 'br', 'strong', 'em', 'b', 'i', 'span'].includes(tag)) {
        const child = document.createElement(tag)
        target.append(child)
        copy(node, child)
      } else if (!['style', 'script'].includes(tag)) copy(node, target)
    }
  }
  copy(source.content, root)
  return root
}

export const noop = () => {}
