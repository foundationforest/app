// The checks, as the screens run them, on the inside's own steps in the order it asks: check, gift,
// start the Profiles folder, keep the signatures (README.md, The checks). What must survive a trip to
// a check's page is kept where the test page keeps it (test-page/kept.ts, id-kept.ts), so a check
// begun on either finishes on either. Each finish runs every step left, and a step done before is
// done again harmlessly: a gift redeemed before adds 0, a folder started before is AlreadyStarted,
// and a signature kept before is not written again.

import { mainKey } from '@foundationforest/keys'

import {
  AlreadyStarted,
  NotStarted,
  type Finished,
  type Offer,
  VerifierSaid,
  type VerifierSignature,
  cancelIdCheck,
  finishFaceCheck,
  finishIdCheck,
  keepSignatures,
  keptSignatures,
  lockFinished,
  lockUnderWay,
  openFaceCheck,
  openFinished,
  openIdCheck,
  openUnderWay,
  payIdCheck,
  readVerifier,
  redeemGift,
  startFolder,
  verifierHolds,
} from '../../inside/index.ts'
import { type IdRun, forgetIdCheck, idDrop, idKeep, idKept } from '../../test-page/id-kept.ts'
import { afterRefusal } from '../../test-page/id-refusals.ts'
import { forgetRun, keep, kept } from '../../test-page/kept.ts'
import { HOSTS, VERIFIER } from '../config.ts'
import { Said } from '../said.ts'
import { type Check, change, remembered } from '../session.ts'

let offer: Promise<Offer> | null = null

/** What the verifier offers, read once a page. */
export function theOffer(): Promise<Offer> {
  if (!offer) {
    const reading = readVerifier(VERIFIER)
    offer = reading
    reading.catch(() => void (offer === reading && (offer = null)))
  }
  return offer
}

/** The checks a person's kept signatures hold, by their keys. */
export function checksOf(o: Offer, signatures: readonly VerifierSignature[]): Check[] {
  const has: Check[] = []
  if (signatures.some((s) => s.key === o.face.key)) has.push('face')
  if (signatures.some((s) => s.key === o.id.key || s.key === o.strong.key)) has.push('id')
  return has
}

/** The checks kept in the Profiles folder, read with the seed and remembered. None before the folder is started. */
export async function readChecks(seed: Uint8Array): Promise<Check[]> {
  const o = await theOffer()
  let kept: Check[] = []
  try {
    kept = checksOf(
      o,
      (await keptSignatures(seed, HOSTS)).map((k) => k.signature),
    )
  } catch (err) {
    // No Profiles folder yet: nothing kept. Anything else is said, never taken for no checks.
    if (!(err instanceof NotStarted)) throw err
  }
  change({ checks: kept })
  return kept
}

/** The page a check sends the person back to: this one, on this app. */
const back = (path: string) => `${location.origin}${path}`

/** Codes on which the verifier opens no face check, as it may hold one for this person already. */
const HAS_ONE = ['face_kept', 'face_tries_used']

/** A face check opened and the person sent to its page. Where the verifier holds their face already, that is kept, and the finish runs here. */
export async function openFace(seed: Uint8Array): Promise<'away' | Check[]> {
  const o = await theOffer()
  const k = remembered().passkey!
  try {
    const { check, url } = await openFaceCheck(seed, o, { returnUrl: back('/verify') })
    keep('passkey', k)
    keep('check', check)
    location.assign(url)
    return 'away'
  } catch (err) {
    if (!(err instanceof VerifierSaid && HAS_ONE.includes(err.code!))) throw err
    const holds = await verifierHolds(seed, o)
    if (!holds.face) throw new Said('Your free face check was used, and it did not pass. Verify with your ID instead.')
    keep('passkey', k)
    keep('finished', await lockFinished(seed, { signatures: [holds.face] }))
    return finishFace(seed)
  }
}

/** Whether a face check is under way or finished on this device, waiting for its last steps. */
export const faceWaits = () => kept('check') !== null || kept('finished') !== null

/** The Profiles folder started at the hosts, unless it is already. */
async function startProfiles(seed: Uint8Array) {
  try {
    await startFolder(await mainKey(seed, ''), '', { hosts: HOSTS })
  } catch (err) {
    if (!(err instanceof AlreadyStarted)) throw err
  }
}

/** A finish's signatures kept, its gift redeemed first so the folder's start is paid. */
async function keepFinished(seed: Uint8Array, o: Offer, finished: Finished) {
  if (finished.gift) await redeemGift(seed, finished.gift, HOSTS)
  await startProfiles(seed)
  if (finished.signatures.length) await keepSignatures(seed, o, finished.signatures, HOSTS)
}

/** A face check back from its page: finished, its gift redeemed, the Profiles folder started, its signature kept. */
export async function finishFace(seed: Uint8Array): Promise<Check[]> {
  const o = await theOffer()
  if (!kept('finished')) {
    const check = kept('check')
    if (!check) throw new Said('No face check is waiting on this device.')
    let done
    try {
      done = await finishFaceCheck(seed, o, check)
    } catch (err) {
      if (err instanceof VerifierSaid && err.code === 'expired') forgetRun()
      throw err
    }
    const gift = done.gift && 'ticket' in done.gift ? done.gift : undefined
    keep('finished', await lockFinished(seed, { signatures: [done.signature], ...(gift && { gift }) }))
  }
  const finished = await openFinished(seed, kept('finished')!)
  await keepFinished(seed, o, finished)
  forgetRun()
  return readChecks(seed)
}

/** Forget a face check under way on this device. */
export const forgetFace = forgetRun

// The ID check.

/** The choice a check opens on: photo, any country; strong, where the verifier lists the country. */
export type IdChoice = { way: 'photo' | 'strong'; country: string }

/** Where an ID check stands on this device: none, paid and to open, open and to finish, finished, or its payment spent. */
export function idStands(): 'none' | 'open' | 'finish' | 'keep' | 'spent' {
  const next = idKept('next')
  if (next === null) return 'none'
  if (next === 'open' || next === 'finish' || next === 'spent') return next
  return 'keep'
}

/** The tries the payment kept on this device has left, from what it last said; null without one. */
export async function idTriesLeft(seed: Uint8Array): Promise<number | null> {
  const locked = idKept('run')
  return locked ? (await openUnderWay<IdRun>(seed, locked)).left : null
}

/** Pay for an ID check: kept on this device before Stripe's page opens, then off to it. */
export async function payId(seed: Uint8Array, choice: IdChoice): Promise<void> {
  if (idKept('next')) throw new Said('An ID check is already under way on this device.')
  const o = await theOffer()
  const { check, url } = await payIdCheck(seed, o, { returnUrl: back('/verify/id') })
  idKeep('passkey', remembered().passkey!)
  idKeep('run', await lockUnderWay(seed, { check, ...choice, left: o.id.tries, strong: {} } satisfies IdRun))
  idKeep('next', 'open')
  location.assign(url)
}

/** Open the paid check on `choice` and go to its page. */
export async function openId(seed: Uint8Array, choice?: IdChoice): Promise<void> {
  const locked = idKept('run')
  if (!locked) throw new Said('No paid ID check is kept on this device.')
  const r = await openUnderWay<IdRun>(seed, locked)
  const how = choice ?? { way: r.way, country: r.country }
  const o = await theOffer()
  try {
    const { check, url, triesLeft } = await openIdCheck(o, r.check, { ...how, returnUrl: back('/verify/id') })
    const strong = how.way === 'strong' ? { ...r.strong, [how.country]: (r.strong[how.country] ?? 0) + 1 } : r.strong
    idKeep('run', await lockUnderWay(seed, { ...r, ...how, check, url, left: triesLeft, strong } satisfies IdRun))
    idKeep('next', 'finish')
    location.assign(url)
  } catch (err) {
    if (afterRefusal('open', err).over) {
      idKeep('run', await lockUnderWay(seed, { ...r, left: 0 }))
      idKeep('next', 'spent')
    }
    throw err
  }
}

/** Back to the open check's page, using no try. */
export async function backToId(seed: Uint8Array): Promise<void> {
  const locked = idKept('run')
  const r = locked ? await openUnderWay<IdRun>(seed, locked) : null
  if (!r?.url) throw new Said('No check is open on this device.')
  location.assign(r.url)
}

/** What finishing an ID check came to: its checks, or a retry back at the country step, or the payment spent. */
export type IdFinished = { done: Check[] } | { again: string } | { spent: string }

/** The open ID check finished: its signatures kept, its gift redeemed. A refusal another try can pass goes back to the country step. */
export async function finishId(seed: Uint8Array): Promise<IdFinished> {
  const o = await theOffer()
  if (idKept('next') === 'finish') {
    const r = await openUnderWay<IdRun>(seed, idKept('run')!)
    let done
    try {
      done = await finishIdCheck(seed, o, r.check)
    } catch (err) {
      if (err instanceof VerifierSaid && err.code === 'session_used') {
        const holds = await verifierHolds(seed, o)
        const held = [...holds.id, ...holds.strong]
        if (!held.length) throw err
        idKeep('finished', await lockFinished(seed, { signatures: held }))
        idKeep('next', 'keep')
        idDrop('run')
        return finishId(seed)
      }
      if (err instanceof VerifierSaid && err.code === 'not_approved') throw err
      const after = afterRefusal('finish', err, { payment: r.left, way: r.left })
      if (after.gone) {
        const { sessionId: _, ...check } = r.check
        const { url: __, ...rest } = r
        idKeep('run', await lockUnderWay(seed, { ...rest, check, ...(after.over && { left: 0 }) }))
        idKeep('next', after.over ? 'spent' : 'open')
      }
      const why = err instanceof VerifierSaid && err.code === 'wrong_country' ? 'The document was not of the country you picked.' : 'The check did not pass.'
      if (after.over) return { spent: `${why} This payment has no tries left.` }
      if (after.gone) return { again: `${why} Pick your document's country and try again. ${r.left === 1 ? 'One try is left.' : `${r.left} tries are left.`}` }
      throw err
    }
    const signatures = [done.face, done.id, done.strong].filter((s): s is VerifierSignature => s !== null)
    const gift = done.gift && 'ticket' in done.gift ? done.gift : undefined
    idKeep('finished', await lockFinished(seed, { signatures, ...(gift && { gift }) }))
    idKeep('next', 'keep')
    idDrop('run')
  }
  const locked = idKept('finished')
  if (!locked) throw new Said('No finished ID check is kept on this device.')
  await keepFinished(seed, o, await openFinished(seed, locked))
  forgetIdCheck()
  return { done: await readChecks(seed) }
}

/** Cancel the payment kept, where its price was not taken, and forget the ID check on this device. */
export async function cancelId(seed: Uint8Array): Promise<void> {
  const locked = idKept('run')
  if (locked) {
    const r = await openUnderWay<IdRun>(seed, locked)
    try {
      await cancelIdCheck(await theOffer(), r.check)
    } catch (err) {
      if (!(err instanceof VerifierSaid && ['not_paid', 'payment_used'].includes(err.code!))) throw err
    }
  }
  forgetIdCheck()
}

/** A price as Stripe gives it, in its smallest unit. */
export function priceText({ amount, currency }: { amount: number; currency: string }): string {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() })
  return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2))
}
