// The checks, as the screens call them: a thin caller of the inside's one state, one continue and
// its steps (inside/check-steps.ts). A check's page is framed in the app's page where the step says
// it can be (inside/check-frames.ts); otherwise, and at a frame's door, the person goes to the page
// itself, which sends them back to the site's root. What the checks keep between steps is the
// inside's one locked text, kept in localStorage under a name made from the seed, so a main passkey
// and its backup share it, each step in its turn across tabs. After each call the session remembers
// where each check stands, in the clear and none of it secret, so a page load at the root goes back
// to Get verified while a check is under way. Paying is its own module (pay.ts).

import { hkdf } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import {
  type CheckKeeper,
  type ChecksAt,
  type ChecksState,
  type IdChoice,
  type Offer,
  type Step,
  beginFaceCheck,
  beginIdCheck,
  checksState,
  continueChecks,
  dropFaceCheck,
  dropIdCheck,
  readVerifier,
  takingTurns,
} from '../../inside/index.ts'
import { HOSTS, VERIFIER } from '../config.ts'
import { type Check, type IdStep, change, remembered } from '../session.ts'

export type { ChecksState, IdChoice, Step }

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
export async function atFor(seed: Uint8Array): Promise<ChecksAt> {
  return { offer: await theOffer(), hosts: HOSTS, keeper: await keeperFor(seed), returnUrl: `${location.origin}/` }
}

/** The ID check's step, as the session remembers it. */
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

/** The state remembered for the next page load: the checks kept, and where each stands. */
export function remember(s: ChecksState): ChecksState {
  const checks: Check[] = []
  if (s.face.at === 'kept') checks.push('face')
  if (s.id.at === 'kept') checks.push('id')
  change({ checks, stands: { face: s.face.at === 'under_way', id: idStep(s.id) } })
  return s
}

/**
 * The state as the device remembers it, for a screen drawn before the seed is held: each check kept,
 * under way, or nothing yet. It knows no refusal, page or payment, so a press reads the state with
 * the seed before it acts on it.
 */
export function lastKnown(checks: readonly Check[], stands: { face: boolean; id: IdStep }): ChecksState {
  const face: ChecksState['face'] = checks.includes('face') ? { at: 'kept', triesLeft: 0 } : stands.face ? { at: 'under_way', triesLeft: 0 } : { at: 'none', triesLeft: 1 }
  const open = stands.id === 'open' || stands.id === 'finish' || stands.id === 'keep'
  const id: ChecksState['id'] = checks.includes('id') ? { at: 'kept' } : open ? { at: 'under_way', triesLeft: 0, cancellable: false } : { at: 'none' }
  return { face, id }
}

/** The checks kept, from a state. */
export const keptIn = (s: ChecksState): Check[] => (['face', 'id'] as const).filter((c) => s[c].at === 'kept')

/** Whatever check is under way carried on, then the checks kept; where that fails, the state alone, so a passkey that answered still gets in. */
export async function goOn(seed: Uint8Array): Promise<Check[]> {
  const at = await atFor(seed)
  try {
    return keptIn(remember(await continueChecks(seed, at)))
  } catch (err) {
    console.error(err)
    return keptIn(remember(await checksState(seed, at)))
  }
}

/** Whatever check is under way carried on to its end, and the state after. */
export async function carryOn(seed: Uint8Array): Promise<ChecksState> {
  return remember(await continueChecks(seed, await atFor(seed)))
}

/** How long a check said done waits for the verifier's answer, and how often it asks: the provider's answer can take a few seconds to reach it. */
const SETTLE_FOR_MS = 45_000
const ASK_EVERY_MS = 2_500

const underWay = (s: ChecksState, which: Check) => s[which].at === 'under_way'

/** A check its page said done, carried on till the verifier answers it, for a short while: then the state, under way still if it has not. */
export async function settle(seed: Uint8Array, which: Check, wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<ChecksState> {
  const until = Date.now() + SETTLE_FOR_MS
  let s = await carryOn(seed)
  while (underWay(s, which) && Date.now() < until) {
    await wait(ASK_EVERY_MS)
    s = await carryOn(seed)
  }
  return s
}

/** A page load at the root after a check's or a payment's own page: Get verified, once, while a check is under way on this device, as last read. */
export function resumeAt(): string | null {
  const { passkey, stands } = remembered()
  if (!passkey) return null
  return stands.face || stands.id !== 'none' ? '/verify' : null
}

/** Whether this page load came back from a check's or a payment's own page: Get verified then waits for the check's answer. */
let back = false
export const cameBack = (): boolean => back
export const markBack = (yes: boolean): void => void (back = yes)

/** A face check opened, or the one under way: where its page is, framed or not; or, where the verifier holds the face already, the state. */
export async function openFace(seed: Uint8Array): Promise<Step> {
  const step = await beginFaceCheck(seed, await atFor(seed))
  if ('state' in step) remember(step.state)
  else change({ stands: { ...remembered().stands, face: true } })
  return step
}

/** The ID check opened on the payment kept, on `choice` or the one it was paid on, or the one open: its page, framed or not; or, where it was refused, the state. */
export async function openId(seed: Uint8Array, choice?: IdChoice): Promise<Step> {
  const step = await beginIdCheck(seed, await atFor(seed), choice)
  if ('state' in step) remember(step.state)
  else change({ stands: { ...remembered().stands, id: 'finish' } })
  return step
}

/** The ID check's payment cancelled, its hold released where its price was not taken, and forgotten on this device. */
export async function cancelId(seed: Uint8Array): Promise<ChecksState> {
  return remember(await dropIdCheck(seed, await atFor(seed)))
}

/** A face check under way on this device, or its refusal, forgotten. */
export async function forgetFace(seed: Uint8Array): Promise<ChecksState> {
  return remember(await dropFaceCheck(seed, await atFor(seed)))
}

/** To a check's or a payment's own page, which sends the person back to the root. */
export function away(page: string): void {
  location.assign(page)
}

/** A price as Stripe gives it, in its smallest unit. */
export function priceText({ amount, currency }: { amount: number; currency: string }): string {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() })
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2
  const whole = amount % 10 ** digits === 0
  return new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: whole ? 0 : digits }).format(amount / 10 ** digits)
}
