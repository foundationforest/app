// Every folder the person started, closed, and the list of them taken out of the Profiles folder: what
// the app does once the person's face is deleted (README.md, Deleting a face), so the same seed opened
// again starts as a new Forest. A folder is closed, never deleted, by the standard's close
// (folders.ts, closeFolder): every key ended, knocks stopped and the label dropped, so nothing in it
// counts any more, whoever holds a copy. First each folder the list names, People and each market
// profile, at its own hosts; a folder closed already, or started at no host, is passed over. Then the
// list itself, deleted from the Profiles folder, so a device reading it finds no folder. Every host
// asked must answer, or the call throws NotAnswered once it has done what it could, and the list stays
// till every folder is closed: called again, it closes only what is left, and at the end sends
// nothing. The Profiles folder stays open: it keeps the credits and any ID check's signature.

import { mainKey } from '@foundationforest/keys'

import type { Keeper } from './credits.ts'
import { Closed, NotStarted, closeFolder } from './folders.ts'
import { writePaid } from './funding.ts'
import { inTurn } from './proving.ts'
import { type Failed, NotAnswered } from './read.ts'
import type { Reach } from './send.ts'
import { LIST_PATH, readStarted } from './started.ts'

/** What was closed: the labels of the folders closed now, and whether the list was taken out now. */
export type AllClosed = { closed: string[]; listRemoved: boolean }

/**
 * Each folder the list of started folders names closed at its hosts, then the list deleted from the
 * Profiles folder at `hosts`. It takes the proofs' turn (inTurn), so no proof run starts People again
 * or writes a proof between a close and the list's delete.
 */
export function closeAll(seed: Uint8Array, keeper: Keeper, hosts: readonly string[], reach: Reach = {}): Promise<AllClosed> {
  return inTurn(async () => {
    const { folders, unread } = await readStarted(seed, hosts, reach)
    if (unread.length) throw new NotAnswered(unread)
    const failed: Failed[] = []
    const closed: string[] = []
    for (const f of folders) {
      try {
        await closeFolder(await mainKey(seed, f.label), f.hosts, reach)
        closed.push(f.label)
      } catch (err) {
        if (err instanceof Closed || err instanceof NotStarted) continue
        if (err instanceof NotAnswered) failed.push(...err.failed)
        else throw err
      }
    }
    if (failed.length) throw new NotAnswered(failed)
    if (!folders.length) return { closed, listRemoved: false }
    const written = await writePaid(seed, keeper, '', [{ path: LIST_PATH, body: null }], [], hosts, reach)
    if (written.unread.length) throw new NotAnswered(written.unread)
    return { closed, listRemoved: written.entries.length > 0 }
  })
}
