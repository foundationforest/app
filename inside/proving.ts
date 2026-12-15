// Where the inside's proofs are made and checked, and when. In a browser, in a worker of the inside's
// own (prover-worker.ts), started for one step and ended after it, off the page's thread: snarkjs
// holds the thread it runs on for as long as a proof takes, and starts its threads from there, from
// blob: URLs. In Node, in the process (prover.ts). Runs that make proofs take turns: in one page or
// process always, in a queue of the inside's own, and across a device's tabs where the browser has
// navigator.locks, so a device holds one run's memory at a time. A profile's proofs (proofs.ts) and
// the proofs made for one reader (reader-proofs.ts) take the same turns.

import { type Prover, type ProverAnswer, type ProverCall, type ProverStart, ProverStopped, proverHere } from './prover.ts'
import type { SetupBytes } from './setups.ts'

/** The lock runs take turns by, on this device. */
const TURN = 'forest-app/proving'

/** A prover in a worker of the inside's own, on `threads` threads, with the setup's bytes (null where it only checks), handed over, not copied. */
function proverInWorker(setup: SetupBytes | null, threads: number): Prover {
  const worker = new Worker(new URL('./prover-worker.ts', import.meta.url), { type: 'module' })
  const waiting = new Map<number, { resolve(value: unknown): void; reject(err: Error): void }>()
  let next = 0
  let stopped: ProverStopped | undefined
  const stop = (err: ProverStopped) => {
    stopped ??= err
    worker.terminate()
    for (const w of waiting.values()) w.reject(err)
    waiting.clear()
  }
  worker.addEventListener('message', ({ data }: MessageEvent<ProverAnswer>) => {
    const w = waiting.get(data.id)
    waiting.delete(data.id)
    if (!data.error) return w?.resolve(data.value)
    // A RangeError stays one: the mark reads it (threads.ts).
    w?.reject(data.error.name === 'RangeError' ? new RangeError(data.error.message) : Object.assign(new Error(data.error.message), { name: data.error.name }))
  })
  worker.addEventListener('error', (e) => {
    e.preventDefault()
    stop(new ProverStopped(e.message || 'it gave no reason'))
  })
  worker.addEventListener('messageerror', () => stop(new ProverStopped('a message from it could not be read')))
  worker.postMessage({ setup, threads } satisfies ProverStart, setup ? [setup.wasm.buffer, setup.zkey.buffer] : [])
  const call = <T>(method: ProverCall['method'], args: unknown[]) =>
    new Promise<T>((resolve, reject) => {
      if (stopped) return reject(stopped)
      const id = next++
      waiting.set(id, { resolve: resolve as (value: unknown) => void, reject })
      worker.postMessage({ id, method, args } satisfies ProverCall)
    })
  return {
    check: (...args) => call('check', args),
    prove: (...args) => call('prove', args),
    proveFor: (...args) => call('proveFor', args),
    factsFor: (...args) => call('factsFor', args),
    checkFor: (...args) => call('checkFor', args),
    takeIn: (...args) => call('takeIn', args),
    reports: (...args) => call('reports', args),
    trust: (...args) => call('trust', args),
    async end() {
      stop(new ProverStopped('it was ended'))
    },
  }
}

/** What starts a prover on so many threads, with the setup's bytes, which it may take. */
export type StartProver = (setup: SetupBytes | null, threads: number) => Prover

/** The prover for where the inside runs: in a page, a worker of its own; elsewhere, this thread. */
const proverFor: StartProver = (setup, threads) => (typeof document === 'object' && typeof Worker === 'function' ? proverInWorker(setup, threads) : proverHere(setup))

/** `step` with a prover, ended after it, whatever happened; `start` stands in for the inside's own only in the tests. */
export async function withProver<T>(setup: SetupBytes | null, threads: number, step: (prover: Prover) => Promise<T>, start: StartProver = proverFor): Promise<T> {
  const prover = start(setup, threads)
  try {
    return await step(prover)
  } finally {
    await prover.end()
  }
}

/** The last run this page or process queued, ended or not. */
let queued: Promise<unknown> = Promise.resolve()

/** `run` in its turn: after every run this page or process queued before it, and, where the browser has navigator.locks, after any other tab's. */
export function inTurn<T>(run: () => Promise<T>): Promise<T> {
  const turn = queued.then(async (): Promise<T> => {
    const locks = globalThis.navigator?.locks
    return locks ? await locks.request(TURN, run) : run()
  })
  // Only to wait on: the last run's value is not kept alive here.
  queued = turn.then(() => undefined, () => undefined)
  return turn
}
