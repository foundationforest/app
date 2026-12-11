// What a new profile entry is built from. Before any profile entry is written, each host the folder
// names, or named, is read for the profile entry it holds: the hosts given, then every host any copy
// names, until none is new. Each copy is checked (the standard's viewFolder, so only one the main key
// signed counts). Copies that differ, made apart on two devices or sent to some hosts only, are
// merged by the standard's mergeProfiles, which takes the newer one's hosts: so a device that was
// offline builds on the newest copy it can reach, never on its own older one, and cannot undo a move
// to other hosts or bring back what another device ended.
//
// A profile entry is written only when every host the newest copy names answered: one that did not
// could hold a newer copy. A host being left is the one exception, so a person can leave a host that
// is down.

import { type Body, type Entry, folderIdOf, hostsOf, isDelete, isNewer, mergeProfiles, profileEntry, readAll, viewFolder } from '@foundationforest/hosts'
import type { MainKey } from '@foundationforest/keys'

import { type Reach, nowOf } from './send.ts'

/** What each host holds of a folder: the hosts that answered, each with its profile entry or null; those that did not, with why. */
export type Copies = {
  folder: string
  held: Map<string, Entry | null>
  failed: Array<{ host: string; error: string }>
  /** The latest time of any entry read: of every entry, when every path was read, else of the profile entries. */
  latest: number
}

/** Each host's copy of the folder's profile entry: `hosts`, then every host a copy names. With `everything`, every path is read, for `latest`. */
export async function readCopies(folder: string, hosts: readonly string[], reach: Reach, { everything = false }: { everything?: boolean } = {}): Promise<Copies> {
  const copies: Copies = { folder, held: new Map(), failed: [], latest: 0 }
  const asked = new Set<string>()
  for (let next = [...new Set(hosts)]; next.length; ) {
    for (const host of next) asked.add(host)
    await Promise.all(
      next.map(async (host) => {
        try {
          const page = await readAll(host, { folder, ...(!everything && { paths: ['profile'] }), ...(reach.fetch && { fetch: reach.fetch }) })
          copies.held.set(host, viewFolder(folder, page.entries, nowOf(reach)).profile)
          for (const e of page.entries) copies.latest = Math.max(copies.latest, e.fields.time)
        } catch (err) {
          copies.failed.push({ host, error: (err as Error).message })
        }
      }),
    )
    next = [...new Set([...copies.held.values()].flatMap((e) => hostsOf(e?.fields.body)))].filter((h) => !asked.has(h))
  }
  copies.failed.sort((a, b) => (a.host < b.host ? -1 : 1))
  return copies
}

/** The profile entry a step builds on, from every copy read. */
export type Newest = {
  folder: string
  copies: Copies
  /** The newest copy; null when no host answered with one. */
  newest: Entry | null
  /** Every copy since the last delete, merged; undefined when there is none, or the newest copy is a delete. */
  body: Body | undefined
  /** The earliest time the next profile entry may carry: later than every copy. */
  after: number
  /** The hosts the newest copy names. */
  hosts: string[]
  /** The hosts whose own copy names them: each holds the folder now, so each gets the next profile entry, even one that leaves it. */
  holding: string[]
}

/**
 * Copies made apart merged by the standard's mergeProfiles, oldest first. A merge of two is used as
 * it is; with three or more, each merge so far is signed, never sent, to merge with the next.
 */
async function merged(main: MainKey, copies: Entry[]): Promise<Body | undefined> {
  let acc = copies[0]
  if (!acc) return undefined
  let body = acc.fields.body!
  for (const next of copies.slice(1)) {
    body = await mergeProfiles(main.secret, acc, next)
    acc = profileEntry(main, body, next.fields.time)
  }
  return body
}

/** The newest profile entry of `main`'s folder: read from every host it names or named, starting at `hosts`, and merged. */
export async function newest(main: MainKey, hosts: readonly string[], reach: Reach, options: { everything?: boolean } = {}): Promise<Newest> {
  const folder = folderIdOf(main.publicKey)
  const copies = await readCopies(folder, hosts, reach, options)
  const byId = new Map<string, Entry>()
  for (const e of copies.held.values()) if (e) byId.set(e.id, e)
  const oldestFirst = [...byId.values()].sort((a, b) => (isNewer(a, b) ? 1 : -1))
  const top = oldestFirst.at(-1) ?? null
  const lastDelete = oldestFirst.findLastIndex(isDelete)
  const body = await merged(main, oldestFirst.slice(lastDelete + 1))
  const holding = [...copies.held].filter(([host, e]) => e && !isDelete(e) && hostsOf(e.fields.body).includes(host)).map(([host]) => host)
  return { folder, copies, newest: top, body, after: Math.max(0, ...oldestFirst.map((e) => e.fields.time + 1)), hosts: hostsOf(body), holding }
}

/** Some host the newest profile entry names did not answer the read: it could hold a newer one, so nothing is written. */
export class NotAnswered extends Error {
  readonly failed: Array<{ host: string; error: string }>
  constructor(failed: Array<{ host: string; error: string }>) {
    super(`No profile entry is written while a host the folder names does not answer: ${failed.map((f) => f.host).join(', ')}.`)
    this.name = 'NotAnswered'
    this.failed = failed
  }
}

/** Throws NotAnswered unless every host of `named` (those the newest copy names, unless told) answered, but those in `leaving`. */
export function mustHaveAnswered(n: Newest, named: readonly string[] = n.hosts, leaving: readonly string[] = []): void {
  const missing = n.copies.failed.filter((f) => named.includes(f.host) && !leaving.includes(f.host))
  if (missing.length) throw new NotAnswered(missing)
}
