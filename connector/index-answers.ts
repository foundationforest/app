// What the index answers to a search, for one listing and for places, checked against what was
// asked and bounded before the AI sees it (README.md, Its tools, The index). An answer that names
// another listing or folder than the one asked, or that is not in the form the index's API gives
// (services/index/README.md, Its API), is refused whole: the index did not answer as it should, and
// nothing is spent. What a listing holds beyond the fields checked passes as the index gave it, so a
// field the index adds reaches the AI with no change here. What an index says of one profile, and
// its reviews, are checked by the app's inside, which the connector reads them with
// (../inside/index-answers.ts, ../inside/index-profile.ts); a listing's `by` with the same check.
//
// A listing's `by`, the index's numbers for the profile behind it, reads as every field null where
// the index gives none, or leaves a field out. Pages are bounded: an answer with more on a page than
// the most an index of ours would give is refused, since a cut page would skip what its cursor passed.
// The places a find gives are cut to the most the index gives.

import { byOf, isFolder, isProfileId } from '../inside/index-answers.ts'
import { isListingId } from '../inside/listings.ts'
import { Plain } from './messages.ts'

/** What the index answers, as JSON: an object. */
export type Answer = { [key: string]: unknown }

export const DOWN = 'The index did not answer as it should: try again later.'

/** The most listings a page of a search may hold: ours gives 20. */
export const MOST_FOUND = 100
/** The most places a find gives: as many as the index gives. */
export const MOST_PLACES = 8

const isObject = (v: unknown): v is Answer => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string'
const textOrNull = (v: unknown): v is string | null => v === null || isText(v)

/** The answer refused whole. */
const wrong = (): never => {
  throw new Plain(DOWN)
}

/** Captions by place field: a caption, null, or a list of them, as a listing's `captions` holds them. */
const isCaptions = (v: unknown) =>
  isObject(v) && Object.values(v).every((c) => textOrNull(c) || (Array.isArray(c) && c.every(textOrNull)))

/** A listing as the index gives it, checked: its folder and id in their form, its profile id, captions and whether it is listed; `by` read as every field null where absent. */
function listingOf(v: unknown): Answer {
  if (!isObject(v) || !isFolder(v.folder) || !isText(v.id) || !isListingId(v.id) || typeof v.listed !== 'boolean') return wrong()
  if (!(v.profileId === undefined || v.profileId === null || isProfileId(v.profileId))) return wrong()
  if (!(v.captions === undefined || isCaptions(v.captions))) return wrong()
  return { ...v, by: byOf(v.by) ?? wrong() }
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
