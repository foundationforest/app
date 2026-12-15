// The index, the Forest Foundation's, for the story only: services' index, fetched with the host and
// the verifier and installed by ./story.sh, run in this process on loopback as its own tests run it
// (services/index/test/world.ts, startIndex): a real SQLite file, real HTTP, its fetch guard with
// loopback allowed, as only tests allow it, the shapes it was installed with, and one pass at a time,
// when the story asks, never on a timer. An index that names places opens a place file: the story
// gives it the small one services' own tests build from their sample of GeoNames' files
// (services/index/test/geonames.ts), where services has them; an index that names none ignores it.
// Imported by path, a path made at run time, so the type-check reads none of services/.

import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const at = (path: string) => new URL(`../../services/index/${path}`, import.meta.url)
if (!existsSync(at('node_modules'))) throw new Error('the index is not here: run ./story.sh')

type Verifier = { key: string; name: string; confidence: number }
type Running = { pass(): Promise<unknown>; listen(): Promise<string>; close(): Promise<void> }
const { Index } = (await import(at('src/index.ts').href)) as {
  Index: new (options: { secret: Uint8Array; dataDir: string; lists: { hosts: string[]; verifiers: Verifier[] }; url: string; readSeconds: number; fetch: typeof fetch; log: (line: string) => void; places?: string }) => Running
}
const { guardedFetch } = (await import(at('src/fetch.ts').href)) as { guardedFetch(options: { loopback: boolean }): typeof fetch }

type Sources = { close(): Promise<void> }
/** The place file services' own tests build, where services has their sample; else nothing. */
async function places(): Promise<{ places?: string }> {
  if (!existsSync(at('test/geonames.ts'))) return {}
  const { buildFixture, serveSources } = (await import(at('test/geonames.ts').href)) as { serveSources(): Promise<Sources>; buildFixture(sources: Sources): Promise<{ file: string }> }
  const sources = await serveSources()
  try {
    return { places: (await buildFixture(sources)).file }
  } finally {
    await sources.close()
  }
}

/** An index on loopback: one pass when asked, a GET of its API, and its log, to show when a step breaks. */
export type Index = { url: string; pass(): Promise<void>; get(path: string): Promise<{ status: number; body: any }>; logs: string[]; stop(): Promise<void> }

/** The index reading `hosts`, counting proofs under `verifiers`. */
export async function startIndex(hosts: string[], verifiers: Verifier[]): Promise<Index> {
  const dir = mkdtempSync(join(tmpdir(), 'forest-app-index-'))
  const logs: string[] = []
  // A day between passes: the story asks for each one.
  // Its key, which signs its reports and trust lists, from a secret of the story's own.
  const secret = crypto.getRandomValues(new Uint8Array(32))
  const index = new Index({ secret, dataDir: dir, lists: { hosts, verifiers }, url: 'https://index.test', readSeconds: 86_400, fetch: guardedFetch({ loopback: true }), log: (l) => logs.push(l), ...(await places()) })
  const url = await index.listen()
  return {
    url,
    logs,
    pass: async () => void (await index.pass()),
    async get(path) {
      const res = await fetch(url + path)
      return { status: res.status, body: await res.json() }
    },
    async stop() {
      await index.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
