// The stock of pieces at each host, bought with the Profiles folder's credits and its own key: up to
// STOCK.full once it is down to STOCK.low, at a random time in the next hour after the spend that ran
// it low (the host's client's refillDelay), so the host never sees the buy beside that spend. A step
// takes pieces from it (withStock) and never buys; a refill (refillStock) never spends. See
// README.md, Credits.

import { mainKey } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import { HostSaid, STOCK, buy, collect, referenceOf, refillDelay } from '../host/client.ts'
import { asAnswer, noting } from './answers.ts'
import { writerAt } from './balance.ts'
import { type Keeper, opened, refillAt } from './credits.ts'
import { directoryAt } from './packs.ts'
import type { Pieces } from './pieces.ts'
import { type Reach, nowOf, oneAtATime } from './send.ts'

/**
 * The stock at `host` refilled, when it is due (credits.ts, refillAt) or a buy is under way: the
 * pieces bought, 0 when it is not due. The buy is kept before it is sent, so one whose answer never
 * came is sent again, the same buy, and the host takes the credits once. A host that refuses it
 * (short of credits, `not_paid`, among them) took nothing: the buy is dropped and its refusal given.
 * Pieces that do not check are HostSaid `bad_answer`, and the buy stays to be sent again. Needs the
 * Profiles folder started at `host` (writerAt's errors).
 */
export function refillStock(seed: Uint8Array, keeper: Keeper, host: string, reach: Reach = {}): Promise<{ bought: number }> {
  return oneAtATime(reach, async (reach) => {
    const { kept, save } = await opened(seed, keeper)
    const at = kept[host] ?? { pieces: [] }
    if (!at.buying) {
      const due = refillAt(at)
      if (due === null || due > nowOf(reach)) return { bought: 0 }
    }
    const writer = await writerAt(await mainKey(seed, ''), host, reach)
    if (!at.buying) {
      const service = await directoryAt(host, reach)
      if (!service) throw new Error(`${host} sells no pieces.`)
      at.buying = (await buy(service, STOCK.full - at.pieces.length)).pending
      kept[host] = at
      await save()
    }
    const n = noting(reach)
    try {
      const request = base64urlnopad.decode(at.buying.request)
      const pieces = await collect(host, writer, { request, reference: await referenceOf(request), pending: at.buying }, n.fetch)
      at.pieces.push(...pieces.map((p) => p.piece))
      delete at.buying
      delete at.due
      await save()
      return { bought: pieces.length }
    } catch (err) {
      if (err instanceof HostSaid && err.status >= 400 && err.status < 500 && at.buying) {
        delete at.buying
        await save()
      }
      throw asAnswer(err, n.answered(), host, 'answered a buy with pieces that do not check')
    }
  })
}

/**
 * `step` given the stock's pieces, by host, as the functions that take pieces take them
 * (pieces.ts), and the reach to pass them: within it, they run as part of this step. When it ends,
 * however it ends, each piece that left its list leaves the stock, and a stock it ran down to
 * STOCK.low is due a refill at a random time in the next hour. It never buys, and nothing within it
 * may change what the keeper holds (a refill, a pack): its end writes over it.
 */
export function withStock<T>(seed: Uint8Array, keeper: Keeper, step: (pieces: Pieces, reach: Reach) => Promise<T>, reach: Reach = {}): Promise<T> {
  return oneAtATime(reach, async (reach) => {
    const { kept, save } = await opened(seed, keeper)
    const pieces: Pieces = Object.fromEntries(Object.entries(kept).map(([host, at]) => [host, [...at.pieces]]))
    try {
      return await step(pieces, reach)
    } finally {
      let changed = false
      for (const [host, at] of Object.entries(kept)) {
        const left = new Set(pieces[host] ?? [])
        const before = at.pieces.length
        at.pieces = at.pieces.filter((p) => left.has(p))
        if (at.pieces.length === before) continue
        changed = true
        if (at.pieces.length <= STOCK.low && at.due === undefined) at.due = nowOf(reach) + refillDelay()
      }
      if (changed) await save()
    }
  })
}
