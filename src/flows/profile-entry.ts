// A profile's profile entry, written again, one write at a time for each profile in this page. Every
// flow that changes one reads it from the host and writes it again changed (a new verification, the
// face's taken off, an AI app's key listed or ended, a proof shown, an old shape put right), or
// deletes it; two at once would lose one's change, or bring back a profile just deleted. So each runs after
// the one before it for that profile, reading the entry afresh. Each is written in shape (shape.ts):
// its label in `label`, and no `market`, `role` or `pay`. The time of the last one is kept, so a
// proof renewed in the background waits after it (trust.ts).

import { type Body, type SignedEntry, entry, nextTime } from '@foundationforest/folders'
import type { MainKey } from '@foundationforest/keys'

import { readView, writeAll } from '../services/host.ts'
import { outOfShape, shaped } from './shape.ts'

const queues = new Map<string, Promise<unknown>>()
let last = 0

/** When a profile entry was last written in this page, in ms; 0 for never. */
export const lastWritten = () => last

/** `change`, after every other change to the profile entry at `address` this page started before it. */
export function oneAtATime<T>(address: string, change: () => Promise<T>): Promise<T> {
  const run = (queues.get(address) ?? Promise.resolve()).then(change, change)
  const settled = run.then(
    () => void (last = Date.now()),
    () => undefined,
  )
  queues.set(address, settled)
  void settled.then(() => queues.get(address) === settled && queues.delete(address))
  return run
}

/**
 * `main`'s profile entry, read now and written again as `change` makes it, given the new one's time,
 * in shape (shape.ts); nothing when there is none (deleted since), or when `change` gives null. Sent
 * by `send`, which pays where it needs to; written as it is by default, free at the host. Gives back
 * whether it wrote.
 */
export function rewrite(host: string, main: MainKey, change: (body: Body, time: number) => Body | null, send: (e: SignedEntry) => Promise<void> = (e) => writeAll(host, [e])): Promise<boolean> {
  return oneAtATime(main.address, async () => {
    const view = await readView(host, main.address)
    const body = view.current.get('profile')?.entry.body
    if (!body) return false
    const time = nextTime(Date.now(), view, 'profile')
    const changed = change(body, time)
    if (!changed) return false
    await send(entry(main, 'profile', shaped(changed, main.label), time))
    return true
  })
}

/** `main`'s profile entry written again in shape, when it is not; else nothing. Free at the host. Gives back whether it wrote. */
export const reshape = (host: string, main: MainKey): Promise<boolean> => rewrite(host, main, (body) => (outOfShape(body, main.label) ? body : null))
