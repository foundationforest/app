// Two profiles writing to each other, on the standard's conversations package, unchanged: a
// conversation is items at one host, locked with a key its two members share; a knock at every host
// each member's folder names tells it the conversation is there; a flag on those knocks after each
// message tells it there is news.
//
// Every function works with one access key of the profile and what its note opens, never with the
// seed or the main key: the app passes its own key, an AI app's connector the key it was handed, the
// same way. The inside keeps nothing: the caller keeps each conversation (its host and key), the
// profile entries messages were checked against, and its cursors.
//
// A knock leads to a host its sender chose, and opening it reads there. One that names a host the
// profile's folder is not at is reported and not followed until the caller names it in `follow`: the
// sender could learn the reader's network address and when it read.

import {
  type Item,
  type Knock,
  type MessageFields,
  type ProfileOf,
  addItems,
  addressOf,
  flagMembers,
  knock,
  knockIdOf,
  leaveKnocks,
  listKnocks,
  messageItem,
  openKnock,
  profileAt,
  removeRequest,
  removeKnock as removeAt,
  startItem,
  unlockKnock,
} from '@foundationforest/conversations'
import { type Body, type Entry, type ListedKey, type Right, type WriteOutcome, type Writer, hostsOf, isDelete, keysOf, knockOf, openNote } from '@foundationforest/hosts'
import { newKey } from '@foundationforest/keys'

import { NotStarted, NotTaken } from './folders.ts'
import { NeedsPieces, type Pieces, enough, fillConversation, knockPayment, withPiece } from './pieces.ts'
import { type Failed, NotAnswered, readFolderAt } from './read.ts'
import { type Reach, nowOf } from './send.ts'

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
  /** Its members by folder id, as its start lists them, the starter first. */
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
  /** Any body; the main way `{ text }`. */
  body: Body
  /** The writer's profile entry it was checked against, for the caller to keep. */
  profile: Entry
}

/** A conversation read: who started it, and its messages that count, in its host's order. */
export type Opened = Conversation & { starter: string; messages: Message[] }

/** What leaving a knock, or raising a flag, at one host came to. */
export type Knocked = { folder: string; host: string; ok: boolean; error?: string; message?: string }

/** The access key is not listed with this right, or it ended. */
export class NoRight extends Error {
  readonly right: Right
  constructor(right: Right) {
    super(`This access key is not listed with ${right}, or it ended.`)
    this.name = 'NoRight'
    this.right = right
  }
}

/** The other profile's folder takes no knocks: closed, or never listing a knock key. */
export class TakesNoKnocks extends Error {
  constructor() {
    super('That profile takes no knocks.')
    this.name = 'TakesNoKnocks'
  }
}

/** This profile is not a member of the conversation. */
export class NotMember extends Error {
  constructor() {
    super('This profile is not in that conversation.')
    this.name = 'NotMember'
  }
}

const how = (reach: Reach) => (reach.fetch ? { fetch: reach.fetch } : {})
const listedWith = (profile: Entry | null | undefined, id: string, right: Right): ListedKey | undefined =>
  keysOf(profile?.fields.body).find((k) => k.id === id && k.end === undefined && k.rights.includes(right))
const takesKnocks = (profile: Entry): boolean => knockOf(profile.fields.body)?.key !== undefined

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

/** Items added at `host`, in one request: the number of the last. Throws NotTaken where any is refused. */
async function add(host: string, items: Item[], reach: Reach): Promise<number> {
  const outcome = await addItems(host, items, how(reach))
  const refused = outcome.status === 200 ? outcome.results.find((r) => !r.ok) : undefined
  if (outcome.status === 200 && !refused && outcome.results.length === items.length) return outcome.results.at(-1)!.number!
  const message = refused?.message ?? outcome.message
  throw new NotTaken({ took: [], refused: [{ host, error: refused?.error ?? outcome.error ?? `status ${outcome.status}`, ...(message !== undefined && { message }) }], outcomes: [outcome] })
}

/**
 * A conversation started with one other profile, with a first message, and both members knocked at
 * every host each folder names. Its host is one the other profile's entry names, so its app does not
 * have to follow it; one both use where there is one, so the other's app finds this profile's entry
 * where it reads the conversation. It costs pieces, all given before anything is sent, or
 * NeedsPieces says how many more each host needs: one at the conversation's host for its balance,
 * which pays the start, the first message and about 34 more short ones; one for each knock.
 */
export async function startConversation(me: Speaker, other: { folder: string; hosts: readonly string[] }, body: Body, pieces: Pieces, reach: Reach = {}): Promise<{ conversation: Conversation; number: number; knocks: Knocked[] }> {
  if (other.folder === me.folder) throw new Error('A conversation is with another profile.')
  const mine = await own(me, 'write-conversations', reach)
  const theirs = await profileOf(other.folder, other.hosts, reach)
  if (!takesKnocks(theirs)) throw new TakesNoKnocks()
  const theirHosts = hostsOf(theirs.fields.body)
  const host = theirHosts.find((h) => mine.hosts.includes(h)) ?? theirHosts[0]!
  const knocking = [mine.profile, theirs].filter(takesKnocks).flatMap((profile) => hostsOf(profile.fields.body).map((at) => ({ profile, at })))
  enough(pieces, [host, ...knocking.map((k) => k.at)])

  const key = newKey()
  const address = await addressOf(key)
  await fillConversation(pieces, host, address, reach)
  const time = nowOf(reach)
  const members = [me.folder, other.folder]
  const number = await add(host, [await startItem(me, key, host, members, time), await messageItem(me, key, body, time)], reach)
  const knocks = await Promise.all(
    knocking.map(async ({ profile, at }) => {
      const k = await knock(key, host, profile)
      return withPiece(pieces, at, async (piece) => {
        const knocked = knockedOf(profile.fields.folder, (await leaveKnocks([at], [k], { ...how(reach), payment: () => knockPayment(piece) }))[0]!)
        // A knock refused, or one the host held already, spends nothing.
        return { took: knocked.ok && knocked.message !== 'already here', value: knocked }
      })
    }),
  )
  const profiles = new Map<string, Entry | null>([
    [me.folder, mine.profile],
    [other.folder, theirs],
  ])
  return { conversation: { host, key, address, knock: await knockIdOf(key, me.folder), members, profiles }, number, knocks }
}

/**
 * A message written into a conversation this profile is in: any body, the main way `{ text }`. Then
 * every member's flag rises at every host its profile entry named when last read, this profile's own
 * too, so each member's devices hear of it. When the conversation's balance cannot pay for it, one of
 * the pieces given at its host goes into that balance and the message is sent once more; with none
 * given, NeedsPieces.
 */
export async function writeMessage(me: Speaker, conversation: Conversation, body: Body, pieces: Pieces = {}, reach: Reach = {}): Promise<{ number: number; flags: Knocked[] }> {
  if (!conversation.members.includes(me.folder)) throw new NotMember()
  if (!listedWith(conversation.profiles.get(me.folder), me.id, 'write-conversations')) throw new NoRight('write-conversations')
  const { host } = conversation
  const item = await messageItem(me, conversation.key, body, nowOf(reach))
  let number: number
  try {
    number = await add(host, [item], reach)
  } catch (err) {
    // host-next refuses an item its conversation's balance cannot pay for, by its own choice.
    if (!(err instanceof NotTaken) || err.sent.refused[0]?.error !== 'refused') throw err
    if (!pieces[host]?.length) throw new NeedsPieces({ [host]: 1 })
    await fillConversation(pieces, host, conversation.address, reach)
    number = await add(host, [item], reach)
  }
  const profiles = [...conversation.profiles.values()].filter((p): p is Entry => p !== null && !isDelete(p))
  const flags = (await flagMembers(conversation.key, profiles, how(reach))).flatMap((m) => m.outcomes.map((o) => knockedOf(m.folder, o)))
  return { number, flags }
}

/** A knock held back: it names a host the profile's folder is not at. */
export type Held = { knock: string; host: string }
/** A knock that does not open, or leads to no conversation that counts with this profile in it, and why. */
export type Unopened = { knock: string; error: string }

/**
 * The profile's conversations: its knocks listed at every host its profile entry names, each opened
 * with the knock secrets the key's note holds, and the conversation it leads to read whole at the
 * host it names, with only the items that count. Each member's profile entry is read at that host
 * and at this profile's hosts, and every host it names. A knock to a host the profile's folder is
 * not at is held back unless `follow` names it. A host that does not list is in `failed`.
 */
export async function readConversations(me: Speaker, options: { follow?: readonly string[] } = {}, reach: Reach = {}): Promise<{ conversations: Opened[]; held: Held[]; unopened: Unopened[]; failed: Failed[] }> {
  const mine = await own(me, 'read-conversations', reach)
  if (!mine.listed.note) throw new NoRight('read-conversations')
  const { knockKeys } = await openNote(me.key, mine.listed.note)
  const now = nowOf(reach)
  const failed: Failed[] = []
  const pages = await Promise.all(
    mine.hosts.map(async (host) => {
      try {
        return (await listKnocks(host, me, now, how(reach))).rows.flatMap((row) => (row.kind === 'knock' ? [row.knock] : []))
      } catch (err) {
        failed.push({ host, error: (err as Error).message })
        return []
      }
    }),
  )
  failed.sort((a, b) => (a.host < b.host ? -1 : 1))
  // A knock id is one conversation: its knock at the first of the profile's hosts that holds one.
  const knocks = new Map<string, Knock>()
  for (const k of pages.flat()) if (!knocks.has(k.fields.knock)) knocks.set(k.fields.knock, k)

  const read = new Map<string, Promise<Entry | null | undefined>>()
  const profileIn = (host: string): ProfileOf => (folder) => {
    if (folder === me.folder) return Promise.resolve(mine.profile)
    const at = `${host} ${folder}`
    if (!read.has(at)) read.set(at, profileAt([...new Set([host, ...mine.hosts])], now, how(reach))(folder))
    return read.get(at)!
  }

  type Outcome = { conversation: Opened } | { held: Held } | { unopened: Unopened }
  const outcomes = await Promise.all(
    [...knocks].map(async ([id, k]): Promise<Outcome> => {
      try {
        const { fields } = await unlockKnock(k, knockKeys)
        if (!mine.hosts.includes(fields.host) && !options.follow?.includes(id)) return { held: { knock: id, host: fields.host } }
        const profileOf = profileIn(fields.host)
        const { view, conversationKey, address } = await openKnock({ knock: k }, knockKeys, { ...how(reach), profileOf })
        const messages = view.items.flatMap((row): Message[] => {
          if (row.opened.kind !== 'message') return []
          const f = row.opened.fields as MessageFields
          return [{ number: row.number, time: row.time, folder: f.folder, key: f.key, body: f.body, profile: view.profiles.get(f.folder)! }]
        })
        const profiles = new Map(await Promise.all(view.members.map(async (m): Promise<[string, Entry | null]> => [m, view.profiles.get(m) ?? (await profileOf(m)) ?? null])))
        return { conversation: { host: fields.host, key: conversationKey, address, knock: id, members: view.members, profiles, starter: view.start!.opened.fields.folder, messages } }
      } catch (err) {
        return { unopened: { knock: id, error: (err as Error).message } }
      }
    }),
  )
  // In the order the hosts list them: the knock flagged last comes last.
  const conversations = outcomes.flatMap((o) => ('conversation' in o ? [o.conversation] : []))
  const held = outcomes.flatMap((o) => ('held' in o ? [o.held] : []))
  const unopened = outcomes.flatMap((o) => ('unopened' in o ? [o.unopened] : []))
  return { conversations, held, unopened, failed }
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
  return { knocks: [...new Set(pages.flat())], cursor: next, failed }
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
