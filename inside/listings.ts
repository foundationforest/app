// A market profile's listings: each an entry at listing/<id> in the profile's own folder, holding what
// its market's shape asks (format/README.md, What entries hold), with any photo a file beside its body.
// Checked with the format's own checkEntry before anything is sent, files included; written with the
// app's key (writeEntries), paid from the folder's balance, and funded from the stock only where its
// host refuses the write for lack of credits (funding.ts); removed by a delete at its path; and read
// back from the folder, each checked again. See README.md, Listings.

import { type Body, type Entry, type FileName, fetchFile, fileOf, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'
import { hex } from '@scure/base'

import type { Keeper } from './credits.ts'
import { type FileGiven, NotStarted, writeEntries } from './folders.ts'
import { fundRefused, pricing } from './funding.ts'
import { listingFields, shapes } from './markets.ts'
import { type Failed, NotAnswered, readFolderAt } from './read.ts'
import { type Reach, type Sent, oneAtATime } from './send.ts'

/** The first segment of a listing's path: `listing/<id>`. */
export const LISTING = 'listing'

/** A listing's id: one path segment, as hosts spells one. */
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/

/** A new listing's id: 16 random bytes as 32 lowercase hex characters. Keep it before the first write, so a write tried again after a lost answer is the same listing. */
export function newListingId(): string {
  return hex.encode(crypto.getRandomValues(new Uint8Array(16)))
}

/** A listing as written: its answers by field name, as its market asks them (listingFields), and the files its photos name, in order. */
export type Listing = { body: Body; files?: readonly FileGiven[] }

/** The listing does not fit its market, or this is no place for one: nothing was sent or paid. `why` is the format's own words where its check said it. */
export class ListingRefused extends Error {
  readonly why: string
  constructor(why: string) {
    super(`This listing does not fit: ${why}.`)
    this.name = 'ListingRefused'
    this.why = why
  }
}

/** A listing written or removed: the entries sent (none when every host held it already), what the hosts made of them, the hosts not read, and the millionths funded at each host. */
export type ListingWritten = { entries: Entry[]; sent: Sent; unread: Failed[]; funded: { [host: string]: number } }

/** Why `label` is no place for a listing, or null: never the Profiles folder, and only a market profile the shapes name. */
function placeWrong(label: string): string | null {
  if (label === '') return 'the Profiles folder holds no listing: a listing is a market profile’s'
  // An empty listing fits any market profile: what is left to refuse is the label itself, in the format's words.
  return shapes.checkEntry(label, 'listing', {}, [])
}

/** `id` checked as one path segment: a programmer's mistake otherwise. */
function pathOf(id: string): string {
  if (typeof id !== 'string' || !ID.test(id)) throw new Error('A listing’s id is one path segment: [a-z0-9][a-z0-9._-], at most 64 characters.')
  return `${LISTING}/${id}`
}

/**
 * The listing `id` written in the market profile `label`, from the seed: a new one, or a change, which
 * writes the same id again. A copy of its body and files is taken first, and that copy is checked and
 * written, whatever the caller changes after. The format's checkEntry checks it, with the files its
 * photos name, and every file given must be named by a photo (ListingRefused, with nothing sent). Then
 * the write is tried, and funded only where a host refuses it for lack of credits (paid). A listing the
 * host holds already, as it is, is not written again, and its files are offered again, which a host
 * that has them takes at no charge: on one host, a write tried again after its answer was lost pays
 * once. A file no host took once the entry is written is FileNotTaken: the listing is written, that
 * file is not.
 */
export async function writeListing(seed: Uint8Array, keeper: Keeper, label: string, id: string, listing: Listing, hosts: readonly string[], reach: Reach = {}): Promise<ListingWritten> {
  const { body, files } = structuredClone({ body: listing.body, files: [...(listing.files ?? [])] })
  const path = pathOf(id)
  const wrong = placeWrong(label)
  if (wrong) throw new ListingRefused(wrong)
  let names: FileName[]
  try {
    names = files.map((f) => fileOf(f.bytes, f.type))
  } catch (err) {
    throw new ListingRefused((err as Error).message)
  }
  const why = shapes.checkEntry(label, LISTING, body, names)
  if (why) throw new ListingRefused(why)
  const unnamed = unnamedFile(label, body, names)
  if (unnamed) throw new ListingRefused(`no photo names the file ${unnamed}`)
  return paid(seed, keeper, label, { path, body, ...(files.length && { files }) }, names, hosts, reach)
}

/** The first file given that no photo field of `body` names, by its SHA-256, or undefined. */
function unnamedFile(label: string, body: Body, names: FileName[]): string | undefined {
  const named = new Set(
    listingFields(label)
      .filter((field) => field.type === 'photo' && Object.hasOwn(body, field.name))
      .flatMap((field) => body[field.name] as string | string[]),
  )
  return names.find((name) => !named.has(name.sha256))?.sha256
}

/** The listing `id` removed from the market profile `label`: a delete at its path, paid as a write is (writeListing). Removing it again writes nothing. */
export async function removeListing(seed: Uint8Array, keeper: Keeper, label: string, id: string, hosts: readonly string[], reach: Reach = {}): Promise<ListingWritten> {
  const path = pathOf(id)
  const wrong = placeWrong(label)
  if (wrong) throw new ListingRefused(wrong)
  return paid(seed, keeper, label, { path, body: null }, [], hosts, reach)
}

/** Funded tries in one write, at most: one for its entry, one for its files. */
const FUNDED_TRIES = 2

/**
 * One change written with the app's key, tried first. Where a host refuses it for lack of credits,
 * the folder is funded there with what it refused (fundRefused: its entry alone, or a file and those
 * after it), then sent again, at most FUNDED_TRIES times. The millionths funded at each host are summed.
 */
function paid(seed: Uint8Array, keeper: Keeper, label: string, change: Parameters<typeof writeEntries>[1][number], names: FileName[], hosts: readonly string[], reach: Reach): Promise<ListingWritten> {
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, label)
    const funded: { [host: string]: number } = {}
    for (let tries = 0; ; tries++) {
      const priced = pricing(reach, names)
      try {
        return { ...(await writeEntries(main, [change], hosts, priced.reach)), funded }
      } catch (err) {
        const more = tries < FUNDED_TRIES ? await fundRefused(seed, keeper, label, err, priced, reach) : null
        if (!more) throw err
        for (const [host, millionths] of Object.entries(more)) funded[host] = (funded[host] ?? 0) + millionths
      }
    }
  })
}

/** A listing read from its folder: its id, its body, the files it names, its time, and why it does not fit its market, or null when it does. */
export type ListingRead = { id: string; body: unknown; files: FileName[]; time: number; why: string | null }

/**
 * The market profile `label`'s own listings, from its folder at `hosts` and every host it names, the
 * newest first, each checked with the format's checkEntry: one that does not fit is given with why,
 * never left out. A removed one is not given. With them, the hosts the folder names, for its files,
 * and the hosts that did not answer. NotStarted when no host holds the folder started; NotAnswered
 * when none that holds it answered.
 */
export async function readListings(seed: Uint8Array, label: string, hosts: readonly string[], reach: Reach = {}): Promise<{ listings: ListingRead[]; hosts: string[]; failed: Failed[] }> {
  const wrong = placeWrong(label)
  if (wrong) throw new ListingRefused(wrong)
  const read = await readFolderAt(folderIdOf((await mainKey(seed, label)).publicKey), hosts, reach, [LISTING])
  if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
  if (!read.profile || isDelete(read.profile)) throw new NotStarted()
  const listings: ListingRead[] = []
  for (const [path, e] of read.current) {
    const [first, id, ...rest] = path.split('/')
    if (first !== LISTING || id === undefined || rest.length || isDelete(e)) continue
    const files = e.fields.files ?? []
    // A locked entry holds its body inside, where no reader of the host's public feed sees it.
    const why = e.fields.locked !== undefined ? 'it is locked, and a listing is public' : shapes.checkEntry(label, LISTING, e.fields.body, files)
    listings.push({ id, body: e.fields.body ?? null, files, time: e.fields.time, why })
  }
  listings.sort((a, b) => b.time - a.time || (a.id < b.id ? -1 : 1))
  return { listings, hosts: read.hosts, failed: read.failed }
}

/** A file a listing names, by the SHA-256 of its bytes, from the folder's hosts: its bytes, checked against the hash, and its type, or null where no host serves it. */
export function listingFile(hosts: readonly string[], sha256: string, reach: Reach = {}): Promise<{ host: string; bytes: Uint8Array; type: string } | null> {
  return fetchFile([...hosts], sha256, { ...(reach.fetch && { fetch: reach.fetch }) })
}
