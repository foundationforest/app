// Get verified, its title and "So people know you're real." in setup while no check is kept; once one
// is, or out of setup, Your checks, with no line under it, since You's row of that name opens it.
// Then two cards, Face and Face + ID, each as its check stands: offered, with its price and its
// button (Face: Free and Take a selfie alone; Face + ID: what it gives too); not finished yet, with
// Continue your check (and, for a payment that can still be released, Cancel, you won't be charged),
// or, while the app waits for its result, "Checking your result…" alone;
// refused, with a quiet line, and for an ID check whose payment has tries left, Continue your check
// still; or Verified. No word of credits here. In setup the back arrow leads to Start
// (LeaveSetup.tsx), asking once where a check is not finished, with a quiet Skip at the top right, on
// to the first profiles, while no check is kept; once one is, Continue shows under the cards instead;
// the backup passkey waits in Passkeys, under You. While the
// verifier sells no ID check, setup and Your checks show Face + ID, with nothing under way, dimmed,
// Not live yet where its price would be, with nothing to press; on sale again, it comes back whole
// by itself. While free face checks are not open, the Face card, before a check, is its icon and Face
// alone, with the waitlist in place of its button (Waitlist.tsx).
// Out of setup, a Face card kept ends with Delete your face (DeleteFace.tsx).

import type { ReactNode } from 'react'

import type { ChecksState, Offer } from '../../../inside/index.ts'
import { priceText } from '../../flows/checks.ts'
import { Icon } from '../../icons.tsx'
import { Act, Back, Note, Warn } from '../../ui.tsx'
import { LeaveSetup } from '../LeaveSetup.tsx'
import { DeleteFace } from './DeleteFace.tsx'
import { quietOf } from './Refusals.tsx'
import { Waitlist } from './Waitlist.tsx'

export type HubActs = {
  takeSelfie: () => void
  verifyId: () => void
  goOn: (which: 'face' | 'id') => void
  cancelPaid: () => void
  tryId: () => void
  onContinue: () => void
}

/** ID refusals no other try or payment changes. */
const ENDED = ['under_18', 'known_document', 'known_person', 'known_face', 'known_name']

type Props = { offer: Offer; state: ChecksState; inSetup: boolean; acts: HubActs; busy: string | null; waiting?: 'face' | 'id' | null; note: string | null }

/** What a check's card says while the app waits for its result. */
export const CHECKING_RESULT = 'Checking your result…'

function Gives({ items }: { items: string[] }) {
  return items.length ? (
    <ul className="gives">
      {items.map((g) => (
        <li key={g}>
          <Icon name="check" bold size={16} /> {g}
        </li>
      ))}
    </ul>
  ) : null
}

function Verified() {
  return (
    <span className="good">
      <Icon name="check" bold size={14} /> Verified
    </span>
  )
}

function Quiet({ text }: { text: string }) {
  return (
    <span className="quiet-line">
      <Warn size="small" />
      {text}
    </span>
  )
}

function Head({ icon, name, sub, end }: { icon: 'face' | 'id'; name: string; sub?: ReactNode; end?: ReactNode }) {
  return (
    <div className="card-head">
      <span className="tile">{icon === 'face' ? <Icon name="scan-smiley" size={26} fill /> : <Icon name="identification-card" size={26} fill />}</span>
      <span className="named">
        <strong>{name}</strong>
        {sub && <span>{sub}</span>}
      </span>
      {end}
    </div>
  )
}

export function Hub({ offer, state, inSetup, acts, busy, waiting = null, note }: Props) {
  const face = state.face
  const id = state.id
  const faceQuiet = quietOf(state, 'face')
  const idQuiet = quietOf(state, 'id')
  const price = offer.id.price ? priceText(offer.id.price) : null
  const kept = face.at === 'kept' || id.at === 'kept'
  // You's row of that name opens it: Your checks once a check is kept, or once setup is behind the person.
  const yours = kept || !inSetup
  // An ID refusal after which no check of this person's can pass; and one whose payment has tries left.
  const idEnded = id.at === 'refused' && ENDED.includes(id.refusal.code)
  const idTries = id.at === 'refused' && !idEnded && id.triesLeft > 0
  // Not for sale and nothing under way: dimmed, with nothing to press.
  const idOff = !offer.id.forSale && id.at === 'none'

  const faceCard = (() => {
    if (face.at === 'kept') return <Head icon="face" name="Face" end={<Verified />} />
    if (face.at === 'under_way' && waiting === 'face') return <Head icon="face" name="Face" sub={<span role="status">{CHECKING_RESULT}</span>} />
    if (face.at === 'under_way')
      return (
        <>
          <Head icon="face" name="Face" sub="Not finished yet" />
          <Act busy={busy === 'face'} onClick={() => acts.goOn('face')}>
            Continue your check
          </Act>
        </>
      )
    if (face.at === 'refused') {
      const again = face.triesLeft > 0 && face.refusal.code !== 'face_young' && face.refusal.code !== 'known_face'
      return (
        <>
          <Head icon="face" name="Face" sub={<Quiet text={faceQuiet!} />} />
          {again && offer.face.open && (
            <Act busy={busy === 'face'} onClick={acts.takeSelfie}>
              Take a selfie
            </Act>
          )}
        </>
      )
    }
    if (!offer.face.open)
      return (
        <>
          <Head icon="face" name="Face" />
          <Waitlist />
        </>
      )
    return (
      <>
        <Head icon="face" name="Face" end={<span className="price"><strong>Free</strong></span>} />
        <Act onClick={acts.takeSelfie}>Take a selfie</Act>
      </>
    )
  })()

  const idCard = (() => {
    if (id.at === 'kept') return <Head icon="id" name="Face + ID" end={<Verified />} />
    if (id.at === 'under_way' && waiting === 'id') return <Head icon="id" name="Face + ID" sub={<span role="status">{CHECKING_RESULT}</span>} />
    if (id.at === 'paid' || id.at === 'under_way')
      return (
        <>
          <Head icon="id" name="Face + ID" sub="Not finished yet" />
          <Act busy={busy === 'id'} disabled={busy === 'cancel'} onClick={() => acts.goOn('id')}>
            Continue your check
          </Act>
          {id.cancellable && (
            <Act kind="quiet" busy={busy === 'cancel'} disabled={busy === 'id'} onClick={acts.cancelPaid}>
              Cancel, you won't be charged
            </Act>
          )}
        </>
      )
    if (id.at === 'refused')
      return (
        <>
          <Head icon="id" name="Face + ID" sub={<Quiet text={idQuiet!} />} />
          {idTries ? (
            <>
              <Act busy={busy === 'id'} disabled={busy === 'cancel'} onClick={acts.tryId}>
                Continue your check
              </Act>
              {id.cancellable && (
                <Act kind="quiet" busy={busy === 'cancel'} disabled={busy === 'id'} onClick={acts.cancelPaid}>
                  Cancel, you won't be charged
                </Act>
              )}
            </>
          ) : (
            !idEnded && offer.id.forSale && <Act onClick={acts.verifyId}>Verify with your ID</Act>
          )}
        </>
      )
    if (!offer.id.forSale)
      return (
        <Head
          icon="id"
          name="Face + ID"
          end={
            <span className="price">
              <span>Not live yet</span>
            </span>
          }
        />
      )
    return (
      <>
        <Head
          icon="id"
          name="Face + ID"
          sub="Have an official ID in hand"
          end={
            price && (
              <span className="price">
                <strong>{price}</strong>
                <span>one time</span>
              </span>
            )
          }
        />
        <Gives items={['Higher trust', 'Supports Forest']} />
        <Act onClick={acts.verifyId}>Verify with your ID</Act>
      </>
    )
  })()

  return (
    <main className="screen">
      {inSetup ? (
        <div className="skip-row">
          <LeaveSetup unfinished={face.at === 'under_way' || id.at === 'paid' || id.at === 'under_way'} />
          {!kept && (
            <button type="button" className="text-link" onClick={acts.onContinue}>
              Skip
            </button>
          )}
        </div>
      ) : (
        <Back to="/you" />
      )}
      <div className="heading">
        <h1>{yours ? 'Your checks' : 'Get verified'}</h1>
        {!yours && <span className="sub">So people know you're real.</span>}
      </div>
      <section className={face.at === 'refused' ? 'card used' : 'card'} aria-label="Face">
        {faceCard}
        {face.at === 'kept' && !inSetup && <DeleteFace offer={offer} deletion={state.deletion ?? null} />}
      </section>
      <section className={idOff ? 'card off' : id.at === 'refused' && !idTries ? 'card used' : 'card'} aria-label="Face + ID" aria-disabled={idOff ? true : undefined}>
        {idCard}
      </section>
      <Note text={note} />
      {inSetup && kept && (
        <div className="foot">
          <Act onClick={acts.onContinue}>Continue</Act>
        </div>
      )}
    </main>
  )
}
