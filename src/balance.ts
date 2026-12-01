// What the person holds in credits, with nothing unlocked: the wallet (the Profiles folder's balance)
// and every profile's folder, the personal profile's among them, each read from the host by its
// address (services/credits.ts), summed.
// Read as You and Credits open. What it buys, at the host's prices: a typical post, 1,500 bytes of an
// entry, and a typical photo, 400 KB of a file, each said to two leading digits, rounded down, so it
// never promises more than the credits buy (2,200 posts, 80 photos). Credits never run out with time,
// so nothing says "a month".

import { useEffect, useState } from 'react'

import { config } from './config.ts'
import { folder, personal, profiles } from './device.ts'
import { type Prices, balanceOf, pricesOf } from './services/credits.ts'

/** A typical post's bytes, and a typical photo's. */
export const POST_BYTES = 1_500
export const PHOTO_BYTES = 400_000

/** Every credit the wallet and the person's profiles' folders hold, summed. */
export async function heldCredits(host: string, wallet: string | null, folders: string[]): Promise<number> {
  const all = await Promise.all([...(wallet ? [wallet] : []), ...folders].map((address) => balanceOf(host, address)))
  return all.reduce((a, b) => a + b, 0)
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

/** What the person holds, read as the screen opens: the credits, or null while they are read, or `failed`. */
export function useHeldCredits(): number | null | 'failed' {
  const [held, setHeld] = useState<number | null | 'failed'>(null)
  useEffect(() => {
    let live = true
    heldCredits(config.host, folder()?.address ?? null, [...profiles().map((p) => p.address), ...(personal() ? [personal()!] : [])]).then(
      (n) => live && setHeld(n),
      () => live && setHeld('failed'),
    )
    return () => void (live = false)
  }, [])
  return held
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
