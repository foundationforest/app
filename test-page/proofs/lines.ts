// Lines for a throwaway index's lists, for people made up: random profile ids and small numbers.

import type { Line } from '@foundationforest/indexes'
import { base58 } from '@scure/base'

/**
 * `count` lines of `width` numbers each: random profile ids, each 32 bytes in base58 with its first
 * byte below 0x20, so below BN254's order, as a profile id is; and numbers from 1 to 9.
 */
export function randomLines(count: number, width: number): Line[] {
  return Array.from({ length: count }, () => {
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    bytes[0] &= 0x1f
    return { profileId: base58.encode(bytes), numbers: Array.from({ length: width }, () => 1 + Math.floor(Math.random() * 9)) }
  })
}
