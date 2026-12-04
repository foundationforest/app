// The index (services' index/README.md, Its API): what it says of one profile, read from its JSON
// page, /profiles/<address>.json, open to any origin and needing nothing unlocked. The app takes its
// rating, how many listings it lists, the reviews and reports it counted about it, each with its
// time, and how many reviews, vouches and reports the profile wrote. A vouch counts for nothing
// there: the index counts connections in its place, two People profiles that each hold one about
// the other, and each review or report only with a handshake (flows/handshakes.ts). And one listing, from its own page, /profiles/<profile>/listing/<id>.json:
// its body, whether it is listed, its profile's market and role, and the profile's rating, for a
// message written from it and the About box a message or a review that names it shows. What it says
// is its own word: another index may rate the same profile another way.
//
// And its two lists, each served whole (/v1/lists/reports and /v1/lists/trust), which the person's
// device proves its reports and copies its trust from, so the index never learns which profiles are
// one person's: the app never asks it about one profile's place in a list, and never about
// People at all. Each list also says the index's two settings for it, which the app's
// trust keeping follows: how many days old a signing a proof on it may name and still count when it
// is not the newest (`proofDays`), and the seconds between the end of one of its passes and the start
// of the next (`readSeconds`). Of a market profile, the app reads what the index made of the trust
// proof its profile entry shows, from the page it reads for its rating.

import type { Body } from '@foundationforest/folders'

import { Unreachable } from './http.ts'

/** The three kinds of entry about a profile. */
export type Said = 'review' | 'vouch' | 'report'

/** A review or report the index counted about a profile: its kind, its address (`<writer>/<kind>/<id>`), who wrote it, its body, and when. */
export type Received = { kind: Exclude<Said, 'vouch'>; address: string; writer: string; body: Body; time?: number }

/** What the index says of a profile: its rating, from 1 to 10 (null with none), how many reviews it counted, what it counted about it, newest first, how many listings it lists, and how many reviews, vouches and reports the profile wrote. */
export type Rated = { rating: number | null; reviews: number; received: Received[]; listed: number; written: number }

const SERVICE = 'index'

const NONE: Rated = { rating: null, reviews: 0, received: [], listed: 0, written: 0 }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The counted entries of one kind, from the index's `received` list of it. */
function counted(kind: Received['kind'], list: unknown, by: 'reviewer' | 'writer'): Received[] {
  if (!Array.isArray(list)) return []
  return list
    .filter((r): r is Record<string, unknown> => isObject(r) && r.counted === true && typeof r.address === 'string' && typeof r[by] === 'string' && isObject(r.body))
    .map((r) => ({ kind, address: r.address as string, writer: r[by] as string, body: r.body as Body, ...(Number.isSafeInteger(r.time) && { time: r.time as number }) }))
}

/** What the index at `origin` says of the profile at `address`; nothing yet when it holds no profile entry for it. */
export async function readRated(origin: string, address: string): Promise<Rated> {
  let res: Response
  try {
    res = await fetch(`${origin}/profiles/${address}.json`, { cache: 'no-store', redirect: 'error' })
  } catch {
    throw new Unreachable(SERVICE)
  }
  if (res.status === 404) return NONE
  const page: any = res.ok ? await res.json().catch(() => null) : null
  if (!isObject(page) || page.address !== address) throw new Unreachable(SERVICE)
  const { ratings, reviews, vouches, reports } = page as any
  const value = ratings?.value
  const received = [...counted('review', reviews?.received, 'reviewer'), ...counted('report', reports?.received, 'writer')]
  received.sort((a, b) => (b.time ?? 0) - (a.time ?? 0))
  let listed = 0
  for (const l of Array.isArray(page.listings) ? page.listings : []) if (isObject(l) && l.listed === true) listed++
  const given = (list: unknown) => (Array.isArray(list) ? list.filter(isObject).length : 0)
  const written = given(reviews?.given) + given(vouches?.given) + given(reports?.given)
  return { rating: typeof value === 'number' ? value : null, reviews: received.filter((r) => r.kind === 'review').length, received, listed, written }
}

/** A listing as the index holds it: its profile, that profile's market and role, its body, whether it is listed (a deleted one is kept, not listed), and its profile's rating, from 1 to 10 (null with none). */
export type IndexedListing = { profile: string; market: string | null; role: string | null; body: Body; listed: boolean; rating: number | null }

/** A listing's full address: `<profile address>/listing/<id>`, as a review's `listing` names it. */
export const LISTING_ADDRESS = /^([^/\s]+)\/listing\/([^/\s]+)$/

/** The listing at `address` (`<profile>/listing/<id>`), as the index at `origin` holds it; null when it holds none there. */
export async function readListing(origin: string, address: string): Promise<IndexedListing | null> {
  if (!LISTING_ADDRESS.test(address)) return null
  let res: Response
  try {
    res = await fetch(`${origin}/profiles/${address}.json`, { cache: 'no-store', redirect: 'error' })
  } catch {
    throw new Unreachable(SERVICE)
  }
  if (res.status === 404) return null
  const page: any = res.ok ? await res.json().catch(() => null) : null
  if (!isObject(page) || typeof page.profile !== 'string' || !isObject(page.listing) || page.listing.address !== address || !isObject(page.listing.body)) throw new Unreachable(SERVICE)
  const value = (page as any).ratings?.value
  return {
    profile: page.profile,
    market: typeof page.market === 'string' ? page.market : null,
    role: typeof page.role === 'string' ? page.role : null,
    body: page.listing.body as Body,
    listed: page.listing.listed === true,
    rating: typeof value === 'number' ? value : null,
  }
}

/** An index's signing of one of its lists: its key's address, the root as 32 bytes in hex, the time it signed it with, in ms, and its signature in base64url. */
export type Signed = { index: string; root: string; time: number; signature: string }
/** What a list says of the index's settings for it: how many days old a signing a proof on it may name and still count when it is not the newest, and the seconds between the end of one of its passes and the start of the next. */
export type Settings = { proofDays: number; readSeconds: number }
/** The reports list as served: its signing, its settings, the labels a proof on it walks, and each reported market profile with what its reports weigh, in hundredths. */
export type ReportsList = Signed & Settings & { labels: string[]; leaves: Array<{ profile: string; reports: number }> }
/** The trust list as served: its signing, its settings, and each person with numbers, by their People profile: trust and voice, 0 to 100, and New, 1 or 0. */
export type TrustList = Signed & Settings & { leaves: Array<{ profile: string; trust: number; voice: number; new: number }> }

const isWhole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0

/** A list's settings, as served, or null when they are not that shape: a window of at least a day, and whole seconds. */
function settingsOf(page: Record<string, unknown>): Settings | null {
  const { proofDays, readSeconds } = page
  if (!isWhole(proofDays) || proofDays < 1 || !isWhole(readSeconds)) return null
  return { proofDays, readSeconds }
}

/** A signing's fields, as served, or null when one is not that shape. */
function signedOf(page: Record<string, unknown>): Signed | null {
  const { index, root, time, signature } = page
  if (typeof index !== 'string' || typeof root !== 'string' || !/^[0-9a-f]{64}$/.test(root) || !isWhole(time) || typeof signature !== 'string') return null
  return { index, root, time, signature }
}

async function listPage(origin: string, list: 'reports' | 'trust'): Promise<Record<string, unknown> | null> {
  let res: Response
  try {
    res = await fetch(`${origin}/v1/lists/${list}`, { cache: 'no-store', redirect: 'error' })
  } catch {
    throw new Unreachable(SERVICE)
  }
  // Before its first signing.
  if (res.status === 404) return null
  const page: unknown = res.ok ? await res.json().catch(() => null) : null
  if (!isObject(page)) throw new Unreachable(SERVICE)
  return page
}

/** The index's reports list, whole, as served; null before its first signing. */
export async function readReportsList(origin: string): Promise<ReportsList | null> {
  const page = await listPage(origin, 'reports')
  if (!page) return null
  const signed = signedOf(page)
  const settings = settingsOf(page)
  const { labels, leaves } = page
  if (!signed || !settings || !Array.isArray(labels) || !labels.every((l) => typeof l === 'string') || !Array.isArray(leaves)) throw new Unreachable(SERVICE)
  if (!leaves.every((l) => isObject(l) && typeof l.profile === 'string' && isWhole(l.reports))) throw new Unreachable(SERVICE)
  return { ...signed, ...settings, labels: labels as string[], leaves: (leaves as Array<{ profile: string; reports: number }>).map(({ profile, reports }) => ({ profile, reports })) }
}

/** The index's trust list, whole, as served; null before its first signing. */
export async function readTrustList(origin: string): Promise<TrustList | null> {
  const page = await listPage(origin, 'trust')
  if (!page) return null
  const signed = signedOf(page)
  const settings = settingsOf(page)
  const { leaves } = page
  if (!signed || !settings || !Array.isArray(leaves) || !leaves.every((l) => isObject(l) && typeof l.profile === 'string' && isWhole(l.trust) && isWhole(l.voice) && isWhole(l.new))) throw new Unreachable(SERVICE)
  return { ...signed, ...settings, leaves: (leaves as TrustList['leaves']).map(({ profile, trust, voice, new: fresh }) => ({ profile, trust, voice, new: fresh })) }
}

/** What the index said of one proof on a profile entry: `counts`, or why not. */
export const COUNTS = 'counts'

/**
 * Whether the index counts the trust proof made at `time` that the market profile at `address` shows:
 * true or false once the index has read the profile entry showing it, else null (the index has not
 * read it yet, or holds no page for the profile).
 */
export async function trustCounts(origin: string, address: string, time: number): Promise<boolean | null> {
  let res: Response
  try {
    res = await fetch(`${origin}/profiles/${address}.json`, { cache: 'no-store', redirect: 'error' })
  } catch {
    throw new Unreachable(SERVICE)
  }
  if (res.status === 404) return null
  const page: any = res.ok ? await res.json().catch(() => null) : null
  if (!isObject(page) || page.address !== address) throw new Unreachable(SERVICE)
  const said = (Array.isArray(page.proofs) ? page.proofs : []).find((p: unknown) => isObject(p) && p.circuit === 'trust' && p.time === time)
  return said ? said.result === COUNTS : null
}
