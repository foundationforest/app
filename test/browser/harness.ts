// The browser test's harness: the inside's key functions and the standards' entries, run in
// Chromium through shared.ts, the same code the Node side runs, so the two can be compared; and the
// host's client as the app has it (host/client.ts), with Privacy Pass and its bundled sjcl, so it is
// seen to run in a browser.

import { base64urlnopad as b64u } from '@scure/base'

import * as client from '../../host/client.ts'
import { entriesChecked, entriesMade, summary } from './shared.ts'

const shared = { summary, entriesMade, entriesChecked }
export type Shared = typeof shared
;(globalThis as unknown as { shared: Shared }).shared = shared

/** The host's client in Chromium: a gift's salt and reference, a ticket redeemed, and one piece request built from the host's directory, as base64url. */
const credits = {
  newSalt: () => client.newSalt(),
  giftReference: (folder: string, salt: string) => client.giftReference(folder, salt),
  redeemGift: (origin: string, folder: string, salt: string, ticket: string) => client.redeemGift(origin, folder, salt, ticket),
  async pieceRequest(origin: string) {
    const service = await client.serviceAt(origin)
    if (!service) throw new Error(`${origin} sells no pieces`)
    const { request, reference, pending } = await client.buy(service, 1)
    return { request: b64u.encode(request), reference, count: pending.blinds.length }
  },
}
export type Credits = typeof credits
;(globalThis as unknown as { credits: Credits }).credits = credits
document.title = 'ready'
