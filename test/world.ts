// What the folder and backup tests share: a person's keys, a reach whose hosts can be made to not
// answer, and a record of every request the inside sends, so that the standard's own checks run on
// every profile entry it wrote (checked).

import assert from 'node:assert/strict'
import { type Entry, checkProfileBody, checkProfileSignature, checkUpdate, endKey, folderIdOf, isDelete, keysOf, mergeProfiles, profileEntry, readEntry, splitEntries } from '@foundationforest/hosts'
import { type MainKey, mainKey, newSeed } from '@foundationforest/keys'

import type { Reach } from '../inside/index.ts'

export const newMain = (label: string, seed: Uint8Array = newSeed()) => mainKey(seed, label)

/** A reach through the global fetch, but to the hosts in `down`, which do not answer; every request the inside sends is kept. */
export function reachOf(now?: () => number) {
  const down = new Set<string>()
  const sent: Array<{ host: string; path: string; method: string; body?: Uint8Array }> = []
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
export function entriesSent(sent: ReturnType<typeof reachOf>['sent']): Entry[] {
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
export async function checked(main: MainKey, sent: ReturnType<typeof reachOf>['sent']): Promise<number> {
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
