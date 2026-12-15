// People: each person's one profile in no market, labelled `people`, where two people who know each
// other connect (the format page, People and connections, Messages and What each index checks). Each
// asks the other in a message, `connect: true`, from their People profile to the other's, in a
// conversation of the two: with words where they give some, and with their name as a facts proof
// made for the reader where a signature kept in their Profiles folder holds one. Once both have asked,
// each app writes its own connection, a public entry at connection/<id> in its People folder, its
// body the subject alone: the other by the profile id their folder shows, by a verification proof
// under a key trusted here, or else by their folder. A connection counts when both hold one, which an
// index checks. Removing is a delete at the same path, sent only over one written, and the other side
// is told nothing. Reading says where two people stand, and writes nothing: the write is a call of
// its own, made with the seed in hand. A name is checked only when a screen asks. Not
// inside/connections.ts, which is the AI apps'. See README.md, People.

import { type Entry, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey, profileId } from '@foundationforest/keys'
import type { ShownFact } from '@foundationforest/verifiers'
import { base58, hex } from '@scure/base'

import { PEOPLE, type Subject } from '../format/shapes.ts'
import { keptSignatures } from './checks.ts'
import { type Conversation, type Message, type Opened, type Speaker, startConversation, writeMessage } from './conversations.ts'
import type { Keeper } from './credits.ts'
import { NotStarted, appWriter } from './folders.ts'
import { type PaidWrite, writePaid } from './funding.ts'
import { isFolderId } from './handoff.ts'
import { shapes } from './markets.ts'
import { type Proving, type Trusted, readVerificationProofs } from './proofs.ts'
import { type Failed, NotAnswered, readFolderAt } from './read.ts'
import { checkMessageProofs, makeFactsProofFor } from './reader-proofs.ts'
import { type Reach, oneAtATime } from './send.ts'
import { type ProfileStarted, startMarketProfile } from './start.ts'
import { withStock } from './stock.ts'

export { PEOPLE }

/** The first segment of a connection's path: `connection/<id>`. */
const CONNECTION = 'connection'

/** A connection that cannot be: with oneself, with a folder that is no People profile, or one the format's check refuses. Nothing was sent or paid. */
export class ConnectRefused extends Error {
  readonly why: string
  constructor(why: string) {
    super(`No connection here: ${why}.`)
    this.name = 'ConnectRefused'
    this.why = why
  }
}

/** The label a profile entry states, where it states one. */
const labelOf = (profile: Entry | null | undefined): unknown => (profile && !isDelete(profile) ? profile.fields.body?.label : undefined)

/**
 * Where the connection with `folder` is, in a People folder: connection/<id>, its id the folder id's
 * 32 bytes in hex, 64 characters, one path segment as hosts spells one. One for each other folder,
 * so writing again replaces it and removing deletes it.
 */
export function connectionPath(folder: string): string {
  if (!isFolderId(folder)) throw new ConnectRefused('that is no folder id')
  return `${CONNECTION}/${hex.encode(base58.decode(folder))}`
}

/** This person's People folder id, from the seed. */
export async function peopleFolder(seed: Uint8Array): Promise<string> {
  return folderIdOf((await mainKey(seed, PEOPLE)).publicKey)
}

/** `other` checked as someone else's folder id, before anything is read: the person's own People folder is refused. */
async function someoneElse(seed: Uint8Array, other: string): Promise<{ me: string; path: string }> {
  const path = connectionPath(other)
  const me = await peopleFolder(seed)
  if (other === me) throw new ConnectRefused('that is your own People folder, and a connection is with someone else')
  return { me, path }
}

/** The person's People folder started at `hosts` as a market profile is, its verification proofs in its start, paid from the stock only where a host asks (startMarketProfile). */
export function startPeople(seed: Uint8Array, keeper: Keeper, hosts: readonly string[], proving: Proving, reach: Reach = {}): Promise<ProfileStarted> {
  return startMarketProfile(seed, keeper, PEOPLE, hosts, proving, reach)
}

/** The People profile as the app's own key acts in it, for its conversations: NotStarted before its folder is started, Closed once it is closed. */
export async function peopleSpeaker(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<Speaker> {
  const main = await mainKey(seed, PEOPLE)
  const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [])
  if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
  if (!read.profile || isDelete(read.profile)) throw new NotStarted()
  return { ...(await appWriter(main, read)), hosts: read.hosts }
}

/** The other's profile entry, read now at `hosts` and no other: ConnectRefused unless it states the label people. */
async function theirProfile(other: string, hosts: readonly string[], reach: Reach): Promise<Entry> {
  const read = await readFolderAt(other, hosts, reach, [], hosts)
  if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
  if (labelOf(read.profile) !== PEOPLE) throw new ConnectRefused('that folder is no People profile')
  return read.profile!
}

/** A name shown: the facts that are a name, a verifier key's setting says which, and that key. */
export type Named = { name: ShownFact[]; key: string; verifier: string }

/**
 * The name to show `to` with an ask: the first trusted key, in the caller's order, that has name facts
 * set beside it and a signature kept in the Profiles folder whose facts list holds one or more of
 * them; those it holds, in the setting's order. Null where none does, as with a face check alone.
 */
async function nameToShow(seed: Uint8Array, trusted: readonly Trusted[], proving: Proving, reach: Reach): Promise<Omit<Named, 'verifier'> & { trusted: Trusted } | null> {
  const kept = await keptSignatures(seed, proving.profiles, reach)
  for (const t of trusted) {
    for (const { signature } of kept.filter((k) => k.signature.key === t.key && k.signature.factList)) {
      const name = (t.nameFacts ?? []).flatMap((fact) => signature.factList!.filter((f) => f.name === fact).slice(0, 1).map(({ name, value }) => ({ name, value })))
      if (name.length) return { name, key: t.key, trusted: t }
    }
  }
  return null
}

/**
 * This person asks `other` to connect, in a message from their People profile to the other's: in
 * `conversation`, where the caller holds one of the two, else in a new one, paid from the stock
 * (withStock). It carries `text` where given, and the person's name as a facts proof made on this
 * device for the other's folder id (nameToShow; `proving` holds the facts setup), where a kept
 * signature holds one; with a face check alone, it asks with no proof. Refused first, with nothing
 * read: a folder id that is not one, and the person's own. Then the person's People folder must be
 * started (NotStarted), and the other's profile entry, read now at `other.hosts`, must state the
 * label people (ConnectRefused); both before any proof is made.
 */
export async function askToConnect(
  seed: Uint8Array,
  keeper: Keeper,
  other: { folder: string; hosts: readonly string[] },
  ask: { text?: string; conversation?: Conversation },
  naming: { trusted: readonly Trusted[]; proving: Proving },
  hosts: readonly string[],
  reach: Reach = {},
): Promise<{ conversation: Conversation; number: number; named: Named | null }> {
  const { me } = await someoneElse(seed, other.folder)
  const c = ask.conversation
  if (c && !(c.members.length === 2 && c.members.includes(me) && c.members.includes(other.folder))) throw new ConnectRefused('that conversation is not one of the two of you')
  const speaker = await peopleSpeaker(seed, hosts, reach)
  await theirProfile(other.folder, other.hosts, reach)
  const name = await nameToShow(seed, naming.trusted, naming.proving, reach)
  const proof = name ? await makeFactsProofFor(seed, PEOPLE, { key: name.key, to: other.folder }, name.name, naming.proving, reach) : {}
  const body = { connect: true as const, ...(ask.text !== undefined && { text: ask.text }), ...proof }
  const sent = await withStock(
    seed,
    keeper,
    async (pieces, reach) => (c ? { conversation: c, ...(await writeMessage(speaker, c, body, pieces, reach)) } : startConversation(speaker, other, body, pieces, reach)),
    reach,
  )
  return { conversation: sent.conversation, number: sent.number, named: name && { name: name.name, key: name.key, verifier: name.trusted.name } }
}

/** An ask, and the conversation it is in. */
export type ConnectAsk = { conversation: Opened; message: Message }

/**
 * Where two people stand, in a word: nobody asked; I asked; they asked; both asked, mine not yet
 * written; connected, mine written; or removed, by me, with no ask of mine since.
 */
export type Stands = 'nobody asked' | 'I asked' | 'they asked' | 'both asked' | 'connected' | 'removed'

/** Where this person and `other` stand: in a word, the asks that count, their connection, and whether the other holds one. */
export type Standing = {
  other: string
  stands: Stands
  /** This person's newest ask that counts: one newer than their last removal. */
  mine: ConnectAsk | null
  /** The other's newest ask: any counts. Its words are `message.shown.text`; its name is checked on demand (theirName). */
  theirs: ConnectAsk | null
  /** This person's connection as their People folder holds it: its subject, or null where none is written or it was removed. */
  written: Subject | null
  /** When this person last removed it, where their People folder holds its delete. */
  removed: number | null
  /** Whether the other's People folder holds a connection about this person, by folder or profile id; null where it could not be read. */
  held: boolean | null
  /** Hosts that did not answer. */
  failed: Failed[]
}

/** The conversations given that are of exactly `me` and `other`, both People profiles as the read gives their entries: the only ones whose asks count. */
function between(conversations: readonly Opened[], me: string, other: string): Opened[] {
  return conversations.filter((c) => c.members.length === 2 && c.members.includes(me) && c.members.includes(other) && labelOf(c.profiles.get(me)) === PEOPLE && labelOf(c.profiles.get(other)) === PEOPLE)
}

/** The newest message by `folder`, in the conversations given, that asks to connect and counts: from a People profile, newer than `after`. */
function newestAsk(conversations: readonly Opened[], folder: string, after: number): ConnectAsk | null {
  let newest: ConnectAsk | null = null
  for (const conversation of conversations) {
    for (const message of conversation.messages) {
      if (message.folder !== folder || message.unchecked.connect !== true || labelOf(message.profile) !== PEOPLE || message.time <= after) continue
      if (!newest || message.time > newest.message.time) newest = { conversation, message }
    }
  }
  return newest
}

/** Whether `body` is a connection naming this person: by their People folder or their People profile id. */
function aboutMe(body: unknown, me: string, id: string): boolean {
  const subject = (body as { subject?: unknown } | undefined)?.subject as Record<string, unknown> | undefined
  return typeof subject === 'object' && subject !== null && (subject.folder === me || subject.profileId === id)
}

/**
 * Where this person and `other` stand, from the conversations given, as readConversations gives them
 * for the People profile, and from both People folders, read at `hosts` and no other host; writes
 * nothing. The asks count only in conversations of exactly the two of them, both People profiles as
 * the read gives their entries, every such conversation together, so two started at once both count:
 * the other's newest, whenever it came; this person's newest after their last removal, which is the
 * delete their People folder holds. Asks are compared by the host's time of each message; a removal
 * is dated after every ask the removing device had read (removeConnection), so none of those counts
 * again. Whether the other holds one about this person is read from the other's folder: a connection
 * entry there, not deleted, that the format's checkEntry takes as a connection and that names this
 * person by their folder or People profile id. ConnectRefused for their own folder, or one that is no
 * People profile; NotStarted before this person's People folder is.
 */
export async function connectionWith(seed: Uint8Array, conversations: readonly Opened[], other: string, hosts: readonly string[], reach: Reach = {}): Promise<Standing> {
  const { me, path } = await someoneElse(seed, other)
  const mine = await readFolderAt(me, hosts, reach, [path])
  if (!mine.profile && mine.failed.length) throw new NotAnswered(mine.failed)
  if (!mine.profile || isDelete(mine.profile)) throw new NotStarted()
  const theirs = await readFolderAt(other, hosts, reach, [CONNECTION], hosts)
  if (theirs.profile && labelOf(theirs.profile) !== PEOPLE) throw new ConnectRefused('that folder is no People profile')

  const current = mine.current.get(path)
  const removed = current && isDelete(current) ? current.fields.time : null
  const written = current && !isDelete(current) ? ((current.fields.body as { subject?: Subject } | undefined)?.subject ?? null) : null
  const two = between(conversations, me, other)
  const asked = { mine: newestAsk(two, me, removed ?? -1), theirs: newestAsk(two, other, -1) }
  const id = await profileId(seed, PEOPLE)
  const about = (p: string, e: Entry) => p.startsWith(`${CONNECTION}/`) && !isDelete(e) && shapes.checkEntry(PEOPLE, CONNECTION, e.fields.body) === null && aboutMe(e.fields.body, me, id)
  const held = theirs.profile ? [...theirs.current].some(([p, e]) => about(p, e)) : theirs.failed.length ? null : false
  const stands: Stands = written ? 'connected' : asked.mine && asked.theirs ? 'both asked' : asked.mine ? 'I asked' : removed !== null ? 'removed' : asked.theirs ? 'they asked' : 'nobody asked'
  return { other, stands, ...asked, written, removed, held, failed: [...mine.failed, ...theirs.failed] }
}

/**
 * The name in an ask, checked when a screen asks for it, never on a read: anyone could send proofs to
 * burn the reader's device. The facts proof in `message` (checkMessageProofs, Proofs for one reader)
 * that holds, made for this reader under a key trusted here, gives the facts that key's setting
 * calls a name, in that order, with the key and the name its verifier is known by. Null where none
 * holds, or it shows no name: the ask's words then stand with no mark.
 */
export async function theirName(me: { folder: string }, conversation: Pick<Conversation, 'members'>, message: Pick<Message, 'folder' | 'time' | 'profile' | 'unchecked'>, trusted: readonly Trusted[]): Promise<Named | null> {
  for (const proof of await checkMessageProofs(me, conversation, message, trusted)) {
    if (!proof.holds || proof.field !== 'factsProof') continue
    const facts = trusted.find((t) => t.key === proof.key)?.nameFacts ?? []
    const name = facts.flatMap((fact) => proof.shown.filter((f) => f.name === fact))
    if (name.length) return { name, key: proof.key, verifier: proof.trusted }
  }
  return null
}

/**
 * The other named as a subject: by the profile id their folder shows, by a verification proof that
 * checks under a trusted key, the first by its path; else by their folder. ConnectRefused unless their
 * folder states the label people, and where the profile id it shows is this person's own People
 * profile id: a connection is with someone else, by folder or by profile id, and an index refuses
 * one whose subject is its writer.
 */
async function subjectOf(seed: Uint8Array, other: string, hosts: readonly string[], trusted: readonly Trusted[], reach: Reach): Promise<Subject> {
  const read = await readVerificationProofs(other, hosts, trusted, reach)
  if (read.label !== PEOPLE) throw new ConnectRefused('that folder is no People profile')
  const shown = read.proofs.find((p) => p.checks && p.trusted !== null && p.profileId !== undefined)
  if (shown && shown.profileId === (await profileId(seed, PEOPLE))) throw new ConnectRefused('that folder shows your own People profile id, and a connection is with someone else')
  return shown ? { profileId: shown.profileId! } : { folder: other }
}

/**
 * This person's connection with `other` written in their People folder, once both have asked
 * (connectionWith, from the conversations given): an entry at connection/<id> whose body is the
 * subject alone (subjectOf), so a later write names the other by a profile id their folder shows by
 * then. Checked with the format's checkEntry, then paid as a listing is (writePaid): tried first,
 * funded only where a host refuses it for lack of credits. A connection every host holds already, as
 * it is, is not written again, so a write tried again after a lost answer pays once, while the
 * subject stays the same. Nothing is written until both have asked: then `written` is null, with
 * where they stand. The decision is made in the write's own turn (oneAtATime): where they stand is
 * read again there, then written, so a removal that ran while the subject was looked up stands. The
 * subject is looked up before that turn, since its proofs are checked in the prover's turn, which
 * makeVerificationProofs holds while it waits for a write's turn.
 */
export async function writeConnection(
  seed: Uint8Array,
  keeper: Keeper,
  conversations: readonly Opened[],
  other: string,
  trusted: readonly Trusted[],
  hosts: readonly string[],
  reach: Reach = {},
): Promise<{ standing: Standing; subject: Subject | null; written: PaidWrite | null }> {
  const first = await connectionWith(seed, conversations, other, hosts, reach)
  if (!first.mine || !first.theirs) return { standing: first, subject: null, written: null }
  const subject = await subjectOf(seed, other, hosts, trusted, reach)
  const body = { subject }
  const why = shapes.checkEntry(PEOPLE, CONNECTION, body)
  if (why) throw new ConnectRefused(why)
  return oneAtATime(reach, async (reach) => {
    const standing = await connectionWith(seed, conversations, other, hosts, reach)
    if (!standing.mine || !standing.theirs) return { standing, subject: null, written: null }
    return { standing, subject, written: await writePaid(seed, keeper, PEOPLE, [{ path: connectionPath(other), body }], [], hosts, reach) }
  })
}

/**
 * This person's connection with `other` removed: a delete at its path in their People folder, paid as
 * a write is (writePaid), and sent only where a connection is there to remove: removing again, or
 * removing one never written, sends nothing and pays nothing. The other is told nothing. The delete is
 * dated after every ask between the two in the conversations given, by the later of this device's
 * clock and the newest ask's host time and one, so a slow clock never lets an old ask count again.
 */
export async function removeConnection(seed: Uint8Array, keeper: Keeper, conversations: readonly Opened[], other: string, hosts: readonly string[], reach: Reach = {}): Promise<PaidWrite> {
  const { me, path } = await someoneElse(seed, other)
  const two = between(conversations, me, other)
  const newest = Math.max(-1, ...[newestAsk(two, me, -1), newestAsk(two, other, -1)].map((a) => a?.message.time ?? -1))
  return writePaid(seed, keeper, PEOPLE, [{ path, body: null, ...(newest >= 0 && { after: newest }) }], [], hosts, reach)
}
