// Profiles shared with an AI app topped up from the stock, so the AI's writes do not stop for the
// person to add credits by hand. A shared profile below TOP_UP_FLOOR is brought back up to
// TOP_UP_CEILING, at most once a day each, so the most an AI spends without the person is about the
// ceiling a day. One profile at a time and one top-up a call, spaced from the app's other writes made
// with no one asking (spacing.ts): none within an hour of the last top-up or proof's write at that
// host, so two are never side by side, and none in the quiet after a buy (stock.ts), so no buy sits
// beside one. The times are kept on the device, in the credits part: a write to the Profiles folder
// would sit right beside the spend into the profile. The caller calls it at each opening while
// the seed is held. See README.md, Credits.

import { mainKey } from '@foundationforest/keys'

import { balanceOf } from './balance.ts'
import { listConnections } from './connections.ts'
import { type Keeper, atHost, changeKept, hostOf, readKept, sizeOf } from './credits.ts'
import { fundFolder } from './funding.ts'
import { directoryAt } from './packs.ts'
import { NeedsPieces } from './pieces.ts'
import { type Reach, nowOf, oneAtATime } from './send.ts'
import { HOUR, openAt } from './spacing.ts'

/** A shared profile whose balance is below this is low: half a credit, in millionths. */
export const TOP_UP_FLOOR = 500_000

/** A low shared profile is brought back up to this: 1 credit, in millionths. */
export const TOP_UP_CEILING = 1_000_000

const DAY = 24 * HOUR

/** What a call topped up: the profile, by its label, the host, and the millionths the host added; null when none. */
export type ToppedUp = { topped: { label: string; host: string; added: number } | null }

/**
 * One profile shared with an AI app, low at a host, topped up there from the stock: its balance
 * below TOP_UP_FLOOR brought back up to TOP_UP_CEILING, in whole pieces (fundFolder). The profiles
 * are those of every connection not ended, read from the Profiles folder at `hosts`; each balance is
 * read one profile after another, the one topped up longest ago first. A profile topped up at a host
 * in the last day is passed over, and so is every profile at a host where one was topped up or a
 * proof written in the last hour, or where the stock is in its quiet after a buy, or where the top-up
 * would run the stock down to half its size. A balance that cannot be read is passed over too. At most one a call.
 */
export function topUpShared(seed: Uint8Array, keeper: Keeper, hosts: readonly string[], reach: Reach = {}): Promise<ToppedUp> {
  return oneAtATime(reach, async (reach) => {
    const { connections } = await listConnections(seed, hosts, reach)
    const shared = new Map<string, string[]>()
    for (const c of connections) {
      if (c.ended) continue
      for (const p of c.profiles) if (!shared.has(p.label)) shared.set(p.label, [...new Set(p.hosts.map(hostOf))])
    }
    const kept = await readKept(seed, keeper)
    const now = nowOf(reach)
    const open = (host: string) => openAt(kept, host) <= now
    const ready = [...shared]
      .flatMap(([label, at]) => at.map((host) => ({ label, host, last: kept[host]?.topped?.[label] ?? -Infinity })))
      .filter((c) => c.last <= now - DAY && open(c.host))
      .sort((a, b) => a.last - b.last || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0))
    for (const { label, host } of ready) {
      let balance: number
      try {
        balance = await balanceOf(await mainKey(seed, label), host, reach)
      } catch {
        continue
      }
      if (balance >= TOP_UP_FLOOR) continue
      const service = await directoryAt(host, reach)
      if (!service) continue
      const pieces = Math.ceil((TOP_UP_CEILING - balance) / service.piece)
      const stock = (await readKept(seed, keeper))[host]
      if ((stock?.pieces.length ?? 0) - pieces <= Math.floor(sizeOf(stock) / 2)) return { topped: null }
      let added: number
      try {
        added = (await fundFolder(seed, keeper, label, { [host]: pieces }, reach))[host] ?? 0
      } catch (err) {
        if (err instanceof NeedsPieces) return { topped: null }
        throw err
      }
      await changeKept(seed, keeper, (k) => {
        const at = atHost(k, host)
        // Only the last day's times count: older ones go.
        at.topped = Object.fromEntries(Object.entries({ ...at.topped, [label]: now }).filter(([, t]) => t > now - DAY))
      })
      return { topped: { label, host, added } }
    }
    return { topped: null }
  })
}
