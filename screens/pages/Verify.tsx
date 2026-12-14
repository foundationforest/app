// Get verified: its title, "So people know you're real.", and two cards, Face and Face + ID, each
// with what it gives and its button (the old app's Checks.tsx, its words kept). Face opens a sheet
// with the verifier's own texts for a face check and the one line to tick, then the check's page.
// Back from it, a card at the top finishes the check: a tap, since the passkey may be asked; so does
// starting again. Face +
// ID goes to the ID check's own screen. A check done shows Verified. In setup, Continue shows once a
// check is done, and there is no going back, since being verified can't be undone.

import { useEffect, useState } from 'react'

import type { Offer } from '../../inside/index.ts'
import { faceWaits, finishFace, forgetFace, idStands, openFace, priceText, theOffer } from '../flows/checks.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { type Check, change, useSession, withSeed } from '../session.ts'
import { Act, Note, Sheet, Top, Waiting, useAction } from '../ui.tsx'

export function Verify() {
  const { checks, setup } = useSession()
  const [offer, setOffer] = useState<Offer | null>(null)
  const [failed, setFailed] = useState(false)
  const [faceOpen, setFaceOpen] = useState(false)
  const [waits, setWaits] = useState(faceWaits())
  useEffect(() => {
    theOffer().then(setOffer, () => setFailed(true))
  }, [])

  const finish = useAction(async () => {
    await withSeed(finishFace)
    setWaits(false)
  })
  const restart = useAction(async () => {
    await withSeed(forgetFace)
    setWaits(false)
  })
  const inSetup = setup === 'verify'
  const done = (c: Check) => checks.includes(c)
  const idUnderWay = idStands() !== 'none'

  return (
    <main className="page verify">
      <Top back={inSetup ? undefined : '/you'} />
      <h1>Get verified</h1>
      <p className="lead">So people know you're real.</p>
      {waits && (
        <section className="panel waits">
          <p>
            <strong>Your face check is back.</strong> Finish it to keep it.
          </p>
          <Note text={finish.note ?? restart.note} />
          <Act busy={finish.busy} disabled={restart.busy} onClick={() => finish.run()}>
            Finish my check
          </Act>
          <Act kind="quiet" busy={restart.busy} disabled={finish.busy} onClick={() => restart.run()}>
            Start again
          </Act>
        </section>
      )}
      {failed && <p className="note">Forest could not be reached. Check your connection and reload.</p>}
      {!offer && !failed && <Waiting />}
      {offer && (
        <div className="cards">
          <CheckCard
            icon="scan-smiley"
            name="Face"
            what="Quick start"
            price="Free"
            gives={offer.gift?.face ? [`${offer.gift.face} credits`] : []}
            act="Take a selfie"
            done={done('face')}
            disabled={waits}
            onPick={() => setFaceOpen(true)}
          />
          {(offer.id.forSale || done('id')) && (
            <CheckCard
              icon="identification-card"
              name="Face + ID"
              what="Have an official ID in hand"
              {...(offer.id.price && { price: priceText(offer.id.price), once: true })}
              gives={[...(offer.gift?.id ? [`${offer.gift.id} credits`] : []), 'Higher trust', 'Supports Forest']}
              act={idUnderWay ? 'Go on with your ID check' : 'Verify with your ID'}
              done={done('id')}
              disabled={waits}
              onPick={() => go('/verify/id')}
            />
          )}
        </div>
      )}
      <div className="fill" />
      {inSetup && checks.length > 0 && (
        <div className="foot">
          <Act
            kind={done('id') || !offer?.id.forSale ? 'primary' : 'outline'}
            onClick={() => {
              change({ setup: 'profiles' })
              go('/start/profiles', true)
            }}
          >
            Continue
          </Act>
        </div>
      )}
      {faceOpen && offer && <FaceSheet offer={offer} onClose={() => setFaceOpen(false)} onDone={() => setFaceOpen(false)} />}
    </main>
  )
}

type CardProps = { icon: string; name: string; what: string; price?: string; once?: boolean; gives: string[]; act: string; done: boolean; disabled: boolean; onPick: () => void }

function CheckCard({ icon, name, what, price, once = false, gives, act, done, disabled, onPick }: CardProps) {
  return (
    <section className={done ? 'card check done' : 'card check'}>
      <div className="check-head">
        <span className="check-icon">
          <Icon name={icon} fill />
        </span>
        <span className="two">
          <strong>{name}</strong>
          {!done && <span className="soft">{what}</span>}
        </span>
        {done ? (
          <span className="chip ok">
            <Icon name="check" bold size={16} /> Verified
          </span>
        ) : (
          price && (
            <span className="price">
              <strong>{price}</strong>
              {once && <span className="soft small">one time</span>}
            </span>
          )
        )}
      </div>
      {!done && (
        <>
          {gives.length > 0 && (
            <ul className="gives">
              {gives.map((g) => (
                <li key={g}>
                  <Icon name="check" bold size={16} /> {g}
                </li>
              ))}
            </ul>
          )}
          <Act disabled={disabled} onClick={onPick}>
            {act}
          </Act>
        </>
      )}
    </section>
  )
}

/** The face check's texts, as the verifier serves them, and the one line to tick before its page opens. */
function FaceSheet({ offer, onClose, onDone }: { offer: Offer; onClose: () => void; onDone: () => void }) {
  const [agreed, setAgreed] = useState(false)
  const open = useAction(async () => {
    const r = await withSeed(openFace)
    if (r !== 'away') onDone()
  })
  return (
    <Sheet label="Face check" onClose={onClose}>
      <h2>Take a selfie</h2>
      <div className="legal">
        <div className="legal-text" tabIndex={0}>
          <p>{offer.face.consent}</p>
          <p>{offer.face.deletion}</p>
        </div>
        <label className="tick">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>{offer.agree}</span>
        </label>
      </div>
      <Note text={open.note} />
      <Act busy={open.busy} disabled={!agreed} onClick={() => open.run()}>
        Continue
      </Act>
    </Sheet>
  )
}
