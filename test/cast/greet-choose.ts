// The greeter's choices, with no network (test/cast/README.md, The greeter): which profiles it
// greets, which test person greets one and what its first message says. Every choice comes from the
// cast's recipe, the places of its cities, and how many each test person has greeted so far, so the
// same state gives the same choice.
//
// - The sender holds the other side of the profile's market, as someone they could deal with: a tutor
//   is greeted by a student. A market with one role (language-exchange) gives the same role.
// - With a listing, the message is about it. Where it has a place: the nearest test city's person who
//   has greeted fewer than CAP; where every candidate has, the one who has greeted fewest, nearest
//   first.
// - Without a listing, the message is about the sender's own, so only a test person who lists on that
//   side writes it: a request to a profile that offers, an offer to one that asks.
// - Without a place, or no test city in that market: an online test person where the market has
//   some, else anyone in the market; the one who has greeted fewest, the rest by a hash of the
//   profile id, so the greetings spread.
// - Its words: the line of the sender's that fits the listing it names (greet-words.ts).

import { createHash } from 'node:crypto'
import type { Body } from '@foundationforest/hosts'

import { shapes } from '../../inside/markets.ts'
import { CITIES, cityKey } from './cities.ts'
import { firstLine } from './greet-words.ts'
import { DROPPED, type Person, type Place } from './recipe.ts'

/** How many greetings a test person sends while a farther one in the same market has sent fewer. */
export const CAP = 3

/** Why a profile labelled `label` is not greeted whoever holds it, or null where it may be. */
export function notGreeted(label: string): string | null {
  const market = label.split('/')[0]!
  return DROPPED.includes(market) ? `the test network drops ${market}` : null
}

/** A listing as the index gives it, the part the greeter reads. */
export type Found = { folder: string; id: string; label: string; body: Body | null }

/** Who greets, from which of their profiles, and the first message's body: its words and the listing it names. */
export type Choice = { sender: Person; label: string; body: { text: string; listing: { folder: string; id: string } } }

/** A test city's name, by its key. */
const NAMES = new Map(CITIES.map((c) => [cityKey(c), c.name]))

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
 * the test people `people`, with each city's place from `placeOf`, how many each has greeted in
 * `sent`, by id, and the folder of each test person's profile from `folderOf`: see the head of this
 * file. Null where the label names no market the shapes hold, or no test person can write there.
 */
export function chooseSender(people: readonly Person[], placeOf: (city: string) => Place, sent: ReadonlyMap<string, number>, profileId: string, label: string, listing: Found | null, folderOf: (person: Person, label: string) => string): Choice | null {
  const [market = '', role = ''] = label.split('/')
  const roles = rolesOf(market)
  const mine = roles.find((r) => r.role === role)
  if (!mine) return null
  const others = roles.filter((r) => r.role !== role)
  const sides = others.length ? others : [mine]
  const labels = new Set(sides.map((r) => `${market}/${r.role}`))
  // With no listing of theirs, the sender names their own: only one who lists there can write.
  const candidates = people.flatMap((person) =>
    person.labels.filter((l) => labels.has(l) && (listing || person.listings.some((x) => x.label === l))).map((l) => ({ person, label: l })),
  )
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

  const own = chosen.person.listings.find((l) => l.label === chosen.label)
  const named = listing ? { folder: listing.folder, id: listing.id } : { folder: folderOf(chosen.person, chosen.label), id: own!.id }
  const city = cityOf(chosen.person)
  const text = firstLine(chosen.label, listing ? 'theirs' : 'own', listing ? (listing.body as Record<string, unknown> | null) : (own!.body as Record<string, unknown>), city && (NAMES.get(city) ?? null), profileId)
  if (text === null) return null
  return { sender: chosen.person, label: chosen.label, body: { text, listing: named } }
}

/** The score of the review a test person writes of the profile `profileId`: 8, 9 or 10, the same every time. */
export const scoreFor = (profileId: string): string => ['8', '9', '10'][Math.floor(draw(`review#${profileId}`) * 3)]!
