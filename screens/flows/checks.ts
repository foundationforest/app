// The checks, as the screens call them: a thin caller of the inside's one state and one continue
// (inside/check-steps.ts). Every check and payment sends the person back to the site's root. What
// the checks keep between steps is the inside's one locked text, kept in localStorage under a name
// made from the seed, so a main passkey and its backup share it, each step in its turn across tabs.
// After each call the session remembers where each check stands, in the clear and none of it
// secret, so the old screens draw before the passkey is asked again; back at the root, a check under
// way takes them to its screen once.

import { hkdf } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import {
  type CheckKeeper,
  type ChecksAt,
  type ChecksState,
  type IdChoice,
  type Offer,
  beginFaceCheck,
  beginIdCheck,
  checksState,
  continueChecks,
  dropFaceCheck,
  dropIdCheck,
  payForIdCheck,
  readVerifier,
  takingTurns,
} from '../../inside/index.ts'
import { HOSTS, VERIFIER } from '../config.ts'
import { Said, refusalWords } from '../said.ts'
import { type Check, type IdStep, change, remembered } from '../session.ts'

export type { IdChoice }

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

/** The text the kept text's name is made with, from the seed: the app's own. Its bytes never change, so the name stays the same after any update. */
const NAME_TEXT = 'forest-app/checks-name'

/** Turns in this page, where the browser has no navigator.locks. */
const turns = takingTurns()

/** Where the checks' locked text is kept for `seed`: localStorage, under a name made from the seed, each step in its turn. */
async function keeperFor(seed: Uint8Array): Promise<CheckKeeper> {
  const at = `forest/checks/${base64urlnopad.encode(await hkdf(seed, NAME_TEXT, 16))}`
  const locks = globalThis.navigator?.locks
  return {
    get: () => localStorage.getItem(at),
    set: (text) => (text === null ? localStorage.removeItem(at) : localStorage.setItem(at, text)),
    // A lock's request answers what its work answered: the work's own promise, settled.
    turn: <T>(work: () => Promise<T>) => (locks ? (locks.request(at, work) as Promise<T>) : turns(work)),
  }
}

/** What the inside's checks need, for `seed`: every page sends the person back to the site's root. */
async function atFor(seed: Uint8Array): Promise<ChecksAt> {
  return { offer: await theOffer(), hosts: HOSTS, keeper: await keeperFor(seed), returnUrl: `${location.origin}/` }
}

/** The ID check's step, as its screen draws it. */
function idStep(s: ChecksState['id']): IdStep {
  switch (s.at) {
    case 'paid':
      return 'open'
    case 'under_way':
      return s.page ? 'finish' : 'keep'
    case 'refused':
      return s.triesLeft > 0 ? 'open' : 'spent'
    default:
      return 'none'
  }
}

/** The state remembered for the screens: the checks kept, and where each stands. */
function remember(s: ChecksState): Check[] {
  const checks: Check[] = []
  if (s.face.at === 'kept') checks.push('face')
  if (s.id.at === 'kept') checks.push('id')
  change({ checks, stands: { face: s.face.at === 'under_way', id: idStep(s.id) } })
  return checks
}

/** Whatever check is under way carried on, then the checks kept; where that fails, the state alone, so a passkey that answered still gets in. */
export async function goOn(seed: Uint8Array): Promise<Check[]> {
  const at = await atFor(seed)
  try {
    return remember(await continueChecks(seed, at))
  } catch (err) {
    console.error(err)
    return remember(await checksState(seed, at))
  }
}

/** Where a page load at the root goes first: the screen of a check under way on this device, as last read; else nowhere. */
export function resumeAt(): string | null {
  const { passkey, stands } = remembered()
  if (!passkey) return null
  if (stands.id !== 'none') return '/verify/id'
  return stands.face ? '/verify' : null
}

/** A face check opened and the person sent to its page. Where the verifier holds their face already, that is kept here instead. */
export async function openFace(seed: Uint8Array): Promise<'away' | Check[]> {
  const step = await beginFaceCheck(seed, await atFor(seed))
  if ('page' in step) {
    change({ stands: { ...remembered().stands, face: true } })
    location.assign(step.page)
    return 'away'
  }
  const checks = remember(step.state)
  if (step.state.face.at === 'refused') throw new Said('Your free face check was used, and it did not pass. Verify with your ID instead.')
  return checks
}

/** Whether a face check is under way on this device, as last read. */
export const faceWaits = () => remembered().stands.face

/** A face check back from its page carried on to its end: its checks, or why not. */
export async function finishFace(seed: Uint8Array): Promise<Check[]> {
  const s = await continueChecks(seed, await atFor(seed))
  const checks = remember(s)
  if (s.face.at === 'under_way') throw new Said(refusalWords('not_approved'))
  if (s.face.at === 'refused') throw new Said(refusalWords(s.face.refusal.code))
  return checks
}

/** Forget a face check under way on this device, or its refusal. */
export async function forgetFace(seed: Uint8Array): Promise<void> {
  remember(await dropFaceCheck(seed, await atFor(seed)))
}

// The ID check.

/** Where an ID check stands on this device, as last read: none, paid and to open, open and to finish, finished and to keep, or its payment spent. */
export const idStands = (): IdStep => remembered().stands.id

/** Pay for an ID check: kept on this device before Stripe's page opens, then off to it. */
export async function payId(seed: Uint8Array, choice: IdChoice): Promise<void> {
  if (idStands() !== 'none') throw new Said('An ID check is already under way on this device.')
  const { page } = await payForIdCheck(seed, await atFor(seed), choice)
  change({ stands: { ...remembered().stands, id: 'open' } })
  location.assign(page)
}

/** Open the paid check on `choice`, or the one it was paid on, and go to its page. */
export async function openId(seed: Uint8Array, choice?: IdChoice): Promise<void> {
  const step = await beginIdCheck(seed, await atFor(seed), choice)
  if ('page' in step) {
    change({ stands: { ...remembered().stands, id: 'finish' } })
    return location.assign(step.page)
  }
  remember(step.state)
  if (step.state.id.at === 'refused') throw new Said(refusalWords(step.state.id.refusal.code))
}

/** Back to the open check's page, using no try. */
export async function backToId(seed: Uint8Array): Promise<void> {
  const step = await beginIdCheck(seed, await atFor(seed))
  if (!('page' in step)) throw new Said('No check is open on this device.')
  location.assign(step.page)
}

/** What finishing an ID check came to: its checks, or a retry back at the country step, or the payment spent. */
export type IdFinished = { done: Check[] } | { again: string } | { spent: string }

/** The open ID check carried on to its end. A refusal another try can pass goes back to the country step. */
export async function finishId(seed: Uint8Array): Promise<IdFinished> {
  const s = await continueChecks(seed, await atFor(seed))
  const checks = remember(s)
  if (s.id.at === 'under_way') throw new Said(refusalWords('not_approved'))
  if (s.id.at !== 'refused') return { done: checks }
  const why = s.id.refusal.code === 'wrong_country' ? 'The document was not of the country you picked.' : 'The check did not pass.'
  const left = s.id.triesLeft
  if (left === 0) return { spent: `${why} This payment has no tries left.` }
  return { again: `${why} Pick your document's country and try again. ${left === 1 ? 'One try is left.' : `${left} tries are left.`}` }
}

/** Cancel the payment kept, where its price was not taken, and forget the ID check on this device. */
export async function cancelId(seed: Uint8Array): Promise<void> {
  remember(await dropIdCheck(seed, await atFor(seed)))
}

/** A price as Stripe gives it, in its smallest unit. */
export function priceText({ amount, currency }: { amount: number; currency: string }): string {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() })
  return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2))
}
