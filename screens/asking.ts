// The passkey asked as a screen opens, for the screens that show nothing without the seed: the AI
// sign-in's profiles, Your AI's list, and Home's profiles where this device never read them. Once
// as it opens, with no press first; while it is asked, the screen's one button
// waits. Chrome opens the passkey's window without a press; a browser that refuses one no press
// started answers at once, as a window closed does, and then the screen's button asks again. That
// first answer writes no line under the button: only a press that gets no answer does
// (session.ts, withSeed, offers Start again then).

import { useEffect, useRef } from 'react'

import { NoAnswer } from '../inside/index.ts'
import { useAction } from './ui.tsx'

/**
 * `open`, run once as the screen opens while `needed` holds, and again whenever `again` changes
 * while it does; gives the screen's button: busy while either runs, its line, and the press that
 * runs it again. No answer to the first ask is the button, with no line.
 */
export function useAskOnOpen(open: () => Promise<void>, needed: boolean, again: unknown = null) {
  const act = useAction(async (opening: boolean) => {
    try {
      await open()
    } catch (err) {
      if (!(opening && err instanceof NoAnswer)) throw err
    }
  })
  const askedFor = useRef<{ key: unknown } | null>(null)
  useEffect(() => {
    if (!needed || (askedFor.current && Object.is(askedFor.current.key, again))) return
    askedFor.current = { key: again }
    void act.run(true)
  }, [needed, again])
  return { busy: act.busy, note: act.note, run: () => void act.run(false) }
}
