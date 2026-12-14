// Morning emails: what they are, in the words the legal chat asked for, then where they stand,
// read with the seed: off, with the email to send them to and Turn on, which is the yes (there is
// no box to tick); waiting for the link Forest emails, nothing sent until it is pressed; or on. Each
// but off has Turn off. Nothing of them is kept on the device.

import { useEffect, useState } from 'react'

import type { EmailsState } from '../../inside/index.ts'
import { readState, turnOff, turnOn } from '../flows/notify.ts'
import { Said } from '../said.ts'
import { ifHeld, withSeed } from '../session.ts'
import { Act, Note, Top, useAction } from '../ui.tsx'

/** Where they stand, as read last on this page. */
let read: EmailsState | undefined

export function Emails() {
  const [state, setState] = useState(read)
  const [typed, setTyped] = useState('')
  const shown = (s: EmailsState) => {
    read = s
    setState(s)
  }
  useEffect(() => {
    void ifHeld(async (seed) => shown(await readState(seed))).catch(() => undefined)
  }, [])
  const show = useAction(async () => shown(await withSeed(readState)))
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

  return (
    <main className="page">
      <Top title="Morning emails" back="/you" />
      <ul className="legal-list">
        <li>One email a morning, only when there is news in your Forest.</li>
        <li>It says only that there is news, never who or what.</li>
        <li>Forest keeps your email address with your time zone and language, to send it.</li>
        <li>Nothing is sent until you confirm by the link we email you.</li>
        <li>Every email has a link to stop them.</li>
      </ul>
      {!state ? (
        <section>
          <p className="soft">Unlock to see your morning emails.</p>
          <Note text={show.note} />
          <Act kind="outline" busy={show.busy} onClick={() => show.run()}>
            Show morning emails
          </Act>
        </section>
      ) : state.state === 'off' ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            void on.run()
          }}
        >
          <label className="field">
            <span className="q">Your email</span>
            <input id="emails-email" type="email" autoComplete="email" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <Note text={on.note} />
          <Act busy={on.busy} onClick={() => on.run()}>
            Turn on
          </Act>
        </form>
      ) : (
        <section className="panel">
          <p>
            <strong>{state.emails.email}</strong>
          </p>
          <p className="soft" id="emails-state">
            {state.state === 'on' ? 'On. You get an email on mornings with news.' : 'Check your email and confirm by the link we sent. Nothing is sent until you do.'}
          </p>
          {state.state === 'waiting' && (
            <>
              <Note text={show.note} />
              <Act kind="outline" busy={show.busy} onClick={() => show.run()}>
                I confirmed it
              </Act>
            </>
          )}
          <Note text={off.note} />
          <Act kind="outline" busy={off.busy} onClick={() => off.run()}>
            Turn off
          </Act>
        </section>
      )}
    </main>
  )
}
