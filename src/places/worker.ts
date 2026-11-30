// The place names' worker (places.ts): the first time a screen asks, it fetches the app's own file
// from the app's own origin (the service worker keeps it after that), unzips and reads it, and then
// answers each question, off the page's thread, since reading the file and folding its names takes
// seconds on a phone. The words typed and the points asked of it stay on the device. A file that
// can't be had is fetched again at the next question.

import file from './places.bin?url'
import { type Lookup, type Place, type Point, readPlaces } from './places.ts'

export type Question = { id: number; find: string; near?: Point } | { id: number; name: Point }
export type Answer = { id: number; found: Place[] } | { id: number; named: Place[]; zone: string | null } | { id: number; failed: true }

const scope = self as unknown as { onmessage: ((e: MessageEvent<Question>) => void) | null; postMessage(message: Answer): void }

let loading: Promise<Lookup> | null = null

async function load(): Promise<Lookup> {
  const res = await fetch(file)
  if (!res.ok || !res.body) throw new Error(`The place names could not be loaded (${res.status}).`)
  return readPlaces(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).text())
}

scope.onmessage = async ({ data: q }) => {
  try {
    const places = await (loading ??= load())
    if ('find' in q) scope.postMessage({ id: q.id, found: places.find(q.find, q.near) })
    else scope.postMessage({ id: q.id, named: places.name(q.name), zone: places.zoneAt(q.name) })
  } catch {
    loading = null
    scope.postMessage({ id: q.id, failed: true })
  }
}
