// The browser test's harness: the inside's key functions, the standards' entries and message bodies
// by the shapes' check, run in Chromium through shared.ts, the same code the Node side runs, so the
// two can be compared; the host's client as the app has it (host/client.ts), with Privacy Pass and
// its bundled sjcl, so it is seen to run in a browser; the seed the passkey on this page's host
// gives, so the test can start a person's folders from Node, as the first run would; and a proof
// made through the inside's own fallback, in its own worker, with no passkey, so a browser that has
// none, WebKit, shows it too.

import { folderIdOf } from '@foundationforest/hosts'
import { mainKey, newSeed, verifierNumber } from '@foundationforest/keys'
import { factsNumber, newFact, signPerson, verifierKey } from '@foundationforest/verifiers'
import { base64urlnopad as b64u } from '@scure/base'

import * as client from '../../host/client.ts'
import { proveOn } from '../../inside/fallback.ts'
import { ask } from '../../inside/passkey.ts'
import { type SetupUrls, fetchSetup } from '../../inside/setups.ts'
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

/**
 * One verification proof for a throwaway profile, from a throwaway verifier's signature, made as the
 * app makes one: through the inside's fallback (proveOn), in its worker, on `threads` threads, with
 * `limit` ms for the first proof, the inside's own where none is given. Gives back the entry, its
 * folder and label to check it by, the threads it was made on, each time the mark was set or
 * cleared, and the milliseconds from the worker's start.
 */
const proving = {
  async verification(setup: SetupUrls, threads: number, limit?: number) {
    const seed = newSeed()
    const label = 'test/1'
    const verifier = verifierKey(crypto.getRandomValues(new Uint8Array(32)))
    const name = 'verifier.test'
    const factList = [newFact('city', 'Lima')]
    const signature = await signPerson(verifier, { name, number: await verifierNumber(seed, name), facts: factsNumber(factList), factList })
    const bytes = await fetchSetup(setup)
    const sets: boolean[] = []
    let on = false
    const mark = { isSet: () => on, set: (set: boolean) => void ((on = set), sets.push(set)) }
    const began = performance.now()
    const made = await proveOn(bytes, threads, mark, (prover) => prover.prove(seed, signature, label), undefined, limit)
    return { entry: made.value, folder: folderIdOf((await mainKey(seed, label)).publicKey), label, threads: made.threads, sets, ms: performance.now() - began }
  },
}
export type Proving = typeof proving
;(globalThis as unknown as { proving: Proving }).proving = proving
document.title = 'ready'
