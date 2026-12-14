// The stock of pieces at each host, bought with the Profiles folder's credits and its own key. Its size
// is half of what the Profiles folder's balance and the stock hold together, from MIN_SIZE to
// MAX_SIZE pieces (sizeFor): the other half stays in the Profiles folder, which pays its own writes.
// Once it is down to half its size, a refill buys it back up to its size, or as many as the balance
// pays for when that is fewer, at a random time in the next hour after the spend that ran it low (the
// host's client's refillDelay), so the host never sees the buy beside that spend; and what a waiting
// write needs on top (waiting.ts). A step takes pieces from it (withStock) and never buys; a refill
// (refillStock) never spends. See README.md, Credits.
//
// Buying itself is one core, `buyPieces`, on a shelf: where one buyer's pieces and buys under way are
// kept at one host. The stock is the device's shelf; the connector keeps one for each shared profile
// in its row, and buys with that profile's own key (connector/README.md, Paying).

import type { Writer } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import { HostSaid, type Pending, STOCK, buy, collect, referenceOf, refillDelay } from '../host/client.ts'
import { asAnswer, noting } from './answers.ts'
import { balanceWith, writerAt } from './balance.ts'
import { type AtHost, type Keeper, atHost, changeKept, hostOf, owedOf, readKept, refillAt, withAdded, withoutThem } from './credits.ts'
import { directoryAt } from './packs.ts'
import { type Pieces, spending } from './pieces.ts'
import { type Reach, nowOf, oneAtATime } from './send.ts'

/** The smallest stock: the host's client's STOCK.full, 20 pieces, a credit at ours. */
export const MIN_SIZE: number = STOCK.full

/**
 * The largest stock: 100 pieces, 5 credits at ours, so a lost device loses little. It is also the
 * most our host sells in one buy (its `maxBuy`), which its directory does not say: BUY_MAX.
 */
export const MAX_SIZE = 100

/** The most pieces one buy asks for: our host's `maxBuy`. A refill that needs more buys again. */
const BUY_MAX = 100

/** The stock's size for a Profiles folder whose balance pays for `balance` pieces, with `stock` pieces in the stock: half of the two together, from MIN_SIZE to MAX_SIZE. */
export const sizeFor = (balance: number, stock: number): number => Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.floor((balance + stock) / 2)))

/** How long the app's own spends wait after a buy (a waiting write, a top-up): a random time in the next half hour, so neither sits beside it. */
export const quietDelay = (): number => Math.floor(refillDelay() / 2)

/**
 * Where one buyer's pieces and buys under way are kept at one host: `read` gives what is kept there
 * now, nothing before the first; `change` changes it in its turn, by what a step added and took out,
 * never by what it read before.
 */
export type Shelf = { read(): Promise<AtHost | undefined>; change(apply: (at: AtHost) => void): Promise<unknown> }

/**
 * The buys under way on `shelf` sent, each again as it was kept; with none, a new buy of up to `want`
 * pieces at `host`, signed by `writer` and paid from its folder's balance there, as many as the
 * balance, read just before, pays for: the pieces that arrived. None when the balance pays for none.
 * A buy is kept on the shelf before it is sent, so one whose answer never came is sent again, the
 * same buy, and the host takes the credits once: a request that failed, a host that failed (5xx), or
 * an answer with no code of the host's, such as a gateway's 429 or 404 page, leaves it kept, and is
 * given as it is, since the host may hold the credits it took for it. A host that refuses it with its
 * own code (4xx, `not_paid` among them) took nothing for this send; one that answered 200 with pieces
 * that do not check, none among them, gives the same answer to the same buy: either buy is dropped,
 * and HostSaid given, `bad_answer` for the second.
 */
export async function buyPieces(shelf: Shelf, writer: Writer, host: string, want: number, reach: Reach = {}): Promise<{ bought: number }> {
  let buying = (await shelf.read())?.buying ?? []
  if (!buying.length) {
    const service = await directoryAt(host, reach)
    if (!service) throw new Error(`${host} sells no pieces.`)
    const count = Math.min(want, Math.floor((await balanceWith(writer, host, reach)) / service.piece))
    if (count < 1) return { bought: 0 }
    const { pending } = await buy(service, count)
    await shelf.change((h) => {
      h.buying = [...(h.buying ?? []), pending]
    })
    buying = [pending]
  }
  let bought = 0
  for (const pending of buying) bought += await collected(shelf, host, writer, pending, reach)
  return { bought }
}

/** One buy under way sent, its pieces onto the shelf and the buy off it: how many. */
async function collected(shelf: Shelf, host: string, writer: Writer, pending: Pending, reach: Reach): Promise<number> {
  const n = noting(reach)
  let pieces: string[]
  try {
    const request = base64urlnopad.decode(pending.request)
    pieces = (await collect(host, writer, { request, reference: await referenceOf(request), pending }, n.fetch)).map((p) => p.piece)
  } catch (err) {
    const said = asAnswer(err, n.status(), host, 'answered a buy with pieces that do not check')
    // Dropped only on the host's own word, its code: any other 4xx says nothing of what the host did
    // with a buy sent before, and the same buy sent again gets its pieces where the host was paid.
    if (said instanceof HostSaid && (said.status === 200 || (said.status >= 400 && said.status < 500 && said.code !== undefined))) await ended(shelf, pending, [])
    throw said
  }
  return ended(shelf, pending, pieces)
}

/**
 * A buy under way off the shelf, and its pieces onto it, only where it is still under way when the
 * change is applied: a second answer to the same buy, collected late, finds it gone and adds nothing,
 * so a piece spent since is never put back. How many were added.
 */
async function ended(shelf: Shelf, pending: Pending, pieces: string[]): Promise<number> {
  let added = 0
  await shelf.change((h) => {
    const still = (h.buying ?? []).some((b) => b.request === pending.request)
    h.buying = (h.buying ?? []).filter((b) => b.request !== pending.request)
    if (still) {
      h.pieces = withAdded(h.pieces, pieces)
      added = pieces.length
    }
  })
  return added
}

/** The device's shelf at `host`: the stock there, in the keeper. */
const stockShelf = (seed: Uint8Array, keeper: Keeper, host: string): Shelf => ({
  read: async () => (await readKept(seed, keeper))[host],
  change: (apply) => changeKept(seed, keeper, (k) => apply(atHost(k, host))),
})

/**
 * The stock at `host` refilled, when it is due (credits.ts, refillAt) or a buy is under way: the
 * buys under way sent first, then, while it is still due, its size set again from the Profiles
 * folder's balance, read just before (sizeFor), and pieces bought, by `buyPieces`, with the Profiles
 * folder's key, up to that size and what the waiting writes need on top, in buys of BUY_MAX at most,
 * as many as the balance pays for. None when it is not due, or the balance pays for none: then it
 * stays due, to try again. A refill that bought marks when, and the time the app's own spends wait
 * for after it (quietDelay). Needs the Profiles folder started at `host` (writerAt's errors).
 */
export function refillStock(seed: Uint8Array, keeper: Keeper, host: string, reach: Reach = {}): Promise<{ bought: number }> {
  const at = hostOf(host)
  return oneAtATime(reach, async (reach) => {
    const here = (await readKept(seed, keeper))[at]
    const due = () => {
      const when = refillAt(here)
      return when !== null && when <= nowOf(reach)
    }
    if (!here?.buying?.length && !due()) return { bought: 0 }
    const writer = await writerAt(await mainKey(seed, ''), at, reach)
    const shelf = stockShelf(seed, keeper, at)
    let bought = 0
    try {
      // The buys under way, sent again: want is 0, so a new buy is never made here.
      if (here?.buying?.length) bought += (await buyPieces(shelf, writer, at, 0, reach)).bought
      const now = (await readKept(seed, keeper))[at]
      const when = refillAt(now)
      if (when === null || when > nowOf(reach)) return { bought }
      const service = await directoryAt(at, reach)
      if (!service) throw new Error(`${at} sells no pieces.`)
      const pieces = now?.pieces.length ?? 0
      const size = sizeFor(Math.floor((await balanceWith(writer, at, reach)) / service.piece), pieces)
      await shelf.change((h) => {
        h.size = size
      })
      for (let want = size + owedOf(now) - pieces; want > 0; ) {
        const got = (await buyPieces(shelf, writer, at, Math.min(want, BUY_MAX), reach)).bought
        if (got < 1) break
        bought += got
        want -= got
      }
      return { bought }
    } finally {
      if (bought > 0) {
        const time = nowOf(reach)
        await shelf.change((h) => {
          h.bought = time
          h.after = time + quietDelay()
        })
      }
    }
  })
}

/**
 * `step` given the stock's pieces, by host, as the functions that take pieces take them
 * (pieces.ts), and the reach to pass them: within it, they run as part of this step. When it ends,
 * however it ends, each piece that left its list leaves the stock, and a stock it ran down to half
 * its size is due a refill at a random time in the next hour. Only what the step took comes out of
 * what is kept by then, so what another page kept meanwhile stays. It never buys: a refill is a step
 * of its own, never called within this one.
 */
export function withStock<T>(seed: Uint8Array, keeper: Keeper, step: (pieces: Pieces, reach: Reach) => Promise<T>, reach: Reach = {}): Promise<T> {
  return oneAtATime(reach, async (reach) => {
    const kept = await readKept(seed, keeper)
    return spending(
      Object.fromEntries(Object.entries(kept).map(([host, at]) => [host, at.pieces])),
      (pieces) => step(pieces, reach),
      (taken) =>
        changeKept(seed, keeper, (k) => {
          for (const [host, out] of Object.entries(taken)) {
            const h = k[host]
            if (!h) continue
            h.pieces = withoutThem(h.pieces, out)
            if (refillAt(h) !== null && h.due === undefined) h.due = nowOf(reach) + refillDelay()
          }
        }),
    )
  })
}
