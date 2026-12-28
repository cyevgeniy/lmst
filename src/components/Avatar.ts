import { HTMLEventHandler, h } from '../utils/dom'

export type AvatarProps = {
  img: string
  size?: 'md' | 'lg'
} & HTMLEventHandler

export function LAvatar(props: AvatarProps) {
  let { img, size = 'md', ...handlers } = props
  let el = h('img', {
    className: ['avatar', size],
    attrs: { src: img },
    ...handlers,
  })

  return {
    el,
    set img(v: string) {
      el.setAttribute('src', v ?? '')
    },
  }
}
