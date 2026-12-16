// What an index says of one profile (inside/index-profile.ts), for a profile's own page and its
// Reviews, and for the page of the person someone is talking with: its rating and the reviews about
// it, by its profile id. One profile a call, and only when the person opens that page: the app never
// asks an index about several of the person's own profiles at once, so Home shows none. The other
// person's profile id is the one a verification proof in their folder shows under a key trusted here
// (inside/README.md, About whom); with none, their page shows no rating. Each answer is kept for this page
// load: opening the page again asks nothing.

import { profileId } from '@foundationforest/keys'

import { type IndexProfile, type ReviewsPage, profileAt, readVerificationProofs, reviewsAbout, trustedOf } from '../../inside/index.ts'
import { HOSTS, INDEX } from '../config.ts'
import { theOffer } from './checks.ts'

const profiles = new Map<string, Promise<IndexProfile | null>>()
const reviews = new Map<string, Promise<ReviewsPage>>()

/** What the index says of `id`; null where it holds no proof that gives it. */
function standingOf(id: string): Promise<IndexProfile | null> {
  let got = profiles.get(id)
  if (!got) {
    got = profileAt(INDEX, id)
    profiles.set(id, got)
    got.catch(() => profiles.delete(id))
  }
  return got
}

/** The first page of reviews about `id`, the newest first. */
export function reviewsOf(id: string): Promise<ReviewsPage> {
  let got = reviews.get(id)
  if (!got) {
    got = reviewsAbout(INDEX, id)
    reviews.set(id, got)
    got.catch(() => reviews.delete(id))
  }
  return got
}

/** The profile id of the person's own profile `label`. */
export const myId = (seed: Uint8Array, label: string): Promise<string> => profileId(seed, label)

/** What the index says of the person's own profile `label`. */
export const myStanding = async (seed: Uint8Array, label: string): Promise<IndexProfile | null> => standingOf(await myId(seed, label))

/** What the other person's folder shows: the label it states, the strongest check its verification proofs hold under a key trusted here, face or ID, and the profile id they show. */
export type Theirs = { label: string | null; check: 'face' | 'ID' | null; id: string | null }

const theirs = new Map<string, Promise<Theirs>>()

/** `folder`'s verification proofs, read at `hosts` and ours and checked once this page load (inside/README.md, About whom). */
export function theirFolder(folder: string, hosts: readonly string[]): Promise<Theirs> {
  let got = theirs.get(folder)
  if (!got) {
    got = (async () => {
      const offer = await theOffer()
      const read = await readVerificationProofs(folder, [...new Set([...HOSTS, ...hosts])], trustedOf(offer))
      const held = read.proofs.filter((p) => p.checks && p.trusted !== null)
      const check = held.some((p) => p.key === offer.strong.key || p.key === offer.id.key) ? 'ID' : held.some((p) => p.key === offer.face.key) ? 'face' : null
      return { label: read.label ?? null, check, id: held.find((p) => p.profileId !== undefined)?.profileId ?? null }
    })()
    theirs.set(folder, got)
    got.catch(() => theirs.delete(folder))
  }
  return got
}

/** What the index says of the person with the profile id `id`, and its first page of reviews. */
export async function theirStanding(id: string): Promise<{ standing: IndexProfile | null; reviews: ReviewsPage }> {
  const [standing, page] = await Promise.all([standingOf(id), reviewsOf(id)])
  return { standing, reviews: page }
}

/** A rating as the boards write it: one decimal. */
export const ratingWords = (value: number): string => value.toFixed(1)

/** A count of reviews in words. */
export const reviewsWords = (count: number): string => (count === 1 ? '1 review' : `${count} reviews`)
