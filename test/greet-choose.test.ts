// The greeter's choices (test/cast/greet-choose.ts), with no network: who greets a new market
// profile and what the first message says. The test people are made here, in two cities and online.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CAP, type Found, WORDS, chooseSender, notGreeted, scoreFor } from './cast/greet-choose.ts'
import { DROPPED, EVERY, MARKETS } from './cast/recipe.ts'
import type { Person, Place } from './cast/recipe.ts'

const PLACES: { [city: string]: Place } = { 'mexico-city': { lat: '19.4326', lon: '-99.1332' }, guadalajara: { lat: '20.6597', lon: '-103.3496' } }
const placeOf = (city: string) => PLACES[city]!
const person = (id: string, label: string): Person => ({ id, kind: 'local', labels: [label], listings: [] })
const PEOPLE = [
  person('mexico-city/local-1', 'goods-selling/buyer'),
  person('guadalajara/local-1', 'goods-selling/buyer'),
  person('mexico-city/tutoring', 'tutoring/student'),
  person('online/student-01', 'tutoring/student'),
  person('online/student-02', 'tutoring/student'),
  person('mexico-city/language-exchange', 'language-exchange/partner'),
  person('mexico-city/home-repair', 'home-repair/repairer'),
]
const FOLDER = 'A3pQC2kv3Pq3aRPiUPy2TpA8HCsvggsoJ6Ra9utyaC2V'
const listing = (label: string, body: object): Found => ({ folder: FOLDER, id: '7c82a9cd9d395bdff2f1806922983f5f', label, body: body as Found['body'] })
const nearGuadalajara = listing('goods-selling/seller', { title: 'A chair', area: { lat: '20.70', lon: '-103.40', radiusKm: 10 } })
const none = new Map<string, number>()

test('a listing with a place is greeted by the nearest test city, from the other side of its market', () => {
  const choice = chooseSender(PEOPLE, placeOf, none, 'p1', 'goods-selling/seller', nearGuadalajara)
  assert.equal(choice?.sender.id, 'guadalajara/local-1')
  assert.equal(choice?.label, 'goods-selling/buyer')
  assert.deepEqual(choice?.body, { text: WORDS.aboutOffer, listing: { folder: FOLDER, id: nearGuadalajara.id } })
})

test('the nearest city that has greeted CAP gives way to the next, and with every one at CAP, the fewest greet', () => {
  const capped = new Map([['guadalajara/local-1', CAP]])
  assert.equal(chooseSender(PEOPLE, placeOf, capped, 'p1', 'goods-selling/seller', nearGuadalajara)?.sender.id, 'mexico-city/local-1')
  const both = new Map([['guadalajara/local-1', CAP + 1], ['mexico-city/local-1', CAP]])
  assert.equal(chooseSender(PEOPLE, placeOf, both, 'p1', 'goods-selling/seller', nearGuadalajara)?.sender.id, 'mexico-city/local-1')
})

test('a listing with no place is greeted by an online test person, the one who has greeted fewest', () => {
  const online = listing('tutoring/tutor', { title: 'Maths', mode: ['online'] })
  const first = chooseSender(PEOPLE, placeOf, none, 'p2', 'tutoring/tutor', online)
  assert.ok(first?.sender.id.startsWith('online/'), first?.sender.id)
  const other = first!.sender.id === 'online/student-01' ? 'online/student-02' : 'online/student-01'
  assert.equal(chooseSender(PEOPLE, placeOf, new Map([[first!.sender.id, 1]]), 'p2', 'tutoring/tutor', online)?.sender.id, other)
})

test('what the first message says: a request is offered help, a market of one role is asked to practise, no listing is welcomed', () => {
  const request = chooseSender(PEOPLE, placeOf, none, 'p3', 'home-repair/client', listing('home-repair/client', { title: 'A leak' }))
  assert.deepEqual([request?.sender.id, request?.body.text], ['mexico-city/home-repair', WORDS.aboutRequest])
  const partner = chooseSender(PEOPLE, placeOf, none, 'p4', 'language-exchange/partner', listing('language-exchange/partner', { title: 'Spanish' }))
  assert.deepEqual([partner?.label, partner?.body.text], ['language-exchange/partner', WORDS.aboutPartner])
  const welcome = chooseSender(PEOPLE, placeOf, none, 'p5', 'tutoring/tutor', null)
  assert.deepEqual(welcome?.body, { text: WORDS.welcome })
})

test('no choice for a label of no market, or a market with no test person on the other side', () => {
  assert.equal(chooseSender(PEOPLE, placeOf, none, 'p6', 'people', null), null)
  assert.equal(chooseSender(PEOPLE, placeOf, none, 'p6', 'tours/guide', null), null)
})

test('a profile in a market the test network drops is not greeted; one in any other market may be', () => {
  assert.deepEqual([...DROPPED].sort(), ['home-cleaning', 'home-gardening', 'stays-free', 'volunteering'])
  for (const market of DROPPED) assert.ok(EVERY.includes(market) && !MARKETS.includes(market), `${market}: the shapes hold it, the cast does not play it`)
  assert.equal(notGreeted('stays-free/host'), 'the test network drops stays-free')
  assert.equal(notGreeted('volunteering/volunteer'), 'the test network drops volunteering')
  assert.equal(notGreeted('tutoring/tutor'), null)
  assert.equal(notGreeted('home-repair/client'), null)
})

test('every word is one short line ending " (test)", and a score is 8, 9 or 10, the same each time', () => {
  for (const words of Object.values(WORDS)) assert.ok(words.endsWith(' (test)') && !words.includes('\n') && words.length <= 100, words)
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
    assert.ok(['8', '9', '10'].includes(scoreFor(id)))
    assert.equal(scoreFor(id), scoreFor(id))
  }
})
