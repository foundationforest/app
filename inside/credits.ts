// What the credits part keeps on the device, by host: the stock of pieces, when it is due a refill,
// the buys waiting for their answers, and the payments for packs not yet redeemed. A piece spends as
// money, and a payment's id redeems a pack, so all of it is kept locked, as one text, with the device
// lock (device.ts) under the app's own text for it. The inside touches no storage: the caller's
// keeper holds the text and gives each change its turn. A step reads what is kept, does its work,
// then changes what is kept by then, in its turn, by what it added and what it took out: two pages
// open at once each keep what the other did. See README.md, Credits.

import { normalizeOrigin } from '@foundationforest/hosts'

import { type Pending, STOCK, checkPending } from '../host/client.ts'
import { lockOnDevice, openOnDevice } from './device.ts'

/**
 * The text the key is made with, from the seed. Its bytes never change, whatever its words become:
 * a text locked with the key it gives must open again on any device, after any update.
 */
const TEXT = 'forest-app/credits'

/**
 * Where the caller keeps the credits part's locked text. `update` runs `change` in its turn, one at a
 * time on the device, every page open on it included (the test page runs it under navigator.locks,
 * or takingTurns where there are none): `change` gets the text kept now, null before the first, and
 * gives the text to keep, or null to leave it as it is.
 */
export type Keeper = { update(change: (kept: string | null) => Promise<string | null>): Promise<void> }

/** Turns where the device gives none (no navigator.locks, or Node): each `work` starts once the one before it ended, however it ended. */
export function takingTurns(): <T>(work: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve()
  return <T>(work: () => Promise<T>) => {
    const next = last.then(work)
    last = next.then(
      () => {},
      () => {},
    )
    return next
  }
}

/**
 * What the credits part keeps at one host: its pieces, base64url; the stock's size, as the last refill
 * set it (stock.ts); when the stock is due a refill; the buys under way; the payments not yet
 * redeemed; the pieces each waiting write needs, by its id (waiting.ts); when the last refill bought,
 * and the time the app's own spends wait for after it; when each shared profile was last topped
 * up, by its label (topups.ts); and when the app last wrote a proof on an index's list there
 * (index-proofs.ts).
 */
export type AtHost = {
  pieces: string[]
  size?: number
  due?: number
  buying?: Pending[]
  payments?: string[]
  owed?: { [id: string]: number }
  bought?: number
  after?: number
  topped?: { [label: string]: number }
  proved?: number
}

/** What the credits part keeps, by host, each in its one form (hostOf). */
export type CreditsKept = { [host: string]: AtHost }

/** A host's address in its one form, the standard's normalizeOrigin's: `https://Host.example/` is `https://host.example`. Throws for one that is no host's. */
export function hostOf(host: string): string {
  const origin = typeof host === 'string' ? normalizeOrigin(host) : null
  if (!origin) throw new Error(`${String(host)} is no host's address: an origin, https, or http on loopback.`)
  return origin
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string' && s !== '')

/** Whether `v` is a record of whole numbers from zero up, by keys that are not empty. */
const isCounts = (v: unknown): v is { [key: string]: number } =>
  v !== null && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([k, n]) => k !== '' && Number.isSafeInteger(n) && (n as number) >= 0)

/** What opened, checked to be what the credits part keeps. */
function checked(value: unknown): CreditsKept {
  const wrong = () => new Error('What this device keeps of credits is not what the credits part keeps.')
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw wrong()
  for (const [host, at] of Object.entries(value as object)) {
    if (normalizeOrigin(host) !== host) throw wrong()
    if (at === null || typeof at !== 'object' || !isStrings(at.pieces)) throw wrong()
    for (const k of Object.keys(at)) if (!['pieces', 'size', 'due', 'buying', 'payments', 'owed', 'bought', 'after', 'topped', 'proved'].includes(k)) throw wrong()
    for (const k of ['size', 'due', 'bought', 'after', 'proved'] as const) if (at[k] !== undefined && !Number.isSafeInteger(at[k])) throw wrong()
    if ((at.owed !== undefined && !isCounts(at.owed)) || (at.topped !== undefined && !isCounts(at.topped))) throw wrong()
    if (at.buying !== undefined) {
      if (!Array.isArray(at.buying)) throw wrong()
      for (const pending of at.buying) checkPending(pending)
    }
    if (at.payments !== undefined && !isStrings(at.payments)) throw wrong()
  }
  return value as CreditsKept
}

const opened = async (seed: Uint8Array, text: string | null): Promise<CreditsKept> => (text === null ? {} : checked(await openOnDevice(seed, TEXT, text, 'credits')))

/** What the keeper holds now, opened, in its turn. NotOpened when it does not open with this seed. */
export async function readKept(seed: Uint8Array, keeper: Keeper): Promise<CreditsKept> {
  let kept: CreditsKept = {}
  await keeper.update(async (text) => {
    kept = await opened(seed, text)
    return null
  })
  return kept
}

/**
 * What the keeper holds, changed in its turn: `apply` gets it as it is then, and changes it in place
 * by what the step added and what it took out, never by what the step read before. A stock that needs
 * no refill (refillAt) is then due none, and lists left empty go. Gives what is kept after.
 */
export async function changeKept(seed: Uint8Array, keeper: Keeper, apply: (kept: CreditsKept) => void): Promise<CreditsKept> {
  let kept: CreditsKept = {}
  await keeper.update(async (text) => {
    kept = await opened(seed, text)
    apply(kept)
    for (const at of Object.values(kept)) {
      if (refillAt(at) === null) delete at.due
      if (at.buying?.length === 0) delete at.buying
      if (at.payments?.length === 0) delete at.payments
      if (at.owed && !Object.keys(at.owed).length) delete at.owed
    }
    return lockOnDevice(seed, TEXT, kept)
  })
  return kept
}

/** What is kept at `host`, made where there is none yet. */
export const atHost = (kept: CreditsKept, host: string): AtHost => (kept[host] ??= { pieces: [] })

/** `list` with `items` added once each, in order, none twice. */
export const withAdded = (list: string[] | undefined, items: readonly string[]): string[] => [...new Set([...(list ?? []), ...items])]

/** `list` without `items`. */
export const withoutThem = (list: string[] | undefined, items: readonly string[]): string[] => {
  const out = new Set(items)
  return (list ?? []).filter((s) => !out.has(s))
}

/** The stock's size at a host: what the last refill set, or STOCK.full, the host's client's, before any did. */
export const sizeOf = (at: AtHost | undefined): number => at?.size ?? STOCK.full

/** The pieces the waiting writes at a host need, all together. */
export const owedOf = (at: AtHost | undefined): number => Object.values(at?.owed ?? {}).reduce((sum, n) => sum + n, 0)

/**
 * When the stock at a host is due a refill: never while it holds more than half its size and no
 * write waits there, or, while one does, while it holds its size and what the waiting writes need;
 * otherwise at the time the spend that ran it low chose, or a waiting write did (stock.ts,
 * waiting.ts), or now when none did, as for a stock never bought.
 */
export function refillAt(at: AtHost | undefined): number | null {
  const pieces = at?.pieces.length ?? 0
  const owed = owedOf(at)
  if (owed > 0 ? pieces >= sizeOf(at) + owed : pieces > Math.floor(sizeOf(at) / 2)) return null
  return at?.due ?? 0
}

/** The stock at a host, as a screen shows it: its pieces, its size, when it is due a refill (null: not now, refillAt), the buys under way, and the payments not yet redeemed. */
export type Stock = { pieces: number; size: number; refill: number | null; buying: number; payments: number }

/** The stock at `host`, read from the keeper. */
export async function stockAt(seed: Uint8Array, keeper: Keeper, host: string): Promise<Stock> {
  const at = (await readKept(seed, keeper))[hostOf(host)]
  return { pieces: at?.pieces.length ?? 0, size: sizeOf(at), refill: refillAt(at), buying: at?.buying?.length ?? 0, payments: at?.payments?.length ?? 0 }
}
