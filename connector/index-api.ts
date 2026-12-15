// The index's API, as the connector asks it (services/index/README.md, Its API): one GET a request,
// at the index INDEX_URL names, through the connector's guard with the call's signal, as a host is
// read (tools.ts, forCall). The connector adds no search logic, so when the index changes, the
// connector does not. A folder id, a listing id and a profile id are checked for their form before
// they go in a path, and each answer is checked against what was asked before the AI sees it
// (index-answers.ts).

import { idBytesOf } from '@foundationforest/hosts'

import { isListingId } from '../inside/listings.ts'
import { type About, type Answer, DOWN, isProfileId, oneListing, pageOf, placesOf, profileOf, reviewsOf } from './index-answers.ts'
import { Plain } from './messages.ts'

export type { Answer }

/** The index whose listings the AI finds, unless INDEX_URL says another: the Forest Foundation's. */
export const INDEX_URL = 'https://index.forest.foundation'

/**
 * What the AI is told where the index holds no listing at a folder and id: removed, not read yet, or,
 * for about a second, changed, its old entry dropped before the new one is put.
 */
export const NO_LISTING = 'The index holds no listing with this folder and id now. It may be removed or not read yet; one changed a moment ago is back within a second.'

/** What `why: folder` means, as the index gives it: its folder does not count, or, for about a second, the listing waits to be worked out again after its folder changed. */
export const WHY_FOLDER = 'the profile behind it does not count at the index now, or the index is working the listing out again, for about a second'

/** The most hosts taken from the index's answer for one folder: each is then read, through the guard. */
export const MOST_HOSTS = 8

/** `folder` and `id` checked for their form before either goes in a path: a folder id is 32 bytes in base58, a listing id one path segment. */
export function checkIds(folder: string, id?: string): void {
  if (idBytesOf(folder) === null) throw new Plain('This is not a folder id: give the folder as search_listings or read_listing gave it.')
  if (id !== undefined && !isListingId(id)) throw new Plain('This is not a listing id: give the id as search_listings or read_listing gave it.')
}

/** `id` checked for its form before it goes in a path: a profile id, as a listing or a review gives it. */
export function checkProfileId(id: string): void {
  if (!isProfileId(id)) throw new Plain('This is not a profile id: give it as search_listings, read_listing or read_reviews gave it.')
}

/**
 * `path`, with `query`, asked of the index at `index`: its answer. A 400 comes back as Plain in the
 * index's own words, `why` where it gives one, naming `what` was refused; a 404 as `unknown`, for the caller to say what was not
 * found; anything else that is not a JSON object, as Plain that the index did not answer.
 */
async function ask(get: typeof fetch, index: string, path: string, query?: URLSearchParams, what = 'request'): Promise<Answer | 'unknown'> {
  const url = new URL(path, index)
  if (query) url.search = query.toString()
  let res: Response
  let body: unknown
  try {
    res = await get(url, { headers: { accept: 'application/json' } })
    body = await res.json()
  } catch {
    throw new Plain(DOWN)
  }
  const said = typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Answer) : null
  if (res.status === 404) return 'unknown'
  if (res.status === 400 && said) {
    const words = typeof said.why === 'string' ? said.why : typeof said.error === 'string' ? said.error : null
    if (words) throw new Plain(`The index refused this ${what}: ${words}`)
  }
  if (res.status !== 200 || !said) throw new Plain(DOWN)
  return said
}

/** The markets the index's shapes hold, with how many listings each lists on each side: `GET /v1/markets`. */
export async function marketsAt(get: typeof fetch, index: string): Promise<Answer> {
  const got = await ask(get, index, '/v1/markets')
  if (got === 'unknown') throw new Plain(DOWN)
  return got
}

/** The filters a search takes, each as the index takes it, passed as they are. */
export type Filters = { market?: string; side?: string; q?: string; where?: string; when?: string; folder?: string; order?: string; fields?: { [name: string]: string }; after?: string }

/** One page of a search, `GET /v1/listings`: the filters given, each `fields` one as `f.<name>`, and the index's page as it answers it, checked against them, its cursor with it. */
export async function searchAt(get: typeof fetch, index: string, filters: Filters): Promise<Answer> {
  const query = new URLSearchParams()
  for (const name of ['market', 'side', 'q', 'where', 'when', 'folder', 'order'] as const) if (filters[name] !== undefined) query.set(name, filters[name])
  for (const [name, answer] of Object.entries(filters.fields ?? {})) query.set(`f.${name}`, answer)
  if (filters.after !== undefined) query.set('after', filters.after)
  const got = await ask(get, index, '/v1/listings', query, 'search')
  if (got === 'unknown') throw new Plain(DOWN)
  return pageOf(got, filters)
}

/** One listing whole, listed or not, with why not: `GET /v1/listings/<folder>/<id>`; null where the index holds none. */
export async function listingAt(get: typeof fetch, index: string, folder: string, id: string): Promise<Answer | null> {
  checkIds(folder, id)
  const got = await ask(get, index, `/v1/listings/${folder}/${id}`)
  return got === 'unknown' ? null : oneListing(got, folder, id)
}

/** What the index says of one profile: `GET /v1/profiles/<profile id>`, its numbers and whether it counts; null where it holds no proof that gives it. */
export async function profileAt(get: typeof fetch, index: string, profileId: string): Promise<Answer | null> {
  checkProfileId(profileId)
  const got = await ask(get, index, `/v1/profiles/${profileId}`)
  return got === 'unknown' ? null : profileOf(got, profileId)
}

/** One page of reviews, after the cursor `after`: about a profile, `GET /v1/profiles/<profile id>/reviews`, or naming a listing, `GET /v1/listings/<folder>/<id>/reviews`. */
export async function reviewsAt(get: typeof fetch, index: string, about: About, after?: string): Promise<Answer> {
  if ('profileId' in about) checkProfileId(about.profileId)
  else checkIds(about.folder, about.id)
  const path = 'profileId' in about ? `/v1/profiles/${about.profileId}/reviews` : `/v1/listings/${about.folder}/${about.id}/reviews`
  const got = await ask(get, index, path, after === undefined ? undefined : new URLSearchParams({ after }), 'page of reviews')
  if (got === 'unknown') throw new Plain(DOWN)
  return reviewsOf(got, about)
}

/** Places whose names start with `words`, the best first, for picking where to search: `GET /v1/places?q=<words>`. */
export async function placesAt(get: typeof fetch, index: string, words: string): Promise<Answer> {
  const got = await ask(get, index, '/v1/places', new URLSearchParams({ q: words }))
  if (got === 'unknown') throw new Plain(DOWN)
  return placesOf(got)
}

/** Where a folder is, as the index read its profile entry last: its first MOST_HOSTS hosts, or null where it holds none. `GET /v1/folders/<folder>`. */
export async function hostsAt(get: typeof fetch, index: string, folder: string): Promise<string[] | null> {
  checkIds(folder)
  const got = await ask(get, index, `/v1/folders/${folder}`)
  if (got === 'unknown') return null
  if (got.folder !== folder) throw new Plain(DOWN)
  const hosts = (got.profile as { hosts?: unknown } | null | undefined)?.hosts
  return Array.isArray(hosts) && hosts.length && hosts.every((h) => typeof h === 'string') ? (hosts as string[]).slice(0, MOST_HOSTS) : null
}
