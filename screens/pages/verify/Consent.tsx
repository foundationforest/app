// Before your face check: one line of the app's own under the title, that this is a test network and
// the face and its signature are deleted before the real launch; then the verifier's face consent in
// full, the tick, and Start, which opens the check (Verify.tsx frames its page). The ID check's screen
// has no such line: it shows only while the ID check is for sale, which it is not in the test network.

import { useState } from 'react'

import type { Offer } from '../../../inside/index.ts'
import { Act, Back, Note } from '../../ui.tsx'
import { Accepts, Tick } from './Agree.tsx'
import { CheckText } from './CheckText.tsx'

export function Consent({ offer, busy, note, onStart }: { offer: Offer; busy: boolean; note: string | null; onStart: () => void }) {
  const [ticked, setTicked] = useState(false)
  return (
    <main className="screen tight">
      <Back to="/verify" />
      <section className="check-card" aria-labelledby="face-title">
        <div className="card-top">
          <h2 id="face-title">Before your face check</h2>
          <p className="sub">This is a test network. Your face and its signature are deleted before the real launch.</p>
        </div>
        <CheckText text={offer.face.consent} label="What the face check does" />
        <div className="agree">
          <Tick agree={offer.agree} ticked={ticked} onTick={setTicked} />
          <Note text={note} />
          <Act busy={busy} disabled={!ticked} onClick={onStart}>
            Start
          </Act>
          <Accepts />
        </div>
      </section>
    </main>
  )
}
