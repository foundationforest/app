// What makes and checks verification proofs: the standards' verifiers package, called on the thread
// it runs on. In Node, for the inside's tests, that is the process; in a browser, only the inside's
// worker (prover-worker.ts), which proofs.ts starts and which sets its threads first, since snarkjs
// holds the thread it runs on for as long as a proof takes. What the page and that worker tell each
// other is here too, so the worker needs nothing that starts it.

import type { UnknownVersion, VerificationBody, Verified, VerifierSignature } from '@foundationforest/verifiers'

import type { SetupBytes } from './setups.ts'

/** A proof as a folder keeps it: the entry's path and its body. */
export type ProofEntry = { path: string; body: unknown }

/** What makes and checks verification proofs, one call at a time. */
export type Prover = {
  /** Does this entry hold in `folder`, for `label`, as any reader's check says (the standard's checkVerificationProof)? */
  check(entry: ProofEntry, folder: string, label: string): Promise<Verified | UnknownVersion | null>
  /** A verification proof for the folder of `label`, from one signature: the entry it is kept as. */
  prove(seed: Uint8Array, signature: VerifierSignature, label: string): Promise<{ path: string; body: VerificationBody }>
  /** Done: its worker ended, or, in Node, snarkjs's threads. */
  end(): Promise<void>
}

/** The inside's worker stopped without answering, or sent a message that could not be read. */
export class ProverStopped extends Error {
  constructor(why: string) {
    super(`The proofs' worker stopped: ${why}.`)
    this.name = 'ProverStopped'
  }
}

/** What the worker is told first: the setup's bytes (null where it only checks), and the threads it proves on. */
export type ProverStart = { setup: SetupBytes | null; threads: number }
/** A call to the worker, and its answer by the same number. */
export type ProverCall = { id: number; method: 'check' | 'prove'; args: unknown[] }
export type ProverAnswer = { id: number; value?: unknown; error?: { name: string; message: string } }

/** The standard's verifiers package, loaded when first used: it brings snarkjs. */
const verifiers = () => import('@foundationforest/verifiers')

/** Provers on this thread not yet ended: they share snarkjs's curve. */
let here = 0

/** snarkjs's curve, where it is built on this thread: ffjavascript keeps it on the global, and ends it with its threads. */
const curve = () => (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128
/** Calls on this thread waiting for the one before them, while no curve is built. */
let building: Promise<unknown> = Promise.resolve()

/**
 * `call`, once snarkjs's curve is built on this thread, or after the call before it: two calls that
 * find no curve at once would each build one, and ffjavascript keeps only the last, so the first's
 * threads would never end, and a server that checks members at once would gather them (buildBn128).
 */
function oneBuilds<T>(call: () => Promise<T>): Promise<T> {
  if (curve()) return call()
  const turn = building.then(call, call)
  building = turn.catch(() => undefined)
  return turn
}

/** A prover on this thread, with the setup's bytes, or null where it only checks. */
export function proverHere(setup: SetupBytes | null): Prover {
  here++
  let ended = false
  return {
    async check(entry, folder, label) {
      return oneBuilds(async () => (await verifiers()).checkVerificationProof({ ...entry, folder, label }))
    },
    async prove(seed, signature, label) {
      if (!setup) throw new Error('This prover only checks: it was given no setup.')
      return oneBuilds(async () => (await verifiers()).verificationProof({ seed, signature, label, artifacts: setup }))
    },
    async end() {
      if (ended) return
      ended = true
      // snarkjs keeps its curve, and in Node its threads, for the next proof, which would keep the
      // process alive: ended here, once no prover on this thread uses it. The next call builds it again.
      if (--here === 0) await curve()?.terminate()
    },
  }
}
