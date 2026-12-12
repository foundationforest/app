// A profile's verification proofs: what its folder shows the world. A check gives the person a
// verifier's signature, kept locked in their Profiles folder (checks.ts), where nobody else sees it.
// From each, the device makes a verification proof for one profile, made for that profile's folder,
// and keeps it there, plain, at the standard's place: `proof/verification/<key>`, one entry for each
// verifier key the person holds a signature of (the verifiers README, The verification proof).
//
// One profile per call: the caller asks when a profile's folder starts, and when the person opens a
// profile that lacks a proof, never for two at once. Nothing is made twice: a proof in the folder
// that still checks, as this profile's, is left alone, and so is one of a version this app does not
// know, which a newer app made. The rest are made, on the threads the rule gives (proving.ts), and
// kept in one write. One run at a time on this device: a call made while another runs waits for it,
// then finds what it kept. In a browser, the proving and the checking run off the page's thread
// (prover.ts); the setup's two files are fetched only when a proof must be made.
//
// Any reader checks a folder's proofs from the folder id and its hosts alone, as a stranger's app
// would: the label from the folder's profile entry, each proof by the standard's own check.

import { type Body, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey, profileId } from '@foundationforest/keys'
import type { UnknownVersion, Verified, VerifierSignature } from '@foundationforest/verifiers'

import { keptSignatures } from './checks.ts'
import { NotStarted, appWriter, writeEntries } from './folders.ts'
import { type Device, type Mark, provingThreads, runEnds, runStarts, thisDevice } from './proving.ts'
import { type Prover, proverFor } from './prover.ts'
import { type Failed, NotAnswered, type Read, readFolderAt } from './read.ts'
import type { Reach, Sent } from './send.ts'
import type { SetupUrls } from './setups.ts'

/**
 * Where a folder keeps its verification proofs: the standard's VERIFICATION_PATH, written here so a
 * page that only reads a folder loads none of the verifiers package (test/verified.test.ts checks
 * they are the same).
 */
export const VERIFICATION = 'proof/verification'

/** What making a profile's proofs takes besides the seed, the label and its folder's hosts. */
export type Proving = {
  /** Where the verification proof's two setup files are: the app's own address. */
  setup: SetupUrls
  /** The mark this device keeps while a proving run is under way (proving.ts). */
  mark: Mark
  /** The Profiles folder's hosts, where the person's signatures are kept. */
  profiles: readonly string[]
  /** The device as the rule reads it: this one unless told. */
  device?: Device
}

/** What a call made: the verifier keys whose proofs it made and kept, those whose proofs it left alone, the threads it proved on (0 where it made none), and what the hosts made of the write. */
export type Made = { made: string[]; left: string[]; threads: number; sent: Sent | null; unread: Failed[] }

/** One signature for each verifier key, the first by its path: any one makes the same proof. */
function oneForEachKey(kept: Awaited<ReturnType<typeof keptSignatures>>): Map<string, VerifierSignature> {
  const each = new Map<string, VerifierSignature>()
  for (const k of [...kept].sort((a, b) => (a.path < b.path ? -1 : 1))) if (!each.has(k.signature.key)) each.set(k.signature.key, k.signature)
  return each
}

/** The proofs a read holds: each current entry under `proof/verification/`, not a delete, with the verifier key its path names. */
const proofsIn = (read: Read) =>
  [...read.current]
    .filter(([path, e]) => path.startsWith(`${VERIFICATION}/`) && !isDelete(e))
    .map(([path, e]) => ({ key: path.slice(VERIFICATION.length + 1), entry: { path, body: e.fields.body } }))

/** A folder read for its proofs: NotAnswered where no host answered, NotStarted where none holds it or it was deleted. */
async function readProofs(folder: string, hosts: readonly string[], reach: Reach): Promise<Read> {
  const read = await readFolderAt(folder, hosts, reach, [VERIFICATION])
  if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
  if (!read.profile || isDelete(read.profile)) throw new NotStarted()
  return read
}

/** Calls run one at a time on this device, so two proving runs never hold its memory at once. */
let runs: Promise<unknown> = Promise.resolve()
function oneRunAtATime<T>(run: () => Promise<T>): Promise<T> {
  const r = runs.then(run)
  runs = r.catch(() => undefined)
  return r
}

/**
 * The verification proofs `label`'s folder lacks, made on this device and kept in it in one write:
 * one for each verifier key the person holds a signature of in their Profiles folder, but those whose
 * proof there still checks as this profile's, or is of a version this app does not know. The folder
 * must be started (NotStarted) and not closed (Closed), and its profile entry must state `label`.
 */
export function makeVerificationProofs(seed: Uint8Array, label: string, hosts: readonly string[], proving: Proving, reach: Reach = {}): Promise<Made> {
  return oneRunAtATime(async () => {
    if (label === '') throw new Error('The Profiles folder has no profile id, so no verification proof.')
    const signatures = oneForEachKey(await keptSignatures(seed, proving.profiles, reach))
    const main = await mainKey(seed, label)
    const folder = folderIdOf(main.publicKey)
    const read = await readProofs(folder, hosts, reach)
    await appWriter(main, read)
    if (read.profile!.fields.body?.label !== label) throw new Error(`This folder's profile entry states another label than ${label}: its proofs would check for none.`)
    const none: Made = { made: [], left: [], threads: 0, sent: null, unread: [] }
    if (!signatures.size) return none

    const id = await profileId(seed, label)
    const existing = new Map(proofsIn(read).map((p) => [p.key, p.entry]))
    const threads = provingThreads(proving.mark.kept(), proving.device ?? thisDevice())
    const prover: Prover = proverFor(proving.setup, threads, reach)
    const left: string[] = []
    const made: { path: string; body: Body }[] = []
    try {
      for (const key of signatures.keys()) {
        const entry = existing.get(key)
        const checked = entry && (await prover.check(entry, folder, label))
        if (checked && ('unknownVersion' in checked || (checked.key === key && checked.profileId === id))) left.push(key)
      }
      const making = [...signatures].filter(([key]) => !left.includes(key))
      if (!making.length) return { ...none, left }
      await prover.ready()
      runStarts(proving.mark)
      try {
        for (const [, signature] of making) {
          const proof = await prover.prove(seed, signature, label)
          made.push({ path: proof.path, body: proof.body as unknown as Body })
        }
      } catch (err) {
        runEnds(proving.mark, err)
        throw err
      }
      runEnds(proving.mark)
    } finally {
      prover.end()
    }
    const written = await writeEntries(main, made, hosts, reach)
    return { made: made.map((m) => m.path.slice(VERIFICATION.length + 1)), left, threads, sent: written.sent, unread: written.unread }
  })
}

/** A proof a folder shows, as a reader checked it: its path, and the standard's answer (null where it does not check). */
export type Shown = { path: string; checked: Verified | UnknownVersion | null }

/**
 * A folder's verification proofs, read from its hosts and each checked as any reader's app would,
 * from the folder id alone: the label its profile entry states, and the standard's own check. A
 * proof holds for a reader when it checks for a verifier key that reader trusts. NotStarted where no
 * host holds the folder; a closed folder states no label, so none of its proofs checks.
 */
export async function readVerificationProofs(folder: string, hosts: readonly string[], reach: Reach = {}): Promise<{ label: string | undefined; proofs: Shown[]; failed: Failed[] }> {
  const read = await readProofs(folder, hosts, reach)
  const stated = read.profile!.fields.body?.label
  const label = typeof stated === 'string' ? stated : undefined
  const proofs = proofsIn(read)
  const shown: Shown[] = []
  if (proofs.length && label !== undefined) {
    const prover = proverFor(null, 1, reach)
    try {
      for (const { entry } of proofs) shown.push({ path: entry.path, checked: await prover.check(entry, folder, label) })
    } finally {
      prover.end()
    }
  } else for (const { entry } of proofs) shown.push({ path: entry.path, checked: null })
  return { label, proofs: shown, failed: read.failed }
}
