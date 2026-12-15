// Whether the screen is a laptop's, 900px wide or more, as the look's own breakpoint: where Messages
// stands beside the conversation open, and Home's cards show their listings.

import { useSyncExternalStore } from 'react'

const WIDE = '(min-width: 900px)'

export function useWide(): boolean {
  return useSyncExternalStore(
    (l) => {
      const q = matchMedia(WIDE)
      q.addEventListener('change', l)
      return () => q.removeEventListener('change', l)
    },
    () => matchMedia(WIDE).matches,
  )
}
