// The person's credits as one number, as a screen shows them: what the Profiles folder's balance holds
// at each of its hosts, the stock's pieces at what each is worth at its host, and what each started
// profile's balance holds at each of its hosts, in millionths of a credit. The profiles are read one
// after another, never side by side, each with its own key (balance.ts), as the writing rules read
// a folder. See README.md, Credits.
//
// Left out: what conversations hold, which is spent; pieces in an AI app's row at the connector,
// bought from that profile's balance; a buy under way, which may not have reached its host; a pack
// not yet redeemed; and a closed profile, whose balance no key reads until its folder starts again.

import { mainKey } from '@foundationforest/keys'

import { balanceOf } from './balance.ts'
import { type Keeper, hostOf, readKept } from './credits.ts'
import { Closed, NotStarted } from './folders.ts'
import { directoryAt } from './packs.ts'
import type { Reach } from './send.ts'
import { readStarted } from './started.ts'

/**
 * A part of the total that could not be read, with why: a balance, by its folder's label (the
 * Profiles folder's is ''), or, with no label, what the stock's pieces are worth at a host, read from
 * its directory. The list of started folders read short of a host is given as the Profiles folder's.
 */
export type NotRead = { host: string; label?: string; error: string }

/** The person's credits, in millionths of a credit, and what could not be read: with any, the total is at least that. */
export type Total = { millionths: number; notRead: NotRead[] }

const said = (err: unknown) => (err instanceof Error ? err.message : String(err))

/**
 * The person's credits: the Profiles folder's balance at each host of `hosts`, where it lives; the
 * stock kept by `keeper` at each host, its pieces at the worth that host's directory gives; and the
 * balance of each folder the list of started folders names, at each of its hosts, read one profile
 * after another. A folder that is closed, or that a host no longer holds started, is left out: no key
 * reads its balance. A host that does not answer, or answers wrong, leaves its part out, in `notRead`.
 */
export async function creditsTotal(seed: Uint8Array, keeper: Keeper, hosts: readonly string[], reach: Reach = {}): Promise<Total> {
  const notRead: NotRead[] = []
  let millionths = 0
  const balance = async (label: string, host: string) => {
    try {
      millionths += await balanceOf(await mainKey(seed, label), host, reach)
    } catch (err) {
      if (label !== '' && (err instanceof Closed || err instanceof NotStarted)) return
      notRead.push({ host, label, error: said(err) })
    }
  }

  const own = [...new Set(hosts.map(hostOf))]
  for (const host of own) await balance('', host)

  for (const [host, at] of Object.entries(await readKept(seed, keeper))) {
    if (!at.pieces.length) continue
    try {
      const service = await directoryAt(host, reach)
      if (!service) throw new Error(`${host} sells no pieces.`)
      millionths += at.pieces.length * service.piece
    } catch (err) {
      notRead.push({ host, error: said(err) })
    }
  }

  const started = await readStarted(seed, own, reach).catch((err: unknown) => {
    notRead.push(...own.map((host) => ({ host, label: '', error: said(err) })))
    return null
  })
  for (const failed of started?.unread ?? []) notRead.push({ host: failed.host, label: '', error: failed.error })
  // One profile after another: each balance read is signed with that profile's own key.
  for (const { label, hosts: at } of started?.folders ?? []) {
    for (const host of at) await balance(label, host)
  }
  return { millionths, notRead }
}
