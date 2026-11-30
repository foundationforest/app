// The app's place names (src/places/places.ts, scripts/places.ts): against the index's own code,
// both built from services' small world in GeoNames' formats (services' index/test/geonames.ts),
// served on loopback with a time zone for each town, the app finds what the index finds, in its
// order, and names every point as it names it, so a circle reads the same in the app and on the
// index; given a point, the app's search puts the nearest first; each town keeps its time zone;
// other names go in the biggest places first, all of a town's or none; a check that fails keeps no
// file. And the committed file answers every check the build asks of the real data, across the world.

import { createServer } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

import { zipSync } from 'fflate'
import { afterAll, beforeAll, expect, test } from 'vitest'

import { build as buildIndex } from '../services/index/scripts/places.ts'
import { openPlaces } from '../services/index/src/places.ts'
import { ADMIN1, ADMIN2, CITIES, COUNTRIES } from '../services/index/test/geonames.ts'
import { CHECKS } from '../scripts/checks.ts'
import { FILE, build } from '../scripts/places.ts'
import { type Lookup, captionOf, readPlaces } from '../src/places/places.ts'

/** Each country's time zone in the small world, and Monterrey's state's own. */
const ZONES: Record<string, string> = { MX: 'America/Mexico_City', ES: 'Europe/Madrid', CO: 'America/Bogota', FJ: 'Pacific/Fiji', DE: 'Europe/Berlin', IT: 'Europe/Rome', DO: 'America/Santo_Domingo', JP: 'Asia/Tokyo', LS: 'Africa/Maseru', BD: 'Asia/Dhaka', TH: 'Asia/Bangkok', GR: 'Europe/Athens' }
/** Services' small world, each town given its time zone, GeoNames' 18th column. */
const WORLD = CITIES.split('\n')
  .map((l) => {
    const c = l.split('\t')
    if (c.length < 19) return l
    c[17] = c[10] === '19' && c[8] === 'MX' ? 'America/Monterrey' : ZONES[c[8]!]!
    return c.join('\t')
  })
  .join('\n')

let server: ReturnType<typeof createServer>
let geonames: string
const tmp = () => mkdtempSync(join(tmpdir(), 'app-places-'))
/** The app's file, built from the small world into a new directory, read. */
const built = async (o: { otherBytes?: number; checks?: typeof CHECKS; dir?: string } = {}) => {
  const dir = o.dir ?? tmp()
  const made = await build({ dir, sources: { geonames }, ...o })
  return { ...made, dir, places: readPlaces(gunzipSync(readFileSync(made.file)).toString('utf8')) }
}
let app: Lookup
let index: ReturnType<typeof openPlaces>

beforeAll(async () => {
  const files: Record<string, Uint8Array> = {
    '/dump/countryInfo.txt': new TextEncoder().encode(COUNTRIES),
    '/dump/admin1CodesASCII.txt': new TextEncoder().encode(ADMIN1),
    '/dump/admin2Codes.txt': new TextEncoder().encode(ADMIN2),
    '/dump/cities500.zip': zipSync({ 'cities500.txt': new TextEncoder().encode(WORLD) }),
  }
  server = createServer((req, res) => {
    const file = files[req.url ?? '']
    if (file) res.writeHead(200).end(file)
    else res.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  geonames = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  app = (await built()).places
  const indexDir = tmp()
  await buildIndex({ dir: indexDir, sources: { geonames } })
  index = openPlaces(join(indexDir, 'places.sqlite'))
})
afterAll(async () => {
  index?.close()
  await new Promise((resolve) => server.close(resolve))
})

/** Every question services' own place tests ask, and a few more. */
const QUESTIONS = [
  ...['SAN NICOLAS', 'chamberi', 'nicol', 'icolas', 'madrid colombia', 'madrid tokyo', 'ঢাকা', 'กรุงเทพ', 'αθηνα', 'ΑΘΉΝΑ', 'madrid', 'monterrey', 'münchen'],
  ...['東京', 'pinar', 'matei', 'ciudad de mexico', 'roma', 'shibuya', 'barrio solo', 'levuka', 'mexico city', 'MÜNCHEN', 'munchen', 'muenchen', 'monaco', 'muc', 'rom'],
  ...['cdmx', 'CIUDAD DE MÉXICO', 'aldea', 'münchen germany', 'del valle', '', 's', 's, .', 'a'.repeat(101), 'ma', 'zzzz', 'san', 'pueblo', 'mexico', 'spain', 'bavaria'],
]
/** Points across the small world and beyond it: across 180 degrees, at a pole, off the globe, and between two decimals. */
const POINTS: Array<[number, number]> = [
  [25.66, -100.37], [25.664, -100.374], [25.656, -100.366], [-16.69, -179.99], [-16.69, 179.99], [89.99, 0], [-89.99, 120], [-17.3, 178.4], [-29.9, 28.4],
  [91, 0], [Number.NaN, 0], [40.43, -3.7], [4.73, -74.26], [48.13, 11.57], [35.66, 139.7], [23.71, 90.4], [0, 0], [-45, -100],
  ...Array.from({ length: 12 }, (_, i): [number, number] => [-75 + i * 13.6, -170 + i * 31]),
]

test('the app finds what the index finds, in its order, each with its name, context, caption, point, radius and country', () => {
  for (const q of QUESTIONS) expect(app.find(q), q).toEqual(index.find(q))
  expect(app.find('roma').map((p) => p.name)).toEqual(['Roma', 'La Romana', 'Roma'])
})

test('the app names every point as the index names it, and so captions every circle as it does', () => {
  for (const [lat, lon] of POINTS) {
    const point = { lat, lon }
    expect(app.name(point), `${lat}, ${lon}`).toEqual(index.name(point))
    for (const km of [0, 1, 2, 5, 10, 20, 50, 100]) expect(captionOf(app.name(point), km), `${lat}, ${lon}, ${km} km`).toBe(captionOf(index.name(point), km))
  }
})

test("given a point, the app's search puts the nearest first, a name holding every word before a match that needs the context; the index's order breaks ties", () => {
  const named = (q: string, lat: number, lon: number) => app.find(q, { lat, lon }).map((p) => `${p.name} | ${p.context}`)
  expect(named('madrid', 4.71, -74.07)[0], 'near Bogotá').toBe('Madrid | Cundinamarca, Colombia')
  expect(named('madrid', 40.434, -3.7038), 'in Chamberí: both Madrids before Chamberí, nearer, found by its context').toEqual(['Madrid | Provincia de Madrid, Spain', 'Madrid | Cundinamarca, Colombia', 'Chamberí | Provincia de Madrid, Madrid, Spain'])
  expect(named('monterrey', 16.06, -93.37)[0], 'in Chiapas: its Monterrey, before the big one').toBe('Monterrey | Villaflores, Chiapas, Mexico')
  expect(named('pinar', -29.9, 28.4), "nine at one point: the index's order").toEqual(index.find('pinar').map((p) => `${p.name} | ${p.context}`))
  expect(app.find('roma', { lat: -29.4, lon: 27.7 })[0]!.context, 'in Lesotho').toBe('Lesotho')
})

test("each town keeps its time zone: a listing's hours take the zone of the place nearest its centre", () => {
  expect(app.zoneAt({ lat: 25.68, lon: -100.31 }), 'Monterrey').toBe('America/Monterrey')
  expect(app.zoneAt({ lat: 19.39, lon: -99.16 }), 'Colonia del Valle').toBe('America/Mexico_City')
  expect(app.zoneAt({ lat: 40.43, lon: -3.7 }), 'Chamberí').toBe('Europe/Madrid')
  expect(app.zoneAt({ lat: -16.69, lon: -179.99 }), 'Matei, across 180 degrees').toBe('Pacific/Fiji')
  expect(app.zoneAt({ lat: 91, lon: 0 }), 'off the globe').toBeNull()
  expect(app.zones().sort()).toEqual([...new Set(Object.values(ZONES)), 'America/Monterrey'].sort())
})

test("other names go in the biggest places first, all of a town's or none, until the next would not fit; every town keeps its own name", async () => {
  const all = app.about().others
  expect([all.towns, all.names, all.cut]).toEqual([8, 23, 0])
  // Mexico City's three other names: CDMX, Ciudad de Mexico, Ciudad de México, their bytes and a line each.
  const { places: some } = await built({ otherBytes: 40 })
  expect(some.about().others).toEqual({ towns: 1, names: 3, bytes: 40, cut: 10_356_500 })
  expect(some.find('cdmx')[0]!.caption, 'the biggest kept').toBe('CDMX, Mexico City')
  expect([some.find('ঢাকা'), some.find('東京')], 'the next, Dhaka, would not fit: nothing after it').toEqual([[], []])
  expect(some.find('dhaka')[0]!.name, 'found by its own name').toBe('Dhaka')
  expect(some.about().counts, 'every town, and every other name counted').toEqual({ towns: 35, countries: 12, names: 23, gone: 1 })
})

test('a check that fails keeps no file, and leaves one built before as it was; a file of another layout is refused', async () => {
  const dir = tmp()
  await expect(built({ dir, checks: [{ name: 'never', run: () => 'no' }] })).rejects.toThrow(/never: no/)
  expect(readdirSync(dir)).toEqual([])
  await built({ dir, checks: [{ name: 'always', run: (p) => (p.find('monterrey').length ? null : 'none') }] })
  const was = readFileSync(join(dir, FILE))
  await expect(built({ dir, checks: [{ name: 'never', run: () => 'no' }] })).rejects.toThrow(/never: no/)
  expect(readdirSync(dir)).toEqual([FILE])
  expect(readFileSync(join(dir, FILE)).equals(was)).toBe(true)
  expect(() => readPlaces(JSON.stringify({ format: 2 }))).toThrow(/layout 2, not 1/)
})

test("the committed file answers every check the build asks of the real data: one country each, across the world, and its time zones", () => {
  const file = new URL('../src/places/places.bin', import.meta.url)
  expect(existsSync(file), 'npm run places makes it').toBe(true)
  const bytes = readFileSync(file)
  const places = readPlaces(gunzipSync(bytes).toString('utf8'))
  const failed = CHECKS.flatMap((c) => {
    const why = c.run(places, bytes.length)
    return why === null ? [] : [`${c.name}: ${why}`]
  })
  expect(failed).toEqual([])
  expect(CHECKS.length).toBeGreaterThan(40)
})
