// Morning emails: what they are, in the words the legal chat asked for, then the email to send them
// to and Turn on, which is the yes: there is no box to tick. Nothing is sent until the person
// confirms by the link Forest emails. Once on, it says whether it is confirmed, and Turn off.

import { useEffect, useState } from 'react'

import { confirmed, keptEmail, turnOff, turnOn } from '../flows/notify.ts'
import { Said } from '../said.ts'
import { Act, Note, Top, useAction } from '../ui.tsx'

export function Emails() {
  const [email, setEmail] = useState(keptEmail())
  const [typed, setTyped] = useState('')
  const [isConfirmed, setConfirmed] = useState<boolean | null>(null)
  useEffect(() => {
    if (email) void confirmed().then(setConfirmed, () => setConfirmed(null))
  }, [email])
  const on = useAction(async () => {
    const e = typed.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Said('Type your email address.')
    await turnOn(e)
    setEmail(e)
  })
  const off = useAction(async () => {
    await turnOff()
    setEmail(null)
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
      {email ? (
        <section className="panel">
          <p>
            <strong>{email}</strong>
          </p>
          <p className="soft">{isConfirmed ? 'On. You get an email on mornings with news.' : 'Check your email and confirm by the link we sent. Nothing is sent until you do.'}</p>
          <Note text={off.note} />
          <Act kind="outline" busy={off.busy} onClick={() => off.run()}>
            Turn off
          </Act>
        </section>
      ) : (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            void on.run()
          }}
        >
          <label className="field">
            <span className="q">Your email</span>
            <input type="email" autoComplete="email" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <Note text={on.note} />
          <Act busy={on.busy} onClick={() => on.run()}>
            Turn on
          </Act>
        </form>
      )}
    </main>
  )
}
