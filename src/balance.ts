// What the person holds in credits: the wallet (the Profiles folder's balance) and every profile's
// folder, the personal profile's among them, each read from the host with that folder's own main
// key (services/credits.ts), since the host answers a balance to nobody else, summed. So it is read
// only while the seed is held: in the background after every unlock (unlocked.ts), and as You and
// Credits open with the seed held, asking nothing and restarting none of its 15 minutes. The device
// keeps the last total read (device.ts), which You and Credits show with nothing unlocked, asking
// the host for no balance; before any, they show none. What it buys, at the host's prices: a typical post, 1,500 bytes of an
// entry, and a typical photo, 400 KB of a file, each said to two leading digits, rounded down, so it
// never promises more than the credits buy (2,200 posts, 80 photos). Credits never run out with time,
// so nothing says "a month".

import { useEffect, useState } from 'react'

import { type MainKey, mainKey } from '@foundationforest/keys'

import { type Services, config } from './config.ts'
import { CHANGED, credits, keepCredits, passkey, personal, profiles } from './device.ts'
import { walletKey } from './flows/profiles.ts'
import { ifHeld, isHeldFor } from './held.ts'
import { PERSONAL } from './markets.ts'
import { type Prices, balanceOf, pricesOf } from './services/credits.ts'

/** A typical post's bytes, and a typical photo's. */
export const POST_BYTES = 1_500
export const PHOTO_BYTES = 400_000

/** Every credit the folders of `keys` hold, each read with its own key, summed. */
export async function heldCredits(host: string, keys: MainKey[]): Promise<number> {
  const all = await Promise.all(keys.map((key) => balanceOf(host, key)))
  return all.reduce((a, b) => a + b, 0)
}

/** The main keys of the folders Credits counts, from the seed: the wallet, every profile the device lists, and the personal profile, once the device knows it. */
export async function countedKeys(seed: Uint8Array): Promise<MainKey[]> {
  const labels = [...profiles().map((p) => p.label), ...(personal() ? [PERSONAL] : [])]
  return [await walletKey(seed), ...(await Promise.all(labels.map((label) => mainKey(seed, label))))]
}

/** What the person holds at `s`'s host, read with the seed, each folder with its own key, and kept on the device for Credits. */
export async function readHeld(s: Pick<Services, 'host'>, seed: Uint8Array): Promise<number> {
  const n = await heldCredits(s.host, await countedKeys(seed))
  keepCredits(n)
  return n
}

/** A count of credits as the app says it: a whole number, or one decimal under 10, rounded down; "1 credit", else "credits". */
export function creditsText(n: number): string {
  const shown = n < 10 ? Math.floor(n * 10) / 10 : Math.floor(n)
  return `${shown.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${shown === 1 ? 'credit' : 'credits'}`
}

/** A count to its two leading digits, rounded down: 2,222 is 2,200, 80.6 is 80. */
export function twoDigits(n: number): number {
  if (!(n > 0)) return 0
  const whole = Math.floor(n)
  if (whole < 100) return whole
  const step = 10 ** (String(whole).length - 2)
  return Math.floor(whole / step) * step
}

/** What `credits` buy at `prices`: about this many typical posts, or photos. */
export function buys(credits: number, prices: Prices): { posts: number; photos: number } {
  return { posts: twoDigits(credits / ((POST_BYTES / 1000) * prices.entry)), photos: twoDigits(credits / ((PHOTO_BYTES / 1000) * prices.file)) }
}

/** "About 2,200 posts or 80 photos". */
export function buysText({ posts, photos }: { posts: number; photos: number }): string {
  const n = (count: number, one: string) => `${count.toLocaleString('en-US')} ${count === 1 ? one : `${one}s`}`
  return `About ${n(posts, 'post')} or ${n(photos, 'photo')}`
}

/**
 * What the person holds, as You and Credits show it: the total read now, with the seed held; else the
 * last one the device kept, read again whenever it changes; `none` before any was read here; while a
 * first one is read, `reading`; and `failed` when it can't be read and none is kept.
 */
export type Shown = number | 'none' | 'reading' | 'failed'

export function useHeldCredits(): Shown {
  const [shown, setShown] = useState<Shown>(() => {
    const id = passkey()
    return credits() ?? (id && isHeldFor(id) ? 'reading' : 'none')
  })
  useEffect(() => {
    let live = true
    const kept = () => live && setShown((was) => credits() ?? (typeof was === 'number' ? 'none' : was))
    addEventListener(CHANGED, kept)
    const id = passkey()
    if (id && isHeldFor(id))
      ifHeld(id, (seed) => readHeld(config, seed)).then(
        (n) => live && n !== undefined && setShown(n),
        () => live && setShown(credits() ?? 'failed'),
      )
    return () => {
      live = false
      removeEventListener(CHANGED, kept)
    }
  }, [])
  return shown
}

/** The host's prices, read as Credits opens: null while read, or when they can't be. */
export function usePrices(): Prices | null {
  const [prices, setPrices] = useState<Prices | null>(null)
  useEffect(() => {
    let live = true
    pricesOf(config.host).then(
      (p) => live && setPrices(p),
      () => undefined,
    )
    return () => void (live = false)
  }, [])
  return prices
}
