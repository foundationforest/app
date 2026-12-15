// A market profile's listings: each an entry at listing/<id> in the profile's own folder, holding what
// its market's shape asks (format/README.md, What entries hold), with any photo a file beside its body.
// A copy is taken first, and that copy is checked and written. Checked before anything is sent, each
// answer with the format's own checkAnswer and the whole with its checkEntry, files included, every
// file given named by a photo, and every file given a JPEG or a PNG with nothing beside its picture,
// since a listing is public (photo-details.ts); written with the app's key, paid from the folder's
// balance, and funded from the stock only where its host refuses the write for lack of credits
// (writePaid, funding.ts); removed by a delete at its path; and read back from the folder, each
// checked again. An AI app writes and removes them the same way with the access key handed to it
// (writeEntriesAs), paid from the folder's balance alone: it funds nothing. See README.md, Listings.

import { type Body, type FileName, type Writer, fetchFile, fileOf, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'
import { hex } from '@scure/base'

import type { Keeper } from './credits.ts'
import { type Change, type FileGiven, NotStarted, type Written, writeEntriesAs } from './folders.ts'
import { type PaidWrite, writePaid } from './funding.ts'
import { listingFields, shapes } from './markets.ts'
import { photoWrong } from './photo-details.ts'
import { type Failed, NotAnswered, readFolderAt } from './read.ts'
import type { Reach } from './send.ts'

/** The first segment of a listing's path: `listing/<id>`. */
export const LISTING = 'listing'

/** A listing's id: one path segment, as hosts spells one. */
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/

/** A new listing's id: 16 random bytes as 32 lowercase hex characters. Keep it before the first write, so a write tried again after a lost answer is the same listing. */
export function newListingId(): string {
  return hex.encode(crypto.getRandomValues(new Uint8Array(16)))
}

/**
 * A listing as written: its answers by field name, as its market asks them (listingFields), and the
 * files its photos name: `kept`, ones its hosts hold already, named again and not sent, then `files`,
 * in order, uploaded.
 */
export type Listing = { body: Body; kept?: readonly FileName[]; files?: readonly FileGiven[] }

/** The listing does not fit its market, or this is no place for one: nothing was sent or paid. `why` is the format's own words where its check said it. */
export class ListingRefused extends Error {
  readonly why: string
  constructor(why: string) {
    super(`This listing does not fit: ${why}.`)
    this.name = 'ListingRefused'
    this.why = why
  }
}

/**
 * A photo given that cannot go in a public listing as it is (photoWrong): not a JPEG or a PNG, or one
 * that still carries more than its picture, such as Exif with where it was taken. Nothing was sent or
 * paid. `sha256` names the photo; readyPhoto makes one that goes.
 */
export class PhotoRefused extends ListingRefused {
  readonly sha256: string
  constructor(sha256: string, why: string) {
    super(why)
    this.message = `This photo cannot go in a public listing: ${why}. Nothing was sent or paid.`
    this.name = 'PhotoRefused'
    this.sha256 = sha256
  }
}

/** A listing written or removed: the entries sent (none when every host held it already), what the hosts made of them, the hosts not read, and the millionths funded at each host. */
export type ListingWritten = PaidWrite

/** Why `label` is no place for a listing, or null: never the Profiles folder, and only a market profile the shapes name. */
function placeWrong(label: string): string | null {
  if (label === '') return 'the Profiles folder holds no listing: a listing is a market profile’s'
  // An empty listing fits any market profile: what is left to refuse is the label itself, in the format's words.
  return shapes.checkEntry(label, 'listing', {}, [])
}

/** Whether `id` is a listing's id: one path segment, as hosts spells one. */
export const isListingId = (id: unknown): id is string => typeof id === 'string' && ID.test(id)

/** `id` checked as one path segment: a programmer's mistake otherwise. */
function pathOf(id: string): string {
  if (!isListingId(id)) throw new Error('A listing’s id is one path segment: [a-z0-9][a-z0-9._-], at most 64 characters.')
  return `${LISTING}/${id}`
}

/**
 * Why `body`, naming `files`, does not fit as a listing in the market profile `label`, in the format's
 * words, or null. First each answer of a field the market asks, by the format's checkAnswer, every
 * answer that does not fit said at once; then, where each fits, the whole by its checkEntry: what is
 * missing, a field it does not ask, and whether each photo names one of the files.
 */
export function listingWrong(label: string, body: unknown, files: readonly FileName[]): string | null {
  const wrong = placeWrong(label)
  if (wrong) return wrong
  if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
    const answers = body as { [name: string]: unknown }
    const said: string[] = []
    for (const field of shapes.ask(label, LISTING)) {
      if (!Object.hasOwn(answers, field.name)) continue
      const given = answers[field.name]
      // A field of several answers is checked one answer at a time: checkAnswer checks one.
      for (const answer of field.several && Array.isArray(given) ? given : [given]) {
        const why = shapes.checkAnswer(field, answer, LISTING)
        if (why) {
          said.push(why)
          break
        }
      }
    }
    if (said.length) return said.join('; ')
  }
  return shapes.checkEntry(label, LISTING, body, files)
}

/**
 * The change that writes `listing` at `id` in the market profile `label`: a copy of its body and
 * files, taken first, so what is checked is what is written, whatever the caller changes after. It
 * must fit (listingWrong), and every file must be named by a photo: ListingRefused otherwise; and
 * every file given must be a photo with nothing beside its picture: PhotoRefused otherwise. Nothing
 * is sent either way. Files `kept` are not sent, so not read.
 */
export function listingChange(label: string, id: string, listing: Listing): { change: Change; names: FileName[] } {
  const { body, kept } = structuredClone({ body: listing.body, kept: [...(listing.kept ?? [])] })
  // Each file's bytes into a buffer of their own (structuredClone would keep a SharedArrayBuffer shared); what is no bytes stays, for fileOf to refuse.
  const files = (listing.files ?? []).map((f) => ({ bytes: f.bytes instanceof Uint8Array ? new Uint8Array(f.bytes) : f.bytes, type: f.type }))
  const path = pathOf(id)
  const wrong = placeWrong(label)
  if (wrong) throw new ListingRefused(wrong)
  let names: FileName[]
  try {
    names = [...kept, ...files.map((f) => fileOf(f.bytes, f.type))]
  } catch (err) {
    throw new ListingRefused((err as Error).message)
  }
  const why = listingWrong(label, body, names)
  if (why) throw new ListingRefused(why)
  const unnamed = unnamedFile(label, body, names)
  if (unnamed) throw new ListingRefused(`no photo names the file ${unnamed}`)
  files.forEach((f, i) => {
    const wrong = photoWrong(f.bytes, f.type)
    if (wrong) throw new PhotoRefused(names[kept.length + i]!.sha256, wrong)
  })
  return { change: { path, body, ...(kept.length && { kept }), ...(files.length && { files }) }, names }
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

/** The delete that removes the listing `id` from the market profile `label`. */
function removal(label: string, id: string): Change {
  const path = pathOf(id)
  const wrong = placeWrong(label)
  if (wrong) throw new ListingRefused(wrong)
  return { path, body: null }
}

/**
 * The listing `id` written in the market profile `label`, from the seed: a new one, or a change, which
 * writes the same id again. Its copy is checked first (listingChange: ListingRefused, with nothing
 * sent). Then the write is tried, and funded only where a host refuses it for lack of credits
 * (writePaid). A listing the host holds already, as it is, is not written again, and its files are
 * offered again, which a host that has them takes at no charge: on one host, a write tried again
 * after its answer was lost pays once. A file no host took once the entry is written is
 * FileNotTaken: the listing is written, and that file is not, or, where a host did not answer, not
 * known to be. So is anything that fails after it, funding included, with what failed as its cause.
 */
export async function writeListing(seed: Uint8Array, keeper: Keeper, label: string, id: string, listing: Listing, hosts: readonly string[], reach: Reach = {}): Promise<ListingWritten> {
  const { change, names } = listingChange(label, id, listing)
  return writePaid(seed, keeper, label, [change], names, hosts, reach)
}

/** The listing `id` removed from the market profile `label`: a delete at its path, paid as a write is (writeListing). Removing it again writes nothing. */
export async function removeListing(seed: Uint8Array, keeper: Keeper, label: string, id: string, hosts: readonly string[], reach: Reach = {}): Promise<ListingWritten> {
  return writePaid(seed, keeper, label, [removal(label, id)], [], hosts, reach)
}

/**
 * The listing `id` written in the market profile `label` with `writer`, an access key its folder lists
 * with `write`: checked as writeListing checks it, then paid from the folder's balance alone. Where a
 * host refuses it for lack of credits, NotTaken stands (refusedForCredits): nothing funds it here.
 */
export function writeListingAs(writer: Writer, label: string, id: string, listing: Listing, hosts: readonly string[], reach: Reach = {}): Promise<Written> {
  const { change } = listingChange(label, id, listing)
  return writeEntriesAs(writer, [change], hosts, reach)
}

/** The listing `id` removed from the market profile `label` with `writer`, paid as writeListingAs pays. */
export function removeListingAs(writer: Writer, label: string, id: string, hosts: readonly string[], reach: Reach = {}): Promise<Written> {
  return writeEntriesAs(writer, [removal(label, id)], hosts, reach)
}

/** A listing read from its folder: its id, its body, the files it names, its time, and why it does not fit its market, or null when it does. */
export type ListingRead = { id: string; body: unknown; files: FileName[]; time: number; why: string | null }

/** A market profile's own listings, as readListings gives them. */
export type ListingsRead = { listings: ListingRead[]; hosts: string[]; failed: Failed[] }

/**
 * The market profile `label`'s own listings, from its folder at `hosts` and every host it names, the
 * newest first, each checked with the format's checkEntry: one that does not fit is given with why,
 * never left out. A removed one is not given. With them, the hosts the folder names, for its files,
 * and the hosts that did not answer. NotStarted when no host holds the folder started; NotAnswered
 * when none that holds it answered.
 */
export async function readListings(seed: Uint8Array, label: string, hosts: readonly string[], reach: Reach = {}): Promise<ListingsRead> {
  const wrong = placeWrong(label)
  if (wrong) throw new ListingRefused(wrong)
  return readListingsAt(folderIdOf((await mainKey(seed, label)).publicKey), label, hosts, reach)
}

/** The listings of the folder `folder`, a market profile labelled `label`, read as readListings reads them: what an AI app reads with the folder its key was handed for. */
export async function readListingsAt(folder: string, label: string, hosts: readonly string[], reach: Reach = {}): Promise<ListingsRead> {
  const wrong = placeWrong(label)
  if (wrong) throw new ListingRefused(wrong)
  const read = await readFolderAt(folder, hosts, reach, [LISTING])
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
