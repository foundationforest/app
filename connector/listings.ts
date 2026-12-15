// What the listing tools do (README.md, Connecting an AI app). list_markets, search_listings,
// read_listing and find_places ask the index (index-api.ts) and give back what it answers, checked
// against what was asked (index-answers.ts): other people's listings, with their folder ids, profile
// ids and photo links, are what the index publishes for anyone. my_listings, post_listing, change_listing and remove_listing act in a shared market
// profile's own folder, with the access key the person handed this connection, on the inside's own
// listings code (inside/listings.ts), as the app does with its key: each answer is checked with the
// format's checkAnswer and the whole with its checkEntry before anything is sent, and the format's
// words go back to the AI. A write is paid from that profile's own balance at its hosts; the
// connector funds nothing. Photos are added in the Forest app.
//
// A write says nothing was done only where nothing was sent, or every host it went to answered and
// said no. After any other failure once it was sent, a 502 or an empty answer among them, it says the
// listing may be there, and that my_listings shows whether, before trying again.

import type { Body } from '@foundationforest/hosts'

import type { Asked } from '../format/shapes.ts'
import { Closed, NoRight, NotStarted, NotTaken } from '../inside/folders.ts'
import { priceRefused, refusedForCredits } from '../inside/funding.ts'
import { shortOfCredits } from './short.ts'
import { type ListingRead, ListingRefused, newListingId, readListingsAt, removeListingAs, writeListingAs } from '../inside/listings.ts'
import { listingFields } from '../inside/markets.ts'
import { NotAnswered } from '../inside/read.ts'
import { type Answer, type Filters, listingAt, marketsAt, placesAt, searchAt } from './index-api.ts'
import { RowGone } from './kept.ts'
import { type Asks, Plain, sharedOf, speakerOf } from './messages.ts'

/** The fetch an index request goes through: the call's, through the guard. */
const getOf = (a: Asks): typeof fetch => a.reach.fetch ?? fetch

/** What a role is asked for a listing, as this connection's shapes ask it, or null where they do not know the role. */
function fieldsOf(label: string): Asked[] | null {
  try {
    return listingFields(label)
  } catch {
    return null
  }
}

/**
 * list_markets: the markets and their roles, as the index gives them. With `market`, that market's
 * entry, and what each of its roles is asked for a listing, from the shapes this connection is built
 * with: all of them at once would be some 185 KB.
 */
export async function listMarkets(a: Asks, market?: string): Promise<Answer> {
  const all = await marketsAt(getOf(a), a.index)
  if (market === undefined) return all
  const markets = Array.isArray(all.markets) ? (all.markets as Array<{ name?: unknown; roles?: unknown }>) : []
  const found = markets.find((m) => m.name === market)
  if (!found) throw new Plain(`The index holds no market named ${JSON.stringify(market)}: list_markets without market names them.`)
  const roles = (Array.isArray(found.roles) ? (found.roles as Array<{ role?: unknown }>) : []).map((r) => r.role).filter((r): r is string => typeof r === 'string')
  return { shapes: all.shapes, market: found, fields: Object.fromEntries(roles.map((role) => [role, fieldsOf(`${market}/${role}`)])) }
}

/** search_listings: one page of the index's search, the filters passed as they are, its answer given back as it is, once checked against them. */
export function searchListings(a: Asks, filters: Filters): Promise<Answer> {
  return searchAt(getOf(a), a.index, filters)
}

/** find_places: the places whose names start with `words`, as the index finds them, for search_listings's `where`. */
export function findPlaces(a: Asks, words: string): Promise<Answer> {
  return placesAt(getOf(a), a.index, words)
}

/** read_listing: one listing whole, from the index, listed or not, with why not. */
export async function readListing(a: Asks, folder: string, id: string): Promise<Answer> {
  const got = await listingAt(getOf(a), a.index, folder, id)
  if (!got) throw new Plain('The index holds no listing with this folder and id.')
  return got
}

/** The most listings my_listings gives a call: the newest. */
export const MOST_LISTINGS = 100

/** A listing of the profile's own, as the AI sees it. */
export type Mine = { id: string; time: string; answers: unknown; photos: number; fits: boolean; why?: string }

/** The shared market profile's own listings, from its folder: ListingRefused said plainly, where its label names no market profile the shapes know. */
async function ownListings(a: Asks, label: string): Promise<{ label: string; listings: ListingRead[] }> {
  const s = sharedOf(a.shared, label)
  try {
    return { label: s.label, listings: (await readListingsAt(s.folder, s.label, s.hosts, a.reach)).listings }
  } catch (err) {
    if (err instanceof ListingRefused) throw new Plain(`No listing goes in this profile: ${err.why}.`)
    throw err
  }
}

/** my_listings: the shared market profile's own listings, read from its folder, the newest MOST_LISTINGS, each with whether it fits its market, and why where it does not; and how many older ones are not given. */
export async function myListings(a: Asks, label: string): Promise<{ profile: string; listings: Mine[]; more: number }> {
  const own = await ownListings(a, label)
  const listings = own.listings
    .slice(0, MOST_LISTINGS)
    .map((l): Mine => ({ id: l.id, time: new Date(l.time).toISOString(), answers: l.body, photos: l.files.length, fits: l.why === null, ...(l.why !== null && { why: l.why }) }))
  return { profile: own.label, listings, more: own.listings.length - listings.length }
}

/** Refused where `answers` holds an answer to a photo field of the profile's market: photos are added in the Forest app. */
function noPhotos(label: string, answers: { [name: string]: unknown }): void {
  const photos = (fieldsOf(label) ?? []).filter((f) => f.type === 'photo' && Object.hasOwn(answers, f.name)).map((f) => f.name)
  if (photos.length) throw new Plain(`A listing’s photos are added and removed in the Forest app: leave out ${photos.join(' and ')}. Nothing was sent.`)
}

/** Whether every host the write went to answered as a host answers, and said no to it (NotTaken's `known`): then nothing is stored anywhere. A 502, or an answer with no result, says nothing of what the host did. */
const allSaidNo = (err: unknown): boolean => err instanceof NotTaken && err.known

/** `work`, a listing written, its errors said plainly: what does not fit, in the format's words; out of credits; and, where it may have been stored, that my_listings shows whether. */
async function writing(label: string, done: 'posted' | 'changed' | 'removed', id: string, work: () => Promise<unknown>): Promise<void> {
  try {
    await work()
  } catch (err) {
    if (err instanceof ListingRefused) throw new Plain(`This listing does not fit: ${err.why}. Nothing was ${done}.`)
    if (allSaidNo(err) && refusedForCredits(err)) throw new Plain(shortOfCredits(label, priceRefused(err), `Nothing was ${done}.`))
    if (allSaidNo(err)) throw new Plain(`The host refused this, and nothing was ${done}: try again later.`)
    if (err instanceof NotAnswered) throw new Plain(`This profile’s hosts did not answer, and nothing was ${done}: try again later.`)
    if (err instanceof NoRight || err instanceof NotStarted || err instanceof Closed || err instanceof Plain || err instanceof RowGone) throw err
    throw new Plain(`The listing may have been ${done}: a host did not answer as it should. my_listings shows whether listing ${id} was, before trying again.`)
  }
}

/** post_listing: a new listing in the shared market profile `label`, its answers by field name: its id. */
export async function postListing(a: Asks, label: string, answers: { [name: string]: unknown }): Promise<{ posted: true; profile: string; id: string }> {
  const s = sharedOf(a.shared, label)
  noPhotos(s.label, answers)
  const me = await speakerOf(s)
  const id = newListingId()
  await writing(s.label, 'posted', id, () => writeListingAs(me, s.label, id, { body: answers as Body }, s.hosts, a.reach))
  return { posted: true, profile: s.label, id }
}

/** The listing `id` of the shared market profile `label`, read from its folder: refused plainly where it has none. */
async function ownListing(a: Asks, label: string, id: string): Promise<ListingRead> {
  const found = (await ownListings(a, label)).listings.find((l) => l.id === id)
  if (!found) throw new Plain(`This profile has no listing ${JSON.stringify(id)}: my_listings names them.`)
  return found
}

/** change_listing: the listing `id` written again, each answer given in place of its field's, null removing it, the rest as they were, its photos named again. */
export async function changeListing(a: Asks, label: string, id: string, answers: { [name: string]: unknown }): Promise<{ changed: true; profile: string; id: string }> {
  const s = sharedOf(a.shared, label)
  noPhotos(s.label, answers)
  const me = await speakerOf(s)
  const old = await ownListing(a, s.label, id)
  // A locked one, or one whose body is no object, cannot be read here: writing over it would lose it.
  if (typeof old.body !== 'object' || old.body === null || Array.isArray(old.body)) throw new Plain(`Listing ${id} cannot be read here, so it is changed only in the Forest app. Nothing was changed.`)
  const body: { [name: string]: unknown } = { ...(old.body as object) }
  for (const [name, answer] of Object.entries(answers)) {
    if (answer === null) delete body[name]
    else body[name] = answer
  }
  await writing(s.label, 'changed', id, () => writeListingAs(me, s.label, id, { body: body as Body, ...(old.files.length && { kept: old.files }) }, s.hosts, a.reach))
  return { changed: true, profile: s.label, id }
}

/** remove_listing: the listing `id` deleted from the profile's folder. */
export async function removeListing(a: Asks, label: string, id: string): Promise<{ removed: true; profile: string; id: string }> {
  const s = sharedOf(a.shared, label)
  const me = await speakerOf(s)
  await ownListing(a, s.label, id)
  await writing(s.label, 'removed', id, () => removeListingAs(me, s.label, id, s.hosts, a.reach))
  return { removed: true, profile: s.label, id }
}
