// The browser test's harness: the inside's key functions, the standards' entries and message bodies
// by the shapes package, run in Chromium through shared.ts, the same code the Node side runs, so the
// two can be compared; the
// host's client as the app has it (host/client.ts), with Privacy Pass and its bundled sjcl, so it is
// seen to run in a browser; and the seed the passkey on this page's host gives, so the test can
// start a person's folders from Node, as the first run would.

import { base64urlnopad as b64u } from '@scure/base'

import * as client from '../../host/client.ts'
import { ask } from '../../inside/passkey.ts'
import { bodies, entriesChecked, entriesMade, summary } from './shared.ts'

const shared = { summary, entriesMade, entriesChecked, bodies }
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
/** The seed of the passkey this page's host has, in base64url. */
const person = { seed: async () => b64u.encode((await ask()).secret) }
export type Person = typeof person
;(globalThis as unknown as { person: Person }).person = person
document.title = 'ready'
