// What the folder and backup tests share: a person's keys, a reach whose hosts can be made to not
// answer, and a record of every request the inside sends, so that the standard's own checks run on
// every profile entry it wrote: `checked` in a test, and `checkEverySent` after each, which fails on
// a profile entry sent for a folder whose main key no test made here.

import assert from 'node:assert/strict'
import { type Entry, checkProfileBody, checkProfileSignature, checkUpdate, endKey, folderIdOf, isDelete, keysOf, mergeProfiles, profileEntry, readEntry, splitEntries } from '@foundationforest/hosts'
import { type MainKey, mainKey, newSeed } from '@foundationforest/keys'

import { type Keeper, type Proving, type Reach, takingTurns } from '../inside/index.ts'

/** The requests one reach sent, in order. */
export type Log = Array<{ host: string; path: string; method: string; body?: Uint8Array }>

/** Every main key made here, by its folder id. */
const mains = new Map<string, MainKey>()
/** What each reach sent, since the last `checkEverySent`. */
const records: Log[] = []

/** A main key, for `label` of `seed`, a new one unless given: kept, so every profile entry sent for its folder is checked. */
export async function newMain(label: string, seed: Uint8Array = newSeed()): Promise<MainKey> {
  const main = await mainKey(seed, label)
  mains.set(folderIdOf(main.publicKey), main)
  return main
}

/** A reach through the global fetch, but to the hosts in `down`, which do not answer; every request the inside sends is kept. */
export function reachOf(now?: () => number) {
  const down = new Set<string>()
  const sent: Log = []
  records.push(sent)
  const reach: Reach = {
    ...(now && { now }),
    fetch: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      if (down.has(url.origin)) throw new TypeError(`${url.origin} does not answer`)
      const body = init?.body instanceof Blob ? new Uint8Array(await init.body.arrayBuffer()) : undefined
      sent.push({ host: url.origin, path: url.pathname, method: init?.method ?? 'GET', ...(body && { body }) })
      return fetch(input, init)
    },
  }
  return { reach, down, sent }
}

/** Every entry the inside sent in `sent`, read back, each once. */
export function entriesSent(sent: Log): Entry[] {
  const byId = new Map<string, Entry>()
  for (const r of sent) if (r.path === '/v1/entries' && r.body) for (const bytes of splitEntries(r.body)) {
    const e = readEntry(bytes)
    byId.set(e.id, e)
  }
  return [...byId.values()]
}

/**
 * The standard's own checks on every profile entry the inside sent for `main`'s folder, in the order
 * of their times: each is signed by the main key and its body is one a host takes (checkProfileBody);
 * each goes forward from the one before (checkUpdate); mergeProfiles takes it with the one before,
 * into a body that goes forward from both; and endKey ends each of its live keys into one that goes
 * forward from it. Gives how many it checked.
 */
export async function checked(main: MainKey, sent: Log): Promise<number> {
  const profiles = entriesSent(sent)
    .filter((e) => e.fields.path === 'profile' && e.fields.folder === folderIdOf(main.publicKey))
    .sort((a, b) => a.fields.time - b.fields.time)
  let before: Entry | null = null
  for (const e of profiles) {
    assert.ok(checkProfileSignature(e), 'signed by the main key')
    assert.ok(!isDelete(e), 'the inside deletes no folder')
    checkProfileBody(e.fields.body!, e.fields.time)
    if (before) {
      checkUpdate(before, e)
      const merged = profileEntry(main, await mergeProfiles(main.secret, before, e), e.fields.time + 1)
      checkUpdate(before, merged)
      checkUpdate(e, merged)
    }
    for (const key of keysOf(e.fields.body)) {
      if (key.end !== undefined) continue
      checkUpdate(e, profileEntry(main, await endKey(main.secret, e.fields.body!, key.id, e.fields.time + 1), e.fields.time + 1))
    }
    before = e
  }
  return profiles.length
}

/**
 * After each test: `checked` on every profile entry each reach sent, by folder, each reach on its
 * own, as one device's steps. A profile entry for a folder whose main key no test made with
 * `newMain` fails, so none goes unchecked.
 */
export async function checkEverySent(): Promise<void> {
  for (const sent of records.splice(0)) {
    const folders = new Set(entriesSent(sent).filter((e) => e.fields.path === 'profile').map((e) => e.fields.folder))
    for (const folder of folders) {
      const main = mains.get(folder)
      assert.ok(main, `a profile entry was sent for ${folder}, whose main key no test made with newMain`)
      await checked(main, sent)
    }
  }
}

/** A keeper in memory, as a page's storage is, each change in its turn: the text it holds, and every text it was given. */
export function memoryKeeper(text: string | null = null): Keeper & { given: string[]; readonly text: string | null } {
  const given: string[] = []
  const turn = takingTurns()
  return {
    given,
    get text() {
      return text
    },
    update: (change) =>
      turn(async () => {
        const next = await change(text)
        if (next === null) return
        text = next
        given.push(next)
      }),
  }
}

/**
 * What a start proves with where the test's people hold no signature: their Profiles folder's hosts,
 * read for signatures, and a setup nobody serves, never fetched while none is held.
 */
export function noSignatures(profiles: readonly string[]): Proving {
  return { setup: { wasm: 'http://127.0.0.1:9/verification.wasm', zkey: 'http://127.0.0.1:9/verification.zkey' }, mark: { isSet: () => false, set: () => undefined }, profiles }
}
