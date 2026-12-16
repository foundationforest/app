// What a refused check says, by the verifier's code: a sheet over Get verified, with what can be done
// next; closing it leaves the card saying the same in one quiet line. An ID that shows under 18 is a
// screen of its own. The only age the app's words name is 18. A refused face check never says nothing
// was charged; an ID check's refusal always does, since its price is taken only once a check passes.
// Where a face check's sheet offers the ID check and the verifier says it is not for sale, the sheet
// says the ID check opens at the real launch, with no button for it; once it is for sale, the button
// is back. No sheet counts tries. Under each: nobody at Forest changes a result by hand.

import type { ChecksState } from '../../../inside/index.ts'
import { Act, ByHand, Sheet, Warn } from '../../ui.tsx'

/** A warning to show: which, and for an ID check, its code. */
export type Told = { at: 'under-18' } | { at: 'face-young' | 'similar' | 'face-unclear' } | { at: 'id-known' | 'id-fail' | 'id-last'; code: string }

const KNOWN: { readonly [code: string]: string } = {
  known_document: 'This ID is already verified with another passkey',
  known_person: "You're already verified with another passkey",
  known_face: 'Your face is already verified with another passkey',
  known_name: 'Your name and birth date are already verified with another passkey',
}

/** An ID check's refusal in a title: what went wrong. */
const ID_TITLES: { readonly [code: string]: string } = {
  wrong_country: "Your ID isn't from the country you picked",
  face_mismatch: "Your face didn't match your ID",
  face_unclear: "We couldn't see your face clearly",
  government_mismatch: "Your government couldn't confirm your ID",
  different_face: "This face doesn't match your face check",
  expired: 'That check ran out of time',
  strong_tries_used: 'No more tries that way for this country',
  check_ended: 'Your check ran out of time',
  not_paid: "Your payment didn't go through",
  payment_used: "That payment can't be used again",
}

/** Codes after which the payment opens no other check, though no try was used on them. */
const PAYMENT_OVER = ['check_ended', 'not_paid', 'payment_used']

export const idTitle = (code: string): string => KNOWN[code] ?? ID_TITLES[code] ?? "We couldn't read your ID"

/** What a refusal just given says, or nothing where there is none. */
export function toldOf(s: ChecksState, which: 'face' | 'id'): Told | null {
  if (which === 'face') {
    if (s.face.at !== 'refused') return null
    const code = s.face.refusal.code
    return { at: code === 'face_young' ? 'face-young' : code === 'known_face' ? 'similar' : 'face-unclear' }
  }
  if (s.id.at !== 'refused') return null
  const code = s.id.refusal.code
  if (code === 'under_18') return { at: 'under-18' }
  if (KNOWN[code]) return { at: 'id-known', code }
  return { at: s.id.triesLeft > 0 ? 'id-fail' : 'id-last', code }
}

/** The card's quiet line, once a warning is closed: the same, in a few words. */
export function quietOf(s: ChecksState, which: 'face' | 'id'): string | null {
  const told = toldOf(s, which)
  if (!told) return null
  switch (told.at) {
    case 'face-young':
      return "Couldn't confirm you're 18 or older"
    case 'similar':
      return 'A similar face is already verified'
    case 'face-unclear':
      return "Couldn't verify your face"
    case 'under-18':
      return "Your ID shows you're under 18"
    case 'id-known':
      return told.code === 'known_document' ? 'This ID is already verified' : 'Already verified with another passkey'
    default:
      return idTitle(told.code)
  }
}

/** What a sheet's buttons do. `verifyId` is null while the verifier's ID check is not for sale. */
export type Next = { verifyId: (() => void) | null; otherPasskey: () => void; tryFace: (() => void) | null; tryId: () => void; startAgain: () => void }

/** Said where a face check's sheet would offer the ID check and it is not for sale. */
const ID_LATER = 'The ID check opens at the real launch.'

/** A warning drawn as a sheet: every one but under 18, which is a screen. */
export type Sheeted = Exclude<Told, { at: 'under-18' }>

/** The sheet for a warning. */
export function Refused({ told, next, busy, onClose }: { told: Sheeted; next: Next; busy: boolean; onClose: () => void }) {
  let title: string
  let detail: string | null = null
  let acts: { label: string; run: () => void }[]
  // The ID check, offered after a face check's refusal: its button, or, not for sale, the line instead.
  const id = next.verifyId ? [{ label: 'Verify with your ID', run: next.verifyId }] : []
  const idLater = next.verifyId ? null : ID_LATER
  switch (told.at) {
    case 'face-young':
      title = "We couldn't confirm you're 18 or older"
      detail = idLater
      acts = id
      break
    case 'similar':
      title = 'Someone with a similar face is already verified'
      detail = idLater
      acts = [{ label: 'Use my other passkey', run: next.otherPasskey }, ...id]
      break
    case 'face-unclear':
      title = "We couldn't verify your face"
      detail = idLater
      acts = [...(next.tryFace ? [{ label: 'Try again', run: next.tryFace }] : []), ...id]
      break
    case 'id-known':
      title = idTitle(told.code)
      detail = 'Nothing was charged.'
      acts = [{ label: 'Use my other passkey', run: next.otherPasskey }]
      break
    case 'id-fail':
      title = idTitle(told.code)
      detail = 'Nothing was charged.'
      acts = [{ label: 'Try again', run: next.tryId }]
      break
    case 'id-last':
      title = idTitle(told.code)
      detail = PAYMENT_OVER.includes(told.code) ? 'Nothing was charged.' : "That was this payment's last try. Nothing was charged."
      acts = [{ label: 'Start again', run: next.startAgain }]
  }
  return (
    <Sheet label={title} onClose={onClose}>
      <div className="told">
        <Warn />
        <h2>{title}</h2>
        {detail && <p>{detail}</p>}
      </div>
      {acts.map((a, i) => (
        <Act key={a.label} kind={i === 0 ? 'primary' : 'outline'} busy={busy && i === 0} disabled={busy} onClick={a.run}>
          {a.label}
        </Act>
      ))}
      <ByHand />
    </Sheet>
  )
}

/** Your ID shows you're under 18: Forest is for adults, and nothing was charged. */
export function Under18({ onClose }: { onClose: () => void }) {
  return (
    <main className="screen roomy open-top">
      <div className="brand told" role="alert">
        <Warn size="big" />
        <h2>Your ID shows you're under 18</h2>
        <p className="sub">Forest is for adults. Nothing was charged.</p>
      </div>
      <div className="actions">
        <Act kind="outline" onClick={onClose}>
          Close
        </Act>
      </div>
    </main>
  )
}
