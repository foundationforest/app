// The greeter's choices, with no network (test/cast/README.md, The greeter): which profiles it
// greets, which test person greets one and what its first message says, the words of its answer and
// of its review. Every choice comes from the cast's recipe, the places of its cities, and how many
// each test person has greeted so far, so the same state gives the same choice.
//
// - The sender holds the other side of the profile's market, as someone they could deal with: a tutor
//   is greeted by a student. A market with one role (language-exchange) gives the same role.
// - With a listing that has a place: the nearest test city's person who has greeted fewer than CAP;
//   where every candidate has, the one who has greeted fewest, nearest first.
// - Without a place, or no test city in that market: an online test person where the market has
//   some, else anyone in the market; the one who has greeted fewest, the rest by a hash of the
//   profile id, so the greetings spread.

import { createHash } from 'node:crypto'
import type { Body } from '@foundationforest/hosts'

import { shapes } from '../../inside/markets.ts'
import type { Person, Place } from './recipe.ts'

/** How many greetings a test person sends while a farther one in the same market has sent fewer. */
export const CAP = 3

/** Markets the test network drops: their profiles are not greeted, and the cast's listings there are taken down (./cast.sh unlist). */
export const DROPPED: readonly string[] = ['home-cleaning', 'home-gardening', 'stays-free', 'volunteering']

/** Why a profile labelled `label` is not greeted whoever holds it, or null where it may be. */
export function notGreeted(label: string): string | null {
  const market = label.split('/')[0]!
  return DROPPED.includes(market) ? `the test network drops ${market}` : null
}

/** The words the greeter writes: each one short line, in English, ending " (test)". */
export const WORDS = {
  /** The first message, about a listing that offers: the sender asks. */
  aboutOffer: "Hi, I saw your listing. Is it still open? (test)",
  /** The first message, about a listing that asks: the sender offers. */
  aboutRequest: 'Hi, I saw your request and I can help. Want to talk? (test)',
  /** The first message, about a listing in a market of one role. */
  aboutPartner: 'Hi, I saw your listing. Want to practise together? (test)',
  /** The first message to a profile with no listing. */
  welcome: 'Hi, welcome to Forest! Reply to try a deal with me. (test)',
  /** The one answer, on the person's first reply. */
  answer: "Thanks! I'm an automatic test person and won't write again. (test)",
  /** The one review, once the person's handshake holds. */
  review: 'Good to deal with. (test)',
} as const

/** A listing as the index gives it, the part the greeter reads. */
export type Found = { folder: string; id: string; label: string; body: Body | null }

/** Who greets, from which of their profiles, and the first message's body. */
export type Choice = { sender: Person; label: string; body: { text: string; listing?: { folder: string; id: string } } }

/** A number in [0, 1) from a text, the same every time. */
const draw = (text: string) => createHash('sha256').update(text).digest().readUInt32BE(0) / 2 ** 32

/** The roles of `market`, as the shapes' directory gives them: none for a market it does not hold. */
function rolesOf(market: string): { role: string; listings: string }[] {
  return shapes.directory.markets.find((m) => m.name === market)?.roles ?? []
}

/** The city key of a test person, from their id; null for an online one. */
export const cityOf = (person: Person): string | null => (person.id.startsWith('online/') ? null : person.id.split('/')[0]!)

/** The first place a listing's body answers, in any field of its role's that takes a place. */
export function placeIn(listing: Found): { lat: number; lon: number } | null {
  if (!listing.body) return null
  for (const field of shapes.ask(listing.label, 'listing').filter((f) => f.type === 'place')) {
    const value = (listing.body as Record<string, unknown>)[field.name]
    const place = (Array.isArray(value) ? value[0] : value) as { lat?: unknown; lon?: unknown } | undefined
    const lat = Number(place?.lat)
    const lon = Number(place?.lon)
    if (typeof place?.lat === 'string' && typeof place.lon === 'string' && Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon }
  }
  return null
}

/** Kilometres between two places on the globe. */
function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * Who greets the profile `profileId` labelled `label`, about `listing` (its newest, or null), from
 * the test people `people`, with each city's place from `placeOf` and how many each has greeted in
 * `sent`, by id: see the head of this file. Null where the label names no market the shapes hold, or
 * no test person holds a profile there.
 */
export function chooseSender(people: readonly Person[], placeOf: (city: string) => Place, sent: ReadonlyMap<string, number>, profileId: string, label: string, listing: Found | null): Choice | null {
  const [market = '', role = ''] = label.split('/')
  const roles = rolesOf(market)
  const mine = roles.find((r) => r.role === role)
  if (!mine) return null
  const others = roles.filter((r) => r.role !== role)
  const sides = others.length ? others : [mine]
  const labels = new Set(sides.map((r) => `${market}/${r.role}`))
  const candidates = people.flatMap((person) => person.labels.filter((l) => labels.has(l)).map((l) => ({ person, label: l })))
  if (!candidates.length) return null
  const count = (p: Person) => sent.get(p.id) ?? 0

  const place = listing ? placeIn(listing) : null
  const placed = candidates.filter((c) => cityOf(c.person) !== null)
  let chosen: (typeof candidates)[number]
  if (place && placed.length) {
    const far = (p: Person) => {
      const at = placeOf(cityOf(p)!)
      return km(place, { lat: Number(at.lat), lon: Number(at.lon) })
    }
    const byDistance = placed.map((c) => ({ ...c, km: far(c.person) })).sort((a, b) => a.km - b.km || (a.person.id < b.person.id ? -1 : 1))
    chosen = byDistance.find((c) => count(c.person) < CAP) ?? [...byDistance].sort((a, b) => count(a.person) - count(b.person) || a.km - b.km)[0]!
  } else {
    const online = candidates.filter((c) => cityOf(c.person) === null)
    const pool = online.length ? online : candidates
    chosen = [...pool].sort((a, b) => count(a.person) - count(b.person) || draw(`${profileId}#${a.person.id}`) - draw(`${profileId}#${b.person.id}`))[0]!
  }

  if (!listing) return { sender: chosen.person, label: chosen.label, body: { text: WORDS.welcome } }
  const text = !others.length ? WORDS.aboutPartner : mine.listings === 'offers' ? WORDS.aboutOffer : WORDS.aboutRequest
  return { sender: chosen.person, label: chosen.label, body: { text, listing: { folder: listing.folder, id: listing.id } } }
}

/** The score of the review a test person writes of the profile `profileId`: 8, 9 or 10, the same every time. */
export const scoreFor = (profileId: string): string => ['8', '9', '10'][Math.floor(draw(`review#${profileId}`) * 3)]!
