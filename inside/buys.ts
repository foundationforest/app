// What credits buy, roughly, at a host's own prices: about how many listings, or how many photos, an
// amount of credits pays for. Its two sizes are its assumptions, here alone, each measured; and the
// listing is its own write at one host, nothing else (the app's hosts are one). See README.md, Credits.

import { type Rates, priceOf } from '../host/client.ts'

/**
 * A usual listing's entry on the wire: a goods listing with a title, a description of a few lines,
 * four photos named, its choices, a price, an area and a contact, is 1,546 bytes as the host prices
 * it (test/buys.test.ts). Rounded up, so one with a longer description is still within it.
 */
export const LISTING_BYTES = 2_000

/**
 * A photo as readyPhoto makes it, 1,600 pixels on its long side, a JPEG at 0.82, in KB of 1,000
 * bytes. Twenty real photos came to 185 KB to 557 KB: fourteen from digital cameras 185 KB to
 * 313 KB, six scans of film, whose grain is dearer to draw, 308 KB to 557 KB. This is above every
 * camera photo, so most photos cost less than it says, and a person gets about as many as it says,
 * or more.
 */
export const PHOTO_BYTES = 320_000

/** About how many listings, each with no photo, or how many photos an amount of credits pays for. */
export type Buys = { listings: number; photos: number }

/**
 * About what `millionths` of a credit buy at a host whose rates are `rates`: whole numbers, rounded
 * down. Null where a rate is not a whole number above zero: a host that takes them free, or says
 * nothing it can be priced by, gives no honest line, so the line stays out.
 */
export function whatCreditsBuy(millionths: number, rates: Pick<Rates, 'entry' | 'file'>): Buys | null {
  const ok = (rate: number) => Number.isSafeInteger(rate) && rate > 0
  if (!ok(rates.entry) || !ok(rates.file) || !Number.isFinite(millionths) || millionths < 0) return null
  return { listings: Math.floor(millionths / priceOf(LISTING_BYTES, rates.entry)), photos: Math.floor(millionths / priceOf(PHOTO_BYTES, rates.file)) }
}
