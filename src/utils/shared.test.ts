import { expect, it } from 'vitest'
import { content } from './shared'
import { LStatus } from '../components/LStatus'
import { LProfileHeader } from '../components/ProfileHeader'
import type { Account, Status } from '../types/shared'

const html =
  '<p id="remote" style="color:red">Hello <em>world</em><br><a href="https://example.org" download>link</a><a href="file:///example">text</a><img></p>'
const account = {
  acct: 'reader',
  fields: [{ name: '<b>Label</b>', value: html }],
  note: html,
} as Account

it('reconstructs formatting and only approved links', () => {
  const el = content(html)
  expect(el.querySelector('p em')?.textContent).toBe('world')
  expect(el.querySelector('[style],[id],[download],img')).toBeNull()
  expect(el.querySelectorAll('a')).toHaveLength(1)
  expect(el.querySelector('a')?.rel).toBe('noopener noreferrer')
  expect(el.textContent).toContain('text')
})

it('uses structured mentions and encodes route segments', () => {
  const url = 'https://social.example/reader'
  const el = content(
    '<a href="' + url + '">@reader</a><a class="hashtag">#trees</a>',
    [{ url, id: '1', username: 'reader', acct: 'reader@social.example' }],
  )
  expect([...el.querySelectorAll('a')].map((a) => a.pathname)).toEqual([
    '/profile/reader%40social.example/',
    '/tags/trees',
  ])
})

it('renders labels literally and applies the same rules to notes and field values', () => {
  const { el } = LProfileHeader(account)
  expect(el.querySelector('.name')?.textContent).toBe('<b>Label</b>')
  expect(el.querySelectorAll('em')).toHaveLength(2)
  expect(el.querySelector('[download]')).toBeNull()
})

it.each([true, false])(
  'uses the same renderer for sensitive=%s',
  (sensitive) => {
    const status = {
      account,
      sensitive,
      content: html,
      created_at: '2026-01-01T12:00',
      media_attachments: [],
    } as unknown as Status
    const { el } = LStatus({ status })
    if (sensitive) {
      expect(el.querySelector('.content')).toBeNull()
      el.querySelector('button')!.click()
    }
    expect(el.querySelector('.content')?.innerHTML).toBe(
      content(html).innerHTML,
    )
  },
)
