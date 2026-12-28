import { getHomeTimeline, getPublicTimeline } from '../api/timeline'
import { Status } from '../types/shared'
import { last } from '../utils/arrays'

import { createSignal } from '../utils/signal'
import { server } from './config'
import { isLoaded as isUserLoaded } from './user'

export function createHomeTimeline() {
  let maxId = '',
    noMoreData = createSignal(false),
    loading = createSignal(false),
    errorMessage = createSignal('')

  async function loadStatuses(): Promise<Status[]> {
    let fn = isUserLoaded() ? getHomeTimeline : getPublicTimeline

    errorMessage('')
    loading(true)

    let st = await fn.call(null, server, { max_id: maxId })

    loading(false)

    if (st.ok) {
      let statuses = st.value

      if (statuses.length) {
        maxId = last(statuses)!.id
        return statuses
      } else {
        // no more records
        noMoreData(true)
      }
    } else {
      errorMessage(st.error)
    }

    return []
  }

  return {
    noMoreData,
    loadStatuses,

    loading,
    errorMessage,
  }
}

export let homeTimeline = createHomeTimeline()
