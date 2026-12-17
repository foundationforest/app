// The waitlist for free face checks, for the screens: the inside's joinWaitlist at the notify service
// the app is set to (config.ts), and the one fact the device keeps of it, that it asked, never the
// email (inside/waitlist.ts).

import { NotifySaid, askedToJoin, joinWaitlist, keepAskedToJoin } from '../../inside/index.ts'
import { NOTIFY } from '../config.ts'
import { Said } from '../said.ts'

/** Where the waitlist stands for this device: `open` to ask, `asked` once it did, `none` where there is no waitlist to ask. */
export type Waitlist = 'open' | 'asked' | 'none'

/** As the device remembers it: asked, or open where a notify service is set. */
export const waitlistNow = (): Waitlist => (askedToJoin() ? 'asked' : NOTIFY ? 'open' : 'none')

/** `email` asked onto the waitlist, and that it asked kept on the device: `asked`; `none` where the service has no waitlist (its 404). */
export async function joinTheWaitlist(email: string): Promise<Waitlist> {
  if (!NOTIFY) return 'none'
  let joined: boolean
  try {
    joined = await joinWaitlist(NOTIFY, email.trim())
  } catch (err) {
    // The service's one refusal, `bad_request`: what it takes for no email.
    if (err instanceof NotifySaid && err.status === 400) throw new Said("That doesn't look like an email.")
    throw err
  }
  if (!joined) return 'none'
  try {
    keepAskedToJoin()
  } catch {
    // A browser that keeps nothing: the card says so for this page's life alone.
  }
  return 'asked'
}
