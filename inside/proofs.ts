// A profile's verification proofs: what its folder shows the world. A check gives the person a
// verifier's signature, kept locked in their Profiles folder (checks.ts), where nobody else sees it.
// From each, the device makes a verification proof for one profile, made for that profile's folder,
// and keeps it there, plain, at the standard's place: `proof/verification/<key>`, one entry for each
// verifier key the person holds a signature of (the verifiers README, The verification proof).
//
// One profile per call (README.md, Proofs, the caller's rules). Nothing heavy starts until a proof
// must be made: the folder is read first, then the signatures; where each key has a proof naming
// this profile's id, the call stops there, with no worker and no setup. Otherwise the proofs there
// are checked on one thread, and the missing ones made on the threads the rule gives (threads.ts),
// from the setup fetched through the caller's reach and handed to the worker, and kept in one write.
// Runs take turns: in one page or process always, in a queue of the inside's own, and across a
// device's tabs where the browser has navigator.locks. A call made while another runs waits for it,
// then finds what it kept.
//
// In a browser the checking and the proving run in a worker of the inside's own
// (prover-worker.ts), started for one step and ended after it, off the page's thread: snarkjs holds
// the thread it runs on for as long as a proof takes, and starts its threads from there, from blob:
// URLs. In Node both run in the process (prover.ts).
//
// Any reader checks a folder's proofs from the folder id alone, at the hosts it names: the label
// from the folder's profile entry, each proof by the standard's own check, and whether its key is
// one the reader trusts, the verifier's name taken from the reader's own list, never the proof's.

import { type Body, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey, profileId } from '@foundationforest/keys'
import type { VerifierSignature } from '@foundationforest/verifiers'

import { keptSignatures } from './checks.ts'
import { NotStarted, appWriter, writeEntries } from './folders.ts'
import { type Prover, type ProverAnswer, type ProverCall, type ProverStart, ProverStopped, proverHere } from './prover.ts'
import { type Failed, NotAnswered, type Read, readFolderAt } from './read.ts'
import type { Reach, Sent } from './send.ts'
import { type SetupBytes, type SetupUrls, fetchSetup } from './setups.ts'
import { type Mark, provingThreads, underWay } from './threads.ts'

/**
 * Where a folder keeps its verification proofs, and the version this app makes: the standard's
 * VERIFICATION_PATH and VERIFICATION_VERSION, written here so a page that only reads a folder loads
 * none of the verifiers package (test/verified.test.ts checks they are the same).
 */
export const VERIFICATION = 'proof/verification'
const VERSION = '2'
/** The lock runs take turns by, on this device. */
const TURN = 'forest-app/proving'

/** What making a profile's proofs takes besides the seed, the label and its folder's hosts. */
export type Proving = {
  /** Where the verification proof's two setup files are: the app's own address. */
  setup: SetupUrls
  /** The mark this device keeps while a run on several threads is under way (threads.ts). */
  mark: Mark
  /** The Profiles folder's hosts, where the person's signatures are kept. */
  profiles: readonly string[]
}

/** What a call made: the verifier keys whose proofs it made and kept, those whose proofs it left, the threads it proved on (0 where it made none), what the hosts made of the write, and the hosts it could not read before. */
export type Made = { made: string[]; left: string[]; threads: number; sent: Sent | null; unread: Failed[] }

/** A verifier key a reader trusts, and the name the reader knows its verifier by. */
export type Trusted = { key: string; name: string }

/**
 * A proof a folder shows, as a reader checked it: its path and key; whether it checks for this
 * folder and its label; the profile id it names where it does; the version, where it is one this app
 * does not know; and the name of the verifier whose key it is, from the reader's list, or null where
 * the reader does not trust that key.
 */
export type Shown = { path: string; key: string; checks: boolean; profileId?: string; unknownVersion?: string; trusted: string | null }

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
    check: (entry, folder, label) => call('check', [entry, folder, label]),
    prove: (seed, signature, label) => call('prove', [seed, signature, label]),
    async end() {
      stop(new ProverStopped('it was ended'))
    },
  }
}

/** The prover for where the inside runs: in a page, a worker of its own; elsewhere, this thread. */
const proverFor = (setup: SetupBytes | null, threads: number): Prover =>
  typeof document === 'object' && typeof Worker === 'function' ? proverInWorker(setup, threads) : proverHere(setup)

/** `step` with a prover, ended after it, whatever happened. */
async function withProver<T>(setup: SetupBytes | null, threads: number, step: (prover: Prover) => Promise<T>): Promise<T> {
  const prover = proverFor(setup, threads)
  try {
    return await step(prover)
  } finally {
    await prover.end()
  }
}

/** The last run this page or process queued, ended or not. */
let queued: Promise<unknown> = Promise.resolve()

/** `run` in its turn: after every run this page or process queued before it, and, where the browser has navigator.locks, after any other tab's. */
function inTurn<T>(run: () => Promise<T>): Promise<T> {
  const turn = queued.then(async (): Promise<T> => {
    const locks = globalThis.navigator?.locks
    return locks ? await locks.request(TURN, run) : run()
  })
  queued = turn.catch(() => undefined)
  return turn
}

/** A folder's proofs, at their paths: each current entry under `proof/verification/`, not a delete, with the verifier key its path names. */
const proofsIn = (read: Read) =>
  [...read.current]
    .filter(([path, e]) => path.startsWith(`${VERIFICATION}/`) && !isDelete(e))
    .map(([path, e]) => ({ key: path.slice(VERIFICATION.length + 1), entry: { path, body: e.fields.body as unknown } }))

/** A folder read for its proofs: NotAnswered where no host answered, NotStarted where none holds it or it was deleted. */
async function readProofs(folder: string, hosts: readonly string[], reach: Reach, within?: readonly string[]): Promise<Read> {
  const read = await readFolderAt(folder, hosts, reach, [VERIFICATION], within)
  if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
  if (!read.profile || isDelete(read.profile)) throw new NotStarted()
  return read
}

/** One signature for each verifier key, the first by its path: any one makes the same proof. */
async function signaturesByKey(seed: Uint8Array, profiles: readonly string[], reach: Reach): Promise<Map<string, VerifierSignature>> {
  const each = new Map<string, VerifierSignature>()
  for (const k of (await keptSignatures(seed, profiles, reach)).sort((a, b) => (a.path < b.path ? -1 : 1))) if (!each.has(k.signature.key)) each.set(k.signature.key, k.signature)
  return each
}

/**
 * The verification proofs `label`'s folder lacks, made on this device and kept in it in one write:
 * one for each verifier key the person holds a signature of in their Profiles folder. A proof there
 * is left when it names this profile's id and, of the version this app makes, still checks; one of a
 * version this app does not know, which a newer app made, when it names this profile's id. Any other
 * is replaced. The folder must be started (NotStarted) and not closed (Closed), and its profile entry
 * must state `label`.
 */
export function makeVerificationProofs(seed: Uint8Array, label: string, hosts: readonly string[], proving: Proving, reach: Reach = {}): Promise<Made> {
  if (label === '') return Promise.reject(new Error('The Profiles folder has no profile id, so no verification proof.'))
  return inTurn(async () => {
    const main = await mainKey(seed, label)
    const folder = folderIdOf(main.publicKey)
    const read = await readProofs(folder, hosts, reach)
    await appWriter(main, read)
    if (read.profile!.fields.body?.label !== label) throw new Error(`This folder's profile entry states another label than ${label}: its proofs would check for none.`)
    const signatures = await signaturesByKey(seed, proving.profiles, reach)
    const id = await profileId(seed, label)
    const there = new Map(proofsIn(read).map((p) => [p.key, p.entry]))

    // Cheap first: a proof is missing where none names this profile's id.
    const ours = (key: string) => (there.get(key)?.body as { profileId?: unknown } | undefined)?.profileId === id
    const missing = [...signatures.keys()].filter((key) => !ours(key))
    const left = [...signatures.keys()].filter(ours)
    const none: Made = { made: [], left, threads: 0, sent: null, unread: [] }
    if (!missing.length) return none

    // Something is to be made: the proofs there of this app's version are checked, on one thread.
    const checking = left.filter((key) => (there.get(key)!.body as { version?: unknown }).version === VERSION)
    if (checking.length) {
      await withProver(null, 1, async (checker) => {
        for (const key of checking) {
          if (await checker.check(there.get(key)!, folder, label)) continue
          missing.push(key)
          left.splice(left.indexOf(key), 1)
        }
      })
    }

    const setup = await fetchSetup(proving.setup, reach)
    const { threads } = provingThreads(proving.mark.isSet())
    const made = await withProver(setup, threads, (prover) =>
      underWay(proving.mark, threads, async () => {
        const proofs: { path: string; body: Body }[] = []
        for (const key of missing) {
          const proof = await prover.prove(seed, signatures.get(key)!, label)
          proofs.push({ path: proof.path, body: proof.body as unknown as Body })
        }
        return proofs
      }),
    )
    const written = await writeEntries(main, made, hosts, reach)
    return { made: made.map((m) => m.path.slice(VERIFICATION.length + 1)), left, threads, sent: written.sent, unread: written.unread }
  })
}

/**
 * A folder's verification proofs, read from the hosts the caller names and no other, and each
 * checked as any reader's app would, from the folder id alone: the label its profile entry states,
 * the standard's own check, and whether its key is one of `trusted`, whose name alone names its
 * verifier. Gives back the hosts a copy names that were not asked. NotStarted where no host asked
 * holds the folder; a closed folder states no label, so none of its proofs checks.
 */
export async function readVerificationProofs(
  folder: string,
  hosts: readonly string[],
  trusted: readonly Trusted[],
  reach: Reach = {},
): Promise<{ label: string | undefined; proofs: Shown[]; failed: Failed[]; held: string[] }> {
  const read = await readProofs(folder, hosts, reach, hosts)
  const stated = read.profile!.fields.body?.label
  const label = typeof stated === 'string' ? stated : undefined
  const proofs = proofsIn(read)
  const shown = (key: string, path: string): Shown => ({ path, key, checks: false, trusted: trusted.find((t) => t.key === key)?.name ?? null })
  const out =
    label === undefined || !proofs.length
      ? proofs.map(({ key, entry }) => shown(key, entry.path))
      : await withProver(null, 1, async (checker) => {
          const each: Shown[] = []
          for (const { key, entry } of proofs) {
            const checked = await checker.check(entry, folder, label)
            if (!checked) each.push(shown(key, entry.path))
            else if ('unknownVersion' in checked) each.push({ ...shown(key, entry.path), unknownVersion: checked.unknownVersion })
            else each.push({ ...shown(key, entry.path), checks: true, profileId: checked.profileId })
          }
          return each
        })
  const held = [...new Set([...read.copies.values()].flatMap((v) => v.hosts))].filter((h) => !read.asked.includes(h))
  return { label, proofs: out, failed: read.failed, held }
}
