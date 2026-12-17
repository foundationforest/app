// The greeter's choices (test/cast/greet-choose.ts) and its words (test/cast/greet-words.ts), with no
// network: who greets a new market profile and what the first message says. The test people are made
// here, in two cities and online, and then the whole cast of 100 cities is greeted, in every market it
// plays, with a listing and without.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { shapes } from '../inside/markets.ts'
import { CITIES, cityKey } from './cast/cities.ts'
import { CAP, type Found, chooseSender, notGreeted, scoreFor } from './cast/greet-choose.ts'
import { ANSWER, FIRST, type Line, REVIEWS, reviewText } from './cast/greet-words.ts'
import { DROPPED, EVERY, MARKETS, castOf } from './cast/recipe.ts'
import type { Person, Place } from './cast/recipe.ts'

const PLACES: { [city: string]: Place } = { 'mexico-city-mx': { lat: '19.4326', lon: '-99.1332' }, 'guadalajara-mx': { lat: '20.6597', lon: '-103.3496' } }
const placeOf = (city: string) => PLACES[city]!
const ID = '7c82a9cd9d395bdff2f1806922983f5f'
const person = (id: string, label: string, body?: object): Person => ({ id, kind: 'local', labels: [label], listings: body ? [{ id: `${ID.slice(0, 30)}${id.length}`, label, body: body as never, photo: null }] : [] })
const PEOPLE = [
  person('mexico-city-mx/local-1', 'goods-selling/buyer'),
  person('guadalajara-mx/local-1', 'goods-selling/buyer'),
  person('mexico-city-mx/tutoring', 'tutoring/student', { title: 'Maths help (test)', subjects: ['maths'] }),
  person('online/student-01', 'tutoring/student'),
  person('online/student-02', 'tutoring/student'),
  person('mexico-city-mx/language-exchange', 'language-exchange/partner', { title: 'Coffee and conversation (test)', learns: 'en', languages: ['es'] }),
  person('mexico-city-mx/home-repair', 'home-repair/repairer', { title: 'Plumber for small leaks (test)', jobs: ['plumbing'] }),
]
/** A test person's folder for a label: made up here, the greeter works it out from their seed. */
const folderOf = (p: Person, label: string) => `folder of ${p.id} ${label}`
const FOLDER = 'A3pQC2kv3Pq3aRPiUPy2TpA8HCsvggsoJ6Ra9utyaC2V'
const listing = (label: string, body: object): Found => ({ folder: FOLDER, id: ID, label, body: body as Found['body'] })
const nearGuadalajara = listing('goods-selling/seller', { title: 'A chair', category: 'home', area: { lat: '20.70', lon: '-103.40', radiusKm: 10 } })
const none = new Map<string, number>()
const texts = (lines: Line[]) => lines.map(([text]) => text)

test('a listing with a place is greeted by the nearest test city, from the other side of its market, naming it', () => {
  const choice = chooseSender(PEOPLE, placeOf, none, 'p1', 'goods-selling/seller', nearGuadalajara, folderOf)
  assert.equal(choice?.sender.id, 'guadalajara-mx/local-1')
  assert.equal(choice?.label, 'goods-selling/buyer')
  assert.deepEqual(choice?.body.listing, { folder: FOLDER, id: ID })
  assert.ok(texts(FIRST['goods-selling/buyer']!.theirs).includes(choice!.body.text), choice?.body.text)
  assert.equal(choice?.body.text, "Hi! Is this still available? I've just moved and need one. (test)", 'the line for its category')
})

test('the nearest city that has greeted CAP gives way to the next, and with every one at CAP, the fewest greet', () => {
  const capped = new Map([['guadalajara-mx/local-1', CAP]])
  assert.equal(chooseSender(PEOPLE, placeOf, capped, 'p1', 'goods-selling/seller', nearGuadalajara, folderOf)?.sender.id, 'mexico-city-mx/local-1')
  const both = new Map([['guadalajara-mx/local-1', CAP + 1], ['mexico-city-mx/local-1', CAP]])
  assert.equal(chooseSender(PEOPLE, placeOf, both, 'p1', 'goods-selling/seller', nearGuadalajara, folderOf)?.sender.id, 'mexico-city-mx/local-1')
})

test('a listing with no place is greeted by an online test person, the one who has greeted fewest', () => {
  const online = listing('tutoring/tutor', { title: 'Maths', subjects: ['maths'], mode: ['online'] })
  const first = chooseSender(PEOPLE, placeOf, none, 'p2', 'tutoring/tutor', online, folderOf)
  assert.ok(first?.sender.id.startsWith('online/'), first?.sender.id)
  assert.equal(first?.body.text, 'Hi! I need help with maths before my exams, two evenings a week. Could you help? (test)')
  const other = first!.sender.id === 'online/student-01' ? 'online/student-02' : 'online/student-01'
  assert.equal(chooseSender(PEOPLE, placeOf, new Map([[first!.sender.id, 1]]), 'p2', 'tutoring/tutor', online, folderOf)?.sender.id, other)
})

test('a request is offered help, and a language partner is offered a swap, in their own languages', () => {
  const request = chooseSender(PEOPLE, placeOf, none, 'p3', 'home-repair/client', listing('home-repair/client', { title: 'A leak', jobs: ['plumbing'], area: { lat: '19.40', lon: '-99.10', radiusKm: 5 } }), folderOf)
  assert.deepEqual([request?.sender.id, request?.body.text], ['mexico-city-mx/home-repair', 'Hi, I fix leaks and taps in Mexico City, usually within two days. Need a hand? (test)'])
  const partner = chooseSender(PEOPLE, placeOf, none, 'p4', 'language-exchange/partner', listing('language-exchange/partner', { title: 'Spanish', learns: 'es', languages: ['fr'] }), folderOf)
  assert.equal(partner?.label, 'language-exchange/partner')
  assert.ok(/Spanish.*French/.test(partner!.body.text), `the partner speaks what they learn, and learns what they speak: ${partner?.body.text}`)
})

test('with no listing, a test person who lists on the other side writes about their own: a request to one that offers, an offer to one that asks', () => {
  const toTutor = chooseSender(PEOPLE, placeOf, none, 'p5', 'tutoring/tutor', null, folderOf)
  assert.equal(toTutor?.sender.id, 'mexico-city-mx/tutoring', 'the one student who lists, though online ones hold the profile')
  assert.deepEqual(toTutor?.body, {
    text: 'Hi! I need help with maths before my exams, two evenings a week. Could you help? (test)',
    listing: { folder: 'folder of mexico-city-mx/tutoring tutoring/student', id: PEOPLE[2]!.listings[0]!.id },
  })
  const toClient = chooseSender(PEOPLE, placeOf, none, 'p6', 'home-repair/client', null, folderOf)
  assert.deepEqual(toClient?.body, {
    text: 'Hi, I fix leaks and taps in Mexico City, usually within two days. Need a hand? (test)',
    listing: { folder: 'folder of mexico-city-mx/home-repair home-repair/repairer', id: PEOPLE[6]!.listings[0]!.id },
  })
  const toPartner = chooseSender(PEOPLE, placeOf, none, 'p7', 'language-exchange/partner', null, folderOf)
  assert.ok(texts(FIRST['language-exchange/partner']!.own).some((t) => t.replace('{speaks}', 'Spanish').replace('{learns}', 'English').replace('{city}', 'Mexico City') === toPartner?.body.text), toPartner?.body.text)
  assert.ok(/Spanish/.test(toPartner!.body.text) && /English/.test(toPartner!.body.text), toPartner?.body.text)
  assert.equal(chooseSender(PEOPLE, placeOf, none, 'p8', 'goods-selling/seller', null, folderOf), null, 'no buyer lists here: nobody writes')
})

test('no choice for a label of no market, or a market with no test person on the other side', () => {
  assert.equal(chooseSender(PEOPLE, placeOf, none, 'p6', 'people', null, folderOf), null)
  assert.equal(chooseSender(PEOPLE, placeOf, none, 'p6', 'tours/guide', null, folderOf), null)
})

test('a profile in a market the test network drops is not greeted; one in any other market may be', () => {
  assert.deepEqual([...DROPPED].sort(), ['home-cleaning', 'home-gardening', 'stays-free', 'volunteering'])
  for (const market of DROPPED) assert.ok(EVERY.includes(market) && !MARKETS.includes(market), `${market}: the shapes hold it, the cast does not play it`)
  assert.equal(notGreeted('stays-free/host'), 'the test network drops stays-free')
  assert.equal(notGreeted('volunteering/volunteer'), 'the test network drops volunteering')
  assert.equal(notGreeted('tutoring/tutor'), null)
  assert.equal(notGreeted('home-repair/client'), null)
})

/** Every label of the markets the cast plays. */
const LABELS = shapes.directory.markets.filter((m) => MARKETS.includes(m.name)).flatMap((m) => m.roles.map((r) => `${m.name}/${r.role}`))

test('every word is one short line of plain English ending " (test)", and none is a welcome', () => {
  assert.deepEqual(Object.keys(FIRST).sort(), [...LABELS].sort(), 'first messages for every label the cast plays')
  assert.deepEqual(Object.keys(REVIEWS).sort(), [...LABELS].sort(), 'reviews for every label the cast plays')
  const all = [ANSWER, ...Object.values(REVIEWS).flat(), ...Object.values(FIRST).flatMap((l) => [...texts(l.theirs), ...texts(l.own)])]
  for (const words of all) {
    assert.ok(words.endsWith(' (test)') && !words.includes('\n') && words.length <= 120, words)
    assert.ok(!/welcome|—|–|’/i.test(words), words)
    assert.deepEqual([...words.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((n) => !['city', 'learns', 'speaks'].includes(n!)), [], words)
  }
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
    assert.ok(['8', '9', '10'].includes(scoreFor(id)))
    assert.equal(scoreFor(id), scoreFor(id))
    assert.ok(REVIEWS['tutoring/student']!.includes(reviewText('tutoring/student', id)))
  }
})

test('about 10 lines a market and side; each names only answers its market holds, and one in each set fits any listing', () => {
  for (const [label, lines] of Object.entries(FIRST)) {
    const fields = new Map(shapes.ask(label, 'listing').map((f) => [f.name, f]))
    for (const [whose, set] of Object.entries(lines)) {
      assert.ok(set.length >= 4, `${label} ${whose}: ${set.length} lines`)
      assert.equal(new Set(texts(set)).size, set.length, `${label} ${whose} repeats a line`)
      assert.ok(set.some(([text, when]) => !when && !text.includes('{')), `${label} ${whose} has no line that fits any listing`)
      for (const [text, when = {}] of set)
        for (const [field, value] of Object.entries(when)) {
          const choices = (fields.get(field) as { choices?: { value: string }[] } | undefined)?.choices ?? []
          assert.ok(choices.some((c) => c.value === value), `${label}: ${text} names ${field} ${value}, which its listing does not take`)
        }
    }
  }
})

test('the whole cast greets every profile in every market it plays: with a listing about it, without one about the sender’s own, each line fitting the listing it names', () => {
  const places = new Map(CITIES.map((c, i) => [cityKey(c), { lat: String(-60 + i), lon: String(-170 + 3 * i) }]))
  const cast = castOf(CITIES.length, (c) => places.get(cityKey(c))!, new Date('2026-12-16T12:00:00Z'))
  const m = (label: string) => label.split('/')[0]!
  const offers = (label: string) => shapes.directory.markets.find((x) => x.name === m(label))!.roles.find((r) => `${m(label)}/${r.role}` === label)?.listings === 'offers'
  const listed = new Map(cast.people.flatMap((p) => p.listings.map((l) => [`${p.id} ${l.label}`, l] as const)))
  const fits = (text: string, sender: string, whose: 'theirs' | 'own', body: Record<string, unknown>) =>
    FIRST[sender]![whose].some(([line, when = {}]) => {
      const pattern = new RegExp(`^${line.replace(/[.*+?^$()[\]\\|]/g, '\\$&').replace(/\{\w+\}/g, '.+')}$`)
      return pattern.test(text) && Object.entries(when).every(([f, v]) => (Array.isArray(body[f]) ? (body[f] as unknown[]).includes(v) : body[f] === v))
    })
  let n = 0
  for (const label of LABELS) {
    // Without a listing: about the sender's own, on the other side.
    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5']) {
      const choice = chooseSender(cast.people, (c) => places.get(c)!, none, `${label}#${id}`, label, null, folderOf)
      assert.ok(choice, `${label}: someone writes`)
      const own = listed.get(`${choice.sender.id} ${choice.label}`)
      assert.ok(own, `${label}: ${choice.sender.id} lists in ${choice.label}`)
      assert.deepEqual(choice.body.listing, { folder: folderOf(choice.sender, choice.label), id: own.id })
      assert.equal(m(choice.label), m(label))
      if (shapes.directory.markets.find((x) => x.name === m(label))!.roles.length > 1) assert.notEqual(offers(choice.label), offers(label), `${label}: from the other side`)
      assert.ok(fits(choice.body.text, choice.label, 'own', own.body as Record<string, unknown>), `${label}: "${choice.body.text}" fits ${JSON.stringify(own.body)}`)
      n++
    }
  }
  // With a listing: each of the cast's own, as if a real person had written it, about it.
  for (const p of cast.people)
    for (const l of p.listings) {
      const found: Found = { folder: FOLDER, id: l.id, label: l.label, body: l.body }
      const choice = chooseSender(cast.people, (c) => places.get(c)!, none, `${p.id}#${l.id}`, l.label, found, folderOf)
      assert.ok(choice, `${l.label}: someone writes`)
      assert.deepEqual(choice.body.listing, { folder: FOLDER, id: l.id })
      assert.equal(m(choice.label), m(l.label))
      assert.ok(fits(choice.body.text, choice.label, 'theirs', l.body as Record<string, unknown>), `${l.label}: "${choice.body.text}" fits ${JSON.stringify(l.body)}`)
      n++
    }
  assert.ok(n > 1000, String(n))
})
