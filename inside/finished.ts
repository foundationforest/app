// What a finished check gives back, kept on the device until its signatures are kept in the Profiles
// folder: the signatures, each with its facts list, and the gift's ticket. A facts list holds the
// face's numbers, and every signature the person's number at the verifier, so the device keeps them
// locked, as one text: the standard's lockWith, with a key made from the seed alone by the app's own
// text. Any device holding the seed opens it; nothing else does. The face check and the ID check use
// the same two functions. See README.md, What a device keeps.

import { KEY_LENGTH, hkdf, lockWith, openWith } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import type { Ticket, VerifierSignature } from './checks.ts'

/**
 * The text the key is made with, from the seed. Its bytes never change, whatever its words become:
 * a text locked with the key it gives must open again on any device, after any update.
 */
const TEXT = 'forest-app/finished-check'

/** What a finished check gave back: its signatures, each with its facts list, and its gift's ticket while it is not redeemed. */
export type Finished = { signatures: VerifierSignature[]; gift?: Ticket }

/** A locked text that does not open with this seed: another passkey's seed locked it, or it changed. */
export class FinishedNotOpened extends Error {
  constructor() {
    super("What this device keeps of a finished check does not open with this passkey's seed: another passkey's locked it, or it changed.")
    this.name = 'FinishedNotOpened'
  }
}

const keyOf = (seed: Uint8Array) => hkdf(seed, TEXT, KEY_LENGTH)

/** What a finished check gave back, as one locked text for the device to keep: its JSON, locked with the seed's key, in base64url. */
export async function lockFinished(seed: Uint8Array, finished: Finished): Promise<string> {
  const json = JSON.stringify({ signatures: finished.signatures, ...(finished.gift && { gift: finished.gift }) })
  return base64urlnopad.encode(await lockWith(await keyOf(seed), new TextEncoder().encode(json)))
}

/** A locked text opened again with the seed that locked it; FinishedNotOpened with any other, or once changed. */
export async function openFinished(seed: Uint8Array, locked: string): Promise<Finished> {
  let bytes: Uint8Array
  try {
    bytes = await openWith(await keyOf(seed), base64urlnopad.decode(locked))
  } catch {
    throw new FinishedNotOpened()
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as Finished
}
