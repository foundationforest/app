// The index's API, as the connector asks it (services/index/README.md, Its API): one GET a request,
// at the index INDEX_URL names, through the connector's guard with the call's signal, as a host is
// read (tools.ts, forCall). What it answers is given back as it is: the connector adds no search
// logic, so when the index changes, the connector does not.

import { Plain } from './messages.ts'

/** The index whose listings the AI finds, unless INDEX_URL says another: the Forest Foundation's. */
export const INDEX_URL = 'https://index.forest.foundation'

/** What the index answers, as JSON: an object. */
export type Answer = { [key: string]: unknown }

const DOWN = 'The index did not answer as it should: try again later.'

/**
 * `path`, with `query`, asked of the index at `index`: its answer. A 400 comes back as Plain in the
 * index's own words, `why` where it gives one, naming `what` was refused; a 404 as `unknown`, for the caller to say what was not
 * found; anything else that is not a JSON object, as Plain that the index did not answer.
 */
async function ask(get: typeof fetch, index: string, path: string, query?: URLSearchParams, what = 'request'): Promise<Answer | 'unknown'> {
  const url = new URL(path, index)
  if (query) url.search = query.toString()
  let res: Response
  let body: unknown
  try {
    res = await get(url, { headers: { accept: 'application/json' } })
    body = await res.json()
  } catch {
    throw new Plain(DOWN)
  }
  const said = typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Answer) : null
  if (res.status === 404) return 'unknown'
  if (res.status === 400 && said) {
    const words = typeof said.why === 'string' ? said.why : typeof said.error === 'string' ? said.error : null
    if (words) throw new Plain(`The index refused this ${what}: ${words}`)
  }
  if (res.status !== 200 || !said) throw new Plain(DOWN)
  return said
}

/** The markets the index's shapes hold, with how many listings each lists on each side: `GET /v1/markets`. */
export async function marketsAt(get: typeof fetch, index: string): Promise<Answer> {
  const got = await ask(get, index, '/v1/markets')
  if (got === 'unknown') throw new Plain(DOWN)
  return got
}

/** The filters a search takes, each as the index takes it, passed as they are. */
export type Filters = { market?: string; side?: string; q?: string; where?: string; when?: string; fields?: { [name: string]: string }; after?: string }

/** One page of a search, `GET /v1/listings`: the filters given, each `fields` one as `f.<name>`, and the index's page as it answers it, its cursor with it. */
export async function searchAt(get: typeof fetch, index: string, filters: Filters): Promise<Answer> {
  const query = new URLSearchParams()
  for (const name of ['market', 'side', 'q', 'where', 'when'] as const) if (filters[name] !== undefined) query.set(name, filters[name])
  for (const [name, answer] of Object.entries(filters.fields ?? {})) query.set(`f.${name}`, answer)
  if (filters.after !== undefined) query.set('after', filters.after)
  const got = await ask(get, index, '/v1/listings', query, 'search')
  if (got === 'unknown') throw new Plain(DOWN)
  return got
}

/** One listing whole, listed or not, with why not: `GET /v1/listings/<folder>/<id>`; null where the index holds none. */
export async function listingAt(get: typeof fetch, index: string, folder: string, id: string): Promise<Answer | null> {
  const got = await ask(get, index, `/v1/listings/${encodeURIComponent(folder)}/${encodeURIComponent(id)}`)
  return got === 'unknown' ? null : got
}

/** Where a folder is, as the index read its profile entry last: its hosts, or null where it holds none. `GET /v1/folders/<folder>`. */
export async function hostsAt(get: typeof fetch, index: string, folder: string): Promise<string[] | null> {
  const got = await ask(get, index, `/v1/folders/${encodeURIComponent(folder)}`)
  if (got === 'unknown') return null
  const hosts = (got.profile as { hosts?: unknown } | null | undefined)?.hosts
  return Array.isArray(hosts) && hosts.length && hosts.every((h) => typeof h === 'string') ? (hosts as string[]) : null
}
