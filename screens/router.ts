// Where the person is: the page's own address, moved with the browser's history, so Back works and a
// reload lands on the same screen. Every path without a dot serves the app (vercel.json).

import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()
addEventListener('popstate', () => listeners.forEach((l) => l()))

/** Go to `to`, a path with any query; `replace` leaves no entry to go back to. */
export function go(to: string, replace = false): void {
  if (to === location.pathname + location.search) return
  history[replace ? 'replaceState' : 'pushState'](null, '', to)
  scrollTo(0, 0)
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l))

export function usePath(): string {
  return useSyncExternalStore(subscribe, () => location.pathname)
}

export function useQuery(name: string): string | null {
  return useSyncExternalStore(subscribe, () => new URLSearchParams(location.search).get(name))
}
