// A profile's entries, of every kind the markets define (the pieces page): a listing at
// listing/<id>, a review at review/<id>, a vouch at vouch/<id> and a report at report/<id>, each at
// a random id. Reading them needs nothing unlocked: a folder is public. Before the unlock, the app
// checks what is to be posted: no vouch, which the markets take only in People; no report from
// People, which the index counts only from a market profile that dealt with the other; a listing
// holding something; no span ending before it starts, and no
// range from more to less, each said in its own words; the body against its market (checkEntry, the
// markets' one checker), which demands no field but a subject; and for a review, a
// vouch or a report, its subject, read from the host: a profile's address, none of the person's
// own, in the same market, on the other side (the same role where the market has one). Then the
// main key signs it, at a new random id, or for an edit at its own path after what is there
// (nextTime); a delete is a null body there, free at the host. A review or a report carries the
// handshake the person holds with its subject, when one is made, and written again keeps the one it
// carries (handshakes.ts). Each write is paid from the
// profile's folder, topped up from the wallet when the host refuses for price; then any new photo
// it names goes to the host, paid the same way (photos.ts).

import { type Body, type View, entry, liveContent, nextTime, publicKeyFromAddress } from '@foundationforest/folders'
import { mainKey } from '@foundationforest/keys'

import type { Services } from '../config.ts'
import type { Profile } from '../device.ts'
import { backwards } from '../form.ts'
import { KINDS, type Kind, PEOPLE, askOf, markets, otherSide, pairOf } from '../markets.ts'
import { readView, writeAll } from '../services/host.ts'
import { Said, entrySays, turnedSays } from '../words.ts'
import { withHandshake } from './handshakes.ts'
import { paid } from './paid.ts'
import { sendPhotos } from './photos.ts'
import { randomId, walletKey } from './profiles.ts'
import { pairIn } from './shape.ts'

/** One entry a profile posted: its path, its kind, its body and time, and the access key that signed it, when one did. */
export type Posted = { path: string; kind: Kind; body: Body; time: number; key?: string }

/** The entries a folder holds now, of every kind, newest first. */
export function entriesOf(view: View): Posted[] {
  const out: Posted[] = []
  for (const [path, { entry: e }] of liveContent(view)) {
    const [kind, id, ...rest] = path.split('/')
    if (!id || rest.length || !(KINDS as string[]).includes(kind!) || !e.body) continue
    out.push({ path, kind: kind as Kind, body: e.body, time: e.time, ...(e.key && { key: e.key }) })
  }
  return out.sort((a, b) => b.time - a.time)
}

/** A profile's entries, as the host serves its folder. */
export async function readEntries(s: Services, address: string): Promise<Posted[]> {
  return entriesOf(await readView(s.host, address))
}

/**
 * The address a person gives for a subject: an address as it is, or the one a link names: a
 * profile's page on an index, as Share hands it out (`<index>/profiles/<address>`, or its JSON twin),
 * or a message link to this app (`/message?to=<address>`).
 */
export function addressIn(given: string): string {
  const text = given.trim()
  try {
    const url = new URL(text)
    return url.searchParams.get('to') ?? /^\/profiles\/([^/]+?)(?:\.json)?$/.exec(url.pathname)?.[1] ?? text
  } catch {
    return text
  }
}

/** The profile a review, vouch or report is about, checked: its address, its role, and its listings. */
export type Subject = { address: string; role: string; listings: Posted[] }

/**
 * The subject at `address` for an entry by `me`, read from the host and checked; else why not, in a
 * red line. None of `mine`, the person's profiles: nobody reviews, vouches for or reports themselves.
 */
export async function subjectOf(s: Services, me: Profile, address: string, mine: Profile[]): Promise<Subject> {
  if (!publicKeyFromAddress(address)) throw new Said("That isn't a profile's address.", true)
  // The index never counts a profile writing about itself (services' index, "not its writer").
  if (address === me.address) throw new Said("That's this profile.", true)
  if (mine.some((p) => p.address === address)) throw new Said("That's one of your profiles.", true)
  const view = await readView(s.host, address)
  const body = view.current.get('profile')?.entry.body
  if (!body) throw new Said('No profile is at this address.', true)
  const { market, role } = pairOf(me.label)
  // Their market and role, as the label their profile entry states (shape.ts).
  const theirs = pairIn(body)
  if (theirs?.market !== market) throw new Said("This profile isn't in this market.", true)
  if (!otherSide(market, role).includes(theirs.role)) throw new Said("This profile isn't on the other side of this market.", true)
  return { address, role: theirs.role, listings: entriesOf(view).filter((p) => p.kind === 'listing') }
}

/**
 * Whether `body` can be posted as a `kind` entry by `me`: a listing holding something, its subject
 * checked, and the body fitting its market. Gives back nothing when it can; else throws why, in one
 * line (quiet for what is still missing, red for a field that does not fit).
 */
export async function check(s: Services, me: Profile, kind: Kind, body: Body, mine: Profile[]): Promise<void> {
  // The index counts a report only from the market profile that dealt with the other (its handshake).
  if (kind === 'report' && me.label === PEOPLE) throw new Said('A report comes only from the profile that dealt with them.', true)
  const { market: name, role } = pairOf(me.label)
  const market = markets.market(name)
  if (!market) throw new Said("This profile's market isn't in the directory.", true)
  // The markets take a vouch only in People, which has no screen yet: Review offers none.
  if (kind === 'vouch') throw new Said('A vouch comes only from People.', true)
  if (kind === 'listing' && Object.keys(body).every((name) => name === 'files')) throw new Said('Add something first.')
  if (kind !== 'listing' && typeof body.subject !== 'string') throw new Said('Add their address.')
  const subject = kind === 'listing' ? undefined : await subjectOf(s, me, body.subject as string, mine)
  const fields = askOf(name, role, kind, subject?.role)
  const turned = backwards(fields, body)
  if (turned) throw turnedSays(turned)
  const why = markets.checkEntry(name, role, kind, body, subject?.role)
  // A field for another role is named too, by the words its market asks it with for that role.
  const others = market.roles.flatMap((r) => (kind === 'listing' ? askOf(name, r.role, kind) : askOf(name, role, kind, r.role)))
  if (why) throw entrySays(why, [...fields, ...others])
}

/**
 * Where `me` wrote a `kind` entry about `subject` before, its newest, if it did: a review, vouch or
 * report posted again about the same profile goes there, in place of it. The index counts one of a
 * kind per writer and subject (one review per listing named, and no review here names one), so a
 * second at a new path would leave the first in the folder, counting for nothing.
 */
export async function writtenAbout(s: Services, me: Profile, kind: Kind, subject: string): Promise<string | undefined> {
  return (await readEntries(s, me.address)).find((e) => e.kind === kind && e.body.subject === subject && e.body.listing === undefined)?.path
}

/** A path for a new `kind` entry: a random id, which names nothing. */
export const newPath = (kind: Kind) => `${kind}/${randomId()}`

/**
 * `body` posted by `me` as a `kind` entry at `path` (an edit's own, or newPath's), then the bytes of
 * each new photo it names. A review or a report carries a handshake: the one it was written with
 * before at `path`, else the one `me` holds with its subject, when made. Posted again at the same
 * path after its photos failed, it writes nothing new beside it.
 */
export async function post(s: Services, seed: Uint8Array, me: Profile, kind: Kind, body: Body, path: string = newPath(kind), photos: Uint8Array[] = []): Promise<string> {
  const [main, wallet] = await Promise.all([mainKey(seed, me.label), walletKey(seed)])
  const view = await readView(s.host, main.address)
  const carried = await withHandshake(s, seed, me, kind, body, view.current.get(path)?.entry.body)
  await paid(s.host, main.address, wallet, () => writeAll(s.host, [entry(main, path, carried, nextTime(Date.now(), view, path))]))
  await sendPhotos(s.host, main.address, wallet, photos)
  return path
}

/** The entry at `path` in `me`'s folder deleted: a null body there. */
export async function unpost(s: Services, seed: Uint8Array, me: Profile, path: string): Promise<void> {
  const [main, wallet] = await Promise.all([mainKey(seed, me.label), walletKey(seed)])
  const view = await readView(s.host, main.address)
  await paid(s.host, main.address, wallet, () => writeAll(s.host, [entry(main, path, null, nextTime(Date.now(), view, path))]))
}
