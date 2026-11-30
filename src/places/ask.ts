// The page's side of the place names (worker.ts): one worker a page, started the first time the
// place screen or a caption needs it, so the file downloads only then, never over another network
// than the app's own origin. The place screen's search; a circle's caption; and the time zone a
// listing's hours take, the zone of the place nearest its centre. Each point is asked once a page,
// at the two decimals the file is read at. The names are only ever a help to a screen: a place reads
// by its size until its caption comes, and a search finds nothing while the file can't be had. A
// zone is no help but the hours' own: posting hours with a place waits for it, and says so when the
// file can't be had.

import { deviceZone } from '../dates.ts'
import type { PlaceValue } from '../markets.ts'
import { Said } from '../words.ts'
import { type Place, type Point, captionOf as named } from './places.ts'
import type { Answer, Question } from './worker.ts'

export type { Place as Found } from './places.ts'

/** What a listing's post says when its hours need the place names and they can't be had. */
export const NO_NAMES = "The place names didn't load. Try again."

type Asked = { find: string; near?: Point } | { name: Point }

let worker: Worker | null = null
let next = 0
const waiting = new Map<number, (answer: Answer | null) => void>()
/** Whether the file has been read on this page: until it has, a search shows the loader. */
let read = false

/** One question to the worker, started if it isn't; null when the file can't be had. */
function ask(q: Asked): Promise<Answer | null> {
  if (!worker) {
    const w = (worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
    w.onmessage = ({ data }: MessageEvent<Answer>) => {
      const done = waiting.get(data.id)
      waiting.delete(data.id)
      if (!('failed' in data)) read = true
      done?.('failed' in data ? null : data)
    }
    // A worker whose script can't be had, as after a deploy: each question waiting has no answer, and the next starts a new one.
    w.onerror = () => {
      for (const done of waiting.values()) done(null)
      waiting.clear()
      w.terminate()
      if (worker === w) worker = null
    }
  }
  const id = ++next
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    worker!.postMessage({ ...q, id } as Question)
  })
}

/** Whether the place names have been read on this page. */
export const namesRead = () => read

/** The places `words` find, up to 8, those nearest `near` first where it is given; none while the file can't be had. */
export async function find(words: string, near?: Point): Promise<Place[]> {
  const a = await ask({ find: words, ...(near && { near }) })
  return a && 'found' in a ? a.found : []
}

const asked = new Map<string, Promise<{ named: Place[]; zone: string | null } | null>>()

/** The places nearest a point and its time zone, asked once a page for each point at two decimals; null while the file can't be had. */
function nearest(place: PlaceValue) {
  const point = { lat: Number(place.lat), lon: Number(place.lon) }
  const key = `${point.lat.toFixed(2)},${point.lon.toFixed(2)}`
  let got = asked.get(key)
  if (!got) {
    got = ask({ name: point }).then((a) => (a && 'named' in a ? { named: a.named, zone: a.zone } : null))
    asked.set(key, got)
    // No answer may be the file not had for a moment: asked again next time.
    void got.then((a) => a === null && asked.delete(key))
  }
  return got
}

/** A place's caption, the name the file gives a circle there (places.ts, captionOf), or undefined while it can't say. */
export async function captionOf(place: PlaceValue): Promise<string | undefined> {
  const a = await nearest(place)
  return (a && named(a.named, place.radiusKm)) ?? undefined
}

/** Whether this browser's time zone database knows `zone`. */
const known = (zone: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

/** The time zone a listing's hours take with this place: the nearest place's, else (one this browser doesn't know) the device's. Throws when the file can't be had. */
export async function zoneOf(place: PlaceValue): Promise<string> {
  const a = await nearest(place)
  if (!a) throw new Said(NO_NAMES, true)
  return a.zone && known(a.zone) ? a.zone : deviceZone()
}
