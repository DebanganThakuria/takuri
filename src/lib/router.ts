import { useSyncExternalStore } from 'react'

function read() {
  const h = window.location.hash.replace(/^#\/?/, '')
  return h.split('/').filter(Boolean).map(decodeURIComponent)
}

let current = read()
const subs = new Set<() => void>()
const screenSubs = new Set<() => void>()
window.addEventListener('hashchange', () => {
  const screen = current[0]
  current = read()
  subs.forEach((f) => f())
  if (current[0] !== screen) screenSubs.forEach((f) => f())
})

/** Calls `f` whenever the screen changes (not on moves within a screen). Returns a function that stops it. */
export function onScreenChange(f: () => void) {
  screenSubs.add(f)
  return () => void screenSubs.delete(f)
}

/** The route on screen now, for code outside React. */
export const currentRoute = (): readonly string[] => current

/** The current hash route as its parts, for example `['atlas', mapId]`. */
export function useRoute(): string[] {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => current,
  )
}

/** Go to a route; no parts means the home screen. */
export function go(...parts: (string | undefined)[]) {
  const path = routeHref(...parts)
  if (window.location.hash !== path) window.location.hash = path
}

/** The link for a route, for anchors. */
export function routeHref(...parts: (string | undefined)[]) {
  return (
    '#/' +
    parts
      .filter(Boolean)
      .map((p) => encodeURIComponent(p!))
      .join('/')
  )
}
