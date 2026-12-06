// The page's side of the proofs: a worker for one request, stopped when it answers. To prove, it is
// given a copy of the seed, moved to it rather than shared; to check, the verifications. A worker
// whose script cannot be loaded, its version since replaced by a deploy, reloads the page once to
// take the new one (version.ts), for the person's own proofs.
//
// Two kinds of proof. The person's own, a verification as they make a profile or finish a check,
// run at once. The background's, which keep their trust showing (../trust.ts): a verification for
// People, each slice of its reports proof, each trust proof, run one at a time, never
// beside one of the person's own, so a phone holds one proof's memory at most. One of the person's
// own stops a background proof under way, which runs again once theirs are done; so the person never
// waits behind the background for more than the moment it takes to stop a worker. A background
// proof that fails, its worker's script gone with a deploy among the reasons, says nothing and
// reloads nothing: what is left is done at the next unlock.

import type { VerificationCheck } from '@foundationforest/folders'

import type { CheckProofs } from '../flows/inbox.ts'
import type { CheckName, ProveName } from '../flows/name-proof.ts'
import type { Prove } from '../flows/profile.ts'
import type { CopyTrust, ProveSlice } from '../flows/trust.ts'
import { PEOPLE } from '../markets.ts'
import { Reloading, reloadOnce } from '../version.ts'
import type { Reply, Request } from './worker.ts'

type Ok = Extract<Reply, { ok: true }>

/** A background proof stopped for one of the person's own. */
class Stopped extends Error {}

function inWorker(request: Request, transfer: Transferable[], own: boolean, started?: (stop: () => void) => void): Promise<Ok> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  return new Promise<Ok>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<Reply>) => (e.data.ok ? resolve(e.data) : reject(new Error(e.data.error)))
    // A script that never loaded fires a plain error event; one that failed while it ran, an ErrorEvent.
    worker.onerror = (e) => reject(own && !(e instanceof ErrorEvent) && reloadOnce() ? new Reloading() : new Error(e.message || 'The proof could not be made.'))
    started?.(() => reject(new Stopped()))
    worker.postMessage(request, transfer)
  }).finally(() => worker.terminate())
}

/** How many of the person's own proofs run now, what each one waiting for none waits on, and the background proof under way's stop. */
let own = 0
let idle: Array<() => void> = []
let stopBehind: (() => void) | null = null

const whenIdle = () => (own === 0 ? Promise.resolve() : new Promise<void>((resolve) => idle.push(resolve)))

/** One of the person's own proofs, at once: a background one under way stops, and runs again after. */
async function first<T>(prove: () => Promise<T>): Promise<T> {
  own++
  stopBehind?.()
  try {
    return await prove()
  } finally {
    if (--own === 0) for (const resolve of idle.splice(0)) resolve()
  }
}

/** The background's proofs, in a line: one at a time. */
let line: Promise<unknown> = Promise.resolve()

/** A background proof: after the one before it, and only while none of the person's own runs; made again after one stopped it. `make` gives the request, with its own copy of the seed, each time. */
function behind(make: () => { request: Request; transfer: Transferable[] }): Promise<Ok> {
  const run = line.then(async () => {
    for (;;) {
      await whenIdle()
      const { request, transfer } = make()
      try {
        return await inWorker(request, transfer, false, (stop) => (stopBehind = stop))
      } catch (err) {
        if (!(err instanceof Stopped)) throw err
      } finally {
        stopBehind = null
      }
    }
  })
  line = run.catch(() => undefined)
  return run
}

const seedCopy = (seed: Uint8Array) => {
  const copy = new Uint8Array(seed)
  return { copy, transfer: [copy.buffer] }
}

export const proveInWorker: Prove = (seed, stamp, label) =>
  first(async () => {
    const { copy, transfer } = seedCopy(seed)
    return (await inWorker({ kind: 'prove', seed: copy, stamp, label }, transfer, true)).made!
  })

export const checkInWorker: CheckProofs = async (checks: VerificationCheck[]) => (await inWorker({ kind: 'check', checks }, [], true)).checked === true

/** A name proof, one of the person's own: made as they connect. */
export const proveNameInWorker: ProveName = (seed, stamp, label, show, to, time) =>
  first(async () => {
    const { copy, transfer } = seedCopy(seed)
    return (await inWorker({ kind: 'name', seed: copy, stamp, label, show, to, time }, transfer, true)).named!
  })

/** A name proof checked: no file fetched. */
export const checkNameInWorker: CheckName = async (proof, expected) => (await inWorker({ kind: 'check-name', proof, expected }, [], false)).checked === true

/** A verification made in the background: People's. */
export const proveBehind: Prove = async (seed, stamp, label) =>
  (
    await behind(() => {
      const { copy, transfer } = seedCopy(seed)
      return { request: { kind: 'prove', seed: copy, stamp, label }, transfer }
    })
  ).made!

/** One slice of the reports proof, made in the background, shown on People. */
export const sliceBehind: ProveSlice = async (seed, labels, list) =>
  (
    await behind(() => {
      const { copy, transfer } = seedCopy(seed)
      return { request: { kind: 'reports', seed: copy, labels, list, profileLabel: PEOPLE }, transfer }
    })
  ).slice!

/** A trust proof made in the background, copying People's numbers onto `profileLabel`'s profile. */
export const trustBehind: CopyTrust = async (seed, list, profileLabel) =>
  (
    await behind(() => {
      const { copy, transfer } = seedCopy(seed)
      return { request: { kind: 'trust', seed: copy, label: PEOPLE, list, profileLabel }, transfer }
    })
  ).copied!
