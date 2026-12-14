// Proofs made for one reader, in a message. A profile's folder shows that it is verified (proofs.ts);
// what is shown to one person only travels in a message's body as the shapes format names it
// (bodies.ts): a verification proof (`verificationProof`) or a facts proof (`factsProof`), each made
// on the device for the reader's folder id at one time, by the standard's verificationProofFor and
// factsProof (the verifiers README, The verification proof and The facts proof). What a call makes
// goes into a message's body as it is.
//
// Making one takes a signature kept in the Profiles folder (checks.ts) under the verifier key asked
// for, and for a facts proof one whose facts list is kept with it and holds the facts asked: a
// signature fetched from what the verifier holds has none. The reader and the time the caller gives
// are checked first, then the signature is read; the setup is fetched, and the proof made, only
// once it is found, so a refusal never touches the mark. It is made as a profile's proofs are, with
// the same threads rule and mark (threads.ts) and the same fallback to one thread (fallback.ts), in
// the same turns, and in a browser in the inside's worker (proving.ts). Its time is taken once, before
// the first run: one made again on one thread keeps it.
//
// Checking reads one message, as conversations.ts gives it, when a screen or a flow asks: never on
// every read, as anyone could send proofs to burn the reader's device. Only in a conversation of
// exactly two, only a message the other member wrote, and each proof by the standard's own check,
// from the writer's folder and the label its profile entry states, for the reader's folder id, under
// a verifier key the reader trusts, in its turn with every other run and check. Its time is the
// maker's word, so it is held to the host's, by the app's own rule, following the format page's
// Advice: no older than the host's time of the message less ten minutes, the standard's `oldest`,
// and no later than ten minutes after it, which the standard's check passes. A version this app does
// not know is not a yes, and a field that is not a proof object does not hold. Each proof gives what
// it shows and under which trusted key, or why it does not hold; which shown fact is a name is its
// verifier's to say, so every fact comes back by its verifier's name for it.

import type { FactsProofBody, ShownFact, VerificationProofBody, VerifierSignature } from '@foundationforest/verifiers'

import { type Kept, keptSignatures } from './checks.ts'
import type { Conversation, Message } from './conversations.ts'
import { proveOn } from './fallback.ts'
import { isFolderId } from './handoff.ts'
import type { Proving, Trusted } from './proofs.ts'
import type { Prover, ReaderField } from './prover.ts'
import { inTurn, withProver } from './proving.ts'
import { type Reach, nowOf } from './send.ts'
import { fetchSetup } from './setups.ts'
import { provingThreads } from './threads.ts'

/** How far a proof's time may be from the host's time of the message that carries it, either way: ten minutes, the app's own rule, following the format page's Advice. */
export const LEEWAY = 10 * 60 * 1000

/**
 * The most facts a facts proof shows: the standard's FACTS_SHOWN, written here so a call that asks
 * for more is refused before the setup is fetched (test/reader-proofs.test.ts checks they are the same).
 */
const SHOWN = 8

/** The fields a message's body carries proofs for one reader in, in the order they are checked. */
const FIELDS: readonly ReaderField[] = ['verificationProof', 'factsProof']

/** No signature by this verifier key is kept in the Profiles folder: nothing to make a proof from. */
export class NoSignature extends Error {
  readonly key: string
  constructor(key: string) {
    super(`No signature by the verifier key ${key} is kept in the Profiles folder.`)
    this.name = 'NoSignature'
    this.key = key
  }
}

/** Signatures by this verifier key are kept, but none with its facts list: a facts proof needs the list, which comes only with the answer that signed it. */
export class NoFactsList extends Error {
  readonly key: string
  constructor(key: string) {
    super(`No signature by the verifier key ${key} is kept with its facts list, so it can show no facts.`)
    this.name = 'NoFactsList'
    this.key = key
  }
}

/** Whom a proof is made for, and from which verifier key's signature. */
export type ForReader = {
  /** The verifier key whose signature, kept in the Profiles folder, the proof is made from. */
  key: string
  /** The reader's folder id. */
  to: string
  /** When it is made, in whole milliseconds since 1970: the clock's when proving starts, unless given. */
  time?: number
}

/** Why a proof in a message does not hold for its reader. */
export type NotHeld =
  /** The conversation has not exactly two members. */
  | 'not two'
  /** The message is not the other member's: the reader's own, or a folder's that is not a member. */
  | 'not theirs'
  /** The writer's profile entry states no label: its folder is closed. */
  | 'no label'
  /** A version this app does not know: neither yes nor no, and a newer app may read it. */
  | 'unknown version'
  /** Made for another reader. */
  | 'another reader'
  /** Dated more than ten minutes before the host's time of the message. */
  | 'too old'
  /** Dated more than ten minutes after it. */
  | 'too late'
  /** The standard's check refuses it, or it is not a proof object: not from this folder or label, or not a proof. */
  | 'does not hold'
  /** It holds, under a verifier key the reader does not trust. */
  | 'untrusted'

/**
 * A proof in a message, as its reader checked it, by the field it came in. Where it holds: the
 * verifier key it is under, the name the reader knows that key's verifier by (from the reader's
 * list, never the proof), the profile id it is from, its time, and the facts it shows, none for a
 * verification proof. Where it does not: why, with its version where it is one this app does not
 * know, and its key where it holds under a key the reader does not trust.
 */
export type ReaderProof =
  | { field: ReaderField; holds: true; key: string; trusted: string; profileId: string; time: number; shown: ShownFact[] }
  | { field: ReaderField; holds: false; why: NotHeld; unknownVersion?: string; key?: string }

/** The kept signatures by `key`, by their paths, or NoSignature. */
function byKey(kept: readonly Kept[], key: string): Kept[] {
  const each = kept.filter((k) => k.signature.key === key)
  if (!each.length) throw new NoSignature(key)
  return each
}

/** Is this a time a proof takes: whole milliseconds since 1970, from 0 up? */
const isTime = (time: unknown): time is number => Number.isSafeInteger(time) && (time as number) >= 0

/**
 * The reader and the time the caller gives, refused before anything is read or fetched or the mark
 * touched: the standard refuses a bad time with a RangeError, which inside a run reads as one that
 * ran out of memory, and would leave the mark set.
 */
function checkReader(reader: ForReader): void {
  if (!isFolderId(reader.to)) throw new Error("A proof for one reader is made for the reader's folder id: 32 bytes in base58.")
  if (reader.time !== undefined && !isTime(reader.time)) throw new Error("A proof's time is whole milliseconds since 1970, from 0 up.")
}

/** Is this an object, as a proof is? */
const isObject = (value: unknown): value is { [key: string]: unknown } => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Make one proof for a reader, in its turn, on the threads the rule gives, or one after (fallback.ts): the setup fetched once it must be made, the time taken when proving starts, and checked before the mark is touched. */
function made<T>(reader: ForReader, proving: Proving, reach: Reach, prove: (prover: Prover, time: number) => Promise<T>): Promise<T> {
  return inTurn(async () => {
    const setup = await fetchSetup(proving.setup, reach)
    const { threads } = provingThreads(proving.mark.isSet())
    const time = reader.time ?? nowOf(reach)
    if (!isTime(time)) throw new Error(`The clock gave ${time}, which is no proof's time: whole milliseconds since 1970, from 0 up.`)
    return (await proveOn(setup, threads, proving.mark, (prover) => prove(prover, time))).value
  })
}

/**
 * A verification proof for `label`'s folder, made on this device for one reader at one time, from
 * the first signature by `reader.key` kept in the Profiles folder, by its path (NoSignature where
 * none is): a message's body as it is. Refused first: a reader that is not a folder id, and a time
 * that is not whole milliseconds from 0 up. `proving.setup` is the verification setup.
 */
export async function makeVerificationProofFor(seed: Uint8Array, label: string, reader: ForReader, proving: Proving, reach: Reach = {}): Promise<VerificationProofBody> {
  if (label === '') throw new Error('The Profiles folder has no profile id, so no proof.')
  checkReader(reader)
  const [{ signature }] = byKey(await keptSignatures(seed, proving.profiles, reach), reader.key) as [Kept]
  return made(reader, proving, reach, (prover, time) => prover.proveFor(seed, signature, label, { to: reader.to, time }))
}

/**
 * A facts proof for `label`'s folder, made on this device for one reader at one time: up to eight
 * facts, each a name and a value as a facts list kept with a signature by `reader.key` holds them,
 * from the first such signature by its path, one whose list is missing or lacks a fact asked passed
 * over: a message's body as it is. Refused before the setup is fetched: a reader that is not a folder
 * id, a time that is not whole milliseconds from 0 up, more than eight facts; no signature by that
 * key (NoSignature); none kept with its list (NoFactsList); and no list that holds every fact asked.
 * `proving.setup` is the facts setup.
 */
export async function makeFactsProofFor(seed: Uint8Array, label: string, reader: ForReader, show: readonly ShownFact[], proving: Proving, reach: Reach = {}): Promise<FactsProofBody> {
  if (label === '') throw new Error('The Profiles folder has no profile id, so no proof.')
  checkReader(reader)
  if (show.length > SHOWN) throw new Error(`A facts proof shows up to ${SHOWN} facts, not ${show.length}.`)
  const listed = byKey(await keptSignatures(seed, proving.profiles, reach), reader.key).filter((k) => k.signature.factList)
  if (!listed.length) throw new NoFactsList(reader.key)
  const holds = (s: VerifierSignature) => show.every((f) => s.factList!.some((l) => l.name === f.name && l.value === f.value))
  const signature = listed.find((k) => holds(k.signature))?.signature
  if (!signature) throw new Error(`No facts list kept by the verifier key ${reader.key} holds every fact asked: ${show.map((f) => f.name).join(', ')}.`)
  const facts = show.map(({ name, value }) => ({ name, value }))
  return made(reader, proving, reach, (prover, time) => prover.factsFor(seed, signature, label, facts, { to: reader.to, time }))
}

/**
 * The proofs made for one reader in one message, each checked, when a screen or a flow asks: `me`,
 * the reader, by its folder id; the conversation it is in, as conversations.ts reads it, by its
 * members; and the message, as it gives it. Gives one for each proof field the message's unchecked
 * part holds, verification proof first, none where it holds none. Nothing is checked in a
 * conversation that has not exactly two members, for a message not the other member's, or where its
 * writer's profile entry states no label; a field that is not a proof object does not hold, unread.
 * Checked on one thread, in its turn with every other run and check (proving.ts), in a browser in
 * the inside's worker. Why one does not hold is read from its own fields, only where they are of the
 * right type, and only once the standard's check has said no: it never makes a yes.
 */
export async function checkMessageProofs(
  me: { folder: string },
  conversation: Pick<Conversation, 'members'>,
  message: Pick<Message, 'folder' | 'time' | 'profile' | 'unchecked'>,
  trusted: readonly Trusted[],
): Promise<ReaderProof[]> {
  const fields = FIELDS.filter((field) => message.unchecked[field] !== undefined)
  const not = (why: NotHeld) => fields.map((field): ReaderProof => ({ field, holds: false, why }))
  if (!fields.length) return []
  const { members } = conversation
  if (members.length !== 2 || members[0] === members[1]) return not('not two')
  if (!members.includes(me.folder) || message.folder === me.folder || !members.includes(message.folder)) return not('not theirs')
  const label = (message.profile.fields.body as { label?: unknown } | undefined)?.label
  if (typeof label !== 'string') return not('no label')

  const oldest = message.time - LEEWAY
  const proofs = fields.map((field) => ({ field, proof: message.unchecked[field] as unknown }))
  const checking = proofs.filter((p) => isObject(p.proof))
  const held = new Map<ReaderField, Awaited<ReturnType<Prover['checkFor']>>>()
  if (checking.length) {
    await inTurn(() =>
      withProver(null, 1, async (checker) => {
        for (const { field, proof } of checking) held.set(field, await checker.checkFor(field, proof, message.folder, label, me.folder, oldest))
      }),
    )
  }
  return proofs.map(({ field, proof }): ReaderProof => {
    const h = held.get(field)
    if (!isObject(proof)) return { field, holds: false, why: 'does not hold' }
    if (h && 'unknownVersion' in h) return { field, holds: false, why: 'unknown version', unknownVersion: h.unknownVersion }
    if (!h) {
      if (typeof proof.to === 'string' && proof.to !== me.folder) return { field, holds: false, why: 'another reader' }
      if (isTime(proof.time) && proof.time < oldest) return { field, holds: false, why: 'too old' }
      return { field, holds: false, why: 'does not hold' }
    }
    if (h.time > message.time + LEEWAY) return { field, holds: false, why: 'too late' }
    const name = trusted.find((t) => t.key === h.key)?.name
    if (name === undefined) return { field, holds: false, why: 'untrusted', key: h.key }
    return { field, holds: true, key: h.key, trusted: name, profileId: h.profileId, time: h.time, shown: 'shown' in h ? h.shown : [] }
  })
}
