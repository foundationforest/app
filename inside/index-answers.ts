// What an index says of one profile, checked against what was asked (services' index/README.md, Its
// API): its numbers by profile id, and a page of reviews about a profile id or naming a listing. Each
// check gives what the answer says, picked field by field, or null where it names another profile or
// listing than the one asked, or is not in the form the index's API gives; what null means is the
// caller's to say. The app's inside (index-profile.ts) and the connector's tools use these same
// checks.
//
// A profile is picked: its numbers, whether it counts, and a People profile's connections, reports
// and Judgment. The folders that show it, a list with no bound, are left out. A review is picked too:
// its writer's and its subject's profile ids, its time, score, words and listing, whether it counts,
// why not, and the format's words. Its subject, giver and path name folders, the person's own among
// them where the review is about them, and are left out. Pages are bounded: an answer with more on a
// page than the most an index of ours gives is refused, since a cut page would skip what its cursor
// passed.

import { idBytesOf } from '@foundationforest/hosts'
import { profileIdNumber } from '@foundationforest/keys'

import { isListingId } from './listings.ts'

/** The most reviews a page may hold: ours gives 20. */
export const MOST_REVIEWS = 100

/** An index's numbers for one profile, each null where it has none: as a listing's `by` and a profile's answer give them. */
export type By = { confidence: number | null; trust: number | null; voice: number | null; tag: 'new' | 'outdated' | null; rating: { value: number; count: number } | null }

/** What an index says of one profile: its numbers, whether it counts there, and, for People, its connected voices, reports and Judgment where the index gives them. */
export type IndexProfile = { profileId: string; counts: boolean } & By & { connections?: number | null; reports?: number | null; judgment?: number | null }

/** A listing, by its folder and id. */
export type ListingNamed = { folder: string; id: string }

/** One review: its writer's profile id, the profile id it is about, when it was written (ms), whether it counts and why not, the format's words where it does not fit, its score, words and listing. */
export type Review = { writer: string | null; about: string | null; time: number; counts: boolean; why: string | null; says: string | null; score: string | null; text: string | null; listing: ListingNamed | null }

/** Whose reviews are asked: a profile's, by its profile id, or a listing's, by its folder and id. */
export type About = { profileId: string } | ListingNamed

/** A page of reviews, newest first, with the cursor after it, null at the end; about a profile, how many reports about it count. */
export type ReviewsPage = ({ profileId: string; reports: number } | ListingNamed) & { reviews: Review[]; cursor: string | null }

type Answer = { [key: string]: unknown }

const isObject = (v: unknown): v is Answer => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string'
const textOrNull = (v: unknown): v is string | null => v === null || isText(v)
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0
/** Whether `v` is a folder id: 32 bytes in base58. */
export const isFolder = (v: unknown): v is string => isText(v) && idBytesOf(v) !== null

/** Whether `v` is a profile id: 32 bytes in base58 that spell a number below BN254's r, in its one spelling (keys' own check). */
export function isProfileId(v: unknown): v is string {
  try {
    profileIdNumber(v as string)
    return true
  } catch {
    return false
  }
}

/** An answer that is not what was asked, thrown inside a check and caught at its edge, which gives null. */
class Wrong extends Error {}
const wrong = (): never => {
  throw new Wrong()
}
/** `check` run: its answer, or null where it found the answer wrong. */
function orNull<T>(check: () => T): T | null {
  try {
    return check()
  } catch (err) {
    if (err instanceof Wrong) return null
    throw err
  }
}

/** A number from 0 to 100, or null: confidence, trust, voice and Judgment as an index shows them. */
const isShare = (v: unknown) => v === null || (typeof v === 'number' && v >= 0 && v <= 100)
/** A number from 0 up, or null: a People profile's connected voices and reports. */
const isWeight = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0)
const isRating = (v: unknown) => v === null || (isObject(v) && typeof v.value === 'number' && v.value >= 1 && v.value <= 10 && Number.isSafeInteger(v.count) && (v.count as number) >= 1)

/** The five numbers `v` holds, each checked, one left out read as null: none at all where `v` is undefined. */
function numbers(v: unknown): By {
  if (v === undefined) v = {}
  if (!isObject(v)) return wrong()
  const [confidence, trust, voice, tag, rating] = (['confidence', 'trust', 'voice', 'tag', 'rating'] as const).map((name) => v[name] ?? null)
  if (!isShare(confidence) || !isShare(trust) || !isShare(voice) || !(tag === null || tag === 'new' || tag === 'outdated') || !isRating(rating)) return wrong()
  return { confidence, trust, voice, tag, rating } as By
}

/** A listing's `by` as an index gives it, each number checked, every one null where it gives none; null where one is out of its form. */
export const byOf = (v: unknown): By | null => orNull(() => numbers(v))

/** What an index says of one profile, as asked by `profileId`: it must name it. */
export function profileOf(v: unknown, profileId: string): IndexProfile | null {
  return orNull(() => {
    if (!isObject(v) || v.profileId !== profileId || typeof v.counts !== 'boolean') return wrong()
    const people: { connections?: number | null; reports?: number | null; judgment?: number | null } = {}
    for (const [name, fits] of [['connections', isWeight], ['reports', isWeight], ['judgment', isShare]] as const) {
      if (v[name] === undefined) continue
      if (!fits(v[name])) wrong()
      people[name] = v[name] as number | null
    }
    return { profileId, counts: v.counts, ...numbers(v), ...people }
  })
}

/** A listing named as a review names one, or null. */
const listingNamed = (v: unknown): ListingNamed | null => {
  if (v === null) return null
  return isObject(v) && isFolder(v.folder) && isText(v.id) && isListingId(v.id) ? { folder: v.folder, id: v.id } : wrong()
}

/** One review of a page, checked against what was asked: about that profile id, or naming that listing. */
function reviewOf(v: unknown, about: About): Review {
  if (!isObject(v) || v.kind !== 'review' || !Number.isSafeInteger(v.time) || typeof v.counts !== 'boolean' || !textOrNull(v.why) || !textOrNull(v.says)) return wrong()
  if (!(v.writer === null || isProfileId(v.writer)) || !(v.about === null || isProfileId(v.about))) return wrong()
  const listing = listingNamed(v.listing ?? null)
  if ('profileId' in about ? v.about !== about.profileId : listing?.folder !== about.folder || listing.id !== about.id) return wrong()
  const body = isObject(v.body) ? v.body : {}
  return {
    writer: v.writer,
    about: v.about,
    time: v.time as number,
    counts: v.counts,
    why: v.why,
    says: v.says,
    score: isText(body.score) ? body.score : null,
    text: isText(body.text) ? body.text : null,
    listing,
  }
}

/** A page of reviews, as asked by `about`: at most MOST_REVIEWS, each about that profile id or naming that listing; for a profile, how many reports about it count. */
export function reviewsOf(v: unknown, about: About): ReviewsPage | null {
  return orNull(() => {
    if (!isObject(v) || !Array.isArray(v.reviews) || v.reviews.length > MOST_REVIEWS || !textOrNull(v.cursor)) return wrong()
    const reviews = v.reviews.map((r) => reviewOf(r, about))
    if ('profileId' in about) return v.profileId === about.profileId && isCount(v.reports) ? { profileId: about.profileId, reports: v.reports, reviews, cursor: v.cursor } : wrong()
    return v.folder === about.folder && v.id === about.id ? { folder: about.folder, id: about.id, reviews, cursor: v.cursor } : wrong()
  })
}
