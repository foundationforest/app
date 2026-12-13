// What a finished check gives back, kept on the device until its signatures are kept in the Profiles
// folder: the signatures, each with its facts list, and the gift's ticket. A facts list holds the
// face's numbers, and every signature the person's number at the verifier, so the device keeps them
// locked, as one text: the standard's lockWith, with a key made from the seed alone by the app's own
// text. Any device holding the seed opens it; nothing else does. The face check and the ID check use
// the same two functions. A check under way is kept locked the same way, under a key of its own: an
// ID check's payment, its gift's salt and its session. See README.md, What a device keeps.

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

/** The text the key for a check under way is made with, from the seed. Its bytes never change either. */
const UNDER_WAY_TEXT = 'forest-app/check-under-way'

/** A locked check under way that does not open with this seed: another passkey's seed locked it, or it changed. */
export class UnderWayNotOpened extends Error {
  constructor() {
    super("What this device keeps of a check under way does not open with this passkey's seed: another passkey's locked it, or it changed.")
    this.name = 'UnderWayNotOpened'
  }
}

/** `value` as JSON, locked with the key `text` makes from the seed, in base64url. */
async function lockJson(seed: Uint8Array, text: string, value: unknown): Promise<string> {
  return base64urlnopad.encode(await lockWith(await hkdf(seed, text, KEY_LENGTH), new TextEncoder().encode(JSON.stringify(value))))
}

/** A text `lockJson` locked, opened with the same seed and text, or null. */
async function openJson(seed: Uint8Array, text: string, locked: string): Promise<unknown> {
  try {
    return JSON.parse(new TextDecoder().decode(await openWith(await hkdf(seed, text, KEY_LENGTH), base64urlnopad.decode(locked))))
  } catch {
    return null
  }
}

/** What a finished check gave back, as one locked text for the device to keep: its JSON, locked with the seed's key, in base64url. */
export function lockFinished(seed: Uint8Array, finished: Finished): Promise<string> {
  return lockJson(seed, TEXT, { signatures: finished.signatures, ...(finished.gift && { gift: finished.gift }) })
}

/** A locked text opened again with the seed that locked it; FinishedNotOpened with any other, or once changed. */
export async function openFinished(seed: Uint8Array, locked: string): Promise<Finished> {
  const finished = await openJson(seed, TEXT, locked)
  if (finished === null) throw new FinishedNotOpened()
  return finished as Finished
}

/** A check under way, as one locked text for the device to keep, as `lockFinished` locks, under a key of its own. */
export function lockUnderWay(seed: Uint8Array, underWay: object): Promise<string> {
  return lockJson(seed, UNDER_WAY_TEXT, underWay)
}

/** A check under way opened again with the seed that locked it, as the caller kept it; UnderWayNotOpened with any other seed, or once changed. */
export async function openUnderWay<T extends object>(seed: Uint8Array, locked: string): Promise<T> {
  const underWay = await openJson(seed, UNDER_WAY_TEXT, locked)
  if (underWay === null) throw new UnderWayNotOpened()
  return underWay as T
}
