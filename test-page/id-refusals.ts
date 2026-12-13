// What the person can do about a refusal in the ID check, by its code and the step it stopped at: try
// again, wait and ask again, start a new check, or nothing more (the verifier's README, Its API and
// Before it signs; the host's codes for a gift). And what the refusal says of the check under way:
// the payment over, so it opens no other check, and the check open gone, so the next try opens a new
// one. The verifier is the truth for both; this only reads its codes. `session_used` at finishing is
// not here: id-check.ts keeps what the verifier holds instead.

import { APP_HOST, BAD_ANSWER, HostSaid, NotAnswered, NotOpened, NotStarted, NotTaken, VerifierSaid } from '../inside/index.ts'
import { tries } from './id-kept.ts'

export type IdStep = 'read' | 'pay' | 'open' | 'back' | 'finish' | 'redeem' | 'keep' | 'cancel' | 'forget'

/** The tries the payment has left, and those left on the way and country picked, never more than the payment's. */
export type Tries = { payment: number; way: number }

/** What to say, and what the refusal changes: the payment over (no try left), the check open gone. */
export type After = { say: string; over?: true; gone?: true }

const TRY = 'try again'
const WAIT = 'wait and ask again'
const NEW = 'start a new check'
const NOTHING = 'nothing more'

const PAY_AGAIN = 'cancel this one, then pay for a new one (2)'
const PICK_AGAIN = 'pick another way or country (1), then open one (3)'

/** At opening: the payment opens no check, ever. */
const OPENS_NONE: Record<string, string> = {
  not_paid: 'this payment holds no money at Stripe: paying was not finished',
  payment_used: 'this payment has no try left',
}
/** At opening: the payment opens none on the way and country picked, but may on another. */
const NOT_THIS_WAY: Record<string, string> = {
  strong_tries_used: 'this payment has no strong try left for this country',
  no_strong_way: 'the verifier has no strong way for this country',
}
/** Refusals that end the payment at once: no other try can pass (Before it signs). */
const COUNTED = ['known_person', 'known_document', 'known_face']
/** Refusals another try can pass, the payment's next, if it has one: the verifier keeps this one's refusal, or Didit no longer has it. */
const ANOTHER = ['different_face', 'face_mismatch', 'id_unclear', 'face_unclear', 'government_mismatch', 'other', 'expired', 'unknown_session']

/** After a check refused, what the tries left allow: the same way again, another way, or a new payment. */
function next(why: string, left: Tries, same = `open one (3) and take it again; this payment has ${tries(left.way)} left`): After {
  if (left.payment === 0) return { say: `${NEW}: ${why}that was this payment's last try; ${PAY_AGAIN}`, over: true, gone: true }
  if (left.way === 0) return { say: `${NEW}: ${why}that was the last try on this way; ${PICK_AGAIN}; this payment has ${tries(left.payment)} left`, gone: true }
  return { say: `${NEW}: ${why}${same}`, gone: true }
}

/** What a refusal at `step` means for the person, with `left` the tries the payment has left after the check it stopped at. */
export function afterRefusal(step: IdStep, err: unknown, left: Tries = { payment: 0, way: 0 }): After {
  if (err instanceof NotOpened) return { say: `${TRY} with the passkey this ID check began with, or forget this check` }
  if (err instanceof NotStarted) return { say: `${TRY} once the Profiles folder is started: the first run's 5 starts it` }
  if (err instanceof NotTaken || err instanceof NotAnswered) return { say: `${TRY}: no host took it` }
  if (err instanceof HostSaid) {
    if (err.status >= 500 || !err.code) return { say: `${TRY}: the host did not answer` }
    return { say: step === 'redeem' ? `${NOTHING}: the host refused the gift; Forget this check clears it from this device` : `${NOTHING}: the host refused it` }
  }
  if (!(err instanceof VerifierSaid)) {
    const e = err as Error
    return e.name === 'TypeError' || e.name === 'TimeoutError' || e.name === 'AbortError' ? { say: `${TRY}: no answer came` } : { say: `${NOTHING}: this page cannot go on from here` }
  }
  const code = err.code
  if (code === BAD_ANSWER) return { say: `${NOTHING}: the verifier answered what this page cannot use` }
  if (code === 'not_for_sale') return { say: `${NOTHING}: the verifier sells no ID check now` }
  if (code === 'bad_return_url') return { say: `${NOTHING} here: an ID check opens only from https://${APP_HOST}/test` }
  if (code === undefined || err.status >= 500) return { say: `${TRY}: the verifier, or Stripe or Didit behind it, did not answer` }
  if (step === 'open') {
    if (OPENS_NONE[code]) return { say: `${NEW}: ${OPENS_NONE[code]}; ${PAY_AGAIN}`, over: true }
    if (NOT_THIS_WAY[code]) return { say: `${NEW}: ${NOT_THIS_WAY[code]}; ${PICK_AGAIN}` }
  }
  if (step === 'finish') {
    if (code === 'not_approved') return { say: `${WAIT}: finish the check on its page (Back to the check's page), then tap 4 again` }
    if (COUNTED.includes(code)) {
      return { say: `${NOTHING}: the verifier counts this person already, on another seed, so no check on this one can pass; Cancel clears it from this device, its price not taken`, over: true, gone: true }
    }
    if (code === 'known_name') {
      return next(
        'the name and birth date on this document match a person counted before, whose face the verifier no longer holds; ',
        left,
        `another document may pass, as one that shows a national number tells two people apart: open one (3) with it; this payment has ${tries(left.way)} left`,
      )
    }
    if (code === 'wrong_country') return next('the document is not of the country picked; ', left, `pick its own country (1) or use a document of that country, then open one (3); this payment has ${tries(left.way)} left`)
    if (ANOTHER.includes(code)) return next('', left)
    if (code === 'payment_used' || code === 'not_paid') return { say: `${NEW}: this payment opens no check any more; ${PAY_AGAIN}`, over: true, gone: true }
    // Asked after the check's time is over, as the verifier counts it from the payment's hold: it gives no signature, and takes no price.
    if (code === 'check_ended') return { say: `${NEW}: this check ended, and its price was not taken; a new one starts with a new payment: ${PAY_AGAIN}`, over: true, gone: true }
  }
  return { say: `${NOTHING}: the verifier does not take what this page sent` }
}
