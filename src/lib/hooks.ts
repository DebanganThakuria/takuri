import { useLayoutEffect, useRef, useState, useEffect, type RefObject } from 'react'

/**
 * A ref that always holds the latest value. Lets long-lived callbacks (editor
 * extensions, window listeners) call the current props without re-subscribing.
 */
export function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value)
  useLayoutEffect(() => {
    ref.current = value
  })
  return ref
}

/**
 * The current time, refreshed every `everyMs` (one minute by default), so
 * greetings, streaks and "today" roll over without a reload.
 */
export function useNow(everyMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}
