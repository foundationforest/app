// Proofs made for one reader, in a message. A profile's folder shows that it is verified (proofs.ts);
// what is shown to one person only travels in a message's body as the shapes format names it
// (bodies.ts): a verification proof (`verificationProof`) or a facts proof (`factsProof`), each made
// on the device for the reader's folder id at one time, by the standard's verificationProofFor and
// factsProof (the verifiers README, Proofs for one reader, The facts proof). What a call makes goes
// into a message's body as it is.
//
// Making one takes a signature kept in the Profiles folder (checks.ts) under the verifier key asked
// for, and for a facts proof one whose facts list is kept with it and holds the facts asked: a
// signature fetched from what the verifier holds has none. That is read first; the setup is fetched,
// and the proof made, only once it is found. It is made as a profile's proofs are, with the same
// threads rule and mark (threads.ts), in the same turns, and in a browser in the inside's worker
// (proving.ts).
//
// Checking reads one message, as conversations.ts gives it: only in a conversation of exactly two,
// only a message the other member wrote, and each proof by the standard's own check, from the
// writer's folder and the label its profile entry states, for the reader's folder id, under a
// verifier key the reader trusts. Its time is the maker's word, so it is held to the host's: no older
// than the host's time of the message less ten minutes, the standard's `oldest`, and no later than
// ten minutes after it, which the standard's check passes and the format refuses (Messages). A
// version this app does not know is not a yes. Each proof gives what it shows and under which
// trusted key, or why it does not hold; which shown fact is a name is its verifier's to say, so every
// fact comes back by its verifier's name for it.

import type { FactsProofBody, ShownFact, VerificationProofBody, VerifierSignature } from '@foundationforest/verifiers'

import { type Kept, keptSignatures } from './checks.ts'
import type { Conversation, Message } from './conversations.ts'
import type { Proving, Trusted } from './proofs.ts'
import type { Prover, ReaderField } from './prover.ts'
import { inTurn, withProver } from './proving.ts'
import { type Reach, nowOf } from './send.ts'
import { fetchSetup } from './setups.ts'
import { provingThreads, underWay } from './threads.ts'

/** How far a proof's time may be from the host's time of the message that carries it, either way: ten minutes (the format's Messages). */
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
  /** The standard's check refuses it: not from this folder or label, or not a proof. */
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
  const each = kept.filter((k) => k.signature.key === key).sort((a, b) => (a.path < b.path ? -1 : 1))
  if (!each.length) throw new NoSignature(key)
  return each
}

/** Make one proof for a reader, in its turn, on the threads the rule gives: the setup fetched once it must be made, the time taken when proving starts. */
function made<T>(reader: ForReader, proving: Proving, reach: Reach, prove: (prover: Prover, time: number) => Promise<T>): Promise<T> {
  return inTurn(async () => {
    const setup = await fetchSetup(proving.setup, reach)
    const { threads } = provingThreads(proving.mark.isSet())
    return withProver(setup, threads, (prover) => underWay(proving.mark, threads, () => prove(prover, reader.time ?? nowOf(reach))))
  })
}

/**
 * A verification proof for `label`'s folder, made on this device for one reader at one time, from
 * any one signature by `reader.key` kept in the Profiles folder (NoSignature where none is): a
 * message's body as it is. `proving.setup` is the verification setup.
 */
export async function makeVerificationProofFor(seed: Uint8Array, label: string, reader: ForReader, proving: Proving, reach: Reach = {}): Promise<VerificationProofBody> {
  if (label === '') throw new Error('The Profiles folder has no profile id, so no proof.')
  const [{ signature }] = byKey(await keptSignatures(seed, proving.profiles, reach), reader.key) as [Kept]
  return made(reader, proving, reach, (prover, time) => prover.proveFor(seed, signature, label, { to: reader.to, time }))
}

/**
 * A facts proof for `label`'s folder, made on this device for one reader at one time: up to eight
 * facts, each a name and a value as a facts list kept with a signature by `reader.key` holds them,
 * from the first such signature by its path: a message's body as it is. Refused before the setup is
 * fetched: more than eight facts; no signature by that key (NoSignature); none kept with its list
 * (NoFactsList); and no list that holds every fact asked. `proving.setup` is the facts setup.
 */
export async function makeFactsProofFor(seed: Uint8Array, label: string, reader: ForReader, show: readonly ShownFact[], proving: Proving, reach: Reach = {}): Promise<FactsProofBody> {
  if (label === '') throw new Error('The Profiles folder has no profile id, so no proof.')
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
 * The proofs made for one reader in one message, each checked: `me`, the reader, by its folder id;
 * the conversation it is in, as conversations.ts reads it, by its members; and the message, as it
 * gives it. Gives one for each proof the message's unchecked part holds, verification proof first,
 * none where it holds none. Nothing is checked, and no worker started, in a conversation that has not
 * exactly two members, for a message not the other member's, or where its writer's profile entry
 * states no label. Checked on one thread, in a browser in the inside's worker.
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
  return withProver(null, 1, async (checker) => {
    const each: ReaderProof[] = []
    for (const field of fields) {
      const proof = message.unchecked[field]!
      const held = await checker.checkFor(field, proof, message.folder, label, me.folder, oldest)
      if (held && 'unknownVersion' in held) each.push({ field, holds: false, why: 'unknown version', unknownVersion: held.unknownVersion })
      else if (!held) each.push({ field, holds: false, why: proof.to !== me.folder ? 'another reader' : typeof proof.time === 'number' && proof.time < oldest ? 'too old' : 'does not hold' })
      else if (held.time > message.time + LEEWAY) each.push({ field, holds: false, why: 'too late' })
      else {
        const name = trusted.find((t) => t.key === held.key)?.name
        if (name === undefined) each.push({ field, holds: false, why: 'untrusted', key: held.key })
        else each.push({ field, holds: true, key: held.key, trusted: name, profileId: held.profileId, time: held.time, shown: 'shown' in held ? held.shown : [] })
      }
    }
    return each
  })
}
