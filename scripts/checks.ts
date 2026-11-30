// What the real data must answer before the build keeps its file (places.ts), and what the committed
// file must answer in every test run (test/places.test.ts): each check asks the file what a screen
// would ask, with the app's own code, and says what went wrong. One check a country, spread across
// the world, so no country weighs more than another: the index's own (services'
// index/scripts/checks.ts), then each time zone a listing's hours would take, every zone one this
// runtime knows, small towns found by their own names, and the file's size.

import { type Lookup, type Place, type Point, captionOf, kmBetween } from '../src/places/places.ts'
import type { Check } from './places.ts'

/** The most the file may weigh, gzipped: a phone on a slow connection downloads it once. */
export const MAX_BYTES = 5_000_000

const show = (p: Place | undefined) => (p ? `${p.name} (${p.context})` : 'nothing')
const point = (lat: number, lon: number): Point => ({ lat, lon })

/** The first place found for `q` is `want`, else what was. */
function first(name: string, q: string, want: (p: Place) => boolean): Check {
  return {
    name,
    run: (places) => {
      const p = places.find(q)[0]
      return p && want(p) ? null : `first was ${show(p)}`
    },
  }
}

function counted(name: string, of: (places: Lookup) => number, from: number, to: number): Check {
  return {
    name,
    run: (places) => {
      const n = of(places)
      return n >= from && n <= to ? null : `${n}, not ${from} to ${to}`
    },
  }
}

/** Whether this runtime's time zone database knows `zone`. */
const known = (zone: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

export const CHECKS: Check[] = [
  // A city before the smaller places that share its name.
  ...(
    [
      ['monterrey', 'Monterrey', 'MX', 'Nuevo León, Mexico'],
      ['lagos', 'Lagos', 'NG', 'Nigeria'],
      ['sydney', 'Sydney', 'AU', 'New South Wales, Australia'],
    ] as const
  ).map(([q, name, country, context]) => first(`"${q}" is ${name}, ${context}`, q, (p) => p.name === name && p.country === country && p.context === context)),
  // A name typed without its accents finds it, shown as GeoNames spells it.
  first('"sao paulo" is São Paulo, Brazil', 'sao paulo', (p) => p.name === 'São Paulo' && p.country === 'BR' && kmBetween(p, point(-23.5475, -46.6361)) < 1),
  // Another name, in its own language or script, finds the place and is the name shown: kept, as
  // every big place keeps its other names.
  ...(
    [
      ['münchen', 'München', 'Munich', 48.1374, 11.5755],
      ['roma', 'Roma', 'Rome', 41.8919, 12.5113],
      ['wien', 'Wien', 'Vienna', 48.2085, 16.3721],
      ['lisboa', 'Lisboa', 'Lisbon', 38.7251, -9.1498],
      ['αθηνα', 'Αθήνα', 'Athens', 37.9838, 23.7278],
      ['nueva york', 'Nueva York', 'New York City', 40.7143, -74.006],
      ['москва', 'Москва', 'Moscow', 55.752, 37.6178],
      ['東京', '東京', 'Tokyo', 35.6895, 139.6917],
      ['กรุงเทพมหานคร', 'กรุงเทพมหานคร', 'Bangkok', 13.754, 100.5014],
      ['bombay', 'Bombay', 'Mumbai', 19.0728, 72.8826],
      ['ঢাকা', 'ঢাকা', 'Dhaka', 23.7104, 90.4074],
      ['لاہور', 'لاہور', 'Lahore', 31.558, 74.3507],
      ['القاهرة', 'القاهرة', 'Cairo', 30.0626, 31.2497],
      ['አዲስ አበባ', 'አዲስ አበባ', 'Addis Ababa', 9.025, 38.7469],
    ] as const
  ).map(([q, shown, city, lat, lon]) => first(`"${q}" is ${city}, shown as ${shown}`, q, (p) => p.name === shown && kmBetween(p, point(lat, lon)) < 1)),
  // A city section stands alone with its city.
  ...(
    [
      ['chamberi', 'Chamberí, Madrid'],
      ['miraflores', 'Miraflores, Lima'],
    ] as const
  ).map(([q, caption]) => first(`"${q}" stands alone as ${caption}`, q, (p) => p.caption === caption)),
  // A circle at a city's centre is named by the city.
  ...(
    [
      [-34.6, -58.38, 10, 'Buenos Aires, Buenos Aires F.D.'],
      [-1.29, 36.82, 10, 'Nairobi, Nairobi County'],
      [6.93, 79.85, 5, 'Colombo, Western Province'],
    ] as const
  ).map(([lat, lon, radiusKm, caption]): Check => ({
    name: `a circle of ${radiusKm} km at ${lat}, ${lon} is named ${caption}`,
    run: (places) => {
      const named = captionOf(places.name(point(lat, lon)), radiusKm)
      return named === caption ? null : `it was named ${named}`
    },
  })),
  // A listing's hours take the zone of the place nearest its centre: one country each, a country
  // with two zones twice, a half and a three-quarter hour, and across 180 degrees.
  ...(
    [
      ['Monterrey', 25.6866, -100.3161, 'America/Monterrey'],
      ['Tijuana', 32.5027, -117.0037, 'America/Tijuana'],
      ['Indianapolis', 39.7684, -86.158, 'America/Indiana/Indianapolis'],
      ['Honolulu', 21.3069, -157.8583, 'Pacific/Honolulu'],
      ['Manaus', -3.1019, -60.025, 'America/Manaus'],
      ['São Paulo', -23.5475, -46.6361, 'America/Sao_Paulo'],
      ['Reykjavík', 64.1355, -21.8954, 'Atlantic/Reykjavik'],
      ['Madrid', 40.4165, -3.7026, 'Europe/Madrid'],
      ['Lagos', 6.4541, 3.3947, 'Africa/Lagos'],
      ['Nairobi', -1.2833, 36.8167, 'Africa/Nairobi'],
      ['Kolkata', 22.5626, 88.363, 'Asia/Kolkata'],
      ['Kathmandu', 27.7017, 85.3206, 'Asia/Kathmandu'],
      ['Perth', -31.9522, 115.8614, 'Australia/Perth'],
      ['Sydney', -33.8678, 151.2073, 'Australia/Sydney'],
      ['Auckland', -36.8485, 174.7633, 'Pacific/Auckland'],
      ['Taveuni, across 180 degrees', -16.69, -179.99, 'Pacific/Fiji'],
    ] as const
  ).map(([where, lat, lon, zone]): Check => ({
    name: `hours at ${where} are in ${zone}`,
    run: (places) => {
      const got = places.zoneAt(point(lat, lon))
      return got === zone ? null : `they were in ${got}`
    },
  })),
  {
    name: 'every time zone is one this runtime knows',
    run: (places) => {
      const unknown = places.zones().filter((z) => !known(z))
      return unknown.length ? `unknown: ${unknown.join(', ')}` : null
    },
  },
  {
    // Every town keeps its own name: small towns, 300 spread through the file, each found by its
    // name and its context.
    name: 'small towns are found by their own names',
    run: (places) => {
      const step = Math.floor(places.count / 300)
      const lost: string[] = []
      for (let i = 0; i < places.count; i += step) {
        const town = places.town(i)
        const q = `${town.name} ${town.context}`
        if (town.radiusKm > 1 || q.length > 100) continue
        if (!places.find(q).some((p) => p.lat === town.lat && p.lon === town.lon)) lost.push(show(town))
      }
      return lost.length ? `not found: ${lost.slice(0, 5).join('; ')}` : null
    },
  },
  counted('the world holds about 237,000 towns and city sections', (p) => p.about().counts.towns, 225_000, 250_000),
  counted('in about 246 countries', (p) => p.about().counts.countries, 240, 250),
  counted('with about 970,000 other names, of which the biggest places keep about 160,000', (p) => p.about().others.names, 120_000, 200_000),
  {
    name: `the file weighs ${MAX_BYTES} bytes at most`,
    run: (_, bytes) => (bytes <= MAX_BYTES ? null : `it weighs ${bytes}`),
  },
]
