export interface Signal<T = any> {
  (): T
  (p: T): void
  (fn: (p: T) => T): void
}

type Subscriber<T> = (value: T) => void
let effects = new WeakMap<Signal, Set<Subscriber<any>>>()

export function createSignal<T = any>(value: T): Signal<T> {
  let _value = value

  function signal(): T
  function signal(v: T): void
  function signal(v: (p: T) => T): void
  function signal(v?: ((p: T) => T) | T): T | void {
    let isSetter = arguments.length > 0

    if (isSetter) {
      if (typeof v === 'function') {
        // @ts-expect-error make it more type-safe later
        _value = v(_value)
      } else {
        // @ts-expect-error make it more type-safe later
        _value = v
      }

      let subscribers = effects.get(signal)
      if (subscribers) {
        // Defer new subscribers until the next write and honor removals immediately.
        for (let cb of [...subscribers]) {
          if (subscribers.has(cb)) cb(_value)
        }
      }
    } else {
      return _value
    }
  }

  return signal
}

export function on<T>(signal: Signal<T>, cb: Subscriber<T>) {
  let subscribers = effects.get(signal)
  if (!subscribers) {
    subscribers = new Set()
    effects.set(signal, subscribers)
  }
  subscribers.add(cb)

  return () => {
    subscribers.delete(cb)
  }
}
