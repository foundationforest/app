// A profile's verification proofs: what its folder shows the world. A check gives the person a
// verifier's signature, kept locked in their Profiles folder (checks.ts), where nobody else sees it.
// From each, the device makes a verification proof for one profile, made for that profile's folder,
// and keeps it there, plain, at the standard's place: `proof/verification/<key>`, one entry for each
// verifier key the person holds a signature of (the verifiers README, The verification proof).
//
// A market profile's start, and People's, makes them itself, in its own request (start.ts); a call
// here makes those a started folder lacks, one profile per call (README.md, Proofs, the caller's
// rules).
// Nothing heavy starts until a proof must be made: the folder is read first, then the signatures;
// where each key has a proof naming this profile's id, the call stops there, with no worker and no
// setup. Otherwise the proofs there are checked on one thread, and the missing ones made on the
// threads the rule gives (threads.ts), again on one where a run on several makes no proof in its
// time (fallback.ts), from the setup fetched through the caller's reach and handed to the worker,
// and kept in one write, paid as every write with the app's key is (writePaid): funded from the
// stock where a host refuses it for lack of credits.
// Runs take turns, and in a browser check and prove in a worker of the inside's own (proving.ts). A
// call made while another runs waits for it, then finds what it kept.
//
// Any reader checks a folder's proofs from the folder id alone, at the hosts it names: the label
// from the folder's profile entry, each proof by the standard's own check, and whether its key is
// one the reader trusts, the verifier's name taken from the reader's own list, never the proof's.

import { type Body, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey, profileId } from '@foundationforest/keys'
import type { VerifierSignature } from '@foundationforest/verifiers'

import { type Offer, keptSignatures } from './checks.ts'
import type { Keeper } from './credits.ts'
import { proveOn } from './fallback.ts'
import { NotStarted, appWriter } from './folders.ts'
import { writePaid } from './funding.ts'
import { inTurn, withProver } from './proving.ts'
import { type Failed, NotAnswered, type Read, readFolderAt } from './read.ts'
import type { Reach, Sent } from './send.ts'
import { type SetupUrls, fetchSetup } from './setups.ts'
import { TEST_PEOPLE } from './test-people.ts'
import { type Mark, provingThreads } from './threads.ts'

/**
 * Where a folder keeps its verification proofs, and the version this app makes: the standard's
 * VERIFICATION_PATH and VERIFICATION_VERSION, written here so a page that only reads a folder loads
 * none of the verifiers package (test/verified.test.ts checks they are the same).
 */
export const VERIFICATION = 'proof/verification'
const VERSION = '2'

/** What making a proof takes besides the seed and the label: a profile's proofs here, and one for a reader (reader-proofs.ts). */
export type Proving = {
  /** Where the proof's two setup files are, at the app's own address: the verification setup, or for a facts proof the facts setup. */
  setup: SetupUrls
  /** The mark this device keeps while a run on several threads is under way (threads.ts). */
  mark: Mark
  /** The Profiles folder's hosts, where the person's signatures are kept. */
  profiles: readonly string[]
}

/** What a call made: the verifier keys whose proofs it made and kept, those whose proofs it left, the threads it proved on (0 where it made none, 1 where a run on several was cut for time), what the hosts made of the write, the hosts it could not read before, and the millionths funded at each host for the write, none where it was not funded. */
export type Made = { made: string[]; left: string[]; threads: number; sent: Sent | null; unread: Failed[]; funded: { [host: string]: number } }

/**
 * A verifier key a reader trusts, the name the reader knows its verifier by, and, a setting beside
 * the key, which facts signed under it are a person's name, by the verifier's own names for them:
 * none where left out. No verifier says which of its facts is a name (README.md, Limits).
 */
export type Trusted = { key: string; name: string; nameFacts?: readonly string[] }

/** Our verifier's facts that are a person's name: its ID and strong keys sign them, its face key none. */
export const NAME_FACTS: readonly string[] = ['full_name', 'first_name', 'last_name']

/**
 * The keys trusted by default, ours: each key our verifier offers, as readVerifier reads its `GET /`,
 * known by the verifier's name and the key's kind, with our verifier's name facts beside it, those
 * the key signs. Last, until the real launch, the test people's key (test-people.ts).
 */
export function trustedOf(offer: Offer): Trusted[] {
  const ours = (['face', 'id', 'strong'] as const).map((kind) => ({
    key: offer[kind].key,
    name: `${offer.name}'s ${kind} key`,
    nameFacts: NAME_FACTS.filter((fact) => offer[kind].facts.includes(fact)),
  }))
  return [...ours, { key: TEST_PEOPLE.key, name: TEST_PEOPLE.name, nameFacts: TEST_PEOPLE.nameFacts }]
}

/**
 * A proof a folder shows, as a reader checked it: its path and key; whether it checks for this
 * folder and its label; the profile id it names where it does; the version, where it is one this app
 * does not know; and the name of the verifier whose key it is, from the reader's list, or null where
 * the reader does not trust that key.
 */
export type Shown = { path: string; key: string; checks: boolean; profileId?: string; unknownVersion?: string; trusted: string | null }

/** A folder's proofs, at their paths: each current entry under `proof/verification/`, not a delete, with the verifier key its path names. */
const proofsIn = (read: Read) =>
  [...read.current]
    .filter(([path, e]) => path.startsWith(`${VERIFICATION}/`) && !isDelete(e))
    .map(([path, e]) => ({ key: path.slice(VERIFICATION.length + 1), entry: { path, body: e.fields.body as unknown } }))

/** A folder read for its proofs, under each of `paths`: NotAnswered where no host answered, NotStarted where none holds it or it was deleted. */
async function readProofs(folder: string, hosts: readonly string[], reach: Reach, within?: readonly string[], paths: readonly string[] = [VERIFICATION]): Promise<Read> {
  const read = await readFolderAt(folder, hosts, reach, [...paths], within)
  if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
  if (!read.profile || isDelete(read.profile)) throw new NotStarted()
  return read
}

/** One signature for each verifier key, the first by its path: any one makes the same proof. */
export async function signaturesByKey(seed: Uint8Array, profiles: readonly string[], reach: Reach): Promise<Map<string, VerifierSignature>> {
  const each = new Map<string, VerifierSignature>()
  for (const k of await keptSignatures(seed, profiles, reach)) if (!each.has(k.signature.key)) each.set(k.signature.key, k.signature)
  return each
}

/**
 * The verification proofs `label`'s folder lacks, made on this device and kept in it in one write:
 * one for each verifier key the person holds a signature of in their Profiles folder. A proof there
 * is left when it names this profile's id and, of the version this app makes, still checks; one of a
 * version this app does not know, which a newer app made, when it names this profile's id. Any other
 * is replaced. The folder must be started (NotStarted) and not closed (Closed), and its profile entry
 * must state `label`. The write is paid as every write with the app's key is (writePaid): tried
 * first, and funded from the stock `keeper` keeps only where a host refuses it for lack of credits.
 */
export function makeVerificationProofs(seed: Uint8Array, keeper: Keeper, label: string, hosts: readonly string[], proving: Proving, reach: Reach = {}): Promise<Made> {
  if (label === '') return Promise.reject(new Error('The Profiles folder has no profile id, so no verification proof.'))
  return inTurn(async () => {
    const { folder, read } = await ownFolder(seed, label, hosts, reach)
    const { made, left, threads } = await lackedProofs(seed, label, folder, read, proving, reach)
    if (!made.length) return { made: [], left, threads: 0, sent: null, unread: [], funded: {} }
    const written = await writePaid(seed, keeper, label, made, [], hosts, reach)
    return { made: made.map((m) => m.path.slice(VERIFICATION.length + 1)), left, threads, sent: written.sent, unread: written.unread, funded: written.funded }
  })
}

/**
 * The person's own folder for `label`, read at `hosts` for its proofs under each of `paths`: refused
 * where it is not started (NotStarted), where the app's key cannot write it (appWriter), and where its
 * profile entry states another label.
 */
export async function ownFolder(seed: Uint8Array, label: string, hosts: readonly string[], reach: Reach, paths: readonly string[] = [VERIFICATION]): Promise<{ folder: string; read: Read }> {
  const main = await mainKey(seed, label)
  const folder = folderIdOf(main.publicKey)
  const read = await readProofs(folder, hosts, reach, undefined, paths)
  await appWriter(main, read)
  if (read.profile!.fields.body?.label !== label) throw new Error(`This folder's profile entry states another label than ${label}: its proofs would check for none.`)
  return { folder, read }
}

/**
 * Of `keys`, the verifier keys a folder, as `read` holds it, shows no proof naming `id` for, its
 * profile id: the proofs it owes. Cheap: nothing is checked or made; a proof that names the id but
 * no longer checks is found only by making (lackedProofs).
 */
export function owedKeys(read: Read, id: string, keys: Iterable<string>): string[] {
  const there = new Map(proofsIn(read).map((p) => [p.key, p.entry.body as { profileId?: unknown }]))
  return [...keys].filter((key) => there.get(key)?.profileId !== id)
}

/**
 * The verification proofs a folder, as `read` holds it, lacks, made, in the caller's turn (inTurn),
 * not yet written: the entries, the keys whose proofs were left, and the threads they were made on,
 * 0 where none was. Nothing heavy starts where none is lacking.
 */
export async function lackedProofs(seed: Uint8Array, label: string, folder: string, read: Read, proving: Proving, reach: Reach): Promise<{ made: { path: string; body: Body }[]; left: string[]; threads: number }> {
  const signatures = await signaturesByKey(seed, proving.profiles, reach)
  const there = new Map(proofsIn(read).map((p) => [p.key, p.entry]))

  // Cheap first: a proof is missing where none names this profile's id.
  const missing = owedKeys(read, await profileId(seed, label), signatures.keys())
  const left = [...signatures.keys()].filter((key) => !missing.includes(key))
  if (!missing.length) return { made: [], left, threads: 0 }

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

  return { ...(await proveKeys(seed, label, signatures, missing, proving, reach)), left }
}

/**
 * The verification proofs of `label`'s folder for `keys`, each from its signature in `signatures`,
 * made in the caller's turn (inTurn), not yet written: the setup fetched, and the proofs made on the
 * threads the rule gives, again on one where a run on several makes no proof in its time. The folder
 * need not be started: a proof is made for the folder its seed and label give (start.ts).
 */
export async function proveKeys(seed: Uint8Array, label: string, signatures: ReadonlyMap<string, VerifierSignature>, keys: readonly string[], proving: Proving, reach: Reach): Promise<{ made: { path: string; body: Body }[]; threads: number }> {
  const setup = await fetchSetup(proving.setup, reach)
  const { value: made, threads } = await proveOn(setup, provingThreads(proving.mark.isSet()).threads, proving.mark, async (prover) => {
    const proofs: { path: string; body: Body }[] = []
    for (const key of keys) {
      const proof = await prover.prove(seed, signatures.get(key)!, label)
      proofs.push({ path: proof.path, body: proof.body as unknown as Body })
    }
    return proofs
  })
  return { made, threads }
}

/**
 * A folder's verification proofs, read from the hosts the caller names and no other, and each
 * checked as any reader's app would, from the folder id alone: the label its profile entry states,
 * the standard's own check, in its turn with every other run and check, and whether its key is one
 * of `trusted`, whose name alone names its verifier. Gives back the hosts a copy names that were not asked. NotStarted where no host asked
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
      : await inTurn(() =>
          withProver(null, 1, async (checker) => {
            const each: Shown[] = []
            for (const { key, entry } of proofs) {
              const checked = await checker.check(entry, folder, label)
              if (!checked) each.push(shown(key, entry.path))
              else if ('unknownVersion' in checked) each.push({ ...shown(key, entry.path), unknownVersion: checked.unknownVersion })
              else each.push({ ...shown(key, entry.path), checks: true, profileId: checked.profileId })
            }
            return each
          }),
        )
  const held = [...new Set([...read.copies.values()].flatMap((v) => v.hosts))].filter((h) => !read.asked.includes(h))
  return { label, proofs: out, failed: read.failed, held }
}
