// The notice on top of every screen (screens/README.md, The notice): read from the index the app is set to,
// once a page load, by itself, so nothing waits on it: not the app's start, a passkey or a screen.
// The last words read are kept for the rest of the browser's session, in session storage, so the
// strip is there from a reload's first frame and does not push the screen down late; the read that
// follows puts what the index says now in their place, or takes them off. Nothing else is kept.

import { useSyncExternalStore } from 'react'

import { readNotice } from '../../inside/index.ts'
import { INDEX } from '../config.ts'

/** Where the last words are kept for the browser's session. */
const AT = 'forest-app/notice'

function kept(): string | null {
  try {
    return sessionStorage.getItem(AT) || null
  } catch {
    return null
  }
}

let notice = kept()
let read = false
const listeners = new Set<() => void>()

/** The one read of a page load, started by the first screen that shows the notice. */
function readOnce(): void {
  if (read) return
  read = true
  void readNotice(INDEX).then((said) => {
    try {
      if (said) sessionStorage.setItem(AT, said)
      else sessionStorage.removeItem(AT)
    } catch {
      // Storage refused: the words show for this page load alone.
    }
    if (said === notice) return
    notice = said
    for (const l of listeners) l()
  })
}

/** The notice's words, or null where none is set. */
export function useNotice(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      readOnce()
      return () => listeners.delete(l)
    },
    () => notice,
  )
}
