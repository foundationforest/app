// Email, from You: morning emails. Off: the title, one line, the email to send them to, its field
// named by its placeholder, and Turn on, which is the yes (there is no box to tick), and asks the
// passkey where the seed is not held. Waiting: nothing is sent until the link Forest emails is
// pressed; coming back to the page reads it again. On: the email and Turn off. Where they stand is
// read with the seed once it is held; until then the page draws what the device remembers of it
// (screens/session.ts), never the email itself, which is kept only in the Profiles folder.

import { useEffect, useState } from 'react'

import type { EmailsState } from '../../inside/index.ts'
import { readState, turnOff, turnOn } from '../flows/notify.ts'
import { Said } from '../said.ts'
import { change, ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Note, Top, useAction } from '../ui.tsx'

/** Where they stand, as read last on this page. */
let read: EmailsState | undefined

/** The page as drawn: where they stand, the email where it was read, and what the buttons do. */
export function EmailBody(p: {
  state: 'off' | 'waiting' | 'on'
  email: string | null
  typed: string
  onType: (text: string) => void
  on: { busy: boolean; note: string | null; run: () => void }
  off: { busy: boolean; note: string | null; run: () => void }
}) {
  return (
    <main className="page">
      <Top title="Email" back="/you" />
      <p className="lead">One email in the morning when something new is waiting. It says only that.</p>
      {p.state === 'off' ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            p.on.run()
          }}
        >
          <input
            id="emails-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            placeholder="Your email"
            aria-label="Your email"
            value={p.typed}
            onChange={(e) => p.onType(e.target.value)}
          />
          <Note text={p.on.note} />
          <Act busy={p.on.busy} onClick={p.on.run}>
            Turn on
          </Act>
        </form>
      ) : (
        <>
          <ul className="rows card">
            <li className="row">
              <span className="two">
                {p.email && <strong>{p.email}</strong>}
                <span className={p.email ? 'soft small' : undefined} id="emails-state">
                  {p.state === 'on' ? 'On' : 'Check your email to confirm.'}
                </span>
              </span>
            </li>
          </ul>
          <Note text={p.off.note} />
          <Act kind="quiet" busy={p.off.busy} onClick={p.off.run}>
            Turn off
          </Act>
        </>
      )}
    </main>
  )
}

export function Emails() {
  const remembered = useSession().emails
  const [state, setState] = useState(read)
  const [typed, setTyped] = useState('')
  const shown = (s: EmailsState) => {
    read = s
    setState(s)
    change({ emails: s.state })
  }
  // Read once the seed is held, and again whenever the page comes back into view, as after pressing the link.
  useEffect(() => {
    const again = () => void ifHeld(async (seed) => shown(await readState(seed))).catch(() => undefined)
    again()
    const seen = () => document.visibilityState === 'visible' && again()
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [])
  const on = useAction(async () => {
    const e = typed.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Said('Type your email address.')
    try {
      shown(await withSeed((seed) => turnOn(seed, e)))
    } catch (err) {
      // Where it stands now: an ask may have gone, or the entry been kept, before the step that failed.
      void ifHeld(async (seed) => shown(await readState(seed))).catch(() => undefined)
      throw err
    }
  })
  const off = useAction(async () => {
    await withSeed(turnOff)
    shown({ state: 'off', emails: null })
  })

  const at = state?.state ?? (remembered === 'on' || remembered === 'waiting' ? remembered : 'off')
  return <EmailBody state={at} email={state && state.state !== 'off' ? state.emails.email : null} typed={typed} onType={setTyped} on={on} off={off} />
}
