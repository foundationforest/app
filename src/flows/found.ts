// The person's profiles, found from the seed alone, as the reference app finds them (services'
// mcp/test/app.ts, `profiles`; the standard's folders/README.md, The Profiles folder): for each label
// of the markets' list, every label there has ever been, `personal` among them, the seed gives that
// profile's address, and a host that holds its profile entry says it is one. It asks the app's own
// host and every host the Profiles folder's profile entry names, every label at once, and writes
// nothing. A profile entry counts only with a body: a deleted one stays at the host as its path's
// current entry, with none.
//
// The Profiles folder lists no profile: a `label/<id>` entry an app wrote there before is never read.
//
// A read that fails drops nothing: a label is the person's when a host holds its profile entry, and
// not theirs only when every host asked answered and none holds it. Any other answer, and the find
// throws, so nothing acts on half of it.
//
// What the device keeps of it: the market profiles found, in place of those it listed, but for a
// profile made or deleted here while the find ran, which stays as this device left it; and the
// personal profile's address, for Credits, never among the profiles listed (trust.ts).

import { type View, readFolder } from '@foundationforest/folders'
import { mainKey } from '@foundationforest/keys'

import type { Services } from '../config.ts'
import { type Profile, keepPersonal, profiles, saveProfiles } from '../device.ts'
import { PERSONAL, listed, markets } from '../markets.ts'
import { Unreachable } from '../services/http.ts'
import type { Opened } from './profiles.ts'

/** The person's profiles found: their labels, in the markets' list's order, `personal` among them when it is one, each with its address and its folder as the hosts served it, so what reads them next reads them once. */
export type Found = { labels: string[]; profiles: Array<Profile & { view: View }> }

/** Whether a folder holds a profile entry with a body: a profile. */
export const holdsProfile = (view: View): boolean => !!view.current.get('profile')?.entry.body

/** The hosts a find asks: the app's own, and every host the Profiles folder's profile entry names. */
export const hostsOf = (host: string, folder: Pick<Opened, 'view'>): string[] => [...new Set([host, ...folder.view.hosts])]

/**
 * The person's profiles, found from the seed under every label of the markets' list, at the app's
 * host and each the Profiles folder names. Throws Unreachable when a label is neither held by a host
 * nor answered for by every host, so a read that fails never counts as a profile gone.
 */
export async function findProfiles(s: Pick<Services, 'host'>, seed: Uint8Array, folder: Pick<Opened, 'view'>): Promise<Found> {
  const hosts = hostsOf(s.host, folder)
  const read = await Promise.all(
    markets.labels.map(async (label) => {
      const { address } = await mainKey(seed, label)
      const view = await readFolder(hosts, address, Date.now(), { redirect: 'error' }).catch(() => null)
      if (view && holdsProfile(view)) return { label, address, view }
      if (!view || view.failed.length) throw new Unreachable('host')
      return null
    }),
  )
  const found = read.filter((r): r is NonNullable<typeof r> => r !== null)
  return { labels: found.map((f) => f.label), profiles: found }
}

/** The market profiles of a find, those in a market the directory lists: the ones the device lists. */
export const marketProfiles = (found: Found): Profile[] => found.profiles.filter((p) => listed(p.label)).map(({ label, address }) => ({ label, address }))

/** The personal profile of a find, if it is one. */
export const personalOf = (found: Found): Profile | undefined => found.profiles.find((p) => p.label === PERSONAL)

/**
 * What a find started on `before` (the device's profiles then) found, kept on the device: each market
 * profile found listed, each not found dropped, and a profile the device made or dropped while the
 * find ran left as the device has it now. Each kept profile keeps when the device knows it was made.
 * The personal profile's address, when found, kept for Credits. Gives back the profiles new to the
 * device.
 */
export function keepFound(before: Profile[], found: Found): Profile[] {
  const now = profiles()
  const was = new Set(before.map((p) => p.label))
  const is = new Map(now.map((p) => [p.label, p]))
  const changed = (label: string) => was.has(label) !== is.has(label)
  const market = marketProfiles(found)
  const there = new Set(market.map((p) => p.label))
  // Listed now and not changed here meanwhile: kept only if found. Changed here: as the device left it.
  const kept = now.filter((p) => changed(p.label) || there.has(p.label) || !markets.labels.includes(p.label))
  const added = market.filter((p) => !is.has(p.label) && !changed(p.label))
  saveProfiles([...kept, ...added])
  const personal = personalOf(found)
  if (personal) keepPersonal(personal.address)
  return added
}
