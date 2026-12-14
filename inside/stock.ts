// The stock of pieces at each host, bought with the Profiles folder's credits and its own key: a batch
// of BATCH once it is down to STOCK.low, or as many as the balance pays for when that is fewer, at a
// random time in the next hour after the spend that ran it low (the host's client's refillDelay), so
// the host never sees the buy beside that spend. A step takes pieces from it (withStock) and never
// buys; a refill (refillStock) never spends. See README.md, Credits.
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
import { type AtHost, type Keeper, atHost, changeKept, hostOf, readKept, refillAt, withAdded, withoutThem } from './credits.ts'
import { directoryAt } from './packs.ts'
import { type Pieces, spending } from './pieces.ts'
import { type Reach, nowOf, oneAtATime } from './send.ts'

/** The pieces a refill buys: from STOCK.low back up to STOCK.full, or fewer when the balance pays for fewer. */
const BATCH = STOCK.full - STOCK.low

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
 * pieces bought, by `buyPieces`, with the Profiles folder's key, a batch of BATCH at most. None when
 * it is not due, or the balance pays for none: then it stays due, to try again. Needs the Profiles
 * folder started at `host` (writerAt's errors).
 */
export function refillStock(seed: Uint8Array, keeper: Keeper, host: string, reach: Reach = {}): Promise<{ bought: number }> {
  const at = hostOf(host)
  return oneAtATime(reach, async (reach) => {
    const here = (await readKept(seed, keeper))[at]
    if (!here?.buying?.length) {
      const due = refillAt(here)
      if (due === null || due > nowOf(reach)) return { bought: 0 }
    }
    const writer = await writerAt(await mainKey(seed, ''), at, reach)
    return buyPieces(stockShelf(seed, keeper, at), writer, at, BATCH, reach)
  })
}

/**
 * `step` given the stock's pieces, by host, as the functions that take pieces take them
 * (pieces.ts), and the reach to pass them: within it, they run as part of this step. When it ends,
 * however it ends, each piece that left its list leaves the stock, and a stock it ran down to
 * STOCK.low is due a refill at a random time in the next hour. Only what the step took comes out of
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
            if (h.pieces.length <= STOCK.low && h.due === undefined) h.due = nowOf(reach) + refillDelay()
          }
        }),
    )
  })
}
