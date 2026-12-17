// Messages while the seed is not held: never the last read, never a half state. Opening Messages, or a
// conversation, asks the passkey at once, from the press that opened it, since a browser may refuse a
// passkey that no press started; with no press to go on (a reload, a link), or once the person cancels
// or the browser refuses, it asks again from the cue's button. The whole screen is one cue throughout:
// a lock, and Open your messages, which only waits, its words kept and nothing moving, while the
// passkey's window is up, so it never reads as something loading. Where the passkey gave no answer,
// Start again under it (ui.tsx). Once the seed is held, the list.

import { useEffect, useRef } from 'react'

import { NoAnswer } from '../../../inside/index.ts'
import { Icon } from '../../icons.tsx'
import { pressedNow, useHeld, withSeed } from '../../session.ts'
import { Note, StartAgain, useAction } from '../../ui.tsx'

/** Whether the seed is held, and how to ask for it: at once on opening, where the press that opened the screen still counts, then by the cue's button. The screen reads once it is held, as it does whenever the seed is held. */
export function useOpened() {
  const held = useHeld()
  const open = useAction(async () => {
    try {
      await withSeed(async () => undefined)
    } catch (err) {
      // Cancelled, or refused by the browser: the cue is the ask, with no line under it.
      if (!(err instanceof NoAnswer)) throw err
    }
  })
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current || held) return
    asked.current = true
    if (pressedNow()) void open.run()
  }, [])
  return { held, open }
}

/** The cue: a lock and one button, in the middle of the screen. While the passkey is asked, the button waits: off, its words kept, no mark and nothing turning. */
export function Locked({ busy, note, onOpen }: { busy: boolean; note: string | null; onOpen: () => void }) {
  return (
    <div className="locked">
      <span className="locked-icon">
        <Icon name="lock" size={30} />
      </span>
      <button type="button" className="btn" disabled={busy} aria-busy={busy || undefined} onClick={onOpen}>
        Open your messages
      </button>
      {note ? <Note text={note} /> : <StartAgain />}
    </div>
  )
}
