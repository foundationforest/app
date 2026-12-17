// The Face card's waitlist, in place of Take a selfie while the verifier's `GET /` says free face
// checks are not open (`face.open` false): one line, an email field and Let me know, which asks the
// notify service (flows/waitlist.ts). Asked, the field and button go for one line with a check, on
// later visits too: the device keeps that it asked, never the email. A bad address gets one line
// under the field. Where the service has no waitlist, or the app names none, one quiet line alone.

import { useState } from 'react'

import { type Waitlist as At, joinTheWaitlist, waitlistNow } from '../../flows/waitlist.ts'
import { Icon } from '../../icons.tsx'
import { Act, Note, useAction } from '../../ui.tsx'

export const OUT = "We're out of free face checks."
export const LEAVE = `${OUT} Leave your email and we'll write once there are more.`
export const THANKS = "Thanks. We'll write once there are more."

export function Waitlist() {
  const [at, setAt] = useState<At>(waitlistNow)
  const [typed, setTyped] = useState('')
  const ask = useAction(async () => setAt(await joinTheWaitlist(typed)))

  if (at === 'asked')
    return (
      <p className="waitlist-done" role="status">
        <span className="good round">
          <Icon name="check" bold size={16} />
        </span>
        {THANKS}
      </p>
    )
  if (at === 'none') return <p className="card-line">{OUT}</p>
  return (
    <form
      className="waitlist"
      onSubmit={(e) => {
        e.preventDefault()
        void ask.run()
      }}
    >
      <p>{LEAVE}</p>
      <input
        className="input"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        placeholder="you@email.com"
        aria-label="Your email"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
      />
      <Note text={ask.note} />
      <Act busy={ask.busy} onClick={() => void ask.run()}>
        Let me know
      </Act>
    </form>
  )
}
