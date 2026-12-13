// What the person can do about a refusal in the ID check, by its code and the step it stopped at: try
// again, wait and ask again, start a new check, or nothing more (the verifier's README, Its API and
// Before it signs; the host's codes for a gift). And what the refusal says of what the device keeps:
// the payment over, so it opens no other check, and the check under way gone, so the next try opens
// a new one. The verifier is the truth for both; this only reads its codes.

import { APP_HOST, BAD_ANSWER, HostSaid, NotAnswered, NotStarted, NotTaken, VerifierSaid } from '../inside/index.ts'

export type IdStep = 'read' | 'pay' | 'open' | 'finish' | 'redeem' | 'keep' | 'cancel'

/** What to say, and what the refusal changes: the payment over (no try left), the check under way gone. */
export type After = { say: string; over?: true; gone?: true }

const TRY = 'try again'
const WAIT = 'wait and ask again'
const NEW = 'start a new check'
const NOTHING = 'nothing more'

const PAY_AGAIN = 'cancel this one, then pay for a new one (2)'
const tries = (n: number) => `${n} ${n === 1 ? 'try' : 'tries'}`

/** At opening: the payment opens no check on the way and country picked with it. */
const OPENS_NONE: Record<string, string> = {
  not_paid: 'this payment holds no money at Stripe: paying was not finished, or its hold is 22 hours old or more',
  payment_used: 'this payment has no try left',
  strong_tries_used: 'this payment has no strong try left for this country',
  no_strong_way: 'the verifier has no strong way for this country',
}
/** Refusals that end the payment at once: no other try can pass (Before it signs). known_name ends no payment there, but no other try passes either. */
const COUNTED = ['known_person', 'known_document', 'known_face', 'known_name']
/** Refusals another try can pass, the payment's next, if it has one: the verifier deleted this one at Didit, or Didit no longer has it. */
const ANOTHER = ['different_face', 'face_mismatch', 'id_unclear', 'face_unclear', 'government_mismatch', 'other', 'expired', 'unknown_session']

/** What a refusal at `step` means for the person, with `left` the tries the payment has left. */
export function afterRefusal(step: IdStep, err: unknown, left: number): After {
  if (err instanceof NotStarted) return { say: `${TRY} once the Profiles folder is started: the first run's 5 starts it` }
  if (err instanceof NotTaken || err instanceof NotAnswered) return { say: `${TRY}: no host took it` }
  if (err instanceof HostSaid) return err.status >= 500 || !err.code ? { say: `${TRY}: the host did not answer` } : { say: `${NOTHING}: the host refused it` }
  if (!(err instanceof VerifierSaid)) {
    const e = err as Error
    return e.name === 'TypeError' || e.name === 'TimeoutError' || e.name === 'AbortError' ? { say: `${TRY}: no answer came` } : { say: `${NOTHING}: this page cannot go on from here` }
  }
  const code = err.code
  if (code === BAD_ANSWER) return { say: `${NOTHING}: the verifier answered what this page cannot use` }
  if (code === 'not_for_sale') return { say: `${NOTHING}: the verifier sells no ID check now` }
  if (code === 'bad_return_url') return { say: `${NOTHING} here: an ID check opens only from https://${APP_HOST}/test` }
  if (code === undefined || err.status >= 500) return { say: `${TRY}: the verifier, or Stripe or Didit behind it, did not answer` }
  if (step === 'open' && OPENS_NONE[code]) return { say: `${NEW}: ${OPENS_NONE[code]}; ${PAY_AGAIN}`, over: true }
  if (step === 'finish') {
    if (code === 'not_approved') return { say: `${WAIT}: finish the check on its page, then tap 4 again` }
    if (COUNTED.includes(code)) {
      return { say: `${NOTHING}: the verifier counts this person already, on another seed, so no check on this one can pass; Cancel clears it from this device, its price not taken`, over: true, gone: true }
    }
    if (code === 'wrong_country') {
      return left > 0
        ? { say: `${NEW}: the document is not of the country picked with this payment; open one (3) with a document of that country, or, for another country, ${PAY_AGAIN}`, gone: true }
        : { say: `${NEW}: the document is not of the country picked, and that was this payment's last try; ${PAY_AGAIN}`, over: true, gone: true }
    }
    if (ANOTHER.includes(code)) {
      return left > 0
        ? { say: `${NEW}: open one (3) and take it again; this payment has ${tries(left)} left`, gone: true }
        : { say: `${NEW}: that was this payment's last try; ${PAY_AGAIN}`, over: true, gone: true }
    }
    if (code === 'session_used') return { say: `${NOTHING}: this check signed over an hour ago, or for another number, so its answer is not given again`, gone: true }
    if (code === 'payment_used' || code === 'not_paid') return { say: `${NEW}: this payment opens no check any more; ${PAY_AGAIN}`, over: true, gone: true }
  }
  return { say: `${NOTHING}: the verifier does not take what this page sent` }
}
