// What the form's date sheets write (dates.ts), checked against the markets' own checker: days tapped,
// one answer each at the same hours; a weekly repeat from its first day to its last within its weeks,
// 12 unless changed, or with no end; a span, its first day and its last, in either order; hours only
// with a start, in the zone given; an answer opened again as it was; which have passed; and, as a
// listing is posted, its hours put in one zone, its place's, the rest as they were.

import { expect, test } from 'vitest'

import { betweenDays, comingDays, daysAnswers, daysPickOf, hasHours, passed, repeatDays, spanAnswer, spanPickOf, switchRepeat, tapDay, tapSpan, tapWeekday, todayOf, weekdayOf, weeksOf, withZones } from '../src/dates.ts'
import { type DateValue, markets } from '../src/markets.ts'
import { fieldWith } from './directory.ts'

const ZONE = 'Europe/Lisbon'
const TODAY = '2026-11-30'

/** A date field of several, and whether the markets take these answers in it. */
const days = fieldWith(markets, 'a date of several, waiting on nothing', (f) => f.piece === 'date' && f.several === true && !f.when)
const fit = (answers: DateValue[]) => markets.checkEntry(days.market.name, days.role, 'listing', { [days.name]: answers })

test('days and weekdays: Monday first, 1970-01-01 a Thursday, today on the device', () => {
  expect([weekdayOf('1970-01-01'), weekdayOf('2026-12-05'), weekdayOf('2026-12-07')]).toEqual(['thursday', 'saturday', 'monday'])
  expect(todayOf(new Date(2026, 10, 30, 23, 59))).toBe('2026-11-30')
  expect(repeatDays('2026-12-05', ['saturday', 'sunday'], 1)).toEqual(['2026-12-05', '2026-12-06'])
  expect(repeatDays('2026-12-05', ['saturday'], 12).at(-1), 'twelve Saturdays, the last eleven weeks on').toBe('2027-02-20')
  expect(weeksOf('2026-12-05', '2027-02-20')).toBe(12)
})

test('days tapped, Repeat off: one answer a day, in order, all at the same hours, in the zone given; hours only with a start', () => {
  let p = daysPickOf()
  expect(p).toEqual({ days: [], start: '', end: '', repeat: false, every: [], weeks: '12' })
  p = tapDay(tapDay(p, '2026-12-24'), '2026-12-05')
  expect(daysAnswers(p, ZONE, TODAY), 'a day alone').toEqual([{ on: '2026-12-05' }, { on: '2026-12-24' }])
  p = { ...p, start: '18:00', end: '21:30' }
  const made = daysAnswers(p, ZONE, TODAY)
  expect(made).toEqual([
    { on: '2026-12-05', start: '18:00', end: '21:30', zone: ZONE },
    { on: '2026-12-24', start: '18:00', end: '21:30', zone: ZONE },
  ])
  expect(fit(made)).toBeNull()
  expect(daysAnswers({ ...p, start: '' , end: '' }, ZONE, TODAY), 'no start, no hours').toEqual([{ on: '2026-12-05' }, { on: '2026-12-24' }])
  expect(tapDay(p, '2026-12-05').days, 'tapped again, no longer').toEqual(['2026-12-24'])
  expect(tapDay(p, '2027-01-02', true).days, 'a field of one answer: the day in place of any other').toEqual(['2027-01-02'])
})

test("Repeat on: its weekdays the days tapped, from the first to the last within 12 weeks, or as many as typed; none typed, no end; the calendar's soft green, the days it comes back on", () => {
  let p = switchRepeat({ ...tapDay(daysPickOf(), '2026-12-05'), start: '10:00' }, true)
  expect(p.every).toEqual(['saturday'])
  p = tapWeekday(p, 'sunday')
  expect(p.every).toEqual(['saturday', 'sunday'])
  const [twelve] = daysAnswers(p, ZONE, TODAY)
  expect(twelve).toEqual({ every: ['saturday', 'sunday'], from: '2026-12-05', to: '2027-02-21', start: '10:00', zone: ZONE })
  expect(fit([twelve!])).toBeNull()
  expect(daysAnswers({ ...p, weeks: '2' }, ZONE, TODAY)[0]).toMatchObject({ from: '2026-12-05', to: '2026-12-13' })
  expect(daysAnswers({ ...p, weeks: '' }, ZONE, TODAY), 'no weeks: no end').toEqual([{ every: ['saturday', 'sunday'], from: '2026-12-05', start: '10:00', zone: ZONE }])
  expect(comingDays({ ...p, weeks: '2' })).toEqual(['2026-12-06', '2026-12-12', '2026-12-13'])
  expect(daysAnswers({ ...p, every: [] }, ZONE, TODAY), 'no weekday, nothing').toEqual([])
  const days2 = tapDay(p, '2026-12-09')
  expect(days2.every, 'a day tapped with Repeat on: its weekday joins').toEqual(['wednesday', 'saturday', 'sunday'])
  expect(daysAnswers({ ...days2, days: [] }, ZONE, TODAY)[0], 'no day tapped: from the first of its weekdays from today').toMatchObject({ from: '2026-12-02' })
})

test('an answer opened again: as it was; a repeat with no end, no weeks', () => {
  const repeat: DateValue = { every: ['saturday', 'sunday'], from: '2026-12-05', to: '2027-02-21', start: '10:00', zone: ZONE }
  const p = daysPickOf(repeat)
  expect(p).toEqual({ days: ['2026-12-05'], start: '10:00', end: '', repeat: true, every: ['saturday', 'sunday'], weeks: '12' })
  expect(daysAnswers(p, ZONE, TODAY)).toEqual([repeat])
  expect(daysPickOf({ every: ['monday'], start: '09:00', zone: ZONE }).weeks, 'endless').toBe('')
  expect(daysPickOf({ on: '2026-12-24', start: '18:00', zone: ZONE })).toMatchObject({ days: ['2026-12-24'], start: '18:00', repeat: false })
})

test('a span: its first day and its last, tapped in either order; one day alone, from and to the same; the days between; the hours an answer held, kept', () => {
  let p = spanPickOf()
  p = tapSpan(p, '2027-06-18')
  expect(spanAnswer(p)).toEqual({ from: '2027-06-18', to: '2027-06-18' })
  p = tapSpan(p, '2027-06-12')
  expect(p).toEqual({ first: '2027-06-12', last: '2027-06-18' })
  expect(spanAnswer(p)).toEqual({ from: '2027-06-12', to: '2027-06-18' })
  expect(fit([spanAnswer(p)!])).toBeNull()
  expect(betweenDays(p)).toEqual(['2027-06-13', '2027-06-14', '2027-06-15', '2027-06-16', '2027-06-17'])
  expect(tapSpan(p, '2027-07-01'), 'after both, a new first').toEqual({ first: '2027-07-01' })
  expect(spanAnswer(spanPickOf({ from: '2027-06-12', to: '2027-06-18', start: '15:00', zone: ZONE }), { from: '2027-06-12', to: '2027-06-18', start: '15:00', zone: ZONE })).toEqual({ from: '2027-06-12', to: '2027-06-18', start: '15:00', zone: ZONE })
  expect(spanAnswer({})).toBeUndefined()
})

test('passed: its last day before today; a repeat with no end, never', () => {
  expect(passed({ on: '2026-11-29' }, TODAY)).toBe(true)
  expect(passed({ on: '2026-11-30' }, TODAY), 'today has not passed').toBe(false)
  expect(passed({ from: '2026-11-01', to: '2026-11-29' }, TODAY)).toBe(true)
  expect(passed({ every: ['monday'], from: '2026-01-05', to: '2026-03-30' }, TODAY)).toBe(true)
  expect(passed({ every: ['monday'], from: '2026-01-05' }, TODAY)).toBe(false)
})

test("as a listing is posted, every answer with hours takes one zone, its place's or else the device's; a day with no hours, a span with none and every other field stay as they were", () => {
  const fields = [{ name: 'days', piece: 'date' }, { name: 'stay', piece: 'date' }, { name: 'note', piece: 'text' }]
  const body = {
    days: [{ on: '2026-12-05', start: '18:00', zone: 'America/Mexico_City' }, { on: '2026-12-06' }, { every: ['saturday' as const], start: '10:00', end: '12:00', zone: ZONE }],
    stay: { from: '2027-06-12', to: '2027-06-18' },
    note: 'start: 10:00',
  }
  expect(hasHours(fields, body)).toBe(true)
  expect(hasHours(fields, { ...body, days: [{ on: '2026-12-06' }] }), 'no start, no hours').toBe(false)
  expect(hasHours([{ name: 'note', piece: 'text' }], { note: { start: '10:00' } }), 'only a date holds hours').toBe(false)
  const zoned = withZones(fields, body, 'Europe/Madrid')
  expect(zoned).toEqual({
    days: [{ on: '2026-12-05', start: '18:00', zone: 'Europe/Madrid' }, { on: '2026-12-06' }, { every: ['saturday'], start: '10:00', end: '12:00', zone: 'Europe/Madrid' }],
    stay: { from: '2027-06-12', to: '2027-06-18' },
    note: 'start: 10:00',
  })
  expect(withZones(fields, { stay: { from: '2027-06-12', to: '2027-06-12', start: '15:00', zone: ZONE } }, 'Asia/Kathmandu').stay, 'one answer, not a list').toEqual({ from: '2027-06-12', to: '2027-06-12', start: '15:00', zone: 'Asia/Kathmandu' })
  expect(body.days[0]!.zone, 'the body given stays as it was').toBe('America/Mexico_City')
  expect(fit(zoned.days as DateValue[]), 'the markets take it').toBeNull()
})
