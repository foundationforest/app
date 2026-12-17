// The cast's recipe (test/cast/recipe.ts), with no network: places stand in for the index's picker.
// The full cast of 100 cities is 1,000 people, in every market but the four the test network drops;
// as first played, with those four, it was 1,400, and all it keeps is as it was then, so the cast of
// the four alone is just what it listed there; every listing fits its market by the shapes' own
// check, its photo named; every title is at most 60 characters and ends " (test)", as every review
// text does, and no title repeats among a market's offers, or among its requests, where a place
// names its city and goods-selling a different item each time; every review fits as the writer's market profile writes it, but for the handshake only
// the live run signs; every market it plays has listings; no pair reviews twice; each photo is a PNG
// under 20 KB that carries nothing but its picture; and the same size gives the same cast. The order
// ./cast.sh refresh --mix writes it in (test/cast/mix.ts) ends in rounds that take every market and
// side in turn, from cities far apart, so the first page of the index's Newest, last written first,
// holds every market on each side.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as keys from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import { shapes } from '../inside/markets.ts'
import { photoWrong } from '../inside/photo-details.ts'
import { CITIES, cityKey } from './cast/cities.ts'
import { mixed } from './cast/mix.ts'
import { DROPPED, EVERY, MARKETS, type Place, castOf, provingOrder, written } from './cast/recipe.ts'
import { WORDS } from './cast/words.ts'

const today = new Date('2026-12-16T12:00:00Z')
const place = (): Place => ({ lat: '40.7128', lon: '-74.006' })
const cast = castOf(CITIES.length, place, today)

const marketOf = (label: string) => label.split('/')[0]!

test('the full cast is 1,000 people, in every market but the four dropped, and the same every time', () => {
  assert.equal(cast.people.length, 1000)
  assert.deepEqual([...DROPPED].sort(), ['home-cleaning', 'home-gardening', 'stays-free', 'volunteering'])
  assert.deepEqual(MARKETS, EVERY.filter((m) => !DROPPED.includes(m)))
  const markets = new Set(cast.people.flatMap((p) => [...p.labels, ...p.listings.map((l) => l.label)].map(marketOf)))
  assert.deepEqual([...markets].sort(), [...MARKETS].sort())
  assert.deepEqual(castOf(CITIES.length, place, today), cast)
  assert.equal(new Set(cast.people.map((p) => p.id)).size, cast.people.length)
  const order = provingOrder(cast)
  assert.equal(order.first.length + order.back.length + order.rest.length, cast.people.length)
})

test('as first played, with the four since dropped, it was 1,400; all it keeps is as it was, and the four alone are the rest', () => {
  const whole = castOf(CITIES.length, place, today, EVERY)
  const dropped = castOf(CITIES.length, place, today, DROPPED)
  assert.equal(whole.people.length, 1400)
  const key = (id: string, l: { id: string; label: string }) => `${id} ${l.label} ${l.id}`
  const listings = (c: typeof cast) => new Map(c.people.flatMap((p) => p.listings.map((l) => [key(p.id, l), l] as const)))
  const [was, kept, gone] = [listings(whole), listings(cast), listings(dropped)]
  for (const [k, listing] of kept) assert.deepEqual(was.get(k), listing, `${k} keeps its id, path and body`)
  for (const [k, listing] of gone) {
    assert.deepEqual(was.get(k), listing, `${k} is found as it was listed`)
    assert.ok(DROPPED.includes(marketOf(listing.label)) && !kept.has(k), k)
  }
  assert.equal(kept.size + gone.size, was.size)
  const reviews = new Set(whole.reviews.map((r) => JSON.stringify(r)))
  for (const review of cast.reviews) assert.ok(reviews.has(JSON.stringify(review)), `${review.by} on ${review.about}`)
})

test('every listing fits its market, its title marked and short', () => {
  for (const person of cast.people)
    for (const listing of person.listings) {
      assert.ok(person.labels.includes(listing.label), `${person.id} lists in ${listing.label}, a profile it holds`)
      const { body, names } = written(listing)
      assert.equal(shapes.checkEntry(listing.label, 'listing', body, names), null, `${person.id}: ${JSON.stringify(body)}`)
      const title = (body as { title: string }).title
      assert.ok(title.endsWith(' (test)') && [...title].length <= 60, title)
      const description = (body as { description?: string }).description
      if (description !== undefined) assert.ok(!description.includes('(test)') && description.split('. ').length === 1, description)
    }
})

const titleOf = (listing: { body: unknown }) => (listing.body as { title: string }).title

test('no title repeats among a market’s offers, or among its requests, at any size', () => {
  for (const size of [1, 7, 40, CITIES.length]) {
    const seen = new Map<string, string>()
    for (const person of castOf(size, place, today).people)
      for (const listing of person.listings) {
        const key = `${listing.label} ${titleOf(listing)}`
        assert.equal(seen.get(key), undefined, `${size} cities: ${key} by ${person.id} and ${seen.get(key)}`)
        seen.set(key, person.id)
      }
  }
})

test('a listing with a place names its city, except goods-selling’s, which is an item each time; online ones name none', () => {
  for (const person of cast.people)
    for (const listing of person.listings) {
      const title = titleOf(listing)
      const city = CITIES.find((c) => person.id.startsWith(`${cityKey(c)}/`))
      assert.ok(!title.includes('{') && !title.includes('}'), title)
      if (!city || listing.label.startsWith('goods-selling/')) assert.ok(!CITIES.some((c) => title.includes(c.name)), `${person.id}: ${title}`)
      else assert.ok(title.includes(city.name), `${person.id}: ${title}`)
    }
})

test('every pool of words is long enough, fits the longest city and names what its listing answers', () => {
  const longest = CITIES.reduce((a, c) => (c.name.length > a.length ? c.name : a), '')
  for (const [name, words] of Object.entries(WORDS)) {
    // The four dropped keep the few titles they had: nothing plays them.
    if (DROPPED.includes(name)) continue
    for (const side of ['offers', 'requests'] as const) {
      const titles = words[side].map(([title]) => title)
      assert.equal(new Set(titles).size, titles.length, `${name} ${side} repeats a title`)
      const placed = titles.filter((t) => t.includes('{city}'))
      if (!titles.length) continue
      // All with a city or none; with one, at least three, for the few a city has on one side.
      assert.ok(placed.length === 0 || placed.length === titles.length, `${name} ${side} mixes titles with a city and without`)
      if (placed.length) assert.ok(placed.length >= 3, `${name} ${side} has too few titles with a city`)
      for (const [title, named] of words[side]) {
        assert.ok([...title.replace('{city}', longest)].length + ' (test)'.length <= 60, `${name}: ${title} is too long with ${longest}`)
        assert.ok(name === 'language-exchange' || Object.keys(named).length > 0, `${name}: ${title} names no answer`)
      }
    }
    assert.ok(words.says.length >= 8, `${name} has few descriptions`)
    for (const says of words.says) assert.ok(!says.includes('(test)') && says.split('. ').length === 1, says)
  }
  // The pools with no city hold more titles than the cast has listings there: 100 items, 40 developers.
  for (const [name, side, most] of [['goods-selling', 'offers', 100], ['goods-selling', 'requests', 40], ['software-development', 'offers', 40], ['software-development', 'requests', 10], ['tutoring-online', 'offers', 40], ['tutoring-online', 'requests', 10]] as const)
    assert.ok(WORDS[name]![side].length >= most, `${name} ${side} needs at least ${most} titles`)
})

test('every review fits as its writer writes it, marked, one a pair', async () => {
  const profileId = await keys.profileId(new Uint8Array(32).fill(7), 'tours/guide')
  const handshake = b64u.encode(new Uint8Array(64))
  const pairs = new Set<string>()
  for (const review of cast.reviews) {
    assert.ok(review.text.endsWith(' (test)'), review.text)
    const score = Number(review.score)
    assert.ok(score >= 4 && score <= 10, review.score)
    const pair = `${review.by}>${review.about}`
    assert.ok(!pairs.has(pair), pair)
    pairs.add(pair)
    const body = { subject: { profileId }, score: review.score, text: review.text, listing: { folder: 'A3pQC2kv3Pq3aRPiUPy2TpA8HCsvggsoJ6Ra9utyaC2V', id: '7c82a9cd9d395bdff2f1806922983f5f' }, handshake }
    const why = shapes.checkEntry(review.byLabel, 'review', body, [])
    assert.ok(why === null || /handshake/.test(why), `${review.by} on ${review.about}: ${why}`)
  }
})

test('about one offer in five has no review, and most scores are 7 or more', () => {
  const reviewed = new Set(cast.reviews.filter((r) => !r.back).map((r) => r.about))
  const offering = cast.people.filter((p) => p.kind === 'offer' && !p.labels[0]!.startsWith('language-exchange/'))
  const none = offering.filter((p) => !reviewed.has(p.id)).length / offering.length
  assert.ok(none > 0.12 && none < 0.28, String(none))
  const high = cast.reviews.filter((r) => Number(r.score) >= 7).length / cast.reviews.length
  assert.ok(high > 0.75 && high < 0.95, String(high))
})

test('each photo is a PNG under 20 KB that carries nothing but its picture', () => {
  const photos = cast.people.flatMap((p) => p.listings).filter((l) => l.photo)
  assert.ok(photos.length >= 350, String(photos.length))
  for (const listing of photos.slice(0, 50)) {
    const { files } = written(listing)
    const [file] = files
    assert.ok(file && file.bytes.length < 20_000, String(file?.bytes.length))
    assert.equal(photoWrong(file.bytes, file.type), null)
  }
})

test('refresh --mix writes everyone with a listing once, so that the first page of Newest on each side holds every market, from cities far apart', () => {
  const order = mixed(cast.people)
  const listing = cast.people.filter((p) => p.listings.length)
  assert.deepEqual([...order].map((p) => p.id).sort(), listing.map((p) => p.id).sort(), 'each person with a listing, once')
  const sideOf = (label: string) => shapes.directory.markets.find((m) => m.name === marketOf(label))!.roles.find((r) => label.endsWith(`/${r.role}`))!.listings
  // Newest shows the last written first, a person's listings written one after the other: each
  // side's first page, 20 listings, as the index would show it.
  const newest = [...order].reverse().flatMap((p) => [...p.listings].reverse())
  for (const side of ['offers', 'requests']) {
    const markets = MARKETS.filter((m) => shapes.directory.markets.find((d) => d.name === m)!.roles.some((r) => r.listings === side))
    const page = newest.filter((l) => sideOf(l.label) === side).slice(0, 20).map((l) => marketOf(l.label))
    assert.deepEqual([...new Set(page)].sort(), [...markets].sort(), `${side}: every market on the first page`)
    for (const market of markets) assert.ok(page.filter((m) => m === market).length <= 4, `${side}: ${market} at most 4 times in ${page.join(' ')}`)
  }
  const cities = (n: number) => new Set([...order].reverse().slice(0, n).map((p) => p.id.split('/')[0]))
  assert.ok(cities(15).size >= 10, `the newest round comes from cities far apart: ${[...cities(15)].join(' ')}`)
  assert.deepEqual(mixed(cast.people), order, 'the same every time')
})
