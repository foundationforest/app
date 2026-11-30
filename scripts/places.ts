// The app's place file, src/places/places.bin (README.md, Behind the scenes, Place names): every town
// and city section in GeoNames' cities500, as the index builds its own (services'
// index/scripts/places.ts), with each town's time zone, and other names only where they fit, the
// biggest places first. Downloaded into memory, written to a new file, checked with the app's own
// code (checks.ts), and only then renamed into place: a build whose checks fail leaves the file as it
// was. Run by hand, never by a deploy, and the file committed:
//
//   npm run places    writes src/places/places.bin

import { createHash } from 'node:crypto'
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { unzipSync } from 'fflate'

import { type About, CREDIT, FORMAT, type Lookup, NEAR_KM, type PlaceFile, fold, kmBetween, readPlaces } from '../src/places/places.ts'

export const FILE = 'places.bin'
export const SOURCES = { geonames: 'https://download.geonames.org/export' }

/**
 * The bytes the other names may take, before they are gzipped: each town's, the biggest first, all of
 * them or none, until the next would pass this. About 1 MB gzipped, so the file stays near 4 MB.
 */
export const OTHER_BYTES = 2_400_000

/** GeoNames' places that are no longer there: abandoned, historical and destroyed. */
const GONE = new Set(['PPLQ', 'PPLH', 'PPLW'])

export type Check = { name: string; run(places: Lookup, bytes: number): string | null }
type Source = About['sources'][number]

const lines = (text: string) => text.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.replace(/\r$/, '').split('\t'))

type Town = { order: number; name: string; names: string; lat: number; lon: number; section: boolean; cc: string; a1: string; a2: string; people: number; zone: string }

/**
 * Each city section's city: the place with the most people within NEAR_KM of it, in its country,
 * that is not a section itself, as GeoNames gives a section no city. Found through a grid of
 * one-degree squares, each section looking in its own and the eight round it.
 */
export function citiesOf<T extends Pick<Town, 'name' | 'lat' | 'lon' | 'section' | 'cc' | 'people'>>(towns: T[]): Map<T, T> {
  const square = (lat: number, lon: number) => `${Math.floor(lat)},${Math.floor(lon)}`
  const grid = new Map<string, T[]>()
  for (const t of towns) {
    if (t.section) continue
    const key = square(t.lat, t.lon)
    const list = grid.get(key)
    if (list) list.push(t)
    else grid.set(key, [t])
  }
  const cities = new Map<T, T>()
  for (const s of towns) {
    if (!s.section) continue
    let best: T | undefined
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const t of grid.get(square(s.lat + i, s.lon + j)) ?? [])
          if (t.cc === s.cc && kmBetween(s, t) <= NEAR_KM && (!best || t.people > best.people || (t.people === best.people && t.name < best.name))) best = t
    if (best) cities.set(s, best)
  }
  return cities
}

export async function build(o: { dir: string; sources?: typeof SOURCES; checks?: Check[]; log?: (line: string) => void; otherBytes?: number }) {
  const sources = o.sources ?? SOURCES
  const log = o.log ?? (() => {})
  const got: Source[] = []
  async function download(url: string): Promise<Uint8Array> {
    // A busy source (429, or a 5xx) is asked again, up to 5 times, after the wait it asks for or
    // 10, 20, 40 and 80 seconds, so a busy moment fails no build.
    let res: Response
    for (let tries = 1; ; tries++) {
      res = await fetch(url)
      if ((res.status !== 429 && res.status < 500) || tries === 5) break
      const after = res.headers.get('retry-after')
      const wait = after !== null && /^\d+$/.test(after) ? Number(after) : 10 * 2 ** (tries - 1)
      log(`${url} answered ${res.status}; asking again in ${wait} seconds`)
      await res.body?.cancel()
      await new Promise((r) => setTimeout(r, wait * 1000))
    }
    if (!res.ok) throw new Error(`${url} answered ${res.status}`)
    const bytes = new Uint8Array(await res.arrayBuffer())
    got.push({ url, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), modified: res.headers.get('last-modified') })
    log(`${url}: ${bytes.length} bytes`)
    return bytes
  }
  const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)
  async function unzipped(url: string, name: string): Promise<string> {
    const file = unzipSync(await download(url), { filter: (f) => f.name === name })[name]
    if (!file) throw new Error(`${url} holds no ${name}`)
    return text(file)
  }

  const countryNames = new Map(lines(text(await download(`${sources.geonames}/dump/countryInfo.txt`))).map((l) => [l[0]!, l[4]!]))
  const admin1 = new Map(lines(text(await download(`${sources.geonames}/dump/admin1CodesASCII.txt`))).map((l) => [l[0]!, l[1]!]))
  const admin2 = new Map(lines(text(await download(`${sources.geonames}/dump/admin2Codes.txt`))).map((l) => [l[0]!, l[1]!]))
  const cities = lines(await unzipped(`${sources.geonames}/dump/cities500.zip`, 'cities500.txt'))

  let gone = 0
  const towns: Town[] = cities.flatMap((l, order) => {
    const [, name, , names, lat, lon, , feature, cc, , a1, a2] = l as [string, string, string, string, string, string, string, string, string, string, string, string]
    if (GONE.has(feature)) {
      gone++
      return []
    }
    return [{ order, name, names, lat: Number(lat), lon: Number(lon), section: feature === 'PPLX', cc, a1, a2, people: Number(l[14]) || 0, zone: l[17] ?? '' }]
  })
  const cityOf = citiesOf(towns)
  // How many towns use each spelling, as their own name or another, for choosing which to show.
  const uses = new Map<string, number>()
  for (const t of towns) for (const name of new Set([t.name, ...t.names.split(',')])) if (name) uses.set(name, (uses.get(name) ?? 0) + 1)
  /** A town's other names, each once, but those its own name already matches, as the index keeps them. */
  const othersOf = (t: Town) => {
    const own = fold(t.name)
    const kept = new Set<string>()
    for (const name of t.names.split(',')) if (fold(name) && fold(name) !== own) kept.add(name)
    return [...kept]
  }

  // Every town, in the file's order: by country, state and district, then by latitude, longitude and name.
  const at = (t: Town) => [t.cc, t.a1, t.a2].join('\t')
  const e4 = (x: number) => Math.round(x * 10_000)
  towns.sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : e4(a.lat) - e4(b.lat) || e4(a.lon) - e4(b.lon) || (a.name < b.name ? -1 : a.name > b.name ? 1 : a.order - b.order)))
  const numberOf = new Map(towns.map((t, i) => [t, i]))

  const tables = { countries: [] as Array<[string, string]>, states: [] as string[], districts: [] as string[], zones: [] as string[] }
  const ix = { countries: new Map<string, number>(), states: new Map<string, number>(), districts: new Map<string, number>(), zones: new Map<string, number>(), wheres: new Map<string, number>() }
  const indexOf = (map: Map<string, number>, key: string, add: () => number) => map.get(key) ?? (map.set(key, add()), map.get(key)!)
  const wheres: number[] = []
  const columns: PlaceFile['towns'] = { name: [], lat: [], lon: [], people: [], where: [], zone: [], city: [] }
  let [lat, lon, where, section] = [0, 0, 0, 0]
  for (const [i, t] of towns.entries()) {
    const c = indexOf(ix.countries, t.cc, () => tables.countries.push([t.cc, countryNames.get(t.cc) ?? '']) - 1)
    const state = admin1.get(`${t.cc}.${t.a1}`)
    const district = admin2.get(`${t.cc}.${t.a1}.${t.a2}`)
    const s = state === undefined ? -1 : indexOf(ix.states, state, () => tables.states.push(state) - 1)
    const d = district === undefined ? -1 : indexOf(ix.districts, district, () => tables.districts.push(district) - 1)
    const w = indexOf(ix.wheres, `${c}.${s}.${d}`, () => wheres.push(c, s, d) / 3 - 1)
    columns.name.push(t.name)
    columns.lat.push(e4(t.lat) - lat)
    columns.lon.push(e4(t.lon) - lon)
    columns.people.push(t.people)
    columns.where.push(w - where)
    columns.zone.push(indexOf(ix.zones, t.zone, () => tables.zones.push(t.zone) - 1))
    const city = cityOf.get(t)
    if (city) columns.city.push(i - section, numberOf.get(city)!), (section = i)
    ;[lat, lon, where] = [e4(t.lat), e4(t.lon), w]
  }

  // The other names: each town's, the biggest first, all or none, until the next would not fit.
  const others: PlaceFile['others'] = []
  const budget = o.otherBytes ?? OTHER_BYTES
  const kept = { towns: 0, names: 0, bytes: 0, cut: 0 }
  let names = 0
  for (const t of towns) names += othersOf(t).length
  for (const t of [...towns].sort((a, b) => b.people - a.people || a.order - b.order)) {
    const list = othersOf(t)
    if (!list.length) continue
    const bytes = list.reduce((sum, name) => sum + Buffer.byteLength(name) + 1, 0)
    if (kept.bytes + bytes > budget) {
      kept.cut = t.people
      break
    }
    others.push(numberOf.get(t)!, ...list.map((name) => (uses.get(name)! > 1 ? ([name, uses.get(name)!] as [string, number]) : name)))
    kept.towns++
    kept.names += list.length
    kept.bytes += bytes
  }

  const about: About = {
    built: new Date().toISOString(),
    sources: got,
    counts: { towns: towns.length, countries: tables.countries.length, names, gone },
    others: kept,
    credit: CREDIT,
  }
  const placeFile: PlaceFile = { format: FORMAT, about, ...tables, wheres, towns: columns, others }
  const bytes = gzipSync(JSON.stringify(placeFile), { level: 9 })
  log(`${towns.length} towns in ${tables.countries.length} countries, ${tables.zones.length} time zones; left out: ${gone} places no longer there`)
  log(`other names: ${kept.names} of ${names}, for ${kept.towns} towns${kept.cut ? `, every town of more than ${kept.cut} people` : ''}; ${bytes.length} bytes in all`)

  mkdirSync(o.dir, { recursive: true })
  const file = join(o.dir, FILE)
  const next = `${file}.new`
  writeFileSync(next, bytes)
  const places = readPlaces(gunzipSync(bytes).toString('utf8'))
  const failed = (o.checks ?? []).flatMap((c) => {
    const why = c.run(places, bytes.length)
    return why === null ? [] : [`${c.name}: ${why}`]
  })
  if (failed.length) {
    rmSync(next, { force: true })
    throw new Error(`the build's checks failed, and it kept no file:\n${failed.join('\n')}`)
  }
  renameSync(next, file)
  log(`${o.checks?.length ?? 0} checks passed; ${file}`)
  return { file, about, bytes: bytes.length }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { CHECKS } = await import('./checks.ts')
  await build({ dir: join(dirname(fileURLToPath(import.meta.url)), '../src/places'), checks: CHECKS, log: console.log })
}
