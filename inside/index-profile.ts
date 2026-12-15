// What an index says of one profile (README.md, Trust, What an index says of one profile): its numbers
// by profile id, `GET /v1/profiles/<id>`, and one page of reviews, about that profile id,
// `GET /v1/profiles/<id>/reviews`, or naming one listing, `GET /v1/listings/<folder>/<id>/reviews`,
// each after a cursor where given. One profile id or one listing a call, never a list: the app never
// asks an index about more than one of the person's own profiles by itself, so no call can.
//
// The index is the caller's, reached through its reach, as the index the app proves to is
// (index-lists.ts). Each id is checked for its form before it goes in an address, and each answer
// against what was asked (index-answers.ts): one that names another profile or listing, or is not
// in the form an index gives, is refused, as is an answer that is no answer.

import { idBytesOf } from '@foundationforest/hosts'

import { type About, type IndexProfile, type ListingNamed, type ReviewsPage, isProfileId, profileOf, reviewsOf } from './index-answers.ts'
import { IndexNotAnswered } from './index-lists.ts'
import { isListingId } from './listings.ts'
import type { Reach } from './send.ts'

/** The index refused what was asked, as a cursor it does not take: in its own words. */
export class IndexRefused extends Error {
  readonly why: string
  constructor(why: string) {
    super(`The index refused this: ${why}.`)
    this.name = 'IndexRefused'
    this.why = why
  }
}

/** How long a request to the index may take. */
const TIMEOUT_MS = 20_000

/** `path`, with `query`, asked of `index`: its JSON answer, or null for a 404. A 400 with the index's words is IndexRefused; anything else not a 200 with JSON, IndexNotAnswered. */
async function ask(index: string, path: string, query: URLSearchParams | null, reach: Reach): Promise<unknown> {
  let res: Response
  let body: unknown
  try {
    res = await (reach.fetch ?? fetch)(`${index}${path}${query ? `?${query}` : ''}`, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })
    body = await res.json()
  } catch (err) {
    throw new IndexNotAnswered((err as Error).message)
  }
  if (res.status === 404) return null
  const why = typeof body === 'object' && body !== null ? ((body as { why?: unknown; error?: unknown }).why ?? (body as { error?: unknown }).error) : undefined
  if (res.status === 400 && typeof why === 'string') throw new IndexRefused(why)
  if (res.status !== 200) throw new IndexNotAnswered(`${path} gave ${res.status}`)
  return body
}

/** A profile id, checked for its form before it goes in an address. */
function checkProfileId(profileId: string): void {
  if (!isProfileId(profileId)) throw new RangeError('This is not a profile id.')
}

/** A listing's folder and id, checked for their form before they go in an address. */
function checkListing(listing: ListingNamed): void {
  if (idBytesOf(listing.folder) === null || !isListingId(listing.id)) throw new RangeError('This is not a listing’s folder and id.')
}

/** What `index` says of the profile `profileId`: its numbers and whether it counts; null where it holds no proof that gives it. */
export async function profileAt(index: string, profileId: string, reach: Reach = {}): Promise<IndexProfile | null> {
  checkProfileId(profileId)
  const got = await ask(index, `/v1/profiles/${profileId}`, null, reach)
  if (got === null) return null
  const profile = profileOf(got, profileId)
  if (!profile) throw new IndexNotAnswered('it answered for another profile, or not as an index does')
  return profile
}

/** One page of reviews about `about`, after the cursor `after` where given. */
async function reviewsAt(index: string, about: About, path: string, after: string | undefined, reach: Reach): Promise<ReviewsPage> {
  const got = await ask(index, path, after === undefined ? null : new URLSearchParams({ after }), reach)
  if (got === null) throw new IndexNotAnswered(`${path} gave 404`)
  const page = reviewsOf(got, about)
  if (!page) throw new IndexNotAnswered('it answered with reviews about another profile or listing, or not as an index does')
  return page
}

/** One page of the reviews about the profile `profileId` at `index`, newest first, each writer's newest, with how many reports about it count. */
export async function reviewsAbout(index: string, profileId: string, after?: string, reach: Reach = {}): Promise<ReviewsPage & { profileId: string; reports: number }> {
  checkProfileId(profileId)
  return reviewsAt(index, { profileId }, `/v1/profiles/${profileId}/reviews`, after, reach) as Promise<ReviewsPage & { profileId: string; reports: number }>
}

/** One page of the reviews at `index` that name `listing`, newest first, each writer's newest. */
export async function reviewsNaming(index: string, listing: ListingNamed, after?: string, reach: Reach = {}): Promise<ReviewsPage & ListingNamed> {
  checkListing(listing)
  return reviewsAt(index, { folder: listing.folder, id: listing.id }, `/v1/listings/${listing.folder}/${listing.id}/reviews`, after, reach) as Promise<ReviewsPage & ListingNamed>
}
