// Paying for the ID check, as the inside has it today (inside/check-steps.ts, check-frames.ts): the
// verifier's payment page framed in the app's page, its payment kept on this device first; once the
// frame says it is done, the check opens. Where the frame cannot carry on (the door), or the person
// leaves it, the payment is dropped, which releases a hold if they paid after all; at the door they
// then pay on Stripe's own page, which sends them back to the root. One module, since how payments
// open may change.

import { type IdChoice, dropIdCheck, payForIdCheck, payInFrame } from '../../inside/index.ts'
import { atFor, away, remember } from './checks.ts'
import { change, remembered } from '../session.ts'

/** The address of the payment page to frame, its payment kept on this device for `choice`. */
export async function payHere(seed: Uint8Array, choice: IdChoice): Promise<string> {
  const { frame } = await payInFrame(seed, await atFor(seed), choice)
  change({ stands: { ...remembered().stands, id: 'open' } })
  return frame
}

/** The payment kept dropped: the person left the frame before the check opened. */
export async function dropPayment(seed: Uint8Array): Promise<void> {
  remember(await dropIdCheck(seed, await atFor(seed)))
}

/** At the door: the framed payment dropped, then a new one kept, and off to Stripe's own page. */
export async function payAway(seed: Uint8Array, choice: IdChoice): Promise<void> {
  const at = await atFor(seed)
  remember(await dropIdCheck(seed, at))
  const { page } = await payForIdCheck(seed, at, choice)
  change({ stands: { ...remembered().stands, id: 'open' } })
  away(page)
}
