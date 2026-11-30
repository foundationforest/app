// What the form's date sheets write (the pieces page's date), worked out apart from the screen:
//
// - Days (a field the market opens as days, `way: day`): the days tapped on the calendar, each its
//   own answer, `{ on }`, all with the same hours; or, with Repeat on, one answer every week on the
//   weekdays picked, `{ every, from, to }`, from its first day (the earliest tapped) to its last
//   within so many weeks (12 unless changed). An answer held already opens as it was, and one the
//   sheet can't show all of (a repeat with no first day, or no last: endless) stays as it was until
//   something in the sheet changes.
// - Spans (`way: from-to`): a first day and a last, `{ from, to }`, tapped in either order.
// - Hours, when a start is given: the start, the end if given, and the zone they are in, by its IANA
//   name: the device's own as the sheet writes them; as the listing is posted, every answer with
//   hours takes the zone of the place nearest the listing's place, else the device's (withZones,
//   Listing.tsx).
//
// And which answers have passed: one whose last day is before today. Days are YYYY-MM-DD, counted as
// whole days since 1970-01-01 in UTC, so no zone moves them.

import { type DateValue, WEEKDAYS, type Weekday } from './markets.ts'

const DAY_MS = 86_400_000

/** How many weeks a repeat runs unless the person says otherwise. */
export const WEEKS = 12

/** A day's number, days since 1970-01-01. */
export const numberOf = (day: string): number => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) / DAY_MS
/** A day from its number, as YYYY-MM-DD. */
export const dayOf = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10)
/** A day's weekday: 1970-01-01 was a Thursday. */
export const weekdayOf = (day: string): Weekday => WEEKDAYS[(((numberOf(day) + 3) % 7) + 7) % 7]!
/** Today on the device's calendar, as YYYY-MM-DD. */
export const todayOf = (now = new Date()): string => dayOf(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS)
/** The device's own time zone, by its IANA name. */
export const deviceZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Weekdays in the week's order, Monday first, each once. */
const inWeek = (days: Iterable<Weekday>): Weekday[] => {
  const set = new Set(days)
  return WEEKDAYS.filter((d) => set.has(d))
}

/** Every day from `from` within `weeks` weeks that falls on one of `every`, in order. */
export function repeatDays(from: string, every: readonly Weekday[], weeks: number): string[] {
  const first = numberOf(from)
  const out: string[] = []
  for (let n = first; n < first + 7 * weeks; n++) if (every.includes(weekdayOf(dayOf(n)))) out.push(dayOf(n))
  return out
}

/** How many weeks a repeat runs, from its first day to its last, counted up: none for one with no end. */
export const weeksOf = (from: string, to: string): number => Math.max(1, Math.ceil((numberOf(to) - numberOf(from) + 1) / 7))

/** What the days sheet holds: the days tapped, the hours, whether it repeats, on which weekdays, for how many weeks ('' for no end). */
export type DaysPick = { days: string[]; start: string; end: string; repeat: boolean; every: Weekday[]; weeks: string }

/** The days sheet as it opens: empty, or with an answer it edits. A repeat's first day is the day the calendar shows picked. */
export function daysPickOf(v?: DateValue): DaysPick {
  const hours = { start: v?.start ?? '', end: v?.end ?? '' }
  if (!v) return { days: [], ...hours, repeat: false, every: [], weeks: String(WEEKS) }
  if ('every' in v) {
    const first = v.from === undefined ? undefined : repeatDays(v.from, v.every, 1)[0]
    return { days: first ? [first] : [], ...hours, repeat: true, every: inWeek(v.every), weeks: v.from !== undefined && v.to !== undefined ? String(weeksOf(v.from, v.to)) : '' }
  }
  return { days: 'on' in v ? [v.on] : [], ...hours, repeat: false, every: [], weeks: String(WEEKS) }
}

/** A day tapped on the days sheet: picked, or no longer; with Repeat on, its weekday joins the repeat. `one`: a field that takes one answer, the day in place of any other. */
export function tapDay(p: DaysPick, day: string, one = false): DaysPick {
  const picked = p.days.includes(day)
  const days = picked ? p.days.filter((d) => d !== day) : one ? [day] : [...p.days, day].sort()
  return { ...p, days, ...(p.repeat && !picked && { every: inWeek([...p.every, weekdayOf(day)]) }) }
}

/** Repeat switched on or off: on, its weekdays the tapped days' own. */
export const switchRepeat = (p: DaysPick, repeat: boolean): DaysPick => ({ ...p, repeat, ...(repeat && { every: inWeek(p.days.map(weekdayOf)) }) })

/** A weekday tapped among the repeat's. */
export const tapWeekday = (p: DaysPick, d: Weekday): DaysPick => ({ ...p, every: p.every.includes(d) ? p.every.filter((x) => x !== d) : inWeek([...p.every, d]) })

/** A count of weeks as typed: a whole number from 1, or undefined for none (no end). */
const weeksIn = (text: string): number | undefined => (/^\s*[1-9][0-9]*\s*$/.test(text) ? Number(text) : undefined)

/** The days a repeat comes back on, after its first, within its weeks: the calendar's soft green. */
export function comingDays(p: DaysPick): string[] {
  const from = p.days[0]
  if (!p.repeat || !from || !p.every.length) return []
  return repeatDays(from, p.every, weeksIn(p.weeks) ?? WEEKS).filter((d) => !p.days.includes(d))
}

/**
 * What the days sheet writes, in `zone`: with Repeat on, one answer every week from its first day to
 * its last within its weeks, or with no end; else one answer a day tapped. Hours only with a start.
 * A repeat with no day tapped starts on the first of its weekdays from `today`, where it has an end.
 */
export function daysAnswers(p: DaysPick, zone: string, today: string): DateValue[] {
  const start = p.start.trim()
  const end = p.end.trim()
  const hours = start ? { start, ...(end && { end }), zone } : {}
  if (!p.repeat) return [...p.days].sort().map((on) => ({ on, ...hours }))
  if (!p.every.length) return []
  const weeks = weeksIn(p.weeks)
  const from = [...p.days].sort()[0] ?? (weeks ? repeatDays(today, p.every, 1)[0] : undefined)
  const to = from && weeks ? repeatDays(from, p.every, weeks).at(-1) : undefined
  return [{ every: p.every, ...(from && { from }), ...(to && { to }), ...hours }]
}

/** What the spans sheet holds: its first day and its last, as tapped. */
export type SpanPick = { first?: string; last?: string }

/** The spans sheet as it opens: empty, or with a span it edits. */
export const spanPickOf = (v?: DateValue): SpanPick => (v && !('on' in v) && !('every' in v) ? { first: v.from, last: v.to } : {})

/** A day tapped on the spans sheet: the first, then the last, in either order; tapped again after both, a new first. */
export function tapSpan(p: SpanPick, day: string): SpanPick {
  if (!p.first || p.last) return { first: day }
  return day < p.first ? { first: day, last: p.first } : { first: p.first, last: day }
}

/** The days between a span's first and last: the calendar's soft green. */
export function betweenDays(p: SpanPick): string[] {
  if (!p.first || !p.last) return []
  const out: string[] = []
  for (let n = numberOf(p.first) + 1; n < numberOf(p.last); n++) out.push(dayOf(n))
  return out
}

/** What the spans sheet writes: from its first day to its last, one day if only one was tapped; the hours an answer it edits held, kept. */
export function spanAnswer(p: SpanPick, was?: DateValue): DateValue | undefined {
  if (!p.first) return undefined
  const hours = was?.start === undefined ? {} : { start: was.start, ...(was.end !== undefined && { end: was.end }), ...(was.zone !== undefined && { zone: was.zone }) }
  return { from: p.first, to: p.last ?? p.first, ...hours }
}

/** Whether any date answer in `body`, of the `fields` that are dates, holds hours. */
export const hasHours = (fields: ReadonlyArray<{ name: string; piece: string }>, body: Record<string, unknown>): boolean =>
  fields.some((f) => f.piece === 'date' && [body[f.name]].flat().some((v) => typeof v === 'object' && v !== null && 'start' in v))

/** `body` with every date answer that holds hours in `zone`, the rest as they were: a listing's hours are in its place's zone, else the device's. */
export function withZones<B extends Record<string, unknown>>(fields: ReadonlyArray<{ name: string; piece: string }>, body: B, zone: string): B {
  const zoned = (v: unknown) => (typeof v === 'object' && v !== null && 'start' in v ? { ...v, zone } : v)
  const out: Record<string, unknown> = { ...body }
  for (const f of fields) if (f.piece === 'date' && out[f.name] !== undefined) out[f.name] = Array.isArray(out[f.name]) ? (out[f.name] as unknown[]).map(zoned) : zoned(out[f.name])
  return out as B
}

/** An answer's last day, or none for a repeat with no end. */
const lastDay = (v: DateValue): string | undefined => ('on' in v ? v.on : v.to)

/** Whether an answer has passed: its last day is before `today`. */
export const passed = (v: DateValue, today: string): boolean => {
  const last = lastDay(v)
  return last !== undefined && last < today
}
