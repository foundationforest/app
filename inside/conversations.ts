// Two profiles writing to each other, on the standard's conversations package, unchanged: a
// conversation is items at one host, locked with a key its two members share; a knock at every host
// each member's folder names tells it the conversation is there; a flag on those knocks after each
// message tells it there is news. A message's body is the shapes format's (bodies.ts): checked before
// anything is sent or paid, and read field by field, a handshake in it checked by itself, as an index
// will (handshakes.ts), even in a message that does not count, and, for a review or a report, even
// in a conversation whose start does not count (readHandshakes).
//
// Every function works with one access key of the profile and what its note opens, never with the
// seed or the main key: the app passes its own key, an AI app's connector the key it was handed, the
// same way. The inside keeps nothing between visits: the caller keeps each conversation (its host and
// key), the profile entries messages were checked against, and its cursors. In its process alone it
// remembers a message whose host did not answer, to send it again as it was signed (`unsettled`).
//
// Reading goes only to hosts the person agreed to: the profile's own, a conversation's host, and
// hosts the caller follows. A knock leads to a host its sender chose, and a member's profile entry
// names hosts its owner chose; reading there tells that host the reader's network address and when
// it read, and the address could be a private one. So a knock to another host is held back, and a
// host a member's entry names is not asked, each reported until the caller follows that host.

import {
  type Item,
  type ItemRow,
  type Knock,
  type MessageFields,
  type ProfileOf,
  type StartFields,
  addItems,
  addressOf,
  flagMembers,
  knock,
  knockIdOf,
  leaveKnocks,
  listKnocks,
  messageItem,
  openItem,
  readItems,
  removeRequest,
  removeKnock as removeAt,
  startItem,
  unlockKnock,
  viewConversation,
} from '@foundationforest/conversations'
import { type Entry, type ListedKey, type Right, type WriteOutcome, type Writer, canonical, folderIdOf, hostsOf, isDelete, isNewer, keysOf, knockOf, openNote } from '@foundationforest/hosts'
import { type MainKey, newKey } from '@foundationforest/keys'

import * as credits from '../host/client.ts'
import { type BodyShown, type BodyUnchecked, type MessageBody, bodyToSend, readBody } from './bodies.ts'
import { NoRight, NotStarted, NotTaken } from './folders.ts'
import { type Handshake, type Holding, handshakeFrom, handshakesIn, readHandshake } from './handshakes.ts'
import { directoryAt } from './packs.ts'
import { NeedsPieces, type Pieces, enough, withPiece } from './pieces.ts'
import { type Failed, NotAnswered, readFolderAt } from './read.ts'
import { type Reach, nowOf, oneAtATime } from './send.ts'

/** A profile as one of its access keys acts in it: the key, as the standard's writer (its folder, its id and the key), and the hosts its folder is read at. */
export type Speaker = Writer & { hosts: readonly string[] }

/** A conversation as the caller keeps it, with all that writing in it takes. */
export type Conversation = {
  /** The one host its items are at. */
  host: string
  /** Its key: whoever holds it reads it, writes in it and knocks its members. */
  key: Uint8Array
  /** Where its host keeps it: from the key, and opening nothing. */
  address: string
  /** This profile's knock id for it: what news names it by, and what removing it takes. */
  knock: string
  /** Its two members by folder id, as its start lists them, the starter first. */
  members: string[]
  /** Each member's profile entry as last read, or null where none was found: where flags go. */
  profiles: Map<string, Entry | null>
}

/** A message that counts. */
export type Message = {
  /** Its number at the host: the conversation's order. */
  number: number
  /** When the host took it, by the host's clock: the writer's own time could be anything. */
  time: number
  /** Whose: the writer's folder id, and the id of the access key that signed it. */
  folder: string
  key: string
  /** What a screen shows of its body: its text, place and listing, each that fits the format; a listing by where it is, not read yet. */
  shown: BodyShown
  /** Its connect and proofs, each that fits the format, exactly as sent: for the functions that check them, never for a screen. */
  unchecked: Omit<BodyUnchecked, 'handshake'>
  /** Its handshake, where it holds one that fits the format, checked for this profile: it holds, or why not (handshakes.ts). */
  handshake?: Handshake
  /** The names of its body's other fields, ones this app does not know or that do not fit: for a notice that a newer app may show more, never as the writer's words. */
  skipped: string[]
  /** The writer's profile entry it was checked against, for the caller to keep. */
  profile: Entry
}

/** A conversation read: who started it, its messages that count, in its host's order, the handshakes that hold in it, and what reading its members' profile entries came to. */
export type Opened = Conversation & {
  starter: string
  messages: Message[]
  /**
   * Every handshake that holds, by the number of the item that carries it, in the host's order: from a
   * message shown or not, since a handshake checks with nothing but itself (handshakes.ts). A message
   * whose writer's signature cannot be checked now, its folder deleted or not read, is not shown, and
   * its handshake is still here.
   */
  handshakes: Array<{ number: number; handshake: Holding }>
  /** Hosts a member's profile entry names that were not asked, as they are not this profile's, the conversation's, or followed: following one reads there too. */
  held: string[]
  /** Hosts that did not answer for a member's profile entry, or answered with a copy that cannot be used. */
  failed: Failed[]
}

/** What leaving a knock, or raising a flag, at one host came to. */
export type Knocked = { folder: string; host: string; ok: boolean; error?: string; message?: string }

/** The other profile's folder takes no knocks: closed, or never listing a knock key. */
export class TakesNoKnocks extends Error {
  constructor() {
    super('That profile takes no knocks.')
    this.name = 'TakesNoKnocks'
  }
}

/** That profile is not a member of the conversation. */
export class NotMember extends Error {
  constructor() {
    super('That profile is not in this conversation.')
    this.name = 'NotMember'
  }
}

/** The knock leads to no conversation that counts: no start, a start that does not count, or one that does not name two members. It never will. */
export class CountsForNothing extends Error {
  constructor(why: string) {
    super(why)
    this.name = 'CountsForNothing'
  }
}

/**
 * Starting went part way: a piece went into the new conversation's balance, then a step failed
 * (`cause`). The caller goes on with `conversation`: reads it to see what its host took, writes the
 * first message again if it is not there, and knocks a member again.
 */
export class Unfinished extends Error {
  readonly conversation: Conversation
  constructor(conversation: Conversation, cause: unknown) {
    super(`The conversation was started part way: ${(cause as Error).message}`, { cause })
    this.name = 'Unfinished'
    this.conversation = conversation
  }
}

const how = (reach: Reach) => (reach.fetch ? { fetch: reach.fetch } : {})
const listedWith = (profile: Entry | null | undefined, id: string, right: Right): ListedKey | undefined =>
  keysOf(profile?.fields.body).find((k) => k.id === id && k.end === undefined && k.rights.includes(right))
const takesKnocks = (profile: Entry): boolean => !isDelete(profile) && knockOf(profile.fields.body)?.key !== undefined
const byHost = (failed: Failed[]): Failed[] => [...new Map(failed.map((f) => [f.host, f])).values()].sort((a, b) => (a.host < b.host ? -1 : 1))

/** The profile entry of `folder`, from `hosts` and every host a copy names. Throws NotStarted where there is none, or it was deleted. */
async function profileOf(folder: string, hosts: readonly string[], reach: Reach): Promise<Entry> {
  const read = await readFolderAt(folder, hosts, reach, [])
  if (!read.profile) throw read.failed.length ? new NotAnswered(read.failed) : new NotStarted()
  if (isDelete(read.profile)) throw new NotStarted()
  return read.profile
}

/** The speaker's own profile entry, its hosts, and how it lists the speaker's key: NoRight unless with `right`, not ended. */
async function own(me: Speaker, right: Right, reach: Reach): Promise<{ profile: Entry; hosts: string[]; listed: ListedKey }> {
  const profile = await profileOf(me.folder, me.hosts, reach)
  const listed = listedWith(profile, me.id, right)
  if (!listed) throw new NoRight(right)
  return { profile, hosts: hostsOf(profile.fields.body), listed }
}

/** What one host made of a request of one knock or one flag. */
function knockedOf(folder: string, outcome: WriteOutcome): Knocked {
  const result = outcome.status === 200 ? outcome.results[0] : undefined
  const ok = result?.ok === true
  const error = ok ? undefined : (result?.error ?? outcome.error ?? `status ${outcome.status}`)
  const message = result?.message ?? outcome.message
  return { folder, host: outcome.host, ok, ...(error !== undefined && { error }), ...(message !== undefined && { message }) }
}

/**
 * The time a key signs its next item at: the clock's, or one past the last it signed in this
 * process, whichever is later. A message whose signed text already counts counts for nothing (the
 * standard's rule against replays), so two with the same words must differ in time.
 */
const lastTime = new Map<string, number>()
function timeFor(me: Writer, reach: Reach): number {
  const at = `${me.folder} ${me.id}`
  const time = Math.max(nowOf(reach), (lastTime.get(at) ?? -1) + 1)
  lastTime.set(at, time)
  return time
}

/** Items added at `host`, in one request: the number of the last. Throws NotTaken where any is refused. */
async function add(host: string, items: Item[], reach: Reach): Promise<number> {
  const outcome = await addItems(host, items, how(reach))
  const refused = outcome.status === 200 ? outcome.results.find((r) => !r.ok) : undefined
  if (outcome.status === 200 && !refused && outcome.results.length === items.length) return outcome.results.at(-1)!.number!
  const message = refused?.message ?? outcome.message
  throw new NotTaken({ took: [], refused: [{ host, error: refused?.error ?? outcome.error ?? `status ${outcome.status}`, ...(message !== undefined && { message }) }], outcomes: [outcome] })
}

/**
 * Messages whose outcome is not known: each was sent to its conversation's host, which did not
 * answer, so the host may hold it. One a key a conversation, with the body it was made from, kept in
 * this process only. The same body written there again by the same key is a retry: that item is sent
 * again as it was signed, and a host that holds it answers `already here`, with its number, at no
 * cost, while one that does not takes it now. So it is there once and paid once, with no read first
 * and no gap between a look and a send. A new item would differ by its time, and be taken and paid
 * beside the first. Forgotten once the host answers for it, when another body is written there, and
 * when the profile's own read of the conversation shows the host holds it with something after it:
 * the conversation went on, so the same words written then are a new message. At most
 * MAX_UNSETTLED are remembered, the oldest going first, so a process that serves many, as the
 * connector does, stays bounded whatever a host does.
 */
const unsettled = new Map<string, { said: string; item: Item }>()
export const MAX_UNSETTLED = 500
const placeOf = (me: Writer, address: string) => `${me.folder} ${me.id} ${address}`

/** A message whose outcome is not known remembered, as the newest; past MAX_UNSETTLED the oldest is forgotten. */
function remember(at: string, said: string, item: Item): void {
  unsettled.delete(at)
  unsettled.set(at, { said, item })
  for (const oldest of unsettled.keys()) {
    if (unsettled.size <= MAX_UNSETTLED) break
    unsettled.delete(oldest)
  }
}

/** The body of the message whose outcome is not known, for this key in this conversation: undefined where there is none. */
function unsettledBody(me: Writer, address: string): MessageBody | undefined {
  const kept = unsettled.get(placeOf(me, address))
  return kept && (JSON.parse(kept.said) as MessageBody)
}

/** The unsettled messages of the profile `folder` in the conversation at `address` forgotten, where `rows`, as that profile read them, hold one with an item after it. */
function settle(folder: string, address: string, rows: readonly ItemRow[]): void {
  for (const [at, kept] of unsettled) {
    if (!at.startsWith(`${folder} `) || !at.endsWith(` ${address}`)) continue
    const bytes = kept.item.bytes
    const held = rows.find((r) => r.item.bytes.length === bytes.length && r.item.bytes.every((b, i) => b === bytes[i]))
    if (held && rows.some((r) => r.number > held.number)) unsettled.delete(at)
  }
}

/** The host's words for a knock's piece it will never take. */
const piecesWords = /^its piece (was spent|is not one this host sold)/

/** Whether the host refused an item as its conversation's balance does not hold its price: it says so only in words. */
const short = (err: unknown): boolean => err instanceof NotTaken && err.sent.refused[0]?.error === 'refused' && /^costs /.test(err.sent.refused[0]?.message ?? '')

/** Whether `piece` is a piece's bytes at all: the host's client sends none that is not, and no host would take it. */
function isPiece(piece: string): boolean {
  try {
    credits.pieceBytes(piece)
    return true
  } catch {
    return false
  }
}

/** One of `host`'s pieces spent into the balance of the conversation at `address` there, by the host's client. Throws where none is taken. */
async function fill(pieces: Pieces, host: string, address: string, reach: Reach): Promise<void> {
  await withPiece(pieces, host, async (piece) => {
    if (!isPiece(piece)) return { piece: 'refused', value: undefined }
    try {
      await credits.spendInto(host, { conversation: address }, [piece], reach.fetch ?? fetch)
      return { piece: 'taken', value: undefined }
    } catch (err) {
      // A piece spent before, or one this host did not sell, is never taken: the next one goes.
      if (err instanceof credits.HostSaid && (err.code === 'spent' || err.code === 'piece')) return { piece: 'refused', value: undefined }
      throw err
    }
  })
}

/**
 * Items added at a conversation's host, one of the pieces given there going into its balance each
 * time the host refuses one for it, until `keep` are left: the number of the last. An item the host
 * took already, sent again, it takes as already here, at no cost.
 */
async function addPaying(c: { host: string; address: string }, items: Item[], pieces: Pieces, keep: number, reach: Reach): Promise<number> {
  for (;;) {
    try {
      return await add(c.host, items, reach)
    } catch (err) {
      if (!short(err)) throw err
      if ((pieces[c.host]?.length ?? 0) <= keep) throw new NeedsPieces({ [c.host]: 1 })
      await fill(pieces, c.host, c.address, reach)
    }
  }
}

/**
 * One knock for the member whose profile entry is `profile`, left at every host that entry names,
 * each host paid with one of its own pieces, by the host's client: what each made of it. A host short
 * of pieces, as some given were refused, is reported so.
 */
async function knockAt(key: Uint8Array, host: string, profile: Entry, pieces: Pieces, reach: Reach): Promise<Knocked[]> {
  const k = await knock(key, host, profile)
  const folder = profile.fields.folder
  return Promise.all(
    hostsOf(profile.fields.body).map(async (at): Promise<Knocked> => {
      try {
        return await withPiece(pieces, at, async (piece) => {
          if (!isPiece(piece)) return { piece: 'refused', value: { folder, host: at, ok: false, error: 'piece' } }
          const [outcome] = await leaveKnocks([at], [k], { ...how(reach), payment: credits.knockPayment([k], () => [{ service: at, piece }]) })
          const knocked = knockedOf(folder, outcome!)
          // A knock refused, or one the host held already, spends nothing. Of those, the host tells a
          // piece it will never take, spent before or not one it sold, only in words.
          const spent = credits.spentBy(outcome!.status === 200 ? outcome!.results : [], [piece]).spent.length > 0
          return { piece: spent ? 'taken' : piecesWords.test(knocked.message ?? '') ? 'refused' : 'kept', value: knocked }
        })
      } catch (err) {
        if (!(err instanceof NeedsPieces)) throw err
        return { folder, host: at, ok: false, error: 'pieces', message: err.message }
      }
    }),
  )
}

/**
 * A conversation started with one other profile, with a first message, and both members knocked at
 * every host each folder names. Its host is one the other profile's entry names, so its app does not
 * have to follow it; one both use where there is one, so the other's app finds this profile's entry
 * where it reads the conversation. It costs pieces, one for each knock and at least one at the
 * conversation's host for its balance, which pays the start, the first message and about 34 more
 * short ones; a longer first message takes more there. Too few to begin with, NeedsPieces says how
 * many more each host needs, and nothing is sent. A first message whose body does not fit the format
 * is refused first, BodyRefused, with nothing read, sent or paid. Once a piece went into the balance,
 * any error comes as Unfinished, with the conversation to go on with.
 */
export async function startConversation(me: Speaker, other: { folder: string; hosts: readonly string[] }, body: MessageBody, pieces: Pieces, reach: Reach = {}): Promise<{ conversation: Conversation; number: number; knocks: Knocked[] }> {
  const said = bodyToSend(body)
  return oneAtATime(reach, async (reach) => {
    const { host, knocked, knocking, conversationOf } = await startingWith(me, other, null, reach)
    enough(pieces, [host, ...knocking])

    const key = newKey()
    const conversation = await conversationOf(key)
    const items = [await startItem(me, key, host, conversation.members, timeFor(me, reach)), await messageItem(me, key, said, timeFor(me, reach))]
    await fill(pieces, host, conversation.address, reach)
    try {
      const number = await addPaying(conversation, items, pieces, knocking.filter((h) => h === host).length, reach)
      const knocks = (await Promise.all(knocked.map((p) => knockAt(key, host, p, pieces, reach)))).flat()
      return { conversation, number, knocks }
    } catch (err) {
      throw new Unfinished(conversation, err)
    }
  })
}

/**
 * A conversation with `other` about to start: this profile's entry and theirs, read now; its host,
 * `host` where given, or one the other's entry names, one both use where there is one; the members to
 * knock, and the hosts that takes. NoRight, NotStarted and TakesNoKnocks as startConversation says.
 */
async function startingWith(me: Speaker, other: { folder: string; hosts: readonly string[] }, host: string | null, reach: Reach) {
  if (other.folder === me.folder) throw new Error('A conversation is with another profile.')
  const mine = await own(me, 'write-conversations', reach)
  const theirs = await profileOf(other.folder, other.hosts, reach)
  if (!takesKnocks(theirs)) throw new TakesNoKnocks()
  const theirHosts = hostsOf(theirs.fields.body)
  const at = host ?? theirHosts.find((h) => mine.hosts.includes(h)) ?? theirHosts[0]!
  const knocked = [mine.profile, theirs].filter(takesKnocks)
  const members = [me.folder, other.folder]
  const conversationOf = async (key: Uint8Array): Promise<Conversation> => ({
    host: at,
    key,
    address: await addressOf(key),
    knock: await knockIdOf(key, me.folder),
    members,
    profiles: new Map<string, Entry | null>([
      [me.folder, mine.profile],
      [other.folder, theirs],
    ]),
  })
  return { host: at, knocked, knocking: knocked.flatMap((p) => hostsOf(p.fields.body)), conversationOf }
}

/**
 * The host a conversation with `other` starts at, as startConversation chooses it, with nothing sent:
 * for a caller that keeps a start before it sends anything, and goes on with finishStart. Throws as
 * startConversation does before it sends.
 */
export function startHostFor(me: Speaker, other: { folder: string; hosts: readonly string[] }, reach: Reach = {}): Promise<string> {
  return oneAtATime(reach, async (reach) => (await startingWith(me, other, null, reach)).host)
}

/** What the host holds under a conversation's key now: whether its start, and the number of this profile's first message, null where none. */
async function heldAt(c: Conversation, folder: string, reach: Reach): Promise<{ start: boolean; mine: number | null }> {
  const { rows } = await readItems(c.host, c.address, how(reach))
  const held = { start: false, mine: null as number | null }
  for (const row of [...rows].sort((a, b) => a.number - b.number)) {
    const opened = await openItem(row.item, c.key).catch(() => null)
    if (opened?.fields.folder !== folder) continue
    if (opened.kind === 'start') held.start = true
    else held.mine ??= row.number
  }
  return held
}

/** How many of `host`'s pieces pay for `items` there, by the rates its directory gives: none where it sells none. */
async function piecesFor(host: string, items: readonly Item[], reach: Reach): Promise<number> {
  const service = await directoryAt(host, reach)
  if (!service || !items.length) return 0
  const price = items.reduce((sum, item) => sum + credits.priceOf(item.bytes.length, service.rates.item), 0)
  return Math.max(1, Math.ceil(price / service.piece))
}

/**
 * A start kept before anything was sent, brought as far as it goes: the conversation under `key`
 * with the profile `other` at `host`, its start and this profile's first message added where the host
 * holds neither yet, and both members knocked at every host each folder names. It runs again and
 * again on the same key, each time from what the host holds, read first, so the start and the first
 * message are added once; a knock the host holds already it takes as already here, at no cost.
 *
 * It takes pieces: at the host as many as the items left cost by its rates, the first message's
 * length counted, and one for each knock. Too few to begin with, NeedsPieces says how many more each
 * host needs, and nothing is sent. A piece goes into the conversation's balance only when the host
 * refuses an item for lack of credits, so one spent before whose answer was lost is not spent again.
 * A knock left short of pieces comes as NeedsPieces too, once the items are there: given more, it is
 * run again. `body` is refused as BodyRefused before anything is read or sent, unless it fits the
 * format; it is sent only while the host holds no message of this profile's.
 */
export async function finishStart(me: Speaker, start: { key: Uint8Array; host: string; other: string }, body: MessageBody, pieces: Pieces, reach: Reach = {}): Promise<{ conversation: Conversation; number: number; knocks: Knocked[] }> {
  const said = bodyToSend(body)
  return oneAtATime(reach, async (reach) => {
    // Their entry read at the conversation's host, one it named, and every host a copy names.
    const { host, knocked, knocking, conversationOf } = await startingWith(me, { folder: start.other, hosts: [start.host] }, start.host, reach)
    const conversation = await conversationOf(start.key)
    const held = await heldAt(conversation, me.folder, reach)
    const items = [
      ...(held.start ? [] : [await startItem(me, start.key, host, conversation.members, timeFor(me, reach))]),
      ...(held.mine === null ? [await messageItem(me, start.key, said, timeFor(me, reach))] : []),
    ]
    const cost = await piecesFor(host, items, reach)
    enough(pieces, [...Array<string>(cost).fill(host), ...knocking])
    const number = items.length ? await addPaying(conversation, items, pieces, knocking.filter((h) => h === host).length, reach) : held.mine!
    const knocks = (await Promise.all(knocked.map((p) => knockAt(start.key, host, p, pieces, reach)))).flat()
    const short = knocks.filter((k) => k.error === 'pieces')
    if (short.length) throw new NeedsPieces(Object.fromEntries([...new Set(short.map((k) => k.host))].map((h) => [h, short.filter((k) => k.host === h).length])))
    return { conversation, number, knocks }
  })
}

/**
 * A message written into a conversation this profile is in: a body of the format's fields, the main
 * way `{ text }`, refused as BodyRefused before anything is read, sent or paid unless it fits. Then
 * every other member's flag rises at every host its profile entry named when last read. This
 * profile's own does not, though the standard raises it (flagMembers): a host pings a folder on any
 * flag, and the person's own message is no news to them, nor worth a morning email. While the
 * conversation's balance cannot pay for it, one of the pieces given at its host goes into that
 * balance and the message is sent again; with none left, NeedsPieces. Where the host did not answer,
 * NotTaken, not `known`: it may hold the message. Written again with the same body, it is sent again
 * as it was signed (`unsettled`), so it is there once and paid once.
 */
export async function writeMessage(me: Speaker, conversation: Conversation, body: MessageBody, pieces: Pieces = {}, reach: Reach = {}): Promise<{ number: number; flags: Knocked[] }> {
  const said = bodyToSend(body)
  return oneAtATime(reach, async (reach) => {
    if (!conversation.members.includes(me.folder)) throw new NotMember()
    if (!listedWith(conversation.profiles.get(me.folder), me.id, 'write-conversations')) throw new NoRight('write-conversations')
    const at = placeOf(me, conversation.address)
    const same = canonical(said)
    const before = unsettled.get(at)
    const item = before?.said === same ? before.item : await messageItem(me, conversation.key, said, timeFor(me, reach))
    let number: number
    try {
      number = await addPaying(conversation, [item], pieces, 0, reach)
    } catch (err) {
      // The host was sent it and did not answer: kept, to send again as it is. Any other failure
      // came with the host's no, or before anything was sent: the host does not hold it.
      if (err instanceof NotTaken && !err.known) remember(at, same, item)
      else unsettled.delete(at)
      throw err
    }
    unsettled.delete(at)
    const others = [...conversation.profiles.values()].filter((p): p is Entry => p !== null && !isDelete(p) && p.fields.folder !== me.folder)
    const flags = (await flagMembers(conversation.key, others, how(reach))).flatMap((m) => m.outcomes.map((o) => knockedOf(m.folder, o)))
    return { number, flags }
  })
}

/**
 * A handshake given to the other member of a conversation, sent as a message's handshake, with the
 * rest of `body` if given, the main way `{ text }`: signed by `main`, this profile's main key, behind
 * the person's unlock, for the other member's folder. The main key signs it, so no access key's
 * rights stand behind it; the message itself is written as writeMessage writes, by this access key.
 * Nothing is written to any folder: the conversation holds it. Paid and flagged as writeMessage
 * writes. Given again with the same body after its host did not answer, the same handshake is sent
 * again as it was signed.
 */
export async function giveHandshake(me: Speaker, main: Pick<MainKey, 'publicKey' | 'secretKey'>, conversation: Conversation, body: Omit<MessageBody, 'handshake'> = {}, pieces: Pieces = {}, reach: Reach = {}): Promise<{ number: number; flags: Knocked[] }> {
  if (folderIdOf(main.publicKey) !== me.folder) throw new Error("The main key is not this profile's.")
  const other = conversation.members.find((m) => m !== me.folder)
  if (!other || !conversation.members.includes(me.folder)) throw new NotMember()
  // A handshake signed now differs from the one whose outcome is not known by its time alone: that
  // one is given again as it is, so a retry is the same message.
  const { handshake: given, ...rest } = unsettledBody(me, conversation.address) ?? {}
  const again = given !== undefined && canonical(rest) === canonical(Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined)))
  return writeMessage(me, conversation, { ...body, handshake: again ? given : handshakeFrom(main, other, nowOf(reach)) }, pieces, reach)
}

/** The conversations this process gave a profile's handshake in, by profile and address: so a message written before the conversation is read again gives none twice. */
const shaken = new Set<string>()

/**
 * A message the person writes on their own device, where their main key is at hand: the first one
 * this profile writes in a conversation carries its handshake, as giveHandshake gives one, so the
 * other member can review it; any later one is written as writeMessage writes. First by the
 * conversation as last read, a message of this profile's there carrying a handshake being one given,
 * and by what this process gave since. So a conversation where this profile wrote only through a key
 * that holds no main key, an AI app's, gets its handshake with the person's first message here.
 */
export async function writeWithHandshake(me: Speaker, main: Pick<MainKey, 'publicKey' | 'secretKey'>, conversation: Opened, body: Omit<MessageBody, 'handshake'>, pieces: Pieces = {}, reach: Reach = {}): Promise<{ number: number; flags: Knocked[]; handshake: boolean }> {
  const at = `${me.folder} ${conversation.address}`
  if (shaken.has(at) || conversation.messages.some((m) => m.folder === me.folder && m.handshake !== undefined)) return { ...(await writeMessage(me, conversation, body, pieces, reach)), handshake: false }
  const written = await giveHandshake(me, main, conversation, body, pieces, reach)
  shaken.add(at)
  return { ...written, handshake: true }
}

/**
 * A member of a conversation the caller holds knocked again, as at its start, for a knock a host did
 * not take: the member's profile entry read again, from the hosts it named when last read, and one
 * knock left at every host it names now, each paid with one of that host's pieces.
 */
export function knockMember(conversation: Conversation, folder: string, pieces: Pieces, reach: Reach = {}): Promise<Knocked[]> {
  return oneAtATime(reach, async (reach) => {
    if (!conversation.members.includes(folder)) throw new NotMember()
    const last = conversation.profiles.get(folder)
    const profile = await profileOf(folder, last && !isDelete(last) ? hostsOf(last.fields.body) : [conversation.host], reach)
    if (!takesKnocks(profile)) throw new TakesNoKnocks()
    enough(pieces, hostsOf(profile.fields.body))
    return knockAt(conversation.key, conversation.host, profile, pieces, reach)
  })
}

/** A knock held back: it leads to a host the profile's folder is not at, and the caller does not follow. */
export type Held = { knock: string; host: string }
/** A knock that does not open, or leads to no conversation that counts with this profile in it, and why. */
export type Unopened = { knock: string; error: string }

/** A member's profile entry as read for one conversation: what was found, the hosts that failed, and the hosts it names that were not asked. */
type MemberRead = { profile: Entry | null; failed: Failed[]; held: string[] }

/**
 * How a reader reads members' profile entries: for a conversation at `host`, at that host and this
 * profile's hosts, and at a host a copy names only when it is one of those or followed. This
 * profile's own is the one already read. Each folder is read once a host.
 */
function membersAt(me: Speaker, mine: { profile: Entry; hosts: string[] }, follow: readonly string[], reach: Reach): (host: string, folder: string) => Promise<MemberRead> {
  const reads = new Map<string, Promise<MemberRead>>()
  return (host, folder) => {
    if (folder === me.folder) return Promise.resolve({ profile: mine.profile, failed: [], held: [] })
    const at = `${host} ${folder}`
    if (!reads.has(at)) {
      const asked = [...new Set([host, ...mine.hosts])]
      const read = readFolderAt(folder, asked, reach, [], [...asked, ...follow]).then((r) => ({
        profile: r.profile,
        failed: r.failed,
        held: [...new Set([...r.copies.values()].flatMap((v) => v.hosts))].filter((h) => !r.asked.includes(h)),
      }))
      reads.set(at, read)
    }
    return reads.get(at)!
  }
}

/** The members a conversation's start names, from its first item that opens and is a start: null when none does. */
async function membersOf(rows: ItemRow[], key: Uint8Array): Promise<string[] | null> {
  for (const row of [...rows].sort((a, b) => a.number - b.number)) {
    const opened = await openItem(row.item, key).catch(() => null)
    if (opened?.kind === 'start') return (opened.fields as StartFields).members
  }
  return null
}

/**
 * The conversation at `host` under `key`, read whole, with only the items that count. Its start must
 * name two members, this profile one of them, before any member's profile entry is read. A member
 * whose entry is not found, or is a delete, is checked against the one in `kept`; one older than the
 * one kept is too. Every handshake that holds is read, from a message shown or not: one in an item
 * that does not count is checked by itself. Throws CountsForNothing, with why, where it counts for
 * nothing, NotMember where this profile is not in it, and NotAnswered where its start does not count
 * and a member's entry could not be read now: not known to count for nothing.
 */
async function openAt(me: Speaker, host: string, key: Uint8Array, member: (folder: string) => Promise<MemberRead>, kept: Map<string, Entry>, reach: Reach): Promise<Opened> {
  const address = await addressOf(key)
  const { rows } = await readItems(host, address, how(reach))
  settle(me.folder, address, rows)
  const members = await membersOf(rows, key)
  if (!members) throw new CountsForNothing('the conversation it leads to has no start')
  if (members.length !== 2 || members[0] === members[1]) throw new CountsForNothing('its start does not name two members: a conversation here is between two')
  if (!members.includes(me.folder)) throw new NotMember()

  const reads: MemberRead[] = []
  const profileOf: ProfileOf = async (folder) => {
    const read = await member(folder)
    reads.push(read)
    const found = read.profile
    const keptOne = kept.get(folder)
    if (!keptOne) return found
    return !found || isDelete(found) || isNewer(keptOne, found) ? keptOne : found
  }
  const view = await viewConversation(host, rows, key, profileOf)
  // A start that does not count, where a member's entry could not be read now, is not known not to.
  const failed = reads.flatMap((r) => r.failed)
  if (!view.start) throw failed.length ? new NotAnswered(byHost(failed)) : new CountsForNothing('its start does not count at the host it names')
  // Every item viewConversation gives counts, and the members are two.
  const now = nowOf(reach)
  const messages = view.items.flatMap((row): Message[] => {
    if (row.opened.kind !== 'message') return []
    const f = row.opened.fields as MessageFields
    const { shown, unchecked: { handshake, ...unchecked }, skipped } = readBody(f.body)
    const checked = handshake === undefined ? {} : { handshake: readHandshake(handshake, { members }, me) }
    return [{ number: row.number, time: row.time, folder: f.folder, key: f.key, shown, unchecked, ...checked, skipped, profile: view.profiles.get(f.folder)! }]
  })
  // A handshake checks with nothing but itself, so one in a message not shown is read too.
  const handshakes = await handshakesIn(rows, key, members, me)
  const profiles = new Map(await Promise.all(members.map(async (m): Promise<[string, Entry | null]> => [m, view.profiles.get(m) ?? (await profileOf(m)) ?? null])))
  return {
    host,
    key,
    address,
    knock: await knockIdOf(key, me.folder),
    members,
    profiles,
    starter: view.start.opened.fields.folder,
    messages,
    handshakes,
    held: [...new Set(reads.flatMap((r) => r.held))].sort(),
    failed: byHost(reads.flatMap((r) => r.failed)),
  }
}

/**
 * The handshakes that hold in a conversation the caller holds, by its host and key, read whole at its
 * host with no member's profile entry read: every item that opens with the key is looked at, whether
 * it counts or not and whether the start counts or not, as a handshake checks with nothing but itself
 * (handshakes.ts). So a giver who started the conversation, then deleted the folder or ended every
 * key as of before the start, still gave the handshake, though nothing of the conversation is shown.
 * With them, the members the first item that opens as a start names, or null where none does: for a
 * review or a report, which needs only who the other member is and their handshake. Throws as reading
 * the host's items throws.
 */
export async function readHandshakes(me: { folder: string }, conversation: { host: string; key: Uint8Array }, reach: Reach = {}): Promise<{ members: string[] | null; handshakes: Array<{ number: number; handshake: Holding }> }> {
  const { rows } = await readItems(conversation.host, await addressOf(conversation.key), how(reach))
  const members = await membersOf(rows, conversation.key)
  return { members, handshakes: await handshakesIn(rows, conversation.key, members, me) }
}

/**
 * The profile's conversations: its knocks listed at every host its profile entry names, each opened
 * with the knock secrets the key's note holds, and the conversation it leads to read whole at the
 * host it names, with only the items that count. A knock to a host the profile's folder is not at is
 * held back unless `follow` names that host. A host that does not list is in `failed`.
 */
export async function readConversations(me: Speaker, options: { follow?: readonly string[] } = {}, reach: Reach = {}): Promise<{ conversations: Opened[]; held: Held[]; unopened: Unopened[]; failed: Failed[] }> {
  const mine = await own(me, 'read-conversations', reach)
  const listed = await listedAfter(me, mine, {}, reach)
  const follow = options.follow ?? []
  const member = membersAt(me, mine, follow, reach)
  type Outcome = { conversation: Opened } | { held: Held } | { unopened: Unopened }
  const outcomes = await Promise.all(
    listed.leads.map(async (lead): Promise<Outcome> => {
      if (!mine.hosts.includes(lead.host) && !follow.includes(lead.host)) return { held: { knock: lead.knock, host: lead.host } }
      try {
        return { conversation: await openAt(me, lead.host, lead.key, (folder) => member(lead.host, folder), new Map(), reach) }
      } catch (err) {
        return { unopened: { knock: lead.knock, error: (err as Error).message } }
      }
    }),
  )
  // In the order the hosts list them: the knock flagged last comes last.
  const conversations = outcomes.flatMap((o) => ('conversation' in o ? [o.conversation] : []))
  const held = outcomes.flatMap((o) => ('held' in o ? [o.held] : []))
  const unopened = [...listed.unopened, ...outcomes.flatMap((o) => ('unopened' in o ? [o.unopened] : []))]
  return { conversations, held, unopened, failed: listed.failed }
}

/** One of the profile's knocks, opened: its knock id, and the conversation it leads to, by its host and key. Nothing is read there yet. */
export type Lead = { knock: string; host: string; key: Uint8Array }

/** What listing a profile's knocks after a cursor came to (knocksAfter). */
export type KnocksListed = { leads: Lead[]; flagged: string[]; unopened: Unopened[]; cursor: Cursor; failed: Failed[] }

/** The profile's knocks listed after `cursor` at the hosts its profile entry names, as knocksAfter says, with its entry read already. */
async function listedAfter(me: Speaker, mine: { hosts: string[]; listed: ListedKey }, cursor: Cursor, reach: Reach): Promise<KnocksListed> {
  if (!mine.listed.note) throw new NoRight('read-conversations')
  const { knockKeys } = await openNote(me.key, mine.listed.note)
  const now = nowOf(reach)
  const next: Cursor = { ...cursor }
  const failed: Failed[] = []
  const pages = await Promise.all(
    mine.hosts.map(async (host) => {
      try {
        const page = await listKnocks(host, me, now, { ...how(reach), after: cursor[host] ?? 0 })
        next[host] = page.cursor
        return page.rows
      } catch (err) {
        failed.push({ host, error: (err as Error).message })
        return []
      }
    }),
  )
  // A knock id is one conversation: its knock at the first of the profile's hosts that holds one.
  const whole = new Map<string, Knock>()
  const flags = new Set<string>()
  for (const row of pages.flat()) {
    if (row.kind === 'flag') flags.add(row.id)
    else if (!whole.has(row.knock.fields.knock)) whole.set(row.knock.fields.knock, row.knock)
  }
  const leads: Lead[] = []
  const unopened: Unopened[] = []
  for (const [knock, k] of whole) {
    try {
      const { fields, conversationKey } = await unlockKnock(k, knockKeys)
      leads.push({ knock, host: fields.host, key: conversationKey })
    } catch (err) {
      unopened.push({ knock, error: (err as Error).message })
    }
  }
  return { leads, flagged: [...flags].filter((id) => !whole.has(id)), unopened, cursor: next, failed: byHost(failed) }
}

/**
 * The profile's knocks listed at every host its profile entry names, after `cursor` (each host's
 * place, from the start where it names none), each knock a host gives whole opened with the knock
 * secrets the key's note holds: the conversations they lead to (`leads`), by their host and key, in
 * the order the hosts list them, the knock flagged last last. A knock id is one conversation: of
 * knocks under one id, the first listed is the one opened. A knock a host gives by its flag alone, as
 * one it gave whole before the cursor, is in `flagged`, by id; one that does not open is in
 * `unopened`. A host that does not list keeps its place in the cursor given back, and is in `failed`.
 * Nothing at a conversation's host is read: a knock to any host is listed, for the caller to choose.
 */
export async function knocksAfter(me: Speaker, cursor: Cursor = {}, reach: Reach = {}): Promise<KnocksListed> {
  return listedAfter(me, await own(me, 'read-conversations', reach), cursor, reach)
}

/**
 * One conversation the caller holds, by its host and key, read as readConversations reads each, with
 * no knock listed or opened: what a screen reads again when news names it. `kept`, the members'
 * profile entries the caller kept, the latest of each folder's counting: one is used where its
 * member's entry is no longer found, or is a delete, so a folder gone does not erase what it wrote.
 */
export async function readConversation(me: Speaker, conversation: { host: string; key: Uint8Array }, options: { follow?: readonly string[]; kept?: readonly Entry[] } = {}, reach: Reach = {}): Promise<Opened> {
  const mine = await own(me, 'read-conversations', reach)
  const kept = new Map<string, Entry>()
  for (const e of options.kept ?? []) {
    const before = kept.get(e.fields.folder)
    if (!before || isNewer(e, before)) kept.set(e.fields.folder, e)
  }
  const member = membersAt(me, mine, options.follow ?? [], reach)
  return openAt(me, conversation.host, conversation.key, (folder) => member(conversation.host, folder), kept, reach)
}

/** Where a profile's knocks were last listed, at each host: the caller keeps one for each device. */
export type Cursor = { [host: string]: number }

/**
 * Which of the profile's conversations have something new since `cursor`, by this profile's knock id
 * for each: a knock left or a flag raised at any of `me.hosts` since. A host that does not list keeps
 * its place in the cursor given back, and is in `failed`. Cheap to ask often: a host gives a knock
 * whole once, then only its id and flag time.
 */
export async function news(me: Speaker, cursor: Cursor = {}, reach: Reach = {}): Promise<{ knocks: string[]; cursor: Cursor; failed: Failed[] }> {
  const now = nowOf(reach)
  const next: Cursor = { ...cursor }
  const failed: Failed[] = []
  const pages = await Promise.all(
    me.hosts.map(async (host) => {
      try {
        const page = await listKnocks(host, me, now, { ...how(reach), after: cursor[host] ?? 0 })
        next[host] = page.cursor
        return page.rows.map((row) => (row.kind === 'knock' ? row.knock.fields.knock : row.id))
      } catch (err) {
        failed.push({ host, error: (err as Error).message })
        return []
      }
    }),
  )
  return { knocks: [...new Set(pages.flat())], cursor: next, failed: byHost(failed) }
}

/**
 * One of the profile's knocks removed at every host its profile entry names: the knock id is closed
 * there for good, so no knock or flag under it is taken there again. It is how a person blocks:
 * the conversation stops showing, and its members' news of it stops arriving. What each host made of
 * it: a host in `failed` still takes knocks and flags under that id.
 */
export async function removeKnock(me: Speaker, knockId: string, reach: Reach = {}): Promise<{ removed: string[]; failed: Failed[] }> {
  const mine = await own(me, 'read-conversations', reach)
  const outcomes = await Promise.all(mine.hosts.map((host) => removeAt(host, removeRequest(me, knockId, nowOf(reach)), how(reach))))
  return {
    removed: outcomes.filter((o) => o.ok).map((o) => o.host),
    failed: outcomes.filter((o) => !o.ok).map((o) => ({ host: o.host, error: o.error ?? `status ${o.status}` })),
  }
}
