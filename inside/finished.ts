// What a finished check gives back, kept on the device until its signatures are kept in the Profiles
// folder: the signatures, each with its facts list, and the gift's ticket. A facts list holds the
// face's numbers, and every signature the person's number at the verifier, so the device keeps them
// locked, as one text, with the device lock (device.ts) under the app's own text for it. Any device
// holding the seed opens it; nothing else does. The face check and the ID check use the same two
// functions. A check under way is kept locked the same way, under a text of its own: an ID check's
// payment, its gift's salt and its session. See README.md, What a device keeps.

import type { Ticket, VerifierSignature } from './checks.ts'
import { lockOnDevice, openOnDevice } from './device.ts'

/**
 * The text the key is made with, from the seed. Its bytes never change, whatever its words become:
 * a text locked with the key it gives must open again on any device, after any update.
 */
const TEXT = 'forest-app/finished-check'

/** What a finished check gave back: its signatures, each with its facts list, and its gift's ticket while it is not redeemed. */
export type Finished = { signatures: VerifierSignature[]; gift?: Ticket }

/** What a finished check gave back, as one locked text for the device to keep: its JSON, locked with the seed's key, in base64url. */
export function lockFinished(seed: Uint8Array, finished: Finished): Promise<string> {
  return lockOnDevice(seed, TEXT, { signatures: finished.signatures, ...(finished.gift && { gift: finished.gift }) })
}

/** A locked text opened again with the seed that locked it; NotOpened (device.ts) with any other, or once changed. */
export async function openFinished(seed: Uint8Array, locked: string): Promise<Finished> {
  return (await openOnDevice(seed, TEXT, locked, 'a finished check')) as Finished
}

/** The text the key for a check under way is made with, from the seed. Its bytes never change either. */
const UNDER_WAY_TEXT = 'forest-app/check-under-way'

/** A check under way, as one locked text for the device to keep, as `lockFinished` locks, under a key of its own. */
export function lockUnderWay(seed: Uint8Array, underWay: object): Promise<string> {
  return lockOnDevice(seed, UNDER_WAY_TEXT, underWay)
}

/** A check under way opened again with the seed that locked it, as the caller kept it; NotOpened (device.ts) with any other seed, or once changed. */
export async function openUnderWay<T extends object>(seed: Uint8Array, locked: string): Promise<T> {
  return (await openOnDevice(seed, UNDER_WAY_TEXT, locked, 'a check under way')) as T
}
