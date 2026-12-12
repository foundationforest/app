// What the credits part keeps on the device, by host: the stock of pieces, a buy waiting for its
// answer, and the payments for packs not yet redeemed. A piece spends as money, and a payment's id
// redeems a pack, so all of it is kept locked, as one text, with the device lock (device.ts) under
// the app's own text for it. The inside touches no storage: the caller's keeper holds the text, and
// each step takes it back at its start and gives it the new one at every change, before anything that
// could be lost is sent. See README.md, Credits.

import { STOCK, checkPending, originOf, type Pending } from '../host/client.ts'
import { NotOpened, lockOnDevice, openOnDevice } from './device.ts'

/**
 * The text the key is made with, from the seed. Its bytes never change, whatever its words become:
 * a text locked with the key it gives must open again on any device, after any update.
 */
const TEXT = 'forest-app/credits'

/** Where the caller keeps the credits part's locked text: `kept` gives it back, null before the first; `keep` holds a new one. */
export type Keeper = { kept(): string | null | Promise<string | null>; keep(text: string): void | Promise<void> }

/** What the credits part keeps at one host: its pieces, base64url; when the stock is due a refill; the buy under way; the payments not yet redeemed. */
export type AtHost = { pieces: string[]; due?: number; buying?: Pending; payments?: string[] }

/** What the credits part keeps, by host origin. */
export type CreditsKept = { [host: string]: AtHost }

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string' && s !== '')

/** What opened, checked to be what the credits part keeps. */
function checked(value: unknown): CreditsKept {
  const wrong = () => new Error('What this device keeps of credits is not what the credits part keeps.')
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw wrong()
  for (const [host, at] of Object.entries(value as object)) {
    originOf(host)
    if (at === null || typeof at !== 'object' || !isStrings(at.pieces)) throw wrong()
    for (const k of Object.keys(at)) if (!['pieces', 'due', 'buying', 'payments'].includes(k)) throw wrong()
    if (at.due !== undefined && !Number.isSafeInteger(at.due)) throw wrong()
    if (at.buying !== undefined) checkPending(at.buying)
    if (at.payments !== undefined && !isStrings(at.payments)) throw wrong()
  }
  return value as CreditsKept
}

/**
 * What the keeper holds, opened for one step, and `save`, which locks it as it then is and gives
 * it to the keeper. NotOpened when the text does not open with this seed.
 */
export async function opened(seed: Uint8Array, keeper: Keeper): Promise<{ kept: CreditsKept; save: () => Promise<void> }> {
  const text = await keeper.kept()
  const kept = text === null ? {} : checked(await openOnDevice(seed, TEXT, text, 'credits'))
  return { kept, save: async () => keeper.keep(await lockOnDevice(seed, TEXT, kept)) }
}

/**
 * When the stock at a host is due a refill: never while it holds more than STOCK.low; once it is
 * down to it, at the time the spend that ran it low chose (stock.ts), or now when none did, as for
 * a stock never bought.
 */
export function refillAt(at: AtHost | undefined): number | null {
  if ((at?.pieces.length ?? 0) > STOCK.low) return null
  return at?.due ?? 0
}

/** The stock at `host`, as a screen shows it: its pieces, when it is due a refill (null: not while it holds more than STOCK.low), a buy under way, and payments not yet redeemed. */
export type Stock = { pieces: number; refill: number | null; buying: boolean; payments: number }

/** The stock at `host`, read from the keeper. */
export async function stockAt(seed: Uint8Array, keeper: Keeper, host: string): Promise<Stock> {
  const at = (await opened(seed, keeper)).kept[host]
  return { pieces: at?.pieces.length ?? 0, refill: refillAt(at), buying: at?.buying !== undefined, payments: at?.payments?.length ?? 0 }
}

export { NotOpened }
