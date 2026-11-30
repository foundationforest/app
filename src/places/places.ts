// The app's own place names (README.md, Behind the scenes, Place names): every town and city section
// in GeoNames' cities500, in one file of the app's own, places.bin, which `npm run places`
// (scripts/places.ts) builds from GeoNames and checks with this code before it keeps it. The index's
// data and rules (services' index/src/places.ts, its README's Its place names), ported here, so a
// circle reads the same in the app and on the index; and each town's time zone, which the index does
// not keep. Pure code: the worker that answers the screens (worker.ts), the build's checks and the
// tests all run it.
//
//   find     some words: up to 8 places, best first, as the index orders them; given a point, those
//            nearest it first, the index's order breaking ties (the app's own: it has a map)
//   name     a point: up to 8 places, nearest first, of which captionOf picks the one that names a
//            circle there
//   zoneAt   a point: the time zone of the nearest place, for a listing's hours
//
// A point is rounded to two decimals before name or zoneAt reads it, whoever calls.
//
// The file is JSON, gzipped: small tables (countries, states, districts, time zones, and each town's
// where, its country, state and district), then each town's columns in one order (by country, state,
// district, then latitude), its point as the difference from the town before in ten-thousandths of a
// degree, and the other names kept, each town's after its number. readPlaces reads it, and folds its
// names only when words are first asked of it: folding them all takes seconds on a phone.

/** Which file layout this code reads: the build writes it, a file of any other is refused. */
export const FORMAT = 1
/** How many places a question gives, at most. */
export const MAX = 8
/** A city section's city is within this many kilometres of it. */
export const NEAR_KM = 30
/** A town's size band: from how many live there, its radius. */
export const BANDS = [
  { people: 0, km: 1 },
  { people: 10_000, km: 2 },
  { people: 50_000, km: 3 },
  { people: 200_000, km: 5 },
  { people: 1_000_000, km: 10 },
  { people: 5_000_000, km: 20 },
]
/** A place in this band or above, 200,000 people or more, comes before the whole name typed. */
const BIG = 3
/** The longest question, in characters, and the fewest letters its words hold: fewer finds nothing. */
export const MAX_LENGTH = 100
export const MIN_LETTERS = 2
/** What the names of places credit, on About Forest. */
export const CREDIT = 'Places from GeoNames (https://www.geonames.org), CC BY 4.0.'

// How words are compared, the same in the build and in every question, as the index compares them:
// marks removed (each letter's accents and every script's vowel signs, by Unicode's NFD), lower
// case, and split on anything that is not a letter or a digit.

/** The words of `text`, folded. */
export function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/** `text` folded to its words, one space between each. */
export const fold = (text: string): string => words(text).join(' ')

/** A town's size band, from how many live there. */
export const bandOf = (people: number) => BANDS.findLastIndex((b) => people >= b.people)

/** The context line: each part kept unless it repeats the name or the part before it. */
export function contextOf(name: string, parts: Array<string | undefined>): string {
  const kept: string[] = []
  for (const part of parts) if (part && fold(part) !== fold(name) && fold(part) !== fold(kept.at(-1) ?? '')) kept.push(part)
  return kept.join(', ')
}

/**
 * A place found: the name that matched, its context (the line saying where it is), its caption
 * (the name that stands alone, the one line a screen shows for a circle), its point, its radius in
 * whole kilometres and its country, two letters.
 */
export type Place = { name: string; context: string; caption: string; lat: number; lon: number; radiusKm: number; country: string }
export type Point = { lat: number; lon: number }

const round2 = (x: number) => Math.round(x * 100) / 100

/**
 * Of the other names that matched, each with how many towns use its spelling, the one to show. A
 * name the words typed differ from only by accents or capitals comes first, shown as GeoNames
 * spells it. Then: one written with capitals, where its script has them, as GeoNames'
 * all-lower-case names are machine spellings; among names that differ only so, the spelling most
 * towns use, then one with accents; else the shortest; else the first in code unit order.
 */
export function closest(question: string, names: Array<{ name: string; uses: number }>): string {
  const folded = fold(question)
  const accented = (n: string) => /\p{M}/u.test(n.normalize('NFD'))
  const rank = ({ name: n, uses }: { name: string; uses: number }) => {
    const typed = fold(n) === folded
    return [typed ? 0 : 1, n === n.toLowerCase() && n !== n.toUpperCase() ? 1 : 0, typed ? -uses : 0, typed && !accented(n) ? 1 : 0, n.length]
  }
  const before = (a: { name: string; uses: number }, b: { name: string; uses: number }) => {
    const x = rank(a), y = rank(b)
    const i = x.findIndex((v, j) => v !== y[j])
    return i === -1 ? (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) : x[i]! - y[i]!
  }
  return [...names].sort(before)[0]!.name
}

/** A name that stands alone, a place's caption: the name, then the first of `within` that is not the name itself. */
export function alone(name: string, within: string): string {
  const after = within.split('\n').find((part) => part && fold(part) !== fold(name))
  return after ? `${name}, ${after}` : name
}

/**
 * Which of the names for a point names a circle there: the first, nearest first, whose own size
 * times 5 is at least the circle's, so a city names a wide circle and a village or a section a
 * small one; else the nearest. None when there are none.
 */
export function captionOf(answers: Array<{ caption: string; radiusKm: number }>, radiusKm: number): string | null {
  return (answers.find((a) => a.radiusKm * 5 >= radiusKm) ?? answers[0])?.caption ?? null
}

/** Text in SQLite's own order, as the index sorts it: by UTF-8 bytes, which is by code point. */
export function byCodePoint(a: string, b: string): number {
  if (a === b) return 0
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a.charCodeAt(i), y = b.charCodeAt(i)
    if (x === y) continue
    // Half of a code point past U+FFFF comes after every code point under it.
    const sx = x >= 0xd800 && x <= 0xdfff, sy = y >= 0xd800 && y <= 0xdfff
    return sx === sy ? x - y : sx ? 1 : -1
  }
  return a.length - b.length
}

const KM_PER_DEGREE = (Math.PI / 180) * 6371.0088
/** Degrees to radians, as SQLite's radians() and the index's build work them out, to the last bit. */
const radians = (x: number) => x * (Math.PI / 180)

/** Kilometres between two points, by the haversine formula, as the index works them out. */
export function kmBetween(a: Point, b: Point): number {
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.sin(radians(b.lat - a.lat) / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lon - a.lon) / 2) ** 2))
}

/** Half-widths of the box, in degrees, tried in turn until its inner circle holds the 8th place, as the index tries them. */
const BOXES = [0.05, 0.2, 1, 5, 30, 180]

/** What the build says of what it made: when, from what, how many, and which other names it kept. */
export type About = {
  built: string
  sources: Array<{ url: string; bytes: number; sha256: string; modified: string | null }>
  counts: { towns: number; countries: number; names: number; gone: number }
  /** The other names kept: how many towns' and names, their bytes, and the people of the biggest town whose names did not fit (0 when every town's did). */
  others: { towns: number; names: number; bytes: number; cut: number }
  credit: string
}

/** The file, as the build writes it and readPlaces reads it. */
export type PlaceFile = {
  format: typeof FORMAT
  about: About
  /** Each country's two letters and its name ('' for none). */
  countries: Array<[string, string]>
  states: string[]
  districts: string[]
  zones: string[]
  /** Each where: its country, state and district, three numbers in a row, -1 for none. */
  wheres: number[]
  towns: {
    name: string[]
    /** In ten-thousandths of a degree, each the difference from the town before. */
    lat: number[]
    lon: number[]
    people: number[]
    /** Each the difference from the town before. */
    where: number[]
    zone: number[]
    /** A city section and its city, two numbers in a row: the section's, the difference from the one before, and its city's. */
    city: number[]
  }
  /** A town's number, then its other names: a name more than one town uses as [name, how many]. */
  others: Array<number | string | [string, number]>
}

export type Lookup = ReturnType<typeof readPlaces>

/** The file read: its places, found by words and named by a point. Refuses a file of another layout. */
export function readPlaces(text: string) {
  const file = JSON.parse(text) as PlaceFile
  if (file.format !== FORMAT) throw new Error(`the place file is of layout ${String(file.format)}, not ${FORMAT}: npm run places makes it again`)
  const t = file.towns
  const n = t.name.length
  const lat = new Float64Array(n), lon = new Float64Array(n), where = new Int32Array(n), band = new Int8Array(n)
  for (let i = 0, a = 0, o = 0, w = 0; i < n; i++) {
    a += t.lat[i]!
    o += t.lon[i]!
    w += t.where[i]!
    lat[i] = a / 10_000
    lon[i] = o / 10_000
    where[i] = w
    band[i] = bandOf(t.people[i]!)
  }
  const city = new Map<number, number>()
  for (let i = 0, s = 0; i < t.city.length; i += 2) city.set((s += t.city[i]!), t.city[i + 1]!)
  const part = (list: string[], k: number | undefined) => (k === undefined || k < 0 ? undefined : list[k])
  const countryOf = (i: number) => file.countries[file.wheres[where[i]! * 3]!]!
  const stateOf = (i: number) => part(file.states, file.wheres[where[i]! * 3 + 1])
  const districtOf = (i: number) => part(file.districts, file.wheres[where[i]! * 3 + 2])

  const contexts = new Map<number, string>()
  const context = (i: number) => {
    let c = contexts.get(i)
    if (c === undefined) contexts.set(i, (c = contextOf(t.name[i]!, [districtOf(i), stateOf(i), countryOf(i)[1]])))
    return c
  }
  /** What may follow a town's name to stand alone, best first, one a line: a city section's city first. */
  const within = (i: number) => [city.has(i) ? t.name[city.get(i)!] : undefined, stateOf(i), countryOf(i)[1]].filter(Boolean).join('\n')
  const shown = (i: number, name = t.name[i]!): Place => ({
    name,
    context: context(i),
    caption: alone(name, within(i)),
    lat: lat[i]!,
    lon: lon[i]!,
    radiusKm: BANDS[band[i]!]!.km,
    country: countryOf(i)[0],
  })

  // Name's order, the index's: nearest, then a bigger band, the most people, then by name and context.
  const grid = new Map<number, number[]>()
  const cell = (la: number, lo: number) => (Math.min(89, Math.max(-90, Math.floor(la))) + 90) * 360 + Math.min(179, Math.max(-180, Math.floor(lo))) + 180
  for (let i = 0; i < n; i++) {
    const k = cell(lat[i]!, lon[i]!)
    const list = grid.get(k)
    if (list) list.push(i)
    else grid.set(k, [i])
  }
  /** The towns in a box of latitudes and up to two pieces of longitude, each a [west, east]. */
  const inBox = (south: number, north: number, pieces: Array<[number, number]>) => {
    const out: number[] = []
    for (let la = Math.max(-90, Math.floor(south)); la <= Math.min(89, Math.floor(north)); la++)
      for (const [west, east] of pieces)
        for (let lo = Math.max(-180, Math.floor(west)); lo <= Math.min(179, Math.floor(east)); lo++)
          for (const i of grid.get(cell(la, lo)) ?? []) if (lat[i]! >= south && lat[i]! <= north && lon[i]! >= west && lon[i]! <= east) out.push(i)
    return out
  }
  const byName = (a: number, b: number) => byCodePoint(t.name[a]!, t.name[b]!) || byCodePoint(context(a), context(b))
  /** The 8 towns nearest a point rounded to two decimals, nearest first, as the index finds them. */
  function nearest(point: Point): number[] {
    const la = round2(point.lat), lo = round2(point.lon)
    if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return []
    let found: Array<{ i: number; km: number }> = []
    for (const d of BOXES) {
      // A box that reaches a pole takes every longitude, since they all meet there.
      const pole = Math.abs(la) + d >= 90
      const west = pole ? -180 : lo - d, east = pole ? 180 : lo + d
      const pieces: Array<[number, number]> = [[Math.max(west, -180), Math.min(east, 180)]]
      // The piece across 180 degrees.
      if (east > 180) pieces.push([-180, east - 360])
      else if (west < -180) pieces.push([west + 360, 180])
      found = inBox(la - d, la + d, pieces)
        .map((i) => ({ i, km: kmBetween({ lat: la, lon: lo }, { lat: lat[i]!, lon: lon[i]! }) }))
        .sort((a, b) => a.km - b.km || band[b.i]! - band[a.i]! || t.people[b.i]! - t.people[a.i]! || byName(a.i, b.i))
        .slice(0, MAX)
      // The box's inner circle: as far as the box reaches on every side.
      const inner = d * KM_PER_DEGREE * (pole ? 1 : Math.cos(((Math.abs(la) + d) * Math.PI) / 180))
      if (found.length === MAX && found[MAX - 1]!.km <= inner) break
    }
    return found.map((f) => f.i)
  }

  // Words, folded once, when words are first asked: each town's name, each where's district, state
  // and country, and each other name, a space before each, so a word's start is a space and it.
  let folded: { names: string[]; wheres: string[]; others: string[]; town: Int32Array; other: string[]; uses: Int32Array } | null = null
  const foldAll = () => {
    const names = t.name.map((name) => ` ${fold(name)}`)
    const wheres: string[] = []
    for (let w = 0; w < file.wheres.length / 3; w++) {
      const [c, s, d] = [file.wheres[w * 3]!, file.wheres[w * 3 + 1]!, file.wheres[w * 3 + 2]!]
      wheres.push(` ${[part(file.districts, d), part(file.states, s), file.countries[c]![1]].map((p) => fold(p ?? '')).filter(Boolean).join(' ')}`)
    }
    const town: number[] = [], other: string[] = [], uses: number[] = []
    let at = -1
    for (const o of file.others) {
      if (typeof o === 'number') at = o
      else {
        const [name, u] = typeof o === 'string' ? [o, 1] : o
        town.push(at)
        other.push(name)
        uses.push(u)
      }
    }
    return { names, wheres, others: other.map((o) => ` ${fold(o)}`), town: Int32Array.from(town), other, uses: Int32Array.from(uses) }
  }

  return {
    /** How many towns the file holds. */
    count: n,
    /**
     * Up to 8 places one of whose names, or whose name and context, hold every word; none for too few
     * letters or too many characters. In the index's order (a name holding every word before a match
     * that needs the context; then a place of 200,000 people or more, the whole name typed, its own
     * name before another, a bigger band, the most people; then by name and context). Given `near`,
     * a name holding every word still first, then the nearest, the index's order breaking ties.
     */
    find(question: string, near?: Point): Place[] {
      const all = words(question)
      if (!all.length || question.length > MAX_LENGTH || all.join('').length < MIN_LETTERS) return []
      folded ??= foldAll()
      const f = folded
      const starts = all.map((w) => ` ${w}`)
      const typed = ` ${fold(question)} `
      // Each place hit: how it matched (0 its own name, 1 another, 2 its name and context), whether the name that matched is typed whole, and its other names that matched.
      const hits = new Map<number, { kind: number; ownWhole: boolean; otherWhole: boolean; others: Array<{ name: string; uses: number }> }>()
      for (let i = 0; i < n; i++) {
        const name = f.names[i]!
        let kind: number
        if (starts.every((s) => name.includes(s))) kind = 0
        else {
          const at = f.wheres[where[i]!]!
          if (!starts.every((s) => name.includes(s) || at.includes(s))) continue
          kind = 2
        }
        hits.set(i, { kind, ownWhole: typed.includes(`${name} `), otherWhole: false, others: [] })
      }
      for (let j = 0; j < f.others.length; j++) {
        const other = f.others[j]!
        if (!starts.every((s) => other.includes(s))) continue
        const i = f.town[j]!
        let hit = hits.get(i)
        if (!hit) hits.set(i, (hit = { kind: 1, ownWhole: false, otherWhole: false, others: [] }))
        else hit.kind = Math.min(hit.kind, 1)
        hit.otherWhole ||= typed.includes(`${other} `)
        hit.others.push({ name: f.other[j]!, uses: f.uses[j]! })
      }
      const km = near ? new Map([...hits.keys()].map((i) => [i, kmBetween(near, { lat: lat[i]!, lon: lon[i]! })])) : null
      const whole = (i: number) => {
        const h = hits.get(i)!
        return h.kind === 1 ? h.otherWhole : h.ownWhole
      }
      const order = (a: number, b: number) => {
        const x = hits.get(a)!, y = hits.get(b)!
        return (
          Number(y.kind < 2) - Number(x.kind < 2) ||
          (km ? km.get(a)! - km.get(b)! : 0) ||
          Number(band[b]! >= BIG) - Number(band[a]! >= BIG) ||
          Number(whole(b)) - Number(whole(a)) ||
          x.kind - y.kind ||
          band[b]! - band[a]! ||
          t.people[b]! - t.people[a]! ||
          byName(a, b)
        )
      }
      return [...hits.keys()]
        .sort(order)
        .slice(0, MAX)
        .map((i) => {
          const h = hits.get(i)!
          return shown(i, h.kind === 1 ? closest(question, h.others) : t.name[i]!)
        })
    },
    /** Up to 8 places nearest the point, nearest first; none for a point off the globe. */
    name: (point: Point): Place[] => nearest(point).map((i) => shown(i)),
    /** The time zone of the place nearest the point, by its IANA name; none for a point off the globe. */
    zoneAt(point: Point): string | null {
      const i = nearest(point)[0]
      return i === undefined ? null : (file.zones[t.zone[i]!] ?? null)
    },
    /** The town at a number in the file, by its own name: for the build's checks. */
    town: (i: number): Place => shown(i),
    /** Every time zone the file's towns are in. */
    zones: (): string[] => file.zones,
    /** When the file was built, from what, and what it holds. */
    about: (): About => file.about,
  }
}
