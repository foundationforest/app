// Every profile shows every stamp from the verifier's current keys (GET /): one from a key it no
// longer signs with (either key from before it signed the standard's facts as a list) counts for
// nothing, and no verification is made of it. When the person's Profiles folder holds a stamp a
// profile entry does not show yet (the ID check's, after the face check's, or a new check's after a
// retired key's), a verification of it is made on the device for that profile and added beside the
// ones the entry has; then the entry is written again, as the reference app writes one (its other
// fields as they were), free at the host, which never refuses a later profile entry but for its
// size. Every profile is one the seed finds (found.ts), the personal profile among them.

import { type Body, proofsOf } from '@foundationforest/folders'
import { mainKey } from '@foundationforest/keys'

import type { Services } from '../config.ts'
import { readView } from '../services/host.ts'
import { counted, stamps as standard } from '../services/verifier.ts'
import type { Prove } from './profile.ts'
import { rewrite } from './profile-entry.ts'

/** The most proofs a profile entry carries (the standard's profile entry). */
export const MAX_PROOFS = 4

/**
 * Of verifications, oldest first, the ones that fit in `room`, in their order: the newest of each
 * verifier key first, since a second under one key adds nothing to the badge and dropping the only one
 * under another lowers it; then the newest of the rest.
 */
export function fitting<T extends { verifier?: unknown }>(list: T[], room: number): T[] {
  if (list.length <= room) return list
  const keys = new Set<unknown>()
  const [firsts, rest]: [T[], T[]] = [[], []]
  for (const v of [...list].reverse()) {
    if (keys.has(v.verifier)) rest.push(v)
    else firsts.push(v)
    keys.add(v.verifier)
  }
  const kept = new Set([...firsts, ...rest].slice(0, Math.max(0, room)))
  return list.filter((v) => kept.has(v))
}

/**
 * A profile entry's proofs with `added` verifications: its verifications first, then the new ones, then
 * its one other proof (a reports or a trust proof, trust.ts), at most four in all as the standard's
 * profile entry takes them: past four, the verifications that fit (`fitting`).
 */
export function withVerifications(body: Body, added: Body[]): Body[] {
  const all = proofsOf(body) as Body[]
  const verifications = [...all.filter((p) => p.circuit === 'verification'), ...added]
  const others = all.filter((p) => p.circuit !== 'verification').slice(0, 1)
  return [...fitting(verifications, MAX_PROOFS - others.length), ...others]
}

/** The verifier keys a profile entry's verifications are from. */
const shownBy = (body: Body) => new Set(proofsOf(body).filter((p) => p.circuit === 'verification').map((p) => p.verifier))

/** Each profile of `labels`, the person's profiles found, made to show each of `stamps`, the Profiles folder's, from the verifier's current keys. Gives back how many profile entries were written again. */
export async function showStamps(s: Services, seed: Uint8Array, folder: { labels: string[]; stamps: string[] }, prove: Prove): Promise<number> {
  const { stampFromJson } = await standard()
  const held = (await counted(s.verifier, folder.stamps)).map((text) => ({ text, key: stampFromJson(JSON.parse(text)).verifier }))
  let written = 0
  for (const label of folder.labels) {
    const main = await mainKey(seed, label)
    const body = (await readView(s.host, main.address)).current.get('profile')?.entry.body
    if (!body) continue
    const shown = shownBy(body)
    const added: Body[] = []
    for (const stamp of held) {
      if (shown.has(stamp.key)) continue
      added.push({ circuit: 'verification', ...(await prove(seed, stamp.text, label)) })
      shown.add(stamp.key)
    }
    if (!added.length) continue
    // Written as the entry is when it is written, read again: a proof shown since, or a key listed, stays.
    const wrote = await rewrite(s.host, main, (now) => {
      const fresh = added.filter((p) => !shownBy(now).has(p.verifier))
      return fresh.length ? { ...now, proofs: withVerifications(now, fresh) } : null
    })
    if (wrote) written++
  }
  return written
}
