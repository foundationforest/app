// Reading a folder from its hosts, each host on its own: the hosts given, then every host any copy
// names, until none is new. Each host's copy is checked by the standard's viewFolder, at this
// device's clock, and the copies that can be used make one view.
//
// A copy this device cannot use is never read as no copy, so a folder never looks unstarted, or a
// backup removed, because of what one host served. It counts as that host not answering, with why:
// a profile entry held back as dated more than ten minutes ahead of this device's clock; a profile
// entry that does not check; or a page with rows this device refused and no profile entry. The clock
// stays in the read: without it, one profile entry dated far ahead would win every merge and block
// every later write.

import { type Entry, type View, readAll, viewFolder } from '@foundationforest/hosts'

import { type Reach, nowOf } from './send.ts'

/** A host that did not answer, or answered with a copy this device cannot use, and why. */
export type Failed = { host: string; error: string }

/** A folder as its hosts show it: the view of every usable copy together, each host's own view, the hosts that failed, and every host asked. */
export type Read = View & { copies: Map<string, View>; failed: Failed[]; asked: string[] }

/** One host's copy of a folder, all of it, or only `paths` and the profile entry; throws, with why, where this device cannot use it. */
async function readHost(folder: string, host: string, paths: readonly string[] | undefined, reach: Reach): Promise<{ entries: Entry[]; view: View }> {
  const page = await readAll(host, { folder, ...(paths && { paths: [...new Set(['profile', ...paths])] }), ...(reach.fetch && { fetch: reach.fetch }) })
  const view = viewFolder(folder, page.entries, nowOf(reach))
  const profiles = page.entries.filter((e) => e.fields.folder === folder && e.fields.path === 'profile')
  if (profiles.some((e) => view.ignored.get(e.id) === 'future')) throw new Error("it holds a profile entry dated ahead of this device's clock")
  if (!view.profile && profiles.length) throw new Error('its profile entry does not check')
  if (!view.profile && page.refused.length) throw new Error(`it served rows this device refused: ${[...new Set(page.refused.map((r) => r.reason))].join(', ')}`)
  return { entries: page.entries, view }
}

/**
 * `folder` from `hosts` and every host a copy names, each copy checked: all of it, or only `paths` and
 * the profile entry ([] for the profile entry alone). With `within`, a host a copy names is asked only
 * when `within` lists it.
 */
export async function readFolderAt(folder: string, hosts: readonly string[], reach: Reach, paths?: readonly string[], within?: readonly string[]): Promise<Read> {
  const copies = new Map<string, View>()
  const failed: Failed[] = []
  const entries: Entry[] = []
  const asked = new Set<string>()
  for (let next = [...new Set(hosts)]; next.length; ) {
    for (const host of next) asked.add(host)
    await Promise.all(
      next.map(async (host) => {
        try {
          const copy = await readHost(folder, host, paths, reach)
          copies.set(host, copy.view)
          entries.push(...copy.entries)
        } catch (err) {
          failed.push({ host, error: (err as Error).message })
        }
      }),
    )
    next = [...new Set([...copies.values()].flatMap((v) => v.hosts))].filter((h) => !asked.has(h) && (!within || within.includes(h)))
  }
  failed.sort((a, b) => (a.host < b.host ? -1 : 1))
  return { ...viewFolder(folder, entries, nowOf(reach)), copies, failed, asked: [...asked] }
}

/**
 * Some host did not answer, or answered with a copy this device cannot use: the step that read
 * wrote nothing. A call of several steps never throws it from a step after one that wrote: it gives
 * back what was done and what was not, the failure in `whyNot`'s words.
 */
export class NotAnswered extends Error {
  readonly failed: Failed[]
  constructor(failed: Failed[]) {
    super(`Nothing was written: ${failed.map((f) => `${f.host} (${f.error})`).join(', ')} did not answer.`)
    this.name = 'NotAnswered'
    this.failed = failed
  }
}

/** Why a step did not go through, for a call that gives it back beside what its earlier steps did: a NotAnswered by its hosts alone, never as "Nothing was written", since by then something was. */
export const whyNot = (err: unknown): string =>
  err instanceof NotAnswered ? `${err.failed.map((f) => `${f.host} (${f.error})`).join(', ')} did not answer` : err instanceof Error ? err.message : String(err)
