// How the screens say answers, by their piece: a price and a date as the markets' package reads
// them, as a line (€18 an hour, €25 each, Weekends at 10:00, Jun 12 to 18) or the full listing's
// words (Saturday, December 5 · 10:00 to 13:00), never a zone beside the hours; a price as a card
// shows it, its amount and what follows it apart, a request's under its market's label for it
// (Budget), never Up to; a number with its unit, one or many, and a range in the markets' words; a
// place by its caption, else its size, and as its box says it; an answer in a shape its field no
// longer takes, as nothing, never an error; a listing's card; what came about a profile with no
// score yet; whether a day line goes before a message, and what it says, and whether a message's
// time goes under it.

import { expect, test } from 'vitest'

import { UNITS } from '@foundationforest/markets/browser'

import { type Field, askOf, choiceWords, markets, previewOf } from '../src/markets.ts'
import { answerLines, answerText, cardLines, dateText, placeBox, placeText, priceShown, saidCount, titleOf } from '../src/show.ts'
import { unitWords } from '../src/units.ts'
import { dayWords, lastOfRun, newDay } from '../src/ui.tsx'
import { fieldWith, priceOf, sides } from './directory.ts'

/** A role's price field as its market asks it of the role, of a market that `fits`: the field ask gives, and the side. */
function askedPrice(what: string, fits: (price: Field, side: ReturnType<typeof sides>[number]) => boolean) {
  for (const side of sides(markets)) {
    const price = priceOf(side.market)
    if (!price || !fits(price.field, side)) continue
    const asked = askOf(side.market.name, side.role).find((f) => f.name === price.name)
    if (asked) return { ...side, field: asked }
  }
  throw new Error(`No market in the directory has ${what}`)
}

test("a price as the markets read it: per hour, for the whole deal, each where it is for one spot; as a card shows it, the amount and what follows apart, a request's under its label", () => {
  const hourly = askedPrice('a price per hour, by a role spots are not for', (f, side) => f.hourly === true && !Object.hasOwn(side.market.listing, 'spots'))
  expect(answerLines(hourly.field, { amount: '18', currency: 'EUR', per: 'hour' })).toEqual(['€18 an hour'])
  expect(answerLines(hourly.field, { amount: '40', currency: 'USD' })).toEqual(['$40'])
  expect(answerLines(hourly.field, { amount: '12.5', currency: 'USD' }), 'cents when it has them').toEqual(['$12.50'])
  expect(priceShown(hourly.field, { amount: '18', currency: 'EUR', per: 'hour' })).toEqual({ amount: '€18', rest: 'an hour' })
  expect(priceShown(hourly.field, { amount: '60', currency: 'EUR' }, true), 'a request: its label, never Up to').toEqual({ label: hourly.field.label, amount: '€60', rest: '' })
  const each = askedPrice('a price by a role spots are for', (_, side) => Object.hasOwn(side.market.listing, 'spots') && (!side.market.listing.spots!.roles || side.market.listing.spots!.roles.includes(side.role)))
  expect(each.field.each, 'for one spot').toBe(true)
  expect(answerLines(each.field, { amount: '25', currency: 'EUR' })).toEqual(['€25 each'])
  expect(priceShown(each.field, { amount: '25', currency: 'EUR' })).toEqual({ amount: '€25', rest: 'each' })
  expect(answerLines(hourly.field, [{ amount: '20', currency: 'USD' }]), 'a list, as before markets#45: nothing').toEqual([])
  for (const odd of ['twenty', null, { amount: 5 }, { amount: '5', currency: 'USD', per: 'day' }]) expect(answerLines(hourly.field, odd), JSON.stringify(odd)).toEqual([])
})

test("a number with its unit, and a range in the markets' words: 9 to 11 hours, 18 hours or more, up to 11 hours", () => {
  const { field } = fieldWith(markets, 'a number with a unit', (f) => f.piece === 'number' && f.unit !== undefined)
  const one = { ...field, several: undefined }
  const [a, many] = [unitWords(field.unit!, '1'), unitWords(field.unit!, '2')]
  expect(answerText(one, '1')).toBe(`1 ${a}`)
  expect(answerText(one, { from: '9', to: '11' })).toBe(`9 to 11 ${many}`)
  expect(answerText(one, { from: '18' })).toBe(`18 ${many} or more`)
  expect(answerText(one, { to: '11' })).toBe(`Up to 11 ${many}`)
  for (const odd of [{}, { from: 9 }, [], 3, true]) expect(answerText(one, odd), JSON.stringify(odd)).toBe('')
})

test('an answer in a shape its field no longer takes reads as nothing, or as much of it as fits: no screen breaks on a listing a market outgrew', () => {
  const odd = [{ amount: 3 }, { a: 1 }, ['x', { y: 2 }], 7, true, 'text', { from: 'x' }, { slots: [{ days: 'monday' }] }, { lat: 1, lon: 2 }, { every: 'monday' }]
  for (const piece of ['text', 'number', 'choice', 'place', 'price', 'date', 'photo', 'link'] as const) {
    for (const several of [false, true]) {
      const field = { piece, ...(several && { several: true }), ...(piece === 'choice' && { values: ['a', 'b'] }), ...(piece === 'number' && { unit: 'hours' }) } as Field
      for (const value of odd) {
        const text = answerText(field, value)
        expect(typeof text, `${piece} ${JSON.stringify(value)}`).toBe('string')
        expect(text, `${piece} ${JSON.stringify(value)}`).not.toMatch(/\[object|undefined|NaN/)
      }
    }
  }
})

test('a place by its size and the caption places gives it, never stored: Within 10 km of it, Exact spot near it; with none, by its size', () => {
  const area = { lat: '40.4342', lon: '-3.7031', radiusKm: 10 }
  const spot = { lat: '40.41672', lon: '-3.70358', radiusKm: 0 }
  expect(placeText(area, 'Chamberí, Madrid')).toBe('Within 10 km of Chamberí, Madrid')
  expect(placeText(spot, 'Sol, Madrid')).toBe('Exact spot near Sol, Madrid')
  expect([placeText(area), placeText(spot)]).toEqual(['Within 10 km', 'An exact spot'])
  const { field } = fieldWith(markets, 'a place', (f) => f.piece === 'place')
  const caption = (p: { lat: string }) => (p.lat === area.lat ? 'Chamberí, Madrid' : undefined)
  expect(answerLines(field, area, { caption })).toEqual(['Within 10 km of Chamberí, Madrid'])
  expect(answerLines(field, { area: 'Lyon' }, { caption })).toEqual([])
  expect([placeBox(area, 'Chamberí, Madrid'), placeBox(spot, 'Sol, Madrid'), placeBox({ ...area, radiusKm: 2 })], 'as its box in the form says it').toEqual(['Chamberí, Madrid · 10 km', 'Sol, Madrid · Exact spot', '2 km'])
})

test("a date as the markets read it, a line or the full listing's words, with no zone beside its hours", () => {
  const { field } = fieldWith(markets, 'a date of several', (f) => f.piece === 'date' && f.several === true)
  const weekend = { every: ['saturday', 'sunday'] as Array<'saturday' | 'sunday'>, start: '10:00', end: '13:00', zone: 'America/Monterrey' }
  expect(dateText(field, weekend)).toBe('Weekends at 10:00')
  expect(dateText(field, weekend, true)).toBe('Weekends · 10:00 to 13:00')
  const day = { on: '2026-12-05', start: '10:00', end: '13:00', zone: 'Europe/Lisbon' }
  expect(markets.read(field, day, { today: '2026-11-30' }), 'the package reads it so').toBe('Sat, Dec 5 at 10:00')
  expect(markets.read(field, day, { full: true, today: '2026-11-30' })).toBe('Saturday, December 5 · 10:00 to 13:00')
  expect(answerLines(field, [day, { from: '2027-06-12', to: '2027-06-18' }]).every((line) => !/Lisbon|Monterrey|time/.test(line)), 'no zone').toBe(true)
  expect(markets.read(field, { from: '2027-06-12', to: '2027-06-18' }, { today: '2026-11-30' })).toBe('Jun 12 to 18')
  expect(answerLines(field, [{ on: '2027-06-05', spots: '3' }]), 'a time with its own spots, as before markets#45: as much as reads').toHaveLength(1)
})

/** A role whose preview, past its description and price, opens with fields that wait on nothing and are not photos, of these pieces: its market, role, those fields' names, and its price as asked. */
function previewing(pieces: Field['piece'][]) {
  for (const side of sides(markets)) {
    const { market, role } = side
    const price = priceOf(market)
    const first = previewOf(market).filter((n) => n !== 'description' && market.listing[n] && market.listing[n]!.piece !== 'price' && market.listing[n]!.piece !== 'photo' && (!market.listing[n]!.roles || market.listing[n]!.roles!.includes(role)))
    const names = first.slice(0, pieces.length)
    const plain = names.every((n, i) => market.listing[n]!.piece === pieces[i] && !market.listing[n]!.when && Array.isArray(market.listing[n]!.values))
    const asked = price && askOf(market.name, role).find((f) => f.name === price.name)
    if (names.length === pieces.length && plain && market.listing.description && asked) return { ...side, names, price: asked }
  }
  throw new Error(`No market in the directory previews ${pieces.join(', then ')} first`)
}

test("a listing's card in every market: its title, else its description's first line, else its preview's first; the next of its preview it holds; its price as a card shows it, a request's under its label", () => {
  const { market, role, names, price } = previewing(['choice', 'choice'])
  const [a, b] = names as [string, string]
  const value = (n: string) => (market.listing[n]!.values as string[])[0]!
  const held = (n: string) => (market.listing[n]!.several ? [value(n)] : value(n))
  const paid = { amount: '30', currency: 'USD', ...(price.hourly && { per: 'hour' as const }) }
  const lesson = { description: 'One hour online.\nBring a notebook.', [a]: held(a), [price.name]: paid, [b]: held(b) }
  expect(cardLines(market, role, lesson), `the description first, then the preview: ${a}`).toEqual({ title: 'One hour online.', line: choiceWords(market.listing[a]!, value(a)), price: priceShown(price, paid) })
  expect(cardLines(market, role, lesson, { request: true }).price, 'a request: its label').toEqual(priceShown(price, paid, true))
  expect(cardLines(market, role, lesson, { request: true }).price?.label).toBe(price.label)
  expect(cardLines(market, role, { [a]: held(a), [b]: held(b) }), 'no description, no price: the preview as it runs').toEqual({ title: choiceWords(market.listing[a]!, value(a)), line: choiceWords(market.listing[b]!, value(b)), price: null })
  expect(cardLines(market, role, { ...lesson, [price.name]: [paid] }).price, 'a price list, as before markets#45: none').toBeNull()
  expect(cardLines(market, role, { ...lesson, title: '  Maths, online ' }).title, 'its title when it has one, as markets#44 lets every listing hold').toBe('Maths, online')
  expect(cardLines(market, role, { ...lesson, title: ' ' }).title, 'an empty one: the description').toBe('One hour online.')
  expect([titleOf({ title: 'Coat' }), titleOf({ description: '\n Blue coat \nWarm' }), titleOf({ title: 7, description: 'Red' }), titleOf({})], 'the title, else the first line, else nothing').toEqual(['Coat', 'Blue coat', 'Red', ''])
})

test('a number with its unit, one when it is 1, else many; a unit the app has no words for, as its own name', () => {
  expect([unitWords('nights', '1'), unitWords('nights', '3'), unitWords('nights', '1.5'), unitWords('nights')]).toEqual(['night', 'nights', 'nights', 'nights'])
  expect([unitWords('square-metres', '1'), unitWords('square-metres', '30')]).toEqual(['square metre', 'square metres'])
  expect([unitWords('cubic-metres', '1'), unitWords('cubic-metres', '3')]).toEqual(['cubic metres', 'cubic metres'])
  for (const unit of UNITS) expect(unitWords(unit, '2'), unit).toMatch(/^[a-z]+( [a-z]+)*$/)
})

test("a day line before a thread's first message, and wherever the day changes on the device's calendar", () => {
  const evening = new Date(2026, 10, 3, 23, 50).getTime()
  expect(newDay(undefined, evening), 'the first').toBe(true)
  expect(newDay(new Date(2026, 10, 3, 8, 0).getTime(), evening), 'the same day').toBe(false)
  expect(newDay(evening, new Date(2026, 10, 4, 0, 5).getTime()), 'past midnight').toBe(true)
  expect(newDay(new Date(2025, 10, 4, 12).getTime(), new Date(2026, 10, 4, 12).getTime()), 'a year on').toBe(true)
})

test("a thread's day line says Today, else the day; a message's time shows under the last of its run", () => {
  const now = new Date(2026, 10, 3, 20, 0).getTime()
  expect(dayWords(new Date(2026, 10, 3, 9, 0).getTime(), now)).toBe('Today')
  expect(dayWords(new Date(2026, 10, 2, 9, 0).getTime(), now)).not.toBe('Today')
  const at = (h: number, d = 3) => new Date(2026, 10, d, h).getTime()
  const thread = [
    { mine: false, time: at(9) },
    { mine: false, time: at(10) },
    { mine: true, time: at(11) },
    { mine: true, time: at(12) },
    { mine: true, time: at(9, 4) },
  ]
  expect(thread.map((_, i) => lastOfRun(thread, i)), 'the side changes, the day changes, the last').toEqual([false, true, false, true, true])
})

test('what came about a profile with no score yet, by kind: how many of each, one or more', () => {
  expect(saidCount([{ kind: 'vouch' }])).toBe('1 vouch')
  expect(saidCount([{ kind: 'vouch' }, { kind: 'report' }, { kind: 'vouch' }])).toBe('2 vouches, 1 report')
  expect(saidCount([{ kind: 'report' }, { kind: 'report' }])).toBe('2 reports')
  expect(saidCount([])).toBe('')
})
