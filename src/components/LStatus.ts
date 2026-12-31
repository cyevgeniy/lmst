import type {
  Status,
  MediaAttachment,
  StatusEventHandlers,
} from '../types/shared'
import { h, a, div, span } from '../utils/dom'
import { fmtDate } from '../utils/dates'
import { LAvatar } from './Avatar'
import { LStatusButtons } from './LStatusButtons'
import type { ActionPermissions } from './LStatusButtons'
import { content, webUrl, noop } from '../utils/shared'
import { LButton } from './LButton'
import { LProfileLink } from './LProfileLink'

type StatusProps = {
  status: Status
  permissions?: ActionPermissions
  singleView?: boolean
} & StatusEventHandlers

export function LStatus(opts: StatusProps) {
  let {
    status,
    permissions = { canDelete: false, canBoost: false },
    singleView = false,
    onContentClick = noop,
    ...statuButtonsHandlers
  } = opts

  let _status = status.reblog ?? status,
    statusButtons = LStatusButtons({
      status,
      permissions,
      ...statuButtonsHandlers,
    }),
    attachments = !_status.sensitive ? getAttachmentsEl() : undefined,
    sensitiveButton = LButton({
      className: 'showSensitiveContent',
      text: 'Show sensitive content',
      onClick: onShowSensitiveClick,
    })

  function onShowSensitiveClick() {
    let attachments = getAttachmentsEl()
    _status.content &&
      sensitiveEl!.before(content(_status.content, _status.mentions))
    if (attachments) sensitiveEl!.before(attachments)
    sensitiveEl!.remove()
  }

  let sensitiveEl = _status.sensitive
    ? div('sensitiveContent', [sensitiveButton.el])
    : undefined

  function header(post: Status) {
    let { account } = post
    let name = span(
      'profileName',
      account.display_name || (post.reblog ? account.acct : ''),
    )
    return div('header', [
      LProfileLink(account, [LAvatar({ img: account.avatar }).el]),
      div('profileInfo', [
        post.reblog
          ? div('booster', [
              LProfileLink(account, [name]),
              span('', ' boosted'),
            ])
          : name,
        a('profileLink', webUrl(account.url), account.acct),
      ]),
      post === status
        ? span('createDate', fmtDate(post.created_at))
        : undefined,
    ])
  }

  function onStatusClick(e: MouseEvent) {
    let el = (e.composedPath() as HTMLElement[]).find((el) =>
        ['A', 'IMG', 'VIDEO', 'BUTTON'].includes(el.tagName?.toUpperCase()),
      ),
      selection = window.getSelection()?.toString()
    if (!el && !selection) onContentClick?.(_status)
  }

  let statusContent = _status.sensitive
    ? undefined
    : content(_status.content, _status.mentions)

  function getAttachmentsEl(): HTMLElement | undefined {
    let mediaCnt = _status.media_attachments.length,
      contClass = mediaCnt > 1 ? 'attachment2Col' : 'attachment',
      result = mediaCnt > 0 ? div(contClass) : undefined

    result &&
      _status.media_attachments.forEach((attachment) => {
        let node = attachmentNode(attachment)
        node && result.appendChild(node)
      })

    return result
  }

  function attachmentNode(
    attachment: MediaAttachment,
  ): HTMLElement | undefined {
    if (!webUrl(attachment.url)) return
    if (attachment.type === 'image')
      return h(
        'a',
        {
          attrs: {
            href: attachment.url,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          className: 'linkAttachment',
        },
        [
          h('img', {
            className: 'imageAttachment',
            attrs: {
              src: webUrl(attachment.preview_url ?? '') || attachment.url,
              alt: attachment.description ?? '',
              loading: 'lazy',
            },
          }),
        ],
      )

    if (['gifv', 'video'].includes(attachment.type))
      return h('video', {
        className: 'videoAttachment',
        attrs: {
          src: attachment.url,
          controls: '',
        },
      })
    else return undefined
  }

  let post = [
    header(_status),
    statusContent,
    _status.sensitive ? sensitiveEl : attachments,
    statusButtons.el,
  ]

  let el = h(
    'div',
    {
      className: ['status', singleView ? 'single' : ''],
      attrs: {
        tabIndex: '0',
      },
      onClick: onStatusClick,
      onKeypress: (e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget)
          onContentClick?.(_status)
      },
    },
    status.reblog ? [header(status), div('boostedStatus', post)] : post,
  )

  return {
    el,
  }
}
