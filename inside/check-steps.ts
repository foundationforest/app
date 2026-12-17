// The checks as the screens run them: one continue, the steps that send the person away (a face
// check's page, Stripe's, an ID check's), and dropping a check. Each runs in the keeper's turn
// (check-kept.ts) and keeps what it learns there the moment it learns it, so the person can leave and
// come back at any point, and calling any of them twice does no harm. The order is the inside's:
// check, gift, start the Profiles folder, keep the signatures (README.md, The checks). A refusal the
// verifier gives at a step becomes the check's state, its code passed through; one the inside
// cannot fold into a state (a page that would not open, no answer) is thrown, as VerifierSaid or as
// it came.

import { HostSaid } from '../host/client.ts'
import { mainKey } from '@foundationforest/keys'

import { type CheckKept, type GiftCame, type IdChoice, readKept, writeKept } from './check-kept.ts'
import { type ChecksAt, type ChecksState, holdsNow, notKept, readHeld, stateOf } from './check-state.ts'
import {
  type Gift,
  type IdCheck,
  type VerifierSignature,
  VerifierSaid,
  cancelIdCheck,
  finishFaceCheck,
  finishIdCheck,
  governmentStep,
  keepSignatures,
  openFaceCheck,
  openIdCheck,
  payIdCheck,
  payIdCheckInFrame,
  redeemGift,
} from './checks.ts'
import { AlreadyStarted, startFolder } from './folders.ts'

/** Refusals after which an ID check's payment opens no other check: the verifier cancelled its hold, or it holds none. */
const PAYMENT_OVER = ['known_person', 'known_document', 'known_face', 'under_18', 'payment_used', 'not_paid', 'check_ended']

/** A refusal the verifier answered with its code, which a check's state can carry: not a server failing, nor an answer that was not the verifier's. */
const refusedBy = (err: unknown): err is VerifierSaid & { code: string } => err instanceof VerifierSaid && err.code !== undefined && err.status < 500

/** The ticket of a gift that came, else none. */
const ticketOf = (gift: Gift | undefined) => (gift && 'ticket' in gift ? [gift] : [])

/** What a finish's gift came to, before any redeeming: none where the verifier gives no gifts, `held` where the signature came from what it held. */
function cameOf(check: 'face' | 'id', gift: Gift | undefined | 'held'): GiftCame {
  if (gift === 'held') return { check, came: 'none', why: 'held' }
  if (!gift) return { check, came: 'none', why: 'none_offered' }
  return 'ticket' in gift ? { check, came: 'waiting', ticket: gift.ticket } : { check, came: 'none', why: gift.error }
}

/** `kept` with what a finish of `check` gave back added, each signature once, and what its gift came to so far. */
function withFinished(kept: CheckKept, check: 'face' | 'id', signatures: VerifierSignature[], gift: Gift | undefined | 'held'): CheckKept {
  const had = kept.signatures ?? []
  const added = signatures.filter((s) => !had.some((h) => h.signature === s.signature))
  const tickets = gift === 'held' ? [] : ticketOf(gift)
  return { ...kept, signatures: [...had, ...added], gifts: [...(kept.gifts ?? []), ...tickets], gift: cameOf(check, gift) }
}

/** The gift's outcome once its ticket was redeemed or refused, where it is the last check's. */
const redeemed = (kept: CheckKept, ticket: string, came: GiftCame): GiftCame | undefined => (kept.gift?.came === 'waiting' && kept.gift.ticket === ticket ? came : kept.gift)

/** The Profiles folder started at the person's hosts, unless it is already. */
async function startProfiles(seed: Uint8Array, at: ChecksAt): Promise<void> {
  try {
    await startFolder(await mainKey(seed, ''), '', { hosts: at.hosts }, at.reach)
  } catch (err) {
    if (!(err instanceof AlreadyStarted)) throw err
  }
}

/**
 * Whatever is under way carried on to its end, in the turn the caller holds: a face check or an ID
 * check open finished, its answer kept at once; each gift redeemed; the Profiles folder started;
 * the signatures kept there, those the verifier holds and no folder keeps among them. Then the
 * state. A check the person is not done with (`not_approved`) stays under way.
 */
async function carryOn(seed: Uint8Array, at: ChecksAt): Promise<ChecksState> {
  let kept = await readKept(seed, at.keeper)
  const save = async (next: CheckKept) => {
    kept = next
    await writeKept(seed, at.keeper, kept)
  }

  if (kept.face && 'check' in kept.face) {
    try {
      const done = await finishFaceCheck(seed, at.offer, kept.face.check, at.reach)
      await save(withFinished({ ...kept, face: undefined }, 'face', [done.signature], done.gift))
    } catch (err) {
      if (!refusedBy(err)) throw err
      if (err.code !== 'not_approved') {
        const held = err.code === 'session_used' ? (await holdsNow(seed, at)).face : null
        await save(held ? withFinished({ ...kept, face: undefined }, 'face', [held], 'held') : { ...kept, face: { refused: err.code } })
      }
    }
  }

  const run = kept.id
  if (run?.check.sessionId) {
    try {
      const done = await finishIdCheck(seed, at.offer, run.check, at.reach)
      const signatures = [done.face, done.id, done.strong].filter((s): s is VerifierSignature => s !== null)
      await save(withFinished({ ...kept, id: undefined }, 'id', signatures, done.gift))
    } catch (err) {
      if (!refusedBy(err)) throw err
      if (err.code !== 'not_approved') {
        const holds = err.code === 'session_used' ? await holdsNow(seed, at) : null
        const held = holds ? [...holds.id, ...holds.strong] : []
        if (held.length) await save(withFinished({ ...kept, id: undefined }, 'id', held, 'held'))
        else {
          // The check open is gone: the next try opens another, if the payment has one left.
          const { sessionId: _, ...check } = run.check
          const left = PAYMENT_OVER.includes(err.code) ? 0 : run.left
          await save({ ...kept, id: { check, choice: run.choice, left, refused: err.code } })
        }
      }
    }
  }

  for (const gift of kept.gifts ?? []) {
    let came: GiftCame
    const check = kept.gift?.check ?? 'face'
    try {
      // 0: the host took this ticket before and its answer was lost, so the credits came, by an amount not known here.
      const added = await redeemGift(seed, gift, at.hosts, at.reach)
      came = { check, came: 'added', millionths: added || null }
    } catch (err) {
      // A host that refused the ticket will never take it: it goes, and the signatures are kept still.
      // Kept for next time when the host did not answer, or took it and said nothing it could use.
      if (!(err instanceof HostSaid && err.status >= 400 && err.status < 500)) throw err
      came = { check, came: 'none', why: err.code ?? 'refused' }
    }
    await save({ ...kept, gifts: kept.gifts!.filter((g) => g.ticket !== gift.ticket), gift: redeemed(kept, gift.ticket, came) })
  }

  let { folder, holds } = await readHeld(seed, at)
  const keeping = [...(kept.signatures ?? []), ...notKept(folder, holds)]
  if (keeping.length) {
    await startProfiles(seed, at)
    await keepSignatures(seed, at.offer, keeping, at.hosts, at.reach)
    await save({ ...kept, signatures: undefined })
    ;({ folder, holds } = await readHeld(seed, at))
  }
  return stateOf(at.offer, kept, folder, holds)
}

/** The state in the keeper's turn, read and changed nothing. */
async function stateNow(seed: Uint8Array, at: ChecksAt): Promise<ChecksState> {
  const kept = await readKept(seed, at.keeper)
  const { folder, holds } = await readHeld(seed, at)
  return stateOf(at.offer, kept, folder, holds)
}

/** Where the person stands with each check: from what the device keeps, the Profiles folder and the verifier. */
export function checksState(seed: Uint8Array, at: ChecksAt): Promise<ChecksState> {
  return at.keeper.turn(() => stateNow(seed, at))
}

/**
 * Whatever check is under way carried on to its end, and the state after: call it after the passkey
 * answers, on any return or reload. Its answer is kept, its gift redeemed, the Profiles folder
 * started and the signatures kept, each once: a second call finds nothing left to do.
 */
export function continueChecks(seed: Uint8Array, at: ChecksAt): Promise<ChecksState> {
  return at.keeper.turn(() => carryOn(seed, at))
}

/**
 * Where a step sends the person, and whether that page can be framed in the app's page
 * (check-frames.ts) or is opened on its own, by the return address; or, where it sends them
 * nowhere, the state.
 */
export type Step = { page: string; frame: boolean } | { state: ChecksState }

/** Whether a check's page can be framed: all but the strong way's in a country of identity apps, which leaves for the person's app. */
const framed = (at: ChecksAt, choice: IdChoice) => !(choice.way === 'strong' && 'apps' in (governmentStep(at.offer, choice.country) ?? {}))

/**
 * A face check opened, kept, and the page to send the person to; the page of one under way, opening
 * none. Where the verifier holds their face signature already (`face_kept`, `face_tries_used`), it
 * is kept instead, and the state answers; where it holds none after the free try, the state says so.
 */
export function beginFaceCheck(seed: Uint8Array, at: ChecksAt): Promise<Step> {
  return at.keeper.turn(async () => {
    const kept = await readKept(seed, at.keeper)
    if (kept.face && 'check' in kept.face) return { page: kept.face.page, frame: true }
    try {
      const { check, url } = await openFaceCheck(seed, at.offer, { returnUrl: at.returnUrl }, at.reach)
      await writeKept(seed, at.keeper, { ...kept, face: { check, page: url }, gift: undefined })
      return { page: url, frame: true }
    } catch (err) {
      if (!(err instanceof VerifierSaid && (err.code === 'face_kept' || err.code === 'face_tries_used'))) throw err
      const held = (await holdsNow(seed, at)).face
      // With no face signature, the refusal kept already says why better than the try used up.
      await writeKept(seed, at.keeper, held ? withFinished({ ...kept, face: undefined }, 'face', [held], 'held') : { ...kept, face: kept.face ?? { refused: err.code } })
      return { state: await carryOn(seed, at) }
    }
  })
}

/** A payment made by `pay` and kept on this device, on `choice`, before the person goes to pay. */
function paying<T>(seed: Uint8Array, at: ChecksAt, choice: IdChoice, pay: () => Promise<{ check: IdCheck } & T>): Promise<T> {
  return at.keeper.turn(async () => {
    const kept = await readKept(seed, at.keeper)
    if (kept.id) throw new Error('An ID check is paid for on this device already: open it, or drop it first.')
    const { check, ...rest } = await pay()
    await writeKept(seed, at.keeper, { ...kept, id: { check, choice, left: at.offer.id.tries } })
    return rest as T
  })
}

/** An ID check paid for: its payment kept on this device before Stripe's page, the page answered. The check opens on `choice` once the person is back. */
export function payForIdCheck(seed: Uint8Array, at: ChecksAt, choice: IdChoice): Promise<{ page: string }> {
  return paying(seed, at, choice, async () => {
    const { check, url } = await payIdCheck(seed, at.offer, { returnUrl: at.returnUrl }, at.reach)
    return { check, page: url }
  })
}

/**
 * An ID check paid for in a frame of the app's page: its payment kept on this device first, the
 * address of the verifier's payment page to frame answered. Once `watchPayment` says it is done,
 * `beginIdCheck` opens the check on `choice`. At the door, `dropIdCheck`, which releases a hold if
 * the person paid after all, then `payForIdCheck`: Stripe's own page.
 */
export function payInFrame(seed: Uint8Array, at: ChecksAt, choice: IdChoice): Promise<{ frame: string }> {
  return paying(seed, at, choice, () => payIdCheckInFrame(seed, at.offer, at.reach))
}

/**
 * A check opened on the payment kept, on `choice` or the one it was paid or last opened on, and the
 * page to send the person to; the page of the check open, using no try. A refusal (the payment not
 * held, no try left, no strong way for the country) is the state, with the tries left.
 */
export function beginIdCheck(seed: Uint8Array, at: ChecksAt, choice?: IdChoice): Promise<Step> {
  return at.keeper.turn(async () => {
    const kept = await readKept(seed, at.keeper)
    const run = kept.id
    if (!run) throw new Error('No ID check is paid for on this device.')
    if (run.check.sessionId && run.page) return { page: run.page, frame: framed(at, run.choice) }
    const on = choice ?? run.choice
    try {
      const { check, url, triesLeft } = await openIdCheck(at.offer, run.check, { ...on, returnUrl: at.returnUrl }, at.reach)
      await writeKept(seed, at.keeper, { ...kept, id: { check, page: url, choice: on, left: triesLeft }, gift: undefined })
      return { page: url, frame: framed(at, on) }
    } catch (err) {
      if (!refusedBy(err)) throw err
      const left = err.code === 'not_paid' || err.code === 'payment_used' ? 0 : run.left
      await writeKept(seed, at.keeper, { ...kept, id: { check: run.check, choice: on, left, refused: err.code } })
      return { state: await stateNow(seed, at) }
    }
  })
}

/** The ID check's payment cancelled, its hold released where its price was not taken, and dropped from this device. */
export function dropIdCheck(seed: Uint8Array, at: ChecksAt): Promise<ChecksState> {
  return at.keeper.turn(async () => {
    const kept = await readKept(seed, at.keeper)
    if (kept.id) {
      try {
        await cancelIdCheck(at.offer, kept.id.check, at.reach)
      } catch (err) {
        // Nothing held, or its price taken: nothing to release.
        if (!(err instanceof VerifierSaid && (err.code === 'not_paid' || err.code === 'payment_used'))) throw err
      }
      await writeKept(seed, at.keeper, { ...kept, id: undefined })
    }
    return stateNow(seed, at)
  })
}

/** The face check under way, or its last refusal, dropped from this device. A check the person never finished uses no free try. */
export function dropFaceCheck(seed: Uint8Array, at: ChecksAt): Promise<ChecksState> {
  return at.keeper.turn(async () => {
    await writeKept(seed, at.keeper, { ...(await readKept(seed, at.keeper)), face: undefined })
    return stateNow(seed, at)
  })
}

/** The face check forgotten on this device, once the face is deleted: one under way, its refusal, and what its gift came to. The ID check's payment stays. */
export function forgetFaceHere(seed: Uint8Array, keeper: ChecksAt['keeper']): Promise<void> {
  return keeper.turn(async () => {
    const kept = await readKept(seed, keeper)
    await writeKept(seed, keeper, { ...kept, face: undefined, ...(kept.gift?.check === 'face' && { gift: undefined }) })
  })
}
