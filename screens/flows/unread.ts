// How many conversations of each profile have news not opened on this device (inside/unread.ts), by
// label: for the Messages tab, Home's cards, a profile's chat button and the Messages chips. Counted
// with the seed when it is first held and each time Messages opens; a conversation opened here comes
// off, and the counts are read again. A screen draws the last counts at once. Which conversations they
// are, the inside keeps only as hashes, so no row is marked: only the counts show. What the inside
// keeps is one locked text in localStorage, under a name made from the seed, each change in its turn.

import { useSyncExternalStore } from 'react'

import { hkdf } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import { type Keeper, openedHere, takingTurns, unreadCounts } from '../../inside/index.ts'
import { ifHeld, onHeld, remembered } from '../session.ts'
import { marketLabels } from './profiles.ts'
import { speakerOf } from './talk.ts'

/** The text the name of the kept text is made with, from the seed. Its bytes never change, so the name stays the same after any update. */
const NAME_TEXT = 'forest-app/unread-name'

/** Turns in this page, where the browser has no navigator.locks. */
const turns = takingTurns()

/** Where the unread text is kept for `seed`: localStorage, under a name made from the seed, each change in its turn. */
async function keeperOf(seed: Uint8Array): Promise<Keeper> {
  const at = `forest-app/unread/${base64urlnopad.encode(await hkdf(seed, NAME_TEXT, 16))}`
  const locks = globalThis.navigator?.locks
  return {
    update: async (change) => {
      const work = async () => {
        const kept = localStorage.getItem(at)
        const next = await change(kept)
        if (next !== null && next !== kept) localStorage.setItem(at, next)
      }
      await (locks ? locks.request(at, work) : turns(work))
    },
  }
}

let counts: { readonly [label: string]: number } = {}
const listeners = new Set<() => void>()

/** The last counts, by label: a profile not counted yet has none. */
export function useUnread(): { readonly [label: string]: number } {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => counts,
  )
}

/** The counts read now with the seed, for every market profile this device knows: one the screens show. */
export async function countUnread(seed: Uint8Array): Promise<void> {
  const labels = marketLabels(remembered().profiles ?? [])
  if (!labels.length) return
  const speakers = await Promise.all(labels.map((l) => speakerOf(seed, l)))
  const read = await unreadCounts(seed, speakers, await keeperOf(seed))
  counts = Object.fromEntries(labels.map((l, i) => [l, read.counts[speakers[i]!.folder] ?? 0]))
  for (const l of listeners) l()
}

/** A conversation of `label` opened here: it no longer counts, and the counts are read again. */
export async function openedNow(seed: Uint8Array, label: string, knock: string): Promise<void> {
  const me = await speakerOf(seed, label)
  await openedHere(seed, me.folder, knock, await keeperOf(seed))
  await countUnread(seed)
}

let started = false
/** Counting once the seed is first held, then whenever Messages asks. */
export function countWhenHeld(): void {
  if (started) return
  started = true
  const now = () => void ifHeld(countUnread).catch(() => undefined)
  now()
  onHeld(now)
}
