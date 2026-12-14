// What makes and checks the proofs: the standards' verifiers package, and its indexes package for
// the two proofs made on an index's lists, called on the thread it runs on. In Node, for the inside's tests, that is the process; in a browser, only the inside's
// worker (prover-worker.ts), which proving.ts starts and which sets its threads first, since snarkjs
// holds the thread it runs on for as long as a proof takes. What the page and that worker tell each
// other is here too, so the worker needs nothing that starts it.

import type { Kind, List, ReportsBody, TrustBody } from '@foundationforest/indexes'
import { profileId, profileIdNumber } from '@foundationforest/keys'
import type { FactsProofBody, ShownFact, UnknownVersion, VerificationBody, VerificationProofBody, Verified, VerifierSignature } from '@foundationforest/verifiers'

import { PEOPLE } from '../format/shapes.ts'
import type { SetupBytes } from './setups.ts'

/** A proof as a folder keeps it: the entry's path and its body. */
export type ProofEntry = { path: string; body: unknown }

/** Whom and when a proof that travels is made for: the reader's folder id, and the maker's time in milliseconds. */
export type Reader = { to: string; time: number }

/** A proof made for one reader, as it travels: by the field it travels in, a message's body's. */
export type ReaderField = 'verificationProof' | 'factsProof'

/** A proof made for one reader, as the standard's check gives it back when it holds. */
export type HeldFor = VerificationProofBody['verificationProof'] | FactsProofBody['factsProof']

/** A list an index signed, taken in: its kind, its signing's time, and whether it holds a line for the person's People profile. */
export type TakenIn = { kind: Kind; time: number; listed: boolean }

/** A proof made on an index's list, as a folder keeps it: a reports proof or a trust proof. */
export type IndexProof = { path: string; body: ReportsBody | TrustBody }

/** What makes and checks the proofs, one call at a time. */
export type Prover = {
  /** Does this entry hold in `folder`, for `label`, as any reader's check says (the standard's checkVerificationProof)? */
  check(entry: ProofEntry, folder: string, label: string): Promise<Verified | UnknownVersion | null>
  /** A verification proof for the folder of `label`, from one signature: the entry it is kept as. */
  prove(seed: Uint8Array, signature: VerifierSignature, label: string): Promise<{ path: string; body: VerificationBody }>
  /** A verification proof for the folder of `label`, made for one reader at one time (the standard's verificationProofFor). */
  proveFor(seed: Uint8Array, signature: VerifierSignature, label: string, reader: Reader): Promise<VerificationProofBody>
  /** A facts proof for the folder of `label`, showing `show` from the signature's facts list, made for one reader at one time (the standard's factsProof). */
  factsFor(seed: Uint8Array, signature: VerifierSignature, label: string, show: ShownFact[], reader: Reader): Promise<FactsProofBody>
  /** Does a proof made for one reader hold from `folder`, for `label`, for `to`, made no earlier than `oldest` (the standard's checkVerificationProofFor or checkFactsProof, by its field)? */
  checkFor(field: ReaderField, proof: unknown, folder: string, label: string, to: string, oldest: number): Promise<HeldFor | UnknownVersion | null>
  /** Take in a list an index signed, its bytes as the index serves them, under the index key `key` (the standard's readList): kept for this prover's next proof. */
  takeIn(bytes: Uint8Array, key: string, seed: Uint8Array): Promise<TakenIn>
  /** A reports proof for the folder of `label`, on the reports list taken in (the standard's reportsProof): the entry it is kept as. */
  reports(seed: Uint8Array, label: string): Promise<IndexProof>
  /** A trust proof for the folder of `label`, its numbers from the person's People profile, on the trust list taken in (the standard's trustProof): the entry it is kept as. */
  trust(seed: Uint8Array, label: string): Promise<IndexProof>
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
export type ProverCall = { id: number; method: Exclude<keyof Prover, 'end'>; args: unknown[] }
export type ProverAnswer = { id: number; value?: unknown; error?: { name: string; message: string } }

/** The standard's verifiers package, loaded when first used: it brings snarkjs. */
const verifiers = () => import('@foundationforest/verifiers')
/** The standard's indexes package, loaded when first used, for the same reason. */
const indexes = () => import('@foundationforest/indexes')

/** Provers on this thread not yet ended: they share snarkjs's curve. */
let here = 0

/** A prover on this thread, with the setup's bytes, or null where it only checks. */
export function proverHere(setup: SetupBytes | null): Prover {
  here++
  let ended = false
  /** The list taken in last, for the next proof on it. */
  let list: List | undefined
  const listFor = (kind: Kind): List => {
    if (list?.kind !== kind) throw new Error(`No ${kind} list was taken in.`)
    return list
  }
  return {
    async check(entry, folder, label) {
      return (await verifiers()).checkVerificationProof({ ...entry, folder, label })
    },
    async prove(seed, signature, label) {
      if (!setup) throw new Error('This prover only checks: it was given no setup.')
      return (await verifiers()).verificationProof({ seed, signature, label, artifacts: setup })
    },
    async proveFor(seed, signature, label, reader) {
      if (!setup) throw new Error('This prover only checks: it was given no setup.')
      return (await verifiers()).verificationProofFor({ seed, signature, label, ...reader, artifacts: setup })
    },
    async factsFor(seed, signature, label, show, reader) {
      if (!setup) throw new Error('This prover only checks: it was given no setup.')
      return (await verifiers()).factsProof({ seed, signature, label, show, ...reader, artifacts: setup })
    },
    async checkFor(field, proof, folder, label, to, oldest) {
      const { checkFactsProof, checkVerificationProofFor } = await verifiers()
      const input = { body: { [field]: proof }, folder, label, to, oldest }
      return field === 'factsProof' ? checkFactsProof(input) : checkVerificationProofFor(input)
    },
    async takeIn(bytes, key, seed) {
      list = (await indexes()).readList(bytes, key)
      return { kind: list.kind, time: list.time, listed: list.lookup(profileIdNumber(await profileId(seed, PEOPLE))).listed }
    },
    async reports(seed, label) {
      if (!setup) throw new Error('This prover only checks: it was given no setup.')
      return (await indexes()).reportsProof({ seed, list: listFor('reports'), label, artifacts: setup })
    },
    async trust(seed, label) {
      if (!setup) throw new Error('This prover only checks: it was given no setup.')
      return (await indexes()).trustProof({ seed, list: listFor('trust'), from: PEOPLE, label, artifacts: setup })
    },
    async end() {
      if (ended) return
      ended = true
      // snarkjs keeps its curve, and in Node its threads, for the next proof, which would keep the
      // process alive: ended here, once no prover on this thread uses it. The next call builds it again.
      if (--here === 0) await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
    },
  }
}
