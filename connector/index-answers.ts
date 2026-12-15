// What the index answers, checked against what was asked and bounded before the AI sees it
// (README.md, Its tools, The index). An answer that names another listing, folder or profile id than
// the one asked, or that is not in the form the index's API gives (services/index/README.md, Its
// API), is refused whole: the index did not answer as it should, and nothing is spent. What it holds
// beyond the fields checked passes as the index gave it, so a field the index adds reaches the AI with
// no change here; but a profile and its reviews are picked, field by field, since the index's own
// answers for them list folders the AI never needs, the person's own among them.
//
// A listing's `by`, the index's numbers for the profile behind it, reads as every field null where
// the index gives none, or leaves a field out. Pages are bounded: an answer with more on a page than
// the most an index of ours would give is refused, since a cut page would skip what its cursor passed.
// The places a find gives are cut to the most the index gives.

import { idBytesOf } from '@foundationforest/hosts'
import { profileIdNumber } from '@foundationforest/keys'

import { isListingId } from '../inside/listings.ts'
import { Plain } from './messages.ts'

/** What the index answers, as JSON: an object. */
export type Answer = { [key: string]: unknown }

export const DOWN = 'The index did not answer as it should: try again later.'

/** The most listings a page of a search may hold: ours gives 20. */
export const MOST_FOUND = 100
/** The most reviews a page may hold: ours gives 20. */
export const MOST_REVIEWS = 100
/** The most places a find gives: as many as the index gives. */
export const MOST_PLACES = 8

/** The index's numbers for one profile, each null where it has none: as a listing's `by` and a profile's answer give them. */
export type By = { confidence: number | null; trust: number | null; voice: number | null; tag: 'new' | 'outdated' | null; rating: { value: number; count: number } | null }

/** One review as the AI sees it: its writer's profile id, the profile id it is about, its time, whether it counts and why not, the format's words where it does not fit, its score, words and listing. */
export type Review = { writer: string | null; about: string | null; time: string; counts: boolean; why: string | null; says: string | null; score: string | null; text: string | null; listing: { folder: string; id: string } | null }

/** Whose reviews are asked: a profile's, by its profile id, or a listing's, by its folder and id. */
export type About = { profileId: string } | { folder: string; id: string }

const isObject = (v: unknown): v is Answer => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string'
const textOrNull = (v: unknown): v is string | null => v === null || isText(v)
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0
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

/** The answer refused whole. */
const wrong = (): never => {
  throw new Plain(DOWN)
}

/** A number from 0 to 100, or null: confidence, trust, voice and Judgment as the index shows them. */
const isShare = (v: unknown) => v === null || (typeof v === 'number' && v >= 0 && v <= 100)
/** A number from 0 up, or null: a People profile's connected voices and reports. */
const isWeight = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0)
const isRating = (v: unknown) => v === null || (isObject(v) && typeof v.value === 'number' && v.value >= 1 && v.value <= 10 && Number.isSafeInteger(v.count) && (v.count as number) >= 1)

/** The five numbers `v` holds, each checked, one left out read as null: none at all where `v` is undefined. */
function byOf(v: unknown): By {
  if (v === undefined) v = {}
  if (!isObject(v)) return wrong()
  const [confidence, trust, voice, tag, rating] = (['confidence', 'trust', 'voice', 'tag', 'rating'] as const).map((name) => v[name] ?? null)
  if (!isShare(confidence) || !isShare(trust) || !isShare(voice) || !(tag === null || tag === 'new' || tag === 'outdated') || !isRating(rating)) return wrong()
  return { confidence, trust, voice, tag, rating } as By
}

/** Captions by place field: a caption, null, or a list of them, as a listing's `captions` holds them. */
const isCaptions = (v: unknown) =>
  isObject(v) && Object.values(v).every((c) => textOrNull(c) || (Array.isArray(c) && c.every(textOrNull)))

/** A listing as the index gives it, checked: its folder and id in their form, its profile id, captions and whether it is listed; `by` read as every field null where absent. */
function listingOf(v: unknown): Answer {
  if (!isObject(v) || !isFolder(v.folder) || !isText(v.id) || !isListingId(v.id) || typeof v.listed !== 'boolean') return wrong()
  if (!(v.profileId === undefined || v.profileId === null || isProfileId(v.profileId))) return wrong()
  if (!(v.captions === undefined || isCaptions(v.captions))) return wrong()
  return { ...v, by: byOf(v.by) }
}

/** One listing whole, as read_listing asked it: it must name `folder` and `id`. */
export function oneListing(v: unknown, folder: string, id: string): Answer {
  const got = listingOf(v)
  return got.folder === folder && got.id === id ? got : wrong()
}

/** What a search asked, as the page is checked against it. */
export type Asked = { market?: string; side?: string; where?: string; folder?: string; order?: string }

/** The circle `where` asks, where it is one as JSON; else null, a place's name. */
function circleAsked(where: string): Answer | null {
  try {
    const v: unknown = JSON.parse(where)
    return isObject(v) ? v : null
  } catch {
    return null
  }
}

/** The place a search answers it searched: null where none was asked; the circle asked; or, asked by its name, a circle. Each with its caption, text or null. */
function whereOf(v: unknown, asked: string | undefined): unknown {
  if (asked === undefined) return v === undefined || v === null ? null : wrong()
  if (!isObject(v) || !isText(v.lat) || !isText(v.lon) || typeof v.radiusKm !== 'number' || !textOrNull(v.caption ?? null)) return wrong()
  const circle = circleAsked(asked)
  if (circle && (v.lat !== circle.lat || v.lon !== circle.lon || v.radiusKm !== circle.radiusKm)) return wrong()
  return v
}

/** A page of a search, checked against what it asked: at most MOST_FOUND listings, each listed and as asked by folder, market and side; its order and its place as asked. */
export function pageOf(v: unknown, asked: Asked): Answer {
  if (!isObject(v) || !Array.isArray(v.listings) || v.listings.length > MOST_FOUND || !textOrNull(v.cursor)) return wrong()
  if (v.order !== undefined && v.order !== (asked.order ?? 'newest')) return wrong()
  const listings = v.listings.map(listingOf)
  for (const l of listings) {
    if (l.listed !== true) wrong()
    for (const name of ['folder', 'market', 'side'] as const) if (asked[name] !== undefined && l[name] !== asked[name]) wrong()
  }
  return { ...v, where: whereOf(v.where, asked.where), listings }
}

/** A profile as read_profile asked it: it must name `profileId`. Its numbers, whether it counts, and a People profile's connected voices, reports and Judgment where the index gives them. */
export function profileOf(v: unknown, profileId: string): Answer {
  if (!isObject(v) || v.profileId !== profileId || typeof v.counts !== 'boolean') return wrong()
  const people: Answer = {}
  for (const [name, fits] of [['connections', isWeight], ['reports', isWeight], ['judgment', isShare]] as const) {
    if (v[name] === undefined) continue
    if (!fits(v[name])) wrong()
    people[name] = v[name]
  }
  return { profileId, counts: v.counts, ...byOf(v), ...people }
}

/** A listing named as a review names one, or null. */
const listingNamed = (v: unknown): { folder: string; id: string } | null => {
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
    time: new Date(v.time as number).toISOString(),
    counts: v.counts,
    why: v.why,
    says: v.says,
    score: isText(body.score) ? body.score : null,
    text: isText(body.text) ? body.text : null,
    listing,
  }
}

/** A page of reviews, checked against what was asked: at most MOST_REVIEWS, each about that profile id or naming that listing; for a profile, how many reports about it count. */
export function reviewsOf(v: unknown, about: About): Answer {
  if (!isObject(v) || !Array.isArray(v.reviews) || v.reviews.length > MOST_REVIEWS || !textOrNull(v.cursor)) return wrong()
  const reviews = v.reviews.map((r) => reviewOf(r, about))
  if ('profileId' in about) return v.profileId === about.profileId && isCount(v.reports) ? { profileId: about.profileId, reports: v.reports, reviews, cursor: v.cursor } : wrong()
  return v.folder === about.folder && v.id === about.id ? { folder: about.folder, id: about.id, reviews, cursor: v.cursor } : wrong()
}

/** The places a find gave, the first MOST_PLACES, each as the index gives it: its name, context, caption and country, and its circle. */
export function placesOf(v: unknown): Answer {
  if (!isObject(v) || !Array.isArray(v.places)) return wrong()
  const places = v.places.slice(0, MOST_PLACES).map((p: unknown) => {
    if (!isObject(p) || !isText(p.name) || !textOrNull(p.context ?? null) || !textOrNull(p.caption ?? null) || !textOrNull(p.country ?? null)) return wrong()
    if (!isText(p.lat) || !isText(p.lon) || typeof p.radiusKm !== 'number') return wrong()
    return { name: p.name, context: p.context ?? null, caption: p.caption ?? null, country: p.country ?? null, lat: p.lat, lon: p.lon, radiusKm: p.radiusKm }
  })
  return { places }
}
