// The cast as a recipe, not a list: one number, how many cities, gives everyone, their market
// profiles, their listings and their reviews (test/cast/README.md). Every choice comes from a hash of
// a person's id, never from chance, so the same number always gives the same cast: a second run
// writes the same listings at the same paths and the same reviews between the same pairs.
//
// - It plays every market but the four the test network drops (DROPPED).
// - In each city, for each market that takes a place: one offer, in person, by its own person; for
//   language-exchange, which has only requests, one request. And two locals, who hold the asking
//   side's profile in every one of those markets, post a request in two of them, and review the
//   city's offers in all of them.
// - Online, with no place: developers and clients in software-development, tutors and students in
//   tutoring, 40 and 10 of each at 100 cities, fewer for a smaller cast. Clients and students post a
//   request each and review.
// - About one offer in five gets no review, the rest one or two; scores mostly 7 to 10, some 4 to 6.
//   About one offer in three reviews a reviewer back, so both sides rate each other.
// - An offer whose role has a photo field gets one photo, a PNG drawn by code (png.ts).

import { createHash } from 'node:crypto'
import { type Body, type FileName, fileOf } from '@foundationforest/hosts'

import { shapes } from '../../inside/markets.ts'
import { CITIES, type City, cityKey } from './cities.ts'
import { testPng } from './png.ts'
import { FAIR, GOOD, WORDS } from './words.ts'

/** A city's place as the index's picker gives it, in decimal text as the shapes write it. */
export type Place = { lat: string; lon: string }

/** A listing of the cast: its id, fixed by its writer's id; the market profile it is in; its body, the photo not yet in it; and the colour of its photo, if it has one. */
export type CastListing = { id: string; label: string; body: Body; photo: [number, number, number] | null }

/**
 * A test person: their id, which makes their seed and is the name the verifier's stand-in knows their
 * face by; the labels of their market profiles; their listings; and who they are in the cast:
 * `offer` (one offer, or language-exchange's one request), `local` or `asker` (an online client or
 * student).
 */
export type Person = { id: string; kind: 'offer' | 'local' | 'asker'; labels: string[]; listings: CastListing[] }

/** One review: written by `by` from its profile `byLabel`, about `about`'s profile `aboutLabel`, naming a listing; `back` when an offer's writer reviews its reviewer back. */
export type CastReview = { by: string; byLabel: string; about: string; aboutLabel: string; listing: { person: string; id: string }; score: string; text: string; back: boolean }

export type Cast = { people: Person[]; reviews: CastReview[] }

const PHOTO = 'photo'
const MARK = ' (test)'
const ONLINE = { developers: 40, clients: 10, tutors: 40, students: 10 }

/** A number in [0, 1) from `id` and what it decides, the same every time. */
function draw(id: string, what: string): number {
  return createHash('sha256').update(`${id}#${what}`).digest().readUInt32BE(0) / 2 ** 32
}
const pick = <T>(id: string, what: string, list: readonly T[]): T => list[Math.floor(draw(id, what) * list.length)]!

/** A listing's id from its writer's id: 16 bytes of a hash, as hex, as newListingId writes one. */
const listingId = (person: string, n: number) => createHash('sha256').update(`cast/listing/${person}/${n}`).digest('hex').slice(0, 32)

/** Each market's role that offers and the one that asks: language-exchange has none that offers. */
function roles(market: string): { offers: string | null; asks: string } {
  const m = shapes.directory.markets.find((d) => d.name === market)!
  return { offers: m.roles.find((r) => r.listings === 'offers')?.role ?? null, asks: m.roles.find((r) => r.listings === 'requests')!.role }
}

/** Every market the shapes hold. */
export const EVERY: string[] = shapes.directory.markets.map((m) => m.name)

/** Markets the test network drops: the cast plays none of them, the greeter greets no profile in them, and `./cast.sh unlist` takes down what the cast listed there before. */
export const DROPPED: readonly string[] = ['home-cleaning', 'home-gardening', 'stays-free', 'volunteering']

/** The markets the cast plays. */
export const MARKETS: string[] = EVERY.filter((m) => !DROPPED.includes(m))

/** The markets whose listings take a place, in the directory's order, those dropped too: a local draws from them all (castOf). */
export const PLACED: string[] = EVERY.filter((name) => shapes.ask(`${name}/${roles(name).asks}`, 'listing').some((f) => f.type === 'place'))

/** A field's own starting radius for a role, as the format's ask gives it. */
function radiusOf(label: string, field: string): number {
  const start = shapes.ask(label, 'listing').find((f) => f.name === field)?.start as { radiusKm?: number } | undefined
  return start?.radiusKm ?? 5
}

/** Decimal text as the shapes write a number: no exponent, no trailing point. */
const decimal = (n: number) => String(Number(n.toFixed(4)))

/** A price of about `usd` US dollars in `currency`, rounded to two figures. */
function amountOf(usd: number, perUsd: number): string {
  const n = usd * perUsd
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1)
  return String(Math.max(1, Math.round(n / step) * step))
}

/** The first day of the month `months` after `today`'s, as YYYY-MM-DD. */
function monthStart(today: Date, months: number): string {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + months, 1))
  return d.toISOString().slice(0, 10)
}

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

type Where = { city: City | null; place: Place | null; currency: string; perUsd: number; languages: string[] }

/** The answers of `market`'s listing on `side`, but its title, words and photo, for the person `id` at `where`. */
function answers(market: string, side: 'offers' | 'requests', id: string, where: Where, today: Date): Body {
  const role = side === 'offers' ? roles(market).offers! : roles(market).asks
  const label = `${market}/${role}`
  const area = (field = 'area') => {
    if (!where.place) return {}
    // A small fixed nudge, about a kilometre or two, so a city's listings do not all sit on one point.
    const lat = Number(where.place.lat) + (draw(id, 'lat') - 0.5) * 0.03
    const lon = Number(where.place.lon) + (draw(id, 'lon') - 0.5) * 0.03
    return { [field]: { lat: decimal(lat), lon: decimal(lon), radiusKm: radiusOf(label, field) } }
  }
  const price = (usd: number, hourly: boolean) => ({ price: { amount: amountOf(usd, where.perUsd), currency: where.currency, ...(hourly && { per: 'hour' }) } })
  const every = () => {
    const first = Math.floor(draw(id, 'day') * 7)
    return [{ every: [...new Set([WEEKDAYS[first]!, WEEKDAYS[(first + 2) % 7]!])].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b)) }]
  }
  const span = () => [{ from: monthStart(today, 1), to: monthStart(today, 4) }]
  const inPerson = where.place ? { mode: ['in-person'] } : { mode: ['online'] }
  const offers = side === 'offers'
  switch (market) {
    case 'goods-selling':
      return offers
        ? { condition: pick(id, 'condition', ['like-new', 'good', 'fair']), ...price(pick(id, 'usd', [15, 25, 40, 60]), false), delivery: ['in-person'], ...area() }
        : { condition: ['like-new', 'good'], ...price(pick(id, 'usd', [30, 50, 80]), false), delivery: ['in-person'], ...area() }
    case 'home-cleaning':
      return offers ? { ...area(), ...price(20, true), supplies: pick(id, 'supplies', ['yes', 'no']) } : { ...area(), days: every(), ...price(22, true) }
    case 'home-gardening':
      return offers ? { ...area(), ...price(25, true), tools: 'yes' } : { ...area(), days: every(), ...price(25, true) }
    case 'home-repair':
      return offers ? { ...area(), ...price(35, true) } : { ...area(), days: every(), ...price(40, true) }
    case 'language-exchange': {
      const speaks = where.languages.slice(0, 2)
      const learns = pick(id, 'learns', ['en', 'es', 'fr', 'de', 'ja', 'pt', 'it'].filter((l) => !speaks.includes(l)))
      return { learns, level: pick(id, 'level', ['a2', 'b1', 'b2']), languages: speaks, ...inPerson, ...area() }
    }
    case 'software-development':
      return offers ? { ...price(pick(id, 'usd', [40, 50, 60, 80]), true) } : { ...price(pick(id, 'usd', [500, 800, 1500]), false) }
    case 'sports-coaching':
      return offers
        ? { levels: ['beginner', 'intermediate'], ages: ['adults'], ...inPerson, ...area(), ...price(30, true), days: every() }
        : { levels: ['beginner'], ages: ['adults'], ...inPerson, ...area(), ...price(35, true) }
    case 'stays-free':
      return offers ? { ...area(), dates: span(), bed: ['private-room'], spots: '2' } : { ...area(), dates: span(), bed: ['couch', 'shared-room', 'private-room'], spots: '1' }
    case 'stays-work':
      return offers ? { ...area(), dates: span(), weeklyHours: '20', included: ['private-room', 'dinner'], spots: '1' } : { ...area(), dates: span(), weeklyHours: '20' }
    case 'tours':
      return offers
        ? { group: ['shared'], ...area(), days: [{ every: ['saturday', 'sunday'] }], languages: [...new Set([...where.languages.slice(0, 1), 'en'])], ...price(25, false), spots: '10' }
        : { group: ['shared', 'private'], ...area(), days: span(), languages: ['en'], ...price(40, false) }
    case 'tutoring':
      return offers ? { levels: ['secondary', 'adult'], ...inPerson, ...area(), ...price(25, true) } : { levels: ['secondary'], ...inPerson, ...area(), ...price(30, true) }
    case 'volunteering':
      return offers ? { ...inPerson, ...area(), days: every(), spots: '20' } : { ...inPerson, ...area(), spots: '1' }
  }
  throw new Error(`The cast has no recipe for the market ${market}.`)
}

/** Whether `label`'s role is asked for a photo. */
const takesPhoto = (label: string) => shapes.ask(label, 'listing').some((f) => f.name === 'photos' && f.type === PHOTO)

/**
 * How many listings the cast has built so far in a pool of words, `<words>/<side>`: each takes the
 * pool's next title (words.ts), so no title repeats where the pool is long enough, and a title with
 * a city differs from the others of its city. Each call to `castOf` counts afresh, in the order it
 * builds the cast, so the same size gives the same titles.
 */
type Turns = (pool: string) => number

/** A listing by `person`, its `n`th, on `side` of `market`: its title from the pool's next, its words, its answers, and a photo where its role takes one. */
function listingOf(person: string, n: number, market: string, side: 'offers' | 'requests', where: Where, today: Date, turns: Turns): CastListing {
  const role = side === 'offers' ? roles(market).offers! : roles(market).asks
  const label = `${market}/${role}`
  const pool = market === 'tutoring' && !where.place ? 'tutoring-online' : market
  const words = WORDS[pool]!
  const [title, named] = words[side][turns(`${pool}/${side}`) % words[side].length]!
  const titled = where.city ? title.replace('{city}', where.city.name) : title
  if ([...titled].length + MARK.length > 60) throw new Error(`The title "${titled}" is longer than 60 characters with its mark: shorten it in words.ts.`)
  const says = draw(person, `says${n}`) < 0.6 ? { description: pick(person, `said${n}`, words.says) } : {}
  const body = { title: titled + MARK, ...says, ...answers(market, side, `${person}/${n}`, where, today), ...named } as Body
  const photo = side === 'offers' && takesPhoto(label) ? ([0, 1, 2].map((c) => 40 + Math.floor(draw(person, `colour${c}`) * 160)) as [number, number, number]) : null
  return { id: listingId(person, n), label, body, photo }
}

/** A listing's body and its files as written: its photo drawn and named in `photos` by its hash. */
export function written(listing: CastListing): { body: Body; files: { bytes: Uint8Array; type: string }[]; names: FileName[] } {
  if (!listing.photo) return { body: listing.body, files: [], names: [] }
  const bytes = testPng(listing.photo)
  const name = fileOf(bytes, 'image/png')
  return { body: { ...listing.body, photos: [name.sha256] }, files: [{ bytes, type: 'image/png' }], names: [name] }
}

/** A score: mostly 7 to 10, about one in seven 4 to 6, at most one decimal as the format writes it. */
function scoreOf(pair: string): string {
  const fair = draw(pair, 'fair') < 0.15
  return fair ? pick(pair, 'score', ['4', '5', '5.5', '6']) : pick(pair, 'score', ['7', '7.5', '8', '8.5', '9', '9', '9.5', '10', '10'])
}
const textOf = (pair: string, score: string) => pick(pair, 'text', Number(score) >= 7 ? GOOD : FAIR) + MARK

/**
 * The reviews of one offer: none for about one in five, else by one or two of `reviewers`, each from
 * its profile `askLabel`; and about one offer in three reviews the first of them back, naming its own
 * listing.
 */
function reviewsOf(offer: Person, reviewers: Person[], askLabel: string): CastReview[] {
  const listing = offer.listings[0]!
  const u = draw(offer.id, 'reviewed')
  if (u < 0.2 || !reviewers.length) return []
  const first = Math.floor(draw(offer.id, 'first') * reviewers.length)
  const by = u < 0.6 || reviewers.length < 2 ? [reviewers[first]!] : [reviewers[first]!, reviewers[(first + 1 + Math.floor(draw(offer.id, 'second') * (reviewers.length - 1))) % reviewers.length]!]
  const out: CastReview[] = by.map((r) => {
    const score = scoreOf(`${r.id}>${offer.id}`)
    return { by: r.id, byLabel: askLabel, about: offer.id, aboutLabel: listing.label, listing: { person: offer.id, id: listing.id }, score, text: textOf(`${r.id}>${offer.id}`, score), back: false }
  })
  // One in three of all offers: 0.4167 of the four in five reviewed.
  if (draw(offer.id, 'back') < 1 / 3 / 0.8) {
    const r = by[0]!
    const score = scoreOf(`${offer.id}>${r.id}`)
    out.push({ by: offer.id, byLabel: listing.label, about: r.id, aboutLabel: askLabel, listing: { person: offer.id, id: listing.id }, score, text: textOf(`${offer.id}>${r.id}`, score), back: true })
  }
  return out
}

const two = (n: number) => String(n).padStart(2, '0')

/**
 * The cast of `size` cities, 1 to 100: the first of CITIES, each at its place as `placeOf` gives it,
 * and online people in proportion. `today` sets the stays' dates, from the first of next month.
 *
 * It plays `markets`, MARKETS unless given: `./cast.sh unlist` gives the ones it takes down, to find
 * what the cast listed there. A local draws its two markets from every one that takes a place, as
 * before any was dropped, and posts only in those played: so every listing it keeps keeps its id and
 * path, and a local whose draw fell in a dropped market posts one request, or none.
 */
export function castOf(size: number, placeOf: (city: City) => Place, today: Date, markets: readonly string[] = MARKETS): Cast {
  if (!Number.isInteger(size) || size < 1 || size > CITIES.length) throw new Error(`The cast's size is a number of cities, 1 to ${CITIES.length}.`)
  const people: Person[] = []
  const reviews: CastReview[] = []
  const counted = new Map<string, number>()
  const turns: Turns = (pool) => {
    const turn = counted.get(pool) ?? 0
    counted.set(pool, turn + 1)
    return turn
  }
  const played = PLACED.filter((m) => markets.includes(m))
  for (const city of CITIES.slice(0, size)) {
    const key = cityKey(city)
    const [currency, perUsd] = [city.currency, city.perUsd]
    const where: Where = { city, place: placeOf(city), currency, perUsd, languages: city.languages }
    const locals: Person[] = [1, 2].map((n) => {
      const id = `${key}/local-${n}`
      // Two markets to post in, the same every time: the two that draw lowest.
      const posts = [...PLACED].sort((a, b) => draw(id, a) - draw(id, b)).slice(0, 2)
      const listings = posts.flatMap((m, i) => (markets.includes(m) ? [listingOf(id, i, m, 'requests', where, today, turns)] : []))
      return { id, kind: 'local', labels: played.map((m) => `${m}/${roles(m).asks}`), listings }
    })
    for (const market of played) {
      const id = `${key}/${market}`
      const offers = roles(market).offers !== null
      const person: Person = { id, kind: 'offer', labels: [`${market}/${offers ? roles(market).offers : roles(market).asks}`], listings: [listingOf(id, 0, market, offers ? 'offers' : 'requests', where, today, turns)] }
      people.push(person)
      if (offers) reviews.push(...reviewsOf(person, locals, `${market}/${roles(market).asks}`))
    }
    if (played.length) people.push(...locals)
  }
  const online = (market: string, offerer: string, asker: string, offering: number, asking: number) => {
    if (!markets.includes(market)) return
    const where = (id: string): Where => {
      const [currency, perUsd] = pick(id, 'currency', [['USD', 1], ['EUR', 0.9], ['GBP', 0.8]] as const)
      return { city: null, place: null, currency, perUsd, languages: ['en'] }
    }
    const askers: Person[] = Array.from({ length: Math.ceil((asking * size) / 100) }, (_, i) => {
      const id = `online/${asker}-${two(i + 1)}`
      return { id, kind: 'asker', labels: [`${market}/${roles(market).asks}`], listings: [listingOf(id, 0, market, 'requests', where(id), today, turns)] }
    })
    for (let i = 0; i < Math.ceil((offering * size) / 100); i++) {
      const id = `online/${offerer}-${two(i + 1)}`
      const person: Person = { id, kind: 'offer', labels: [`${market}/${roles(market).offers}`], listings: [listingOf(id, 0, market, 'offers', where(id), today, turns)] }
      people.push(person)
      reviews.push(...reviewsOf(person, askers, `${market}/${roles(market).asks}`))
    }
    people.push(...askers)
  }
  online('software-development', 'developer', 'client', ONLINE.developers, ONLINE.clients)
  online('tutoring', 'tutor', 'student', ONLINE.tutors, ONLINE.students)
  return { people, reviews }
}

/** Who writes reviews, in the order their proofs go: those who review first (locals, clients, students), then offers that review back; and everyone else. */
export function provingOrder(cast: Cast): { first: string[]; back: string[]; rest: string[] } {
  const first = new Set(cast.reviews.filter((r) => !r.back).map((r) => r.by))
  const back = new Set(cast.reviews.filter((r) => r.back).map((r) => r.by))
  const ids = cast.people.map((p) => p.id)
  return { first: ids.filter((id) => first.has(id)), back: ids.filter((id) => back.has(id) && !first.has(id)), rest: ids.filter((id) => !first.has(id) && !back.has(id)) }
}
