import type { Account } from '../types/shared'
import { LAvatar } from './Avatar'
import { LProfileLink } from './LProfileLink'
export function LAvatarLink(acct: Account) {
  return { el: LProfileLink(acct, [LAvatar({ img: acct.avatar }).el]) }
}
