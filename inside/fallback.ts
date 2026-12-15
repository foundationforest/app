// A run on several threads has a time limit for its first proof, and falls back to one thread.
// snarkjs waits for every thread it starts to answer, with no limit of its own (ffjavascript's thread
// manager), so a thread that never starts holds the run forever, and nothing in the page says so:
// #90 saw it in Playwright's WebKit, whose threads the browser test's own routes aborted. So a run
// on several threads has FIRST_PROOF ms, counted while the page is visible, from its worker's start
// to its first proof. When they pass, its worker is ended, the
// mark is left set (threads.ts: one thread from then on), and the same step is made again on one
// thread, inside the same call: the caller waits longer, never forever. A run on one thread has no
// limit: there is nothing left to fall back to. A list taken in before an index's proof (takeIn) is
// not counted: hashing it starts no thread, and threads that never start are what the clock watches.

import type { Prover } from './prover.ts'
import { type StartProver, withProver } from './proving.ts'
import type { SetupBytes } from './setups.ts'
import { type Mark, NoProofInTime, underWay } from './threads.ts'

/** How long a run on several threads has for its first proof, from its worker's start, while the page is visible (README.md, Proofs). */
export const FIRST_PROOF = 60_000

/** What a step gave, and the threads it was made on: one after a run on several made no proof in its time. */
export type OnThreads<T> = { value: T; threads: number }

/**
 * `step` with a prover on `threads` threads, the mark set while it runs on several (underWay). On
 * several, a copy of the setup goes to the worker, which takes it, so the page still holds the bytes
 * when the first proof does not come in `limit` ms: then that worker is ended, the mark left set, and
 * `step` made again from the start on one thread, which has no limit. `start` and `limit` stand in
 * for the inside's own only in the tests.
 */
export async function proveOn<T>(setup: SetupBytes, threads: number, mark: Mark, step: (prover: Prover) => Promise<T>, start?: StartProver, limit = FIRST_PROOF): Promise<OnThreads<T>> {
  if (threads > 1) {
    try {
      const copy = { wasm: setup.wasm.slice(), zkey: setup.zkey.slice() }
      return { value: await withProver(copy, threads, (prover) => underWay(mark, threads, () => firstWithin(limit, prover, step)), start), threads }
    } catch (err) {
      if (!(err instanceof NoProofInTime)) throw err
    }
  }
  return { value: await withProver(setup, 1, step, start), threads: 1 }
}

/** `step` with `prover`, refused with NoProofInTime where its first proof has not come in `limit` ms of the page being visible, not counting the time a list is taken in. A proof that fails ends the wait too: the step says why. */
function firstWithin<T>(limit: number, prover: Prover, step: (prover: Prover) => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const clock = whileVisible(limit, () => reject(new NoProofInTime(limit)))
    const timed =
      <A extends unknown[], R>(make: (...args: A) => Promise<R>) =>
      (...args: A) =>
        make(...args).finally(clock.stop)
    const held =
      <A extends unknown[], R>(make: (...args: A) => Promise<R>) =>
      (...args: A) =>
        clock.hold(() => make(...args))
    step({
      ...prover,
      prove: timed(prover.prove),
      proveFor: timed(prover.proveFor),
      factsFor: timed(prover.factsFor),
      reports: timed(prover.reports),
      trust: timed(prover.trust),
      takeIn: held(prover.takeIn),
    })
      .then(resolve, reject)
      .finally(clock.stop)
  })
}

/**
 * `done` once `ms` have passed while the page is visible: a phone that suspends a page in the
 * background suspends its run too, and the time it was away is not the run's. Where there is no
 * page, as in Node, every moment counts. `hold` keeps it from counting while its work runs; `stop`
 * calls it off.
 */
function whileVisible(ms: number, done: () => void): { stop(): void; hold<R>(work: () => Promise<R>): Promise<R> } {
  const page = globalThis.document as Document | undefined
  let left = ms
  let since = 0
  let holds = 0
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const go = () => {
    if (timer !== undefined || holds || stopped) return
    since = performance.now()
    timer = setTimeout(() => (stop(), done()), left)
  }
  const pause = () => {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    left -= performance.now() - since
  }
  const changed = () => (page!.visibilityState === 'hidden' ? pause() : go())
  const stop = () => {
    stopped = true
    pause()
    page?.removeEventListener('visibilitychange', changed)
  }
  const hold = async <R>(work: () => Promise<R>): Promise<R> => {
    holds++
    pause()
    try {
      return await work()
    } finally {
      holds--
      if (page?.visibilityState !== 'hidden') go()
    }
  }
  page?.addEventListener('visibilitychange', changed)
  if (page?.visibilityState !== 'hidden') go()
  return { stop, hold }
}
