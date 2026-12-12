// Where verification proofs are made and checked. snarkjs, which the standards' verifiers package
// proves and checks with, holds the thread it runs on for as long as a proof takes, and builds its
// curve on as many threads as it is told there are cores, each a worker it starts from a blob: URL,
// even to check one proof. So in a browser both run in a worker of the inside's own
// (prover-worker.ts), started for one call and ended after it, off the page's thread: a profile's
// proofs checked and made on the threads the rule gives (proving.ts); a reader's checks on the
// worker's own thread alone (one-thread.ts), which starts no worker. In Node, which has no such worker and where snarkjs's threads are Node's
// own, both run in the process (prove-here.ts): the inside's tests run them there.

import type { UnknownVersion, VerificationBody, Verified, VerifierSignature } from '@foundationforest/verifiers'

import { proverHere } from './prove-here.ts'
import type { Reach } from './send.ts'
import type { SetupUrls } from './setups.ts'

/** A proof as a folder keeps it: the entry's path and its body. */
export type ProofEntry = { path: string; body: unknown }

/** What makes and checks verification proofs, one call at a time. */
export type Prover = {
  /** Does this entry hold in `folder`, for `label`, as any reader's check says (the standard's checkVerificationProof)? */
  check(entry: ProofEntry, folder: string, label: string): Promise<Verified | UnknownVersion | null>
  /** The setup's two files fetched, if they were not yet. */
  ready(): Promise<void>
  /** A verification proof for the folder of `label`, from one signature: the entry it is kept as. */
  prove(seed: Uint8Array, signature: VerifierSignature, label: string): Promise<{ path: string; body: VerificationBody }>
  /** Done: its worker ended, where it has one. */
  end(): void
}

/** The inside's worker stopped without answering, or was ended before it answered. */
export class ProverStopped extends Error {
  constructor(why: string) {
    super(`The proofs' worker stopped: ${why}.`)
    this.name = 'ProverStopped'
  }
}

/** What the worker is told first: the setup, and the threads it proves on. */
export type ProverStart = { setup: SetupUrls | null; threads: number }
/** A call to the worker, and its answer by the same number. */
export type ProverCall = { id: number; method: 'check' | 'ready' | 'prove'; args: unknown[] }
export type ProverAnswer = { id: number; value?: unknown; error?: { name: string; message: string } }

/** An error as the worker sent it back: a RangeError stays one (proving.ts reads it), any other keeps its name. */
const errorOf = ({ name, message }: { name: string; message: string }): Error => (name === 'RangeError' ? new RangeError(message) : Object.assign(new Error(message), { name }))

/** A prover in a worker of its own, on `threads` threads, its setup at `setup` (null where it only checks). */
export function proverInWorker(setup: SetupUrls | null, threads: number): Prover {
  const worker = new Worker(new URL('./prover-worker.ts', import.meta.url), { type: 'module' })
  const waiting = new Map<number, { resolve(value: unknown): void; reject(err: Error): void }>()
  let next = 0
  let stopped: ProverStopped | undefined
  const stop = (err: ProverStopped) => {
    stopped ??= err
    for (const w of waiting.values()) w.reject(err)
    waiting.clear()
  }
  worker.addEventListener('message', ({ data }: MessageEvent<ProverAnswer>) => {
    const w = waiting.get(data.id)
    waiting.delete(data.id)
    if (data.error) w?.reject(errorOf(data.error))
    else w?.resolve(data.value)
  })
  worker.addEventListener('error', (e) => {
    e.preventDefault()
    stop(new ProverStopped(e.message || 'it gave no reason'))
  })
  worker.postMessage({ setup, threads } satisfies ProverStart)
  const call = <T>(method: ProverCall['method'], args: unknown[]) =>
    new Promise<T>((resolve, reject) => {
      if (stopped) return reject(stopped)
      const id = next++
      waiting.set(id, { resolve: resolve as (value: unknown) => void, reject })
      worker.postMessage({ id, method, args } satisfies ProverCall)
    })
  return {
    check: (entry, folder, label) => call('check', [entry, folder, label]),
    ready: () => call('ready', []),
    prove: (seed, signature, label) => call('prove', [seed, signature, label]),
    end() {
      worker.terminate()
      stop(new ProverStopped('it was ended'))
    },
  }
}

/** The prover for where the inside runs: in a page, a worker of its own, on `threads` threads; elsewhere, this thread. */
export function proverFor(setup: SetupUrls | null, threads: number, reach: Reach): Prover {
  return typeof document === 'object' && typeof Worker === 'function' ? proverInWorker(setup, threads) : proverHere(setup, reach)
}
