// The stock of pieces at each host, bought with the Profiles folder's credits and its own key: a batch
// of BATCH once it is down to STOCK.low, or as many as the balance pays for when that is fewer, at a
// random time in the next hour after the spend that ran it low (the host's client's refillDelay), so
// the host never sees the buy beside that spend. A step takes pieces from it (withStock) and never
// buys; a refill (refillStock) never spends. See README.md, Credits.

import type { Writer } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import { HostSaid, type Pending, STOCK, buy, collect, referenceOf, refillDelay } from '../host/client.ts'
import { asAnswer, noting } from './answers.ts'
import { balanceWith, writerAt } from './balance.ts'
import { type Keeper, atHost, changeKept, hostOf, readKept, refillAt, withAdded, withoutThem } from './credits.ts'
import { directoryAt } from './packs.ts'
import type { Pieces } from './pieces.ts'
import { type Reach, nowOf, oneAtATime } from './send.ts'

/** The pieces a refill buys: from STOCK.low back up to STOCK.full, or fewer when the balance pays for fewer. */
const BATCH = STOCK.full - STOCK.low

/**
 * The stock at `host` refilled, when it is due (credits.ts, refillAt) or a buy is under way: the
 * pieces bought. None when it is not due, or the balance pays for none: then it stays due, to try
 * again. A buy is kept before it is sent, so one whose answer never came is sent again, the same buy,
 * and the host takes the credits once: a request that failed, or a host that failed (5xx), leaves it
 * kept, and is given as it is. A host that refuses it (4xx, `not_paid` among them) took nothing; one
 * that answered 200 with pieces that do not check, none among them, gives the same answer to the
 * same buy: either buy is dropped, and HostSaid given, `bad_answer` for the second. Needs the
 * Profiles folder started at `host` (writerAt's errors).
 */
export function refillStock(seed: Uint8Array, keeper: Keeper, host: string, reach: Reach = {}): Promise<{ bought: number }> {
  const at = hostOf(host)
  return oneAtATime(reach, async (reach) => {
    const here = (await readKept(seed, keeper))[at]
    let buying = here?.buying ?? []
    if (!buying.length) {
      const due = refillAt(here)
      if (due === null || due > nowOf(reach)) return { bought: 0 }
    }
    const writer = await writerAt(await mainKey(seed, ''), at, reach)
    if (!buying.length) {
      const service = await directoryAt(at, reach)
      if (!service) throw new Error(`${at} sells no pieces.`)
      const count = Math.min(BATCH, Math.floor((await balanceWith(writer, at, reach)) / service.piece))
      if (count < 1) return { bought: 0 }
      const { pending } = await buy(service, count)
      await changeKept(seed, keeper, (k) => {
        const h = atHost(k, at)
        h.buying = [...(h.buying ?? []), pending]
      })
      buying = [pending]
    }
    let bought = 0
    for (const pending of buying) bought += await collected(seed, keeper, at, writer, pending, reach)
    return { bought }
  })
}

/** One buy under way sent, its pieces into the stock and the buy out of what is kept: how many. */
async function collected(seed: Uint8Array, keeper: Keeper, host: string, writer: Writer, pending: Pending, reach: Reach): Promise<number> {
  const n = noting(reach)
  let pieces: string[]
  try {
    const request = base64urlnopad.decode(pending.request)
    pieces = (await collect(host, writer, { request, reference: await referenceOf(request), pending }, n.fetch)).map((p) => p.piece)
  } catch (err) {
    const said = asAnswer(err, n.status(), host, 'answered a buy with pieces that do not check')
    if (said instanceof HostSaid && (said.status === 200 || (said.status >= 400 && said.status < 500))) await ended(seed, keeper, host, pending, [])
    throw said
  }
  await ended(seed, keeper, host, pending, pieces)
  return pieces.length
}

/** A buy under way out of what is kept at `host`, and its pieces into the stock. */
function ended(seed: Uint8Array, keeper: Keeper, host: string, pending: Pending, pieces: string[]): Promise<unknown> {
  return changeKept(seed, keeper, (k) => {
    const h = atHost(k, host)
    h.buying = (h.buying ?? []).filter((b) => b.request !== pending.request)
    h.pieces = withAdded(h.pieces, pieces)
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
    const pieces: Pieces = Object.fromEntries(Object.entries(kept).map(([host, at]) => [host, [...at.pieces]]))
    try {
      return await step(pieces, reach)
    } finally {
      const taken = Object.entries(kept)
        .map(([host, at]) => {
          const left = new Set(pieces[host] ?? [])
          return [host, at.pieces.filter((p) => !left.has(p))] as const
        })
        .filter(([, out]) => out.length)
      if (taken.length) {
        await changeKept(seed, keeper, (k) => {
          for (const [host, out] of taken) {
            const h = k[host]
            if (!h) continue
            h.pieces = withoutThem(h.pieces, out)
            if (h.pieces.length <= STOCK.low && h.due === undefined) h.due = nowOf(reach) + refillDelay()
          }
        })
      }
    }
  })
}
