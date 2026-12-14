// Where the listings waiting for the stock are kept on this device (inside/waiting.ts): one locked
// text in IndexedDB, under a name made from the seed, as the credits part's text is in localStorage
// (test-page/credits.ts). IndexedDB, as the photos it holds can come to a few MB, more than
// localStorage takes. Each change takes its turn under navigator.locks, so tabs open on it take
// turns; where there are none, in this page's own queue.

import { hkdf } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import { type Keeper, takingTurns } from '../../inside/index.ts'

/**
 * The text the name of the kept text is made with, from the seed. Its bytes never change, whatever
 * its words become, so the name stays the same after any update.
 */
const NAME_TEXT = 'forest-app/waiting-name'

const DB = 'forest-app'
const STORE = 'waiting'

/** Turns in this page, where the browser has no navigator.locks. */
const turns = takingTurns()

/** The app's database, its one store made the first time. */
function open(): Promise<IDBDatabase> {
  return new Promise((done, failed) => {
    const asked = indexedDB.open(DB, 1)
    asked.onupgradeneeded = () => asked.result.createObjectStore(STORE)
    asked.onsuccess = () => done(asked.result)
    asked.onerror = () => failed(asked.error)
  })
}

/** One request on the store, in a transaction of its own, its answer once the transaction ends. */
async function inStore<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((done, failed) => {
      const t = db.transaction(STORE, mode)
      const r = request(t.objectStore(STORE))
      t.oncomplete = () => done(r.result)
      t.onerror = () => failed(t.error)
      t.onabort = () => failed(t.error)
    })
  } finally {
    db.close()
  }
}

/** Where the waiting listings' locked text is kept for `seed`: IndexedDB, under a name made from the seed, each change in its turn. */
export async function waitsKeeper(seed: Uint8Array): Promise<Keeper> {
  const at = `forest-app/waiting/${base64urlnopad.encode(await hkdf(seed, NAME_TEXT, 16))}`
  const locks = globalThis.navigator?.locks
  return {
    update: async (change) => {
      const work = async () => {
        const kept = ((await inStore('readonly', (s) => s.get(at))) as string | undefined) ?? null
        const next = await change(kept)
        if (next !== null && next !== kept) await inStore('readwrite', (s) => s.put(next, at))
      }
      await (locks ? locks.request(at, work) : turns(work))
    },
  }
}
