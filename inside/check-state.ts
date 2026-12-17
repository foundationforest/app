// Where a person stands with each check, for the screens: from what the device keeps locked
// (check-kept.ts), the signatures kept in their Profiles folder, and what the verifier holds for
// their number, read together. So it is right on a device that keeps nothing: what is kept comes
// from the folder, what the verifier signed and no folder keeps yet is under way, and a free face
// try used with no face signature is refused. See README.md, The checks.

import { type Refusal, refusalOf } from './check-codes.ts'
import type { CheckKeeper, CheckKept, GiftCame } from './check-kept.ts'
import { type Deletion, type Offer, type VerifierHolds, type VerifierSignature, keptSignatures, verifierHolds } from './checks.ts'
import type { Reach } from './send.ts'

/**
 * The face check: not used; under way, opened (with its page) or signed and not yet kept; kept in the
 * Profiles folder; or refused, with the verifier's code. With the free tries the verifier has left
 * for the person.
 */
export type FaceState =
  | { at: 'none'; triesLeft: number }
  | { at: 'under_way'; triesLeft: number; page?: string }
  | { at: 'kept'; triesLeft: number }
  | { at: 'refused'; triesLeft: number; refusal: Refusal }

/**
 * An ID check's payment on this device: the tries it has left, and whether cancelling it still
 * releases its hold, so nothing is charged. Once a check on it gave a new signature its price is
 * taken: none is left to release.
 */
export type IdRunState = { triesLeft: number; cancellable: boolean }

/**
 * The ID check: nothing; paid, its payment kept and no check opened on it; under way, a check open
 * (with its page) or signed and not yet kept; kept in the Profiles folder; or refused, with the
 * verifier's code. A payment on this device shows before a signature kept, so it can be cancelled.
 */
export type IdState =
  | { at: 'none' }
  | ({ at: 'paid' } & IdRunState)
  | ({ at: 'under_way'; page?: string } & IdRunState)
  | { at: 'kept' }
  | ({ at: 'refused'; refusal: Refusal } & IdRunState)

/** What the last check's gift came to, as check-kept.ts's GiftCame says, its ticket left out: the credits added come from this, never from the offer. */
export type GiftState = { check: 'face' | 'id'; came: 'added'; millionths: number | null } | { check: 'face' | 'id'; came: 'waiting' } | { check: 'face' | 'id'; came: 'none'; why: string }

/** Where the person stands with each check; after one, what its gift came to; and their face's deletion, where the verifier says one ran or is asked. */
export type ChecksState = { face: FaceState; id: IdState; gift?: GiftState; deletion?: Deletion }

/** The gift as a screen reads it: a ticket stays on the device. */
const giftShown = (g: GiftCame): GiftState => (g.came === 'waiting' ? { check: g.check, came: 'waiting' } : g)

/** What the checks need: the verifier's offer, the person's hosts, where the device keeps their steps, the one page every check and payment sends the person back to, and how to reach them. */
export type ChecksAt = { offer: Offer; hosts: readonly string[]; keeper: CheckKeeper; returnUrl: string; reach?: Reach }

/**
 * What the verifier holds, as the app takes it: once the person's face is deleted, done or asked, the
 * face signature the verifier still holds is none, so nothing keeps it again. The app takes a face
 * deleted as no face check (README.md, Deleting a face).
 */
export const heldNow = (holds: VerifierHolds): VerifierHolds => (holds.deletion ? { ...holds, face: null } : holds)

/** What the verifier holds for the person, as the app takes it (heldNow). */
export const holdsNow = async (seed: Uint8Array, at: Pick<ChecksAt, 'offer' | 'reach'>): Promise<VerifierHolds> => heldNow(await verifierHolds(seed, at.offer, at.reach))

/** What the folder and the verifier hold, read together. */
export async function readHeld(seed: Uint8Array, at: ChecksAt): Promise<{ folder: VerifierSignature[]; holds: VerifierHolds }> {
  const [kept, holds] = await Promise.all([keptSignatures(seed, at.hosts, at.reach), holdsNow(seed, at)])
  return { folder: kept.map((k) => k.signature), holds }
}

/** The signatures the verifier holds that the folder does not keep, by their 64 bytes. */
export function notKept(folder: readonly VerifierSignature[], holds: VerifierHolds): VerifierSignature[] {
  const kept = new Set(folder.map((s) => s.signature))
  return [holds.face, ...holds.id, ...holds.strong].filter((s): s is VerifierSignature => s !== null && !kept.has(s.signature))
}

/** The state, from what the device keeps, what the folder keeps and what the verifier holds. */
export function stateOf(offer: Offer, kept: CheckKept, folder: readonly VerifierSignature[], holds: VerifierHolds): ChecksState {
  const waiting = [...(kept.signatures ?? []), ...notKept(folder, holds)]
  const isFace = (s: VerifierSignature) => s.key === offer.face.key
  const isId = (s: VerifierSignature) => s.key === offer.id.key || s.key === offer.strong.key
  const triesLeft = holds.faceTriesLeft

  let face: FaceState
  if (folder.some(isFace)) face = { at: 'kept', triesLeft }
  else if (kept.face && 'check' in kept.face) face = { at: 'under_way', triesLeft, page: kept.face.page }
  else if (waiting.some(isFace)) face = { at: 'under_way', triesLeft }
  else if (kept.face) face = { at: 'refused', triesLeft, refusal: refusalOf(kept.face.refused) }
  else if (triesLeft === 0) face = { at: 'refused', triesLeft, refusal: refusalOf('face_tries_used') }
  else face = { at: 'none', triesLeft }

  let id: IdState
  const run = kept.id
  if (run?.refused) id = { at: 'refused', refusal: refusalOf(run.refused), triesLeft: run.left, cancellable: run.left > 0 }
  else if (run?.check.sessionId) id = { at: 'under_way', ...(run.page && { page: run.page }), triesLeft: run.left, cancellable: true }
  else if (run) id = { at: 'paid', triesLeft: run.left, cancellable: true }
  else if (waiting.some(isId)) id = { at: 'under_way', triesLeft: 0, cancellable: false }
  else if (folder.some(isId)) id = { at: 'kept' }
  else id = { at: 'none' }

  return { face, id, ...(kept.gift && { gift: giftShown(kept.gift) }), ...(holds.deletion && { deletion: holds.deletion }) }
}
