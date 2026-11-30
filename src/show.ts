// How an entry's answers read on screen, by their piece (the pieces page). A price and a date read
// as the markets' package reads them (`read`), from the field as the market asks it of the role that
// wrote it, so a price for one spot reads "each": as a line on a card or a row (€18 an hour, Weekends
// at 10:00, Jun 12 to 18), the full listing's words on an offer's page and How it reads (Saturday,
// December 5 · 10:00 to 13:00); never a zone beside the hours. A request's price stands under its
// market's label for the role (Budget €60), never "Up to". A choice by the market's own words for
// it (`xl` is XL, `es` Spanish); a number with its unit, a range as the markets read it (9 to 11
// years, 18 years or more); a place by its size and the caption the app's place names give its
// centre (Within 10 km of Chamberí, Madrid), never stored, else its size; a link as it is. And a
// listing's card. Each answer is read by its shape: one a market no longer gives that field (a
// listing it outgrew) shows as nothing, never breaking the screen it is on. A contact opens with a
// tap when it is a phone number, an email or a link.

import type { Body } from '@foundationforest/folders'

import { type Asked, type DateValue, type Field, type Market, type PlaceValue, type PriceValue, WEEKDAYS, type Weekday, askOf, choiceWords, markets, previewOf } from './markets.ts'

/** A place's caption, the name the place names give its centre, when it is known; undefined until then. */
export type Caption = (place: PlaceValue) => string | undefined

/** How a reader shows answers: `full` as a listing's own page does, else as a line on a card or a row; a place's caption. */
export type Reading = { full?: boolean; caption?: Caption }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A field's answers: a list for a field that takes several, else the one; a list where one belongs (as an older market held a price) is none, so nothing breaks. */
export const answersOf = (field: Pick<Field, 'several'>, value: unknown): unknown[] =>
  value === undefined || value === null ? [] : Array.isArray(value) ? (field.several ? value : []) : [value]

/** Whether a value is a place, as a listing holds it. */
export const isPlace = (v: unknown): v is PlaceValue => isObject(v) && typeof v.lat === 'string' && typeof v.lon === 'string' && Number.isInteger(v.radiusKm)

/** Whether a value is a price, as a listing holds it: one amount in its currency, per hour or for the whole deal. */
export const isPrice = (v: unknown): v is PriceValue => isObject(v) && typeof v.amount === 'string' && typeof v.currency === 'string' && (v.per === undefined || v.per === 'hour')

const DECIMAL = /^-?[0-9]+(\.[0-9]+)?$/
const DAY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/
const TIME = /^[0-9]{2}:[0-9]{2}$/
const decimal = (v: unknown) => typeof v === 'string' && DECIMAL.test(v)
const maybe = (v: unknown, fits: (v: unknown) => boolean) => v === undefined || fits(v)
const isDay = (v: unknown) => typeof v === 'string' && DAY.test(v)
const isTime = (v: unknown) => typeof v === 'string' && TIME.test(v)

/** Whether a value is a date answer as a listing holds it: one day, weekdays every week, or a span, with hours if wanted. */
export const isDate = (v: unknown): v is DateValue => {
  if (!isObject(v) || !maybe(v.start, isTime) || !maybe(v.end, isTime) || !maybe(v.from, isDay) || !maybe(v.to, isDay)) return false
  if (v.on !== undefined) return isDay(v.on)
  if (v.every !== undefined) return Array.isArray(v.every) && v.every.length > 0 && v.every.every((d) => WEEKDAYS.includes(d as Weekday))
  return v.from !== undefined && v.to !== undefined
}

/** Whether one answer has its piece's shape, so the markets can read it: a market that changed may hold one that no longer does. */
const readable = (field: Field, v: unknown): boolean => {
  switch (field.piece) {
    case 'choice':
    case 'text':
    case 'link':
      return typeof v === 'string'
    case 'number':
      return decimal(v) || (isObject(v) && (decimal(v.from) || decimal(v.to)) && maybe(v.from, decimal) && maybe(v.to, decimal))
    case 'price':
      return isPrice(v) && decimal(v.amount)
    case 'place':
      return isPlace(v) && decimal(v.lat) && decimal(v.lon)
    case 'date':
      return isDate(v)
    default:
      return false
  }
}

/** One answer as the markets read it, a line or `full`; nothing where it can't be read. */
const readOne = (field: Field | Asked, v: unknown, full = false): string => {
  try {
    return markets.read({ ...field, several: undefined }, v, full ? { full: true } : undefined)
  } catch {
    return ''
  }
}

/** A date answer as the markets read it: a line (Sat, Dec 5 at 10:00, Weekends at 10:00), or the full listing's words (Saturday, December 5 · 10:00 to 13:00). */
export const dateText = (field: Field | Asked, v: DateValue, full = false): string => readOne(field, v, full)

/**
 * A price as a card shows it: the amount, big (€18); what follows it in the markets' words, small (an
 * hour, each, an hour each), empty for the whole deal; and, for a request, the market's label for it
 * over it (Budget). The field as the market asks it of the role, so a price for one spot says each.
 */
export function priceShown(field: Asked, p: PriceValue, request = false): { label?: string; amount: string; rest: string } {
  const said = readOne(field, p)
  const amount = readOne({ piece: 'price' }, { amount: p.amount, currency: p.currency })
  const rest = said.startsWith(amount) ? said.slice(amount.length).trim() : ''
  return { ...(request && { label: field.label }), amount: amount || said, rest }
}

/** A place in words: its size, then the caption the place names gave its middle where they gave one: Within 10 km of Chamberí, Madrid; Exact spot near Sol, Madrid; Within 10 km; An exact spot. */
export function placeText(p: PlaceValue, caption?: string): string {
  if (caption) return p.radiusKm === 0 ? `Exact spot near ${caption}` : `Within ${p.radiusKm} km of ${caption}`
  return p.radiusKm === 0 ? 'An exact spot' : `Within ${p.radiusKm} km`
}

/** A place as its box in the form says it: the caption the place names gave its middle, then its size: Lavapiés, Madrid · 2 km; Sol, Madrid · Exact spot; with no caption, its size alone. */
export const placeBox = (p: PlaceValue, caption?: string): string => {
  const size = p.radiusKm === 0 ? 'Exact spot' : `${p.radiusKm} km`
  return caption ? `${caption} · ${size}` : size
}

/** Each answer of a field in its own words, those that can be read: the lines a listing shows for it. A price and a date as the markets read them, `full` on a listing's own page. */
export function answerLines(field: Field | Asked, value: unknown, o: Reading = {}): string[] {
  const answers = answersOf(field, value).filter((v) => readable(field, v))
  switch (field.piece) {
    case 'photo':
      return []
    case 'choice':
      return answers.length ? [answers.map((v, i) => choiceWords(field, v as string, i === 0)).join(', ')] : []
    case 'place':
      return answers.map((v) => placeText(v as PlaceValue, o.caption?.(v as PlaceValue)))
    case 'price':
    case 'date':
    case 'number':
      return answers.map((v) => readOne(field, v, o.full)).filter(Boolean)
    default:
      return answers.filter((v): v is string => typeof v === 'string' && v.trim() !== '')
  }
}

/** A field's answer as one line, or empty when there is nothing to show: several in turn. */
export const answerText = (field: Field | Asked, value: unknown, o: Reading = {}) => answerLines(field, value, o).join(field.piece === 'choice' || field.piece === 'number' ? ', ' : '; ')

/** A listing's title: its `title` when it holds one (every listing may, since markets#44), else its description's first line; empty with neither. */
export function titleOf(body: Body): string {
  if (typeof body.title === 'string' && body.title.trim()) return body.title.trim()
  return typeof body.description === 'string' ? (body.description.trim().split('\n')[0] ?? '').trim() : ''
}

/** The price a listing shows, as a card shows it: its market's price field for the role, by its piece, the answer it holds; none without one. */
export function listingPrice(fields: Asked[], body: Body, request: boolean): ReturnType<typeof priceShown> | null {
  const field = fields.find((f) => f.piece === 'price')
  const p = field ? body[field.name] : undefined
  return field && isPrice(p) && readable(field, p) ? priceShown(field, p, request) : null
}

/**
 * A listing's card, in every market, by a profile of `role`: its title (titleOf), else its preview's
 * first; one quiet line, the next of its preview's fields it holds (but its description, its price
 * and its photos), as a line; and its price as a card shows it (priceShown), wherever the market's
 * preview puts it, or none.
 */
export function cardLines(market: Market, role: string, body: Body, o: { request?: boolean; caption?: Caption } = {}): { title: string; line: string; price: ReturnType<typeof priceShown> | null } {
  const fields = askOf(market.name, role, 'listing')
  const byName = new Map(fields.map((f) => [f.name, f]))
  const shown = previewOf(market)
    .map((name) => byName.get(name))
    .filter((f): f is Asked => !!f && f.name !== 'description' && f.piece !== 'price' && f.piece !== 'photo')
    .map((f) => answerText(f, body[f.name], { ...(o.caption && { caption: o.caption }) }))
    .filter(Boolean)
  const named = market.listing.description || typeof body.title === 'string' ? titleOf(body) : ''
  const [title = '', line = ''] = named ? [named, ...shown] : shown
  return { title, line, price: listingPrice(fields, body, o.request === true) }
}

/** Where a contact opens with a tap: a phone number, an email, or a link. Undefined for anything else, a handle, which shows as it is. */
export function contactHref(contact: string): string | undefined {
  const text = contact.trim()
  if (/^https?:\/\/\S+$/i.test(text)) return text
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return `mailto:${text}`
  if (/^\+?[\d\s().-]{6,}$/.test(text) && (text.match(/\d/g) ?? []).length >= 6) return `tel:${text.replace(/[^\d+]/g, '')}`
  return undefined
}

/** A rating as the index gives it, from 1 to 10, to one decimal: 9.4. */
export const ratingText = (rating: number) => rating.toFixed(1)

/** How many reviews: 1 review, 12 reviews. */
export const reviewCount = (n: number) => `${n} review${n === 1 ? '' : 's'}`

/** What came about a profile, by kind, as its rating line says it with no score yet: 1 vouch, 2 vouches, 1 report. */
export function saidCount(received: Array<{ kind: 'review' | 'vouch' | 'report' }>): string {
  const n = (kind: string) => received.filter((r) => r.kind === kind).length
  const words: Array<[number, string, string]> = [
    [n('review'), 'review', 'reviews'],
    [n('vouch'), 'vouch', 'vouches'],
    [n('report'), 'report', 'reports'],
  ]
  return words
    .filter(([count]) => count > 0)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`)
    .join(', ')
}

/** How many profiles: 1 profile, 2 profiles. */
export const profileCount = (n: number) => `${n} profile${n === 1 ? '' : 's'}`
