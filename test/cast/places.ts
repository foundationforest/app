// Each city's place, from the index's own picker (`GET /v1/places?q=<name>`, as a place field's
// picker asks it): the first town it finds in the city's country. Looked up once and kept in
// .cast/places.json, so every worker of a run builds the same cast from the same places.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import type { City } from './cities.ts'
import { cityKey } from './cities.ts'
import { STATE } from './live.ts'
import type { Place } from './recipe.ts'

const FILE = new URL('places.json', STATE)

/** The places kept, by city key. */
function kept(): { [key: string]: Place } {
  return existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}
}

/** Each of `cities` looked up at `index` where it is not kept yet, checked to be in its country. */
export async function lookUpPlaces(index: string, cities: readonly City[]): Promise<void> {
  const places = kept()
  for (const city of cities) {
    if (places[cityKey(city)]) continue
    const res = await fetch(`${index}/v1/places?q=${encodeURIComponent(city.name)}`)
    if (!res.ok) throw new Error(`The index's place picker answered ${res.status} for ${city.name}.`)
    const found = ((await res.json()) as { places: { country: string; lat: string; lon: string }[] }).places.find((p) => p.country === city.country)
    if (!found) throw new Error(`The index's place picker finds no ${city.name} in ${city.country}.`)
    places[cityKey(city)] = { lat: found.lat, lon: found.lon }
    writeFileSync(FILE, JSON.stringify(places, null, 1))
  }
}

let read: { [key: string]: Place } | null = null

/** A city's kept place: lookUpPlaces first. */
export function placeOf(city: City): Place {
  read ??= kept()
  const place = read[cityKey(city)]
  if (!place) throw new Error(`No place kept for ${city.name}: the run looks the cities up first.`)
  return place
}
