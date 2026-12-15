// Before your face check: the verifier's face consent in full, the tick, and Start, which opens the
// check (Verify.tsx frames its page).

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
        <h2 id="face-title">Before your face check</h2>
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
