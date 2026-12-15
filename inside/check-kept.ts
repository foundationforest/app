// What the device keeps of the checks between their steps, since the person leaves for a check's
// page or Stripe's and comes back to a fresh page: one text, locked with the seed alone (device.ts)
// under the app's own text for it, so any device holding the seed opens it and nothing else does. It
// holds a face check under way and the last face refusal; an ID check's payment, kept from before
// Stripe's page opens, with the choice it opens on, the tries it has left and its last refusal, and
// the check open on it and its page; and what each finish gave back, its signatures with their facts
// lists and its gift's ticket, from the moment it arrives till each is kept and redeemed; and what the
// last check's gift came to. Where the text is kept is the app's: a keeper it passes in. See
// README.md, What a device keeps.

import type { FaceCheck, IdCheck, Ticket, VerifierSignature } from './checks.ts'
import { lockOnDevice, openOnDevice } from './device.ts'

/**
 * Where the app keeps the checks' one locked text, and its turns: `turn` runs `work` alone, no
 * other turn of this keeper beside it, in this page and, where the device can, in its other tabs,
 * so two calls never finish one check twice. `get` and `set` read and write the text as it is,
 * null for none.
 */
export type CheckKeeper = {
  get(): string | null
  set(text: string | null): void
  turn<T>(work: () => Promise<T>): Promise<T>
}

/** What an ID check is opened on: its way and the document's country (ISO 3166-1 alpha-3). */
export type IdChoice = { way: 'photo' | 'strong'; country: string }

/**
 * An ID check's payment on this device: the payment, its gift's salt and, while a check is open on
 * it, its session and page; what it opens on; the tries it has left, as the verifier last said, or
 * before the first as many as it sells; and the code of its last refusal, till a check opens again.
 */
export type IdRun = { check: IdCheck; page?: string; choice: IdChoice; left: number; refused?: string }

/**
 * What the last check's gift came to, as it happened: credits added, in millionths, or null where the
 * host had taken the ticket before and its answer was lost; its ticket still to redeem; or none, and
 * why: `none_offered` where the verifier gives no gifts, `held` where the check's signature came from
 * what the verifier held, so no gift came with it here, the verifier's own code (`no_gift`,
 * `bad_gift`, `given`, `bad_answer`), or the host's code for a ticket it refused.
 */
export type GiftCame =
  | { check: 'face' | 'id'; came: 'added'; millionths: number | null }
  | { check: 'face' | 'id'; came: 'waiting'; ticket: string }
  | { check: 'face' | 'id'; came: 'none'; why: string }

/** All the checks keep on this device. Nothing kept is `{}`. */
export type CheckKept = {
  /** A face check under way and its page, or the code of the last face check's refusal. */
  face?: { check: FaceCheck; page: string } | { refused: string }
  id?: IdRun
  /** What finishes gave back and the Profiles folder does not keep yet: signatures, with their lists. */
  signatures?: VerifierSignature[]
  /** Gifts' tickets not yet redeemed. */
  gifts?: Ticket[]
  /** What the last check's gift came to, till another check opens. */
  gift?: GiftCame
}

/** The text the key is made with, from the seed. Its bytes never change, whatever its words become: a text locked with the key it gives must open again on any device, after any update. */
const TEXT = 'forest-app/checks'

/** What the keeper holds, opened with the seed; NotOpened (device.ts) when another seed locked it, or it changed. */
export async function readKept(seed: Uint8Array, keeper: CheckKeeper): Promise<CheckKept> {
  const text = keeper.get()
  return text === null ? {} : ((await openOnDevice(seed, TEXT, text, 'the checks')) as CheckKept)
}

/** `kept` locked into the keeper, or nothing kept once nothing is left. */
export async function writeKept(seed: Uint8Array, keeper: CheckKeeper, kept: CheckKept): Promise<void> {
  const left: CheckKept = {
    ...(kept.face && { face: kept.face }),
    ...(kept.id && { id: kept.id }),
    ...(kept.signatures?.length && { signatures: kept.signatures }),
    ...(kept.gifts?.length && { gifts: kept.gifts }),
    ...(kept.gift && { gift: kept.gift }),
  }
  keeper.set(Object.keys(left).length ? await lockOnDevice(seed, TEXT, left) : null)
}
