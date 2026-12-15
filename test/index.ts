// The index, the Forest Foundation's, for the tests: services at the commit in SERVICES, fetched and
// installed by ./services.sh, run in this process on loopback as its own tests run it
// (services/index/test/world.ts, `startIndex`): it reads the hosts given through its own guard with
// loopback allowed, counts the verifier keys given, under their names, and works its listings out
// with the shapes at services' own SHAPES, and signs its reports and trust lists with an index key
// from a secret of the test's own. It names places from the small place file services' own tests
// build from their sample of GeoNames' files, served on loopback (services/index/test/geonames.ts),
// built in its scratch directory: an index will not start without one. A pass runs only when a test
// asks (`pass`), so a test reads what the index made of a write right after it. Imported by path
// from there, a path made at run time, so the type-check reads none of services/.

import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const at = (path: string) => new URL(`../services/index/${path}`, import.meta.url)
if (!existsSync(at('node_modules'))) throw new Error('the index is not here: run ./services.sh first')

type Running = { listen(): Promise<string>; pass(): Promise<boolean>; close(): Promise<void> }
const { Index } = (await import(at('src/index.ts').href)) as {
  Index: new (options: {
    secret: Uint8Array
    dataDir: string
    lists: { hosts: string[]; verifiers: Array<{ key: string; name: string; confidence: number }> }
    url: string
    fetch: typeof fetch
    log: (line: string) => void
    places: string
    choices?: Choices
  }) => Running
}
const { guardedFetch } = (await import(at('src/fetch.ts').href)) as { guardedFetch(options: { loopback: boolean }): typeof fetch }
type Sources = { close(): Promise<void> }
const { buildFixture, serveSources } = (await import(at('test/geonames.ts').href)) as {
  serveSources(): Promise<Sources>
  buildFixture(sources: Sources, o: { dir: string }): Promise<{ file: string }>
}

/** Some of the index's choices (services/index/src/choices.ts), for a test to change. */
export type Choices = { feedbackPage?: number }

/** The small place file, built from services' sample, served on loopback while it is built, in `dir`. */
async function placesIn(dir: string): Promise<string> {
  const sources = await serveSources()
  try {
    return (await buildFixture(sources, { dir })).file
  } finally {
    await sources.close()
  }
}

/** The index running: where it answers, a pass on demand, read on till no host has more, and its stop. */
export type TestIndex = { url: string; pass(): Promise<void>; stop(): Promise<void> }

/** An index reading `hosts`, counting the verifier keys `verifiers` under their names, in a scratch directory, with `choices` changed. */
export async function startIndex(hosts: string[], verifiers: Array<{ key: string; name: string }>, choices: Choices = {}): Promise<TestIndex> {
  const dir = mkdtempSync(join(tmpdir(), 'forest-index-'))
  const secret = crypto.getRandomValues(new Uint8Array(32))
  const lists = { hosts, verifiers: verifiers.map((v) => ({ ...v, confidence: 75 })) }
  const places = await placesIn(join(dir, 'places'))
  const index = new Index({ secret, dataDir: dir, lists, url: 'https://index.test', fetch: guardedFetch({ loopback: true }), log: () => {}, places, choices })
  const url = await index.listen()
  return {
    url,
    async pass() {
      while (await index.pass());
    },
    async stop() {
      await index.close()
      // The index checks proofs on snarkjs's curve, in this process: its threads would keep it alive.
      await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
