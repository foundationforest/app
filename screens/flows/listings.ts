// A profile's own listings as its screens show them: read from its folder with the seed, the ones
// still waiting for the stock beside them (inside/waiting.ts), each listing's title, price and first
// photo, and a photo's bytes fetched from the folder's hosts through the inside, shown from a blob:
// address made here. Writing, editing and removing go through the inside as well.

import { type FileName, type Listing, type ListingRead, type WaitingListing, listingFile, newListingId, readListings, removeListing, sendWaiting, writeListingOrWait } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { priceWords } from '../ui.tsx'
import { keeper, named } from './profiles.ts'
import { waitsKeeper } from './waits.ts'

/** What a role's listings are called: an offer where it offers, else a request. */
export const listingWord = (label: string): 'offer' | 'request' => (named(label).offers ? 'offer' : 'request')

/** A listing's body as a row shows it: its title, its price in words, and its first photo. */
export function shownOf(l: Pick<ListingRead, 'body' | 'files'>): { title: string; price: string; photo: FileName | null } {
  const b = (l.body ?? {}) as Record<string, unknown>
  return {
    title: typeof b.title === 'string' && b.title !== '' ? b.title : 'A listing',
    price: priceWords(b.price as { amount?: string; currency?: string; per?: string } | undefined),
    photo: l.files.find((f) => f.type.startsWith('image/')) ?? null,
  }
}

/** A profile's listings and the ones of it still waiting: those whose time came are sent first, so they show as listings. */
export type Mine = { listings: ListingRead[]; waiting: WaitingListing[]; hosts: string[] }

/** The last read of each profile's listings this page load, so a listing opens to edit at once. */
const mine = new Map<string, Mine>()

export const lastMine = (label: string): Mine | undefined => mine.get(label)

export async function readMine(seed: Uint8Array, label: string): Promise<Mine> {
  const sent = await sendWaiting(seed, await keeper(seed), await waitsKeeper(seed)).catch(() => null)
  const read = await readListings(seed, label, HOSTS)
  const m = { listings: read.listings, waiting: (sent?.waiting ?? []).filter((w) => w.label === label), hosts: read.hosts }
  mine.set(label, m)
  return m
}

/** The listing written: a new one under a new id, an edited one under its own. Gives back when it goes up by, where it waits for the stock. */
export async function writeMine(seed: Uint8Array, label: string, id: string | null, listing: Listing): Promise<number | null> {
  const answer = await writeListingOrWait(seed, await keeper(seed), await waitsKeeper(seed), label, id ?? newListingId(), listing, HOSTS)
  return 'waiting' in answer ? answer.waiting.by : null
}

export async function removeMine(seed: Uint8Array, label: string, id: string): Promise<void> {
  await removeListing(seed, await keeper(seed), label, id, HOSTS)
}

/** The blob: address of each photo fetched this page load, by its hash: fetched once, kept while the page is open. */
const photos = new Map<string, Promise<string | null>>()

/** A listing's photo as an address an img shows, fetched from `hosts` through the inside; null where none gave it. */
export function photoUrl(hosts: readonly string[], file: FileName): Promise<string | null> {
  let url = photos.get(file.sha256)
  if (!url) {
    url = listingFile(hosts, file.sha256).then(
      (got) => (got ? URL.createObjectURL(new Blob([got.bytes as Uint8Array<ArrayBuffer>], { type: got.type })) : null),
      () => null,
    )
    photos.set(file.sha256, url)
  }
  return url
}

/** When a listing that waits goes up, in words: within the hour, or by its time. */
export function goingUp(by: number, now = Date.now()): string {
  if (by - now <= 60 * 60_000) return 'Going up within the hour'
  return `Going up by ${new Date(by).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
}
