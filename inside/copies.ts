// What a new profile entry is built from. Before any profile entry is written, each host the folder
// names, or named, is read for the profile entry it holds (read.ts). Copies that differ, made apart
// on two devices or sent to some hosts only, are merged by the standard's mergeProfiles, which takes
// the newer one's hosts: so a device that was offline builds on the newest copy it can reach, never
// on its own older one, and cannot bring back what another device ended.
//
// A copy that a newer one goes forward from (the standard's checkUpdate) is already in that newer
// one, so it is left out. When one copy is left, it is taken as it is, and sent again as it is where
// a host lacks it. Only when several are left is a new body made, merging them in order; nothing in
// between is signed.
//
// A profile entry is written only when every host the newest copy names answered: one that did not
// could hold a newer copy.

import { type Body, type Entry, checkUpdate, folderIdOf, hostsOf, isDelete, isNewer, mergeProfiles } from '@foundationforest/hosts'
import type { MainKey } from '@foundationforest/keys'

import { NotAnswered, type Read, readFolderAt } from './read.ts'
import type { Reach } from './send.ts'

/** The profile entry a step builds on, from every copy read. */
export type Newest = {
  folder: string
  /** What each host held. */
  read: Read
  /** The newest copy; null when no host answered with one. */
  newest: Entry | null
  /** The one copy every other since the last delete is an older form of, taken as it is; null when copies made apart were merged, or there is none. */
  base: Entry | null
  /** The body to build on: the base's, or the merge; undefined when there is no copy, or the newest is a delete. */
  body: Body | undefined
  /** The earliest time the next profile entry may carry: later than every copy. */
  after: number
  /** The hosts the body names. */
  hosts: string[]
}

/** Whether `next` goes forward from `held` by the standard's checkUpdate: a host holding `held` takes it. */
function goesForward(held: Entry, next: Entry): boolean {
  try {
    checkUpdate(held, next)
    return true
  } catch {
    return false
  }
}

/**
 * Copies made apart, oldest first, merged in order by the standard's mergeProfiles. Each merge so far
 * stands in for an entry, at the time of the newest copy in it, unsigned and never sent: mergeProfiles
 * reads only its body and time.
 */
async function merged(main: MainKey, heads: Entry[]): Promise<Body> {
  let so: Entry = heads[0]!
  for (const next of heads.slice(1)) so = { ...next, fields: { ...next.fields, body: await mergeProfiles(main.secret, so, next) } }
  return so.fields.body!
}

/** The newest profile entry of `main`'s folder: read from every host it names or named, starting at `hosts`, and merged. */
export async function newest(main: MainKey, hosts: readonly string[], reach: Reach): Promise<Newest> {
  const folder = folderIdOf(main.publicKey)
  const read = await readFolderAt(folder, hosts, reach, [])
  const byId = new Map<string, Entry>()
  for (const view of read.copies.values()) if (view.profile) byId.set(view.profile.id, view.profile)
  const oldestFirst = [...byId.values()].sort((a, b) => (isNewer(a, b) ? 1 : -1))
  const since = oldestFirst.slice(oldestFirst.findLastIndex(isDelete) + 1)
  const heads = since.filter((e, i) => !since.slice(i + 1).some((later) => goesForward(e, later)))
  const base = heads.length === 1 ? heads[0]! : null
  const body = base ? base.fields.body : heads.length ? await merged(main, heads) : undefined
  return { folder, read, newest: oldestFirst.at(-1) ?? null, base, body, after: Math.max(0, ...oldestFirst.map((e) => e.fields.time + 1)), hosts: hostsOf(body) }
}

/**
 * Throws NotAnswered unless every host of `named`, those the body names unless told, answered with a
 * copy this device can use. With no copy read at all, every host that failed counts: the folder
 * could be at any of them.
 */
export function mustHaveAnswered(n: Newest, named: readonly string[] = n.hosts): void {
  const missing = n.newest ? n.read.failed.filter((f) => named.includes(f.host)) : n.read.failed
  if (missing.length) throw new NotAnswered(missing)
}
