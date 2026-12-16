// A profile's credits: its own balance at the host, which pays for what it writes, and adding some
// from the person's credits. The person's credits come in to the Profiles folder (a check's gift or
// a pack bought) and reach a profile only as pieces from the device's stock (inside/README.md, Credits).
// Each read first redeems any pack paid for and refills the stock when it is due, as each start does.

import { mainKey } from '@foundationforest/keys'

import { type ForSale, type Stock, balanceOf, forSaleAt, fundFolder, payForPack, redeemPacks, refillStock, stockAt } from '../../inside/index.ts'
import { HOST } from '../config.ts'
import { keeper } from './profiles.ts'

/** What the credits screen shows: the profile's balance, the Profiles folder's, the stock, what the host sells. */
export type Credits = { balance: number; spare: number; stock: Stock; sells: ForSale | null }

/** Packs paid for redeemed, then the stock refilled when it is due. A host failing leaves both kept for next time. */
export async function settle(seed: Uint8Array): Promise<void> {
  const k = await keeper(seed)
  await redeemPacks(seed, k).catch(() => undefined)
  await refillStock(seed, k, HOST).catch(() => undefined)
}

/** The profile labelled `label`'s credits, read after settling. */
export async function readCredits(seed: Uint8Array, label: string): Promise<Credits> {
  await settle(seed)
  const [balance, spare, stock, sells] = await Promise.all([
    balanceOf(await mainKey(seed, label), HOST),
    balanceOf(await mainKey(seed, ''), HOST),
    stockAt(seed, await keeper(seed), HOST),
    forSaleAt(HOST),
  ])
  return { balance, spare, stock, sells }
}

/** `pieces` pieces from the stock added to the profile labelled `label`: the millionths the host added. */
export async function addCredits(seed: Uint8Array, label: string, pieces: number): Promise<number> {
  const added = await fundFolder(seed, await keeper(seed), label, { [HOST]: pieces })
  return added[HOST] ?? 0
}

/** A pack of `credits` paid for at the host's Stripe page, which sends the person back to `back`. */
export async function buyPack(seed: Uint8Array, credits: number, back: string): Promise<void> {
  location.assign(await payForPack(seed, await keeper(seed), HOST, credits, back))
}

/** Millionths of a credit as people read them: up to two decimals, at least one significant. */
export function creditWords(millionths: number): string {
  const n = millionths / 1_000_000
  const text = n === 0 ? '0' : n >= 0.01 ? n.toLocaleString(undefined, { maximumFractionDigits: 2 }) : n.toLocaleString(undefined, { maximumSignificantDigits: 2 })
  return `${text} ${n === 1 ? 'credit' : 'credits'}`
}

/** A pack's price as people read it, or null where the host gave none. */
export function packPrice(price: { amount: number; currency: string } | null): string | null {
  if (!price) return null
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: price.currency.toUpperCase() }).format(price.amount / 100)
}
