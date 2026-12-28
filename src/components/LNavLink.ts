import { h, HTMLEventHandler } from '../utils/dom'
import { lRouter } from '../router'

export type NavLinkProps = {
  text: string
  link: string
  icon?: string
} & HTMLEventHandler

export function LNavLink(props: NavLinkProps) {
  let {
    text,
    link,
    icon,
    onClick = (e) => {
      e.preventDefault()
      lRouter.navigateTo(link)
    },
    ...handlers
  } = props
  let el = h('a', {
    className: 'navBar-link',
    innerHTML: icon,
    attrs: { href: link },
    onClick,
    ...handlers,
  })
  el.append(icon ? h('span', null, text) : text)
  return { el }
}
