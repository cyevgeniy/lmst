import { describe, expect, it, vi } from 'vitest'
import { createSignal, on } from './signal'

describe('signals', () => {
  it('reads the initial value and applies updates to the latest value', () => {
    let count = createSignal(1)
    expect(count()).toBe(1)
    count(4)
    count((previous) => previous + 2)
    expect(count()).toBe(6)
  })

  it('distinguishes writing undefined from reading', () => {
    let value = createSignal<string | undefined>('ready')
    let listener = vi.fn()
    on(value, listener)
    value(undefined)
    expect(value()).toBeUndefined()
    expect(listener.mock.calls).toEqual([[undefined]])
  })

  it('notifies synchronously on every write, including repeated values', () => {
    let value = createSignal(0)
    let listener = vi.fn()
    on(value, listener)
    expect(listener).not.toHaveBeenCalled()
    value(0)
    value((n) => n + 1)
    expect(listener.mock.calls).toEqual([[0], [1]])
  })

  it('deduplicates callbacks per signal and allows repeated cleanup', () => {
    let first = createSignal(0)
    let second = createSignal(0)
    let listener = vi.fn()
    let stop = on(first, listener)
    on(first, listener)
    on(second, listener)
    first(1)
    stop()
    stop()
    first(2)
    second(3)
    expect(listener.mock.calls).toEqual([[1], [3]])
  })

  it('keeps notifying other listeners when one removes itself', () => {
    let value = createSignal(0)
    let calls: string[] = []
    let stop = on(value, (n) => {
      calls.push('A' + n)
      stop()
    })
    on(value, (n) => calls.push('B' + n))
    value(1)
    value(2)
    expect(calls).toEqual(['A1', 'B1', 'B2'])
  })

  it('skips removed listeners and defers new ones until the next write', () => {
    let value = createSignal(0)
    let removed = vi.fn()
    let added = vi.fn()
    on(value, () => {
      stop()
      on(value, added)
    })
    let stop = on(value, removed)
    value(1)
    value(2)
    expect(removed).not.toHaveBeenCalled()
    expect(added.mock.calls).toEqual([[2]])
  })
})
