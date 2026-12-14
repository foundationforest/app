// The index, the Forest Foundation's, for the tests: services at the commit in SERVICES, fetched and
// installed by ./services.sh, run in this process on loopback as its own tests run it
// (services/index/test/world.ts, `startIndex`): it reads the hosts given through its own guard with
// loopback allowed, counts the verifier keys given, under their names, and works its listings out
// with the shapes at services' own SHAPES. A pass runs only when a test asks (`pass`), so a test reads
// what the index made of a write right after it. Imported by path from there, a path made at run
// time, so the type-check reads none of services/.

import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const at = (path: string) => new URL(`../services/index/${path}`, import.meta.url)
if (!existsSync(at('node_modules'))) throw new Error('the index is not here: run ./services.sh first')

type Running = { listen(): Promise<string>; pass(): Promise<boolean>; close(): Promise<void> }
const { Index } = (await import(at('src/index.ts').href)) as {
  Index: new (options: { dataDir: string; lists: { hosts: string[]; verifiers: Array<{ key: string; name: string; confidence: number }> }; url: string; fetch: typeof fetch; log: (line: string) => void }) => Running
}
const { guardedFetch } = (await import(at('src/fetch.ts').href)) as { guardedFetch(options: { loopback: boolean }): typeof fetch }

/** The index running: where it answers, a pass on demand, read on till no host has more, and its stop. */
export type TestIndex = { url: string; pass(): Promise<void>; stop(): Promise<void> }

/** An index reading `hosts`, counting the verifier keys `verifiers` under their names, in a scratch directory. */
export async function startIndex(hosts: string[], verifiers: Array<{ key: string; name: string }>): Promise<TestIndex> {
  const dir = mkdtempSync(join(tmpdir(), 'forest-index-'))
  const index = new Index({ dataDir: dir, lists: { hosts, verifiers: verifiers.map((v) => ({ ...v, confidence: 75 })) }, url: 'https://index.test', fetch: guardedFetch({ loopback: true }), log: () => {} })
  const url = await index.listen()
  return {
    url,
    async pass() {
      while (await index.pass());
    },
    async stop() {
      await index.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
