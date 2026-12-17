// The browser test's harness: the inside's key functions, the standards' entries and message bodies
// by the shapes' check, run in Chromium through shared.ts, the same code the Node side runs, so the
// two can be compared; the host's client as the app has it (host/client.ts), with Privacy Pass and
// its bundled sjcl, so it is seen to run in a browser; the seed the passkey on this page's host
// gives, so the test can start a person's folders from Node, as the first run would; and a proof
// made through the inside's own fallback, in its own worker, with no passkey, so a browser that has
// none, WebKit, shows it too; and a photo made ready as Post makes it (inside/photos.ts, readyPhoto),
// then given to the listing write's own check (listingChange), as picked and as made ready; and
// Start's look (look), from a press, so Chromium's own look is seen to find one or say none.

import { fileOf, folderIdOf } from '@foundationforest/hosts'
import { mainKey, newSeed, verifierNumber } from '@foundationforest/keys'
import { factsNumber, newFact, signPerson, verifierKey } from '@foundationforest/verifiers'
import { base64urlnopad as b64u } from '@scure/base'

import * as client from '../../host/client.ts'
import { proveOn } from '../../inside/fallback.ts'
import type { FileGiven } from '../../inside/folders.ts'
import { listingChange, newListingId } from '../../inside/listings.ts'
import { ask, look, make } from '../../inside/passkey.ts'
import { readyPhoto } from '../../inside/photos.ts'
import { type SetupUrls, fetchSetup } from '../../inside/setups.ts'
import { PLACE, exifWithPlace, withBlocks } from '../photo-bytes.ts'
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
/** Start's look, from a press: the seed of the passkey it found, in base64url, or what it threw; and a passkey made, as the next screen's press makes it. */
const start = {
  async look() {
    try {
      return { seed: b64u.encode((await look()).secret) }
    } catch (err) {
      return { error: (err as Error).name }
    }
  },
  async make() {
    return { seed: b64u.encode((await make()).secret) }
  },
}
export type Start = typeof start
;(globalThis as unknown as { start: Start }).start = start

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
/** What the listing write says of a listing in goods-selling/seller with `photo`: null where it takes it, else its error, by name and message. Nothing is sent: listingChange checks alone. */
function writeSays(photo: FileGiven): string | null {
  const body = { title: 'A blue coat', photos: [fileOf(photo.bytes, photo.type).sha256], condition: 'good', price: { amount: '20', currency: 'EUR' } }
  try {
    listingChange('goods-selling/seller', newListingId(), { body, files: [photo] })
    return null
  } catch (err) {
    return `${(err as Error).name}: ${(err as Error).message}`
  }
}

/**
 * A photo of `width` by `height`, of noise, as a phone's camera gives one would not compress better,
 * in `type`, with Exif holding where it was taken, and PLACE, when it is a JPEG; then made ready as
 * Post makes it. Gives its bytes before and after, its size and type after, whether Exif or PLACE is
 * still there, and what the listing write says of it as picked and as made ready.
 */
const photos = {
  async smaller(width: number, height: number, type: 'image/jpeg' | 'image/webp') {
    const canvas = new OffscreenCanvas(width, height)
    const draw = canvas.getContext('2d')!
    const pixels = draw.createImageData(width, height)
    for (let i = 0; i < pixels.data.length; i += 65_536) crypto.getRandomValues(pixels.data.subarray(i, i + 65_536))
    for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = 255
    draw.putImageData(pixels, 0, 0)
    let bytes = new Uint8Array(await (await canvas.convertToBlob({ type, quality: 0.92 })).arrayBuffer())
    if (type === 'image/jpeg') bytes = withBlocks(bytes, exifWithPlace())
    const made = await readyPhoto(new Blob([bytes], { type }))
    const after = await createImageBitmap(new Blob([made.bytes as BlobPart]))
    const text = new TextDecoder('latin1').decode(made.bytes)
    return {
      before: bytes.length,
      after: made.bytes.length,
      width: after.width,
      height: after.height,
      type: made.type,
      exif: text.includes('Exif'),
      place: text.includes(PLACE),
      placeBefore: new TextDecoder('latin1').decode(bytes).includes(PLACE),
      writeAsPicked: writeSays({ bytes, type }),
      writeAsReady: writeSays(made),
    }
  },
}
export type Photos = typeof photos
;(globalThis as unknown as { photos: Photos }).photos = photos
document.title = 'ready'
