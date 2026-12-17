// What the three message tools do, for the profiles a row shares (inside/README.md, Connecting an AI app):
// check_messages, read_conversation and send_message. Each acts with the access key the person
// handed this connection for that profile, as the app acts with its own (inside/conversations.ts).
//
// The connector never gives out the folder ids, hosts or keys it holds: the AI names a profile by its
// label, and a conversation by a short name, the start of the profile's knock id for it. Of the other
// member it sees their label and which checks they hold. Only conversations of two count, and a
// message from a member with no check, under the verifier this connector trusts, is never shown
// (inside/members.ts); the profile's own always are.
//
// Reading goes only to the profile's own hosts, as the app reads: a conversation whose knock leads to
// another host is passed over. There is one host today, ours.
//
// News is kept until it is read (kept.ts): check_messages pulls each profile's knocks since its place
// onto the row's list of conversations with news, moving the place in the same write, and only where
// every listing that finds them answered; then it answers the whole list. A conversation stays on it
// until read_conversation gives what is unread in it, or, opened whole, nothing in it is unread, or
// read_conversation can no longer find it. One that could not be read now stays, marked so, and goes
// to the back of the line. Where the row has no room, the oldest go. read_conversation moves the
// conversation's mark past only the messages it gave. A message the profile wrote, from the AI or the
// app, counts as having read what came before it.
//
// Each conversation says whether the profile holds a handshake from the other member that holds, as a
// review or a report about them needs (inside/handshakes.ts), but on the test network, which leaves
// handshakes out, as it leaves out a handshake, a connect or a proof named in a message
// (test-network.ts). No tool gives one, or writes a review or a report: what a person says about
// another, they say themselves in the Forest app.
//
// Morning emails: where the row carries a profile's push address, its news is cleared at the notify
// service once a check, its knocks listed whole and each conversation on its list opened, leaves
// nothing unread on its list (clearRead): the AI has read all that came in, so no morning email says
// there is news. read_conversation that empties the list checks so once more.

import { accessKeyFrom } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import type { PlaceValue } from '../format/shapes.ts'
import { BodyRefused } from '../inside/bodies.ts'
import type { Offer } from '../inside/checks.ts'
import { type Opened as ConversationRead, CountsForNothing, type Lead, type Message, NotMember, type Speaker, knocksAfter, readConversation } from '../inside/conversations.ts'
import { Closed, NoRight, NotStarted } from '../inside/folders.ts'
import { type Shared, TooLarge } from '../inside/handoff.ts'
import { newestHandshake } from '../inside/handshakes.ts'
import { memberChecks } from '../inside/members.ts'
import { seenAt } from '../inside/notify.ts'
import { NeedsPieces } from '../inside/pieces.ts'
import type { Reach } from '../inside/send.ts'
import { type Opened, type Other, RowGone, type RowKept, type Waiting, addNews, dropNews, mark, markOf } from './kept.ts'
import { MaybeSent, NotSent, OutOfCredits, writePaying } from './paying.ts'
import { shortOfCredits } from './short.ts'
import type { Left } from './test-network.ts'

export type { Other }

/** Characters of the profile's knock id in a conversation's short name, at the least. */
const NAME_LENGTH = 8
/** The most messages read_conversation gives in one call. */
export const MOST_MESSAGES = 50
/** The most conversations check_messages opens in one call: the rest wait on the list for the next. */
export const MOST_OPENS = 20

/** What one call's tools act with: the row's profiles and what it keeps, the reach for their hosts and the index, the verifiers trusted, read once a call, the index's origin, and whether the tools give what the test network leaves out (test-network.ts). */
export type Asks = { shared: readonly Shared[]; row: RowKept; reach: Reach; offers: () => Promise<Offer[]>; index: string; gives: (what: Left) => boolean }

/** What the AI is told, in plain words that hold no folder id, host or key. */
export class Plain extends Error {
  constructor(words: string) {
    super(words)
    this.name = 'Plain'
  }
}

/** A conversation on the list of news, as check_messages gives it: what it held when last opened; or that it could not be read now; or that no call has opened it yet. */
export type News = { profile: string; conversation: string } & (Given | { notReadableNow: true } | { notOpenedYet: true })

/** A conversation as it was when last opened, as the AI is given it: with no theirHandshake where the tools give no handshake (test-network.ts). */
export type Given = Omit<Opened, 'theirHandshake'> & { theirHandshake?: boolean }

/** `seen`, as the AI is given it. */
function givenOf(a: Asks, seen: Opened): Given {
  if (a.gives('handshakes')) return seen
  const { theirHandshake: _, ...given } = seen
  return given
}

/** A message as the AI sees it. */
export type Said = { number: number; from: 'this profile' | 'the other'; time: string; text?: string; place?: PlaceValue; also?: string; new?: true }

/** For each of `knocks`, its short name: the shortest start of it, NAME_LENGTH characters at the least, that no other of them starts with. */
export function namesOf(knocks: readonly string[]): Map<string, string> {
  const names = new Map<string, string>()
  for (const k of knocks) {
    let length = NAME_LENGTH
    while (length < k.length && knocks.some((o) => o !== k && o.startsWith(k.slice(0, length)))) length++
    names.set(k, k.slice(0, length))
  }
  return names
}

/** No conversation of the profile has the name given. */
class NotFound extends Plain {}

/** The one of `knocks` that `name` names, by its start. Refused where none does, NotFound, and where several do, with a longer name for each of those. */
export function knockNamed(knocks: readonly string[], name: string): string {
  const found = name.length >= NAME_LENGTH ? [...new Set(knocks)].filter((k) => k.startsWith(name)) : []
  if (found.length === 1) return found[0]!
  if (!found.length) throw new NotFound(`This profile has no conversation named ${JSON.stringify(name)}: check_messages names them.`)
  // The found share all of `name`, so each longer name is longer than it: no other knock starts with one.
  const longer = [...namesOf(found).values()].map((n) => JSON.stringify(n)).join(', ')
  throw new Plain(`More than one conversation of this profile is named ${JSON.stringify(name)}: name one by its longer name, ${longer}.`)
}

/** The shared profile labelled `label`. */
export function sharedOf(shared: readonly Shared[], label: string): Shared {
  const found = shared.filter((s) => s.label === label)
  if (found.length === 1) return found[0]!
  if (found.length) throw new Plain(`Two profiles shared with this connection are labelled ${JSON.stringify(label)}: the person renames one in the Forest app.`)
  throw new Plain(`No profile shared with this connection is labelled ${JSON.stringify(label)}: list_my_profiles names them.`)
}

/** The profile as the key the person handed this connection acts in it. */
export const speakerOf = async (s: Shared): Promise<Speaker> => ({ folder: s.folder, id: s.id, key: await accessKeyFrom(b64u.decode(s.key)), hosts: s.hosts })

/** Only the leads at the profile's own hosts. */
const ownLeads = (me: Speaker, leads: readonly Lead[]) => leads.filter((l) => me.hosts.includes(l.host))

/** A lead as the row keeps it on the list of news, not opened yet. */
const waitingOf = (lead: Lead): Waiting => ({ knock: lead.knock, host: lead.host, key: b64u.encode(lead.key) })

/** The conversation the profile knows by `name`: its knocks listed whole, as any of its conversations may be named. Where a host did not list and none is found, that is said, not that there is none. */
async function leadOf(me: Speaker, name: string, reach: Reach): Promise<Lead> {
  const listed = await knocksAfter(me, {}, reach)
  const leads = ownLeads(me, listed.leads)
  if (listed.failed.length && !leads.some((l) => l.knock.startsWith(name))) throw new Plain('Not every host of this profile answered, so this conversation cannot be found now: try again later.')
  const knock = knockNamed(
    leads.map((l) => l.knock),
    name,
  )
  return leads.find((l) => l.knock === knock)!
}

/** A conversation read, its other member, and what of that member shows. */
type Seen = { read: ConversationRead; other: string; with: Other }

/** One conversation read whole, and its other member checked, at the conversation's host and the profile's own. Plain where a member's entry could not be read now: what it would show is not known, so it is never taken for nothing there. */
async function seenOf(a: Asks, me: Speaker, lead: { host: string; key: Uint8Array }): Promise<Seen> {
  const read = await readConversation(me, lead, {}, a.reach)
  if (read.failed.length) throw new Plain('This conversation could not be read whole now: a host did not answer. Try again later.')
  const other = read.members.find((m) => m !== me.folder)!
  const { label, checks } = await memberChecks(other, [...new Set([lead.host, ...me.hosts])], await a.offers(), a.reach)
  return { read, other, with: { label, checks: [...new Set(checks.map((c) => c.kind))] } }
}

/** Whether the profile holds a handshake that holds from the other member of `seen`, in a message shown or not: only theirs can hold for it (inside/handshakes.ts). */
const theirsHeld = (seen: Seen): boolean => newestHandshake(seen.read) !== null

/** The messages of `seen` the AI is given: this profile's, and the other's where they hold a check. */
const shownIn = (seen: Seen): Message[] => seen.read.messages.filter((m) => m.folder !== seen.other || seen.with.checks.length > 0)

/**
 * Where the profile has read a conversation up to: the mark this connection keeps, or the profile's
 * own last message in it, whichever is later, as writing in a conversation, from the AI or the app,
 * answers what came before.
 */
function readUpTo(seen: Seen, me: Speaker, at: number | null): number {
  let upTo = at ?? 0
  for (const m of seen.read.messages) if (m.folder === me.folder && m.number > upTo) upTo = m.number
  return upTo
}

/** What a message's other fields are, by name only: what the AI cannot see here. On the test network, only those the screens show (test-network.ts). */
export function alsoIn(m: Pick<Message, 'shown' | 'handshake' | 'unchecked'>, gives: Asks['gives']): string | undefined {
  const named = [
    m.shown.listing && 'a listing',
    m.handshake && gives('handshakes') && 'a handshake',
    m.unchecked.connect && gives('connections') && 'a connect',
    (m.unchecked.verificationProof || m.unchecked.factsProof) && gives('proofs') && 'a proof',
  ].filter((n): n is string => !!n)
  if (!named.length) return undefined
  const list = named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`
  return `${list}: open the Forest app to see ${named.length === 1 ? 'it' : 'them'}`
}

/** A message as the AI sees it; `upTo`, where the profile had read up to before this read, makes the ones past it new. */
function saidOf(a: Asks, m: Message, me: Speaker, upTo: number): Said {
  const also = alsoIn(m, a.gives)
  return {
    number: m.number,
    from: m.folder === me.folder ? 'this profile' : 'the other',
    time: new Date(m.time).toISOString(),
    ...(m.shown.text !== undefined && { text: m.shown.text }),
    ...(m.shown.place !== undefined && { place: m.shown.place }),
    ...(also !== undefined && { also }),
    ...(m.number > upTo && { new: true as const }),
  }
}

/** Whether a conversation was read whole and counts for nothing, or this profile is not in it: off the list for good. Anything else may read another time. */
const forNothing = (err: unknown) => err instanceof CountsForNothing || err instanceof NotMember

/**
 * One profile's knocks since its place pulled onto its list of news, the place moved in the same
 * write, so nothing pulled is lost with an answer. A conversation on the list already is moved to its
 * end, to be opened again. A knock that only flags one listed before, and not on the list, is found by
 * listing from the start; where that listing does not answer whole, the place stays, and the flag
 * comes again at a later check. Why not all came in, where they did not.
 */
async function pull(a: Asks, s: Shared): Promise<string | null> {
  const me = await speakerOf(s)
  const kept = await a.row.read()
  const listed = await knocksAfter(me, kept.cursors[s.folder] ?? {}, a.reach)
  const onList = (kept.news[s.folder] ?? []).filter((w) => listed.flagged.includes(w.knock)).map((w): Waiting => ({ knock: w.knock, host: w.host, key: w.key }))
  const missing = listed.flagged.filter((id) => !onList.some((w) => w.knock === id))
  const again = missing.length ? await knocksAfter(me, {}, a.reach) : null
  const found = again ? ownLeads(me, again.leads).filter((l) => missing.includes(l.knock)) : []
  const waiting = [...ownLeads(me, listed.leads), ...found].map(waitingOf)
  const whole = !again?.failed.length
  await a.row.change((k) => {
    addNews(k, s.folder, [...onList, ...waiting])
    if (whole) k.cursors[s.folder] = listed.cursor
  })
  return listed.failed.length || !whole ? 'Not every host of this profile answered: what came in there shows at a later check.' : null
}

/** What opening one conversation on the list came to: what it holds now, null where nothing in it is unread, or that it could not be read now. */
type Outcome = { folder: string; knock: string } & ({ seen: Opened | null } | { failed: true })

/** One conversation on the list opened: how many of the other member's messages are past where the profile has read up to. */
async function open(a: Asks, me: Speaker, w: Waiting, at: number | null): Promise<Outcome> {
  try {
    const seen = await seenOf(a, me, { host: w.host, key: b64u.decode(w.key) })
    const upTo = readUpTo(seen, me, at)
    const unread = shownIn(seen).filter((m) => m.folder === seen.other && m.number > upTo).length
    return { folder: me.folder, knock: w.knock, seen: unread ? { with: seen.with, new: at === null, unread, theirHandshake: theirsHeld(seen) } : null }
  } catch (err) {
    if (err instanceof RowGone) throw err
    return forNothing(err) ? { folder: me.folder, knock: w.knock, seen: null } : { folder: me.folder, knock: w.knock, failed: true }
  }
}

/**
 * check_messages: for each shared profile, or the one labelled `label`, its knocks since its place
 * pulled onto its list of news; then up to MOST_OPENS conversations on the list that no call opened
 * yet opened, in the list's order, one that could not be read now going to its back, so those that
 * keep failing never hold up the rest; and the whole list given. Called again, it gives the same,
 * until a conversation is read or more comes in.
 */
export async function checkMessages(a: Asks, label?: string): Promise<{ news: News[]; notChecked: Array<{ profile: string; why: string }> }> {
  const profiles = label === undefined ? a.shared : [sharedOf(a.shared, label)]
  const notChecked: Array<{ profile: string; why: string }> = []
  const pulled = await Promise.all(profiles.map((s) => pull(a, s).then((why) => ({ s, why }), (err: unknown) => ({ s, err }))))
  for (const p of pulled) {
    if ('err' in p && p.err instanceof RowGone) throw p.err
    const why = 'err' in p ? plain(p.err) : p.why
    if (why !== null) notChecked.push({ profile: p.s.label, why })
  }

  const kept = await a.row.read()
  const speakers = new Map(await Promise.all(profiles.map(async (s): Promise<[string, Speaker]> => [s.folder, await speakerOf(s)])))
  const toOpen = profiles.flatMap((s) => (kept.news[s.folder] ?? []).filter((w) => !w.seen).map((w) => ({ s, w }))).slice(0, MOST_OPENS)
  const outcomes = await Promise.all(toOpen.map(({ s, w }) => open(a, speakers.get(s.folder)!, w, markOf(kept, w.knock))))
  const now = await a.row.change((k) => {
    for (const o of outcomes) {
      const list = k.news[o.folder] ?? []
      const at = list.findIndex((x) => x.knock === o.knock)
      if (at < 0) continue
      if ('failed' in o) list.push(...list.splice(at, 1))
      else if (o.seen) list[at]!.seen = o.seen
      else list.splice(at, 1)
    }
  })

  await clearRead(a, profiles.filter((s) => !notChecked.some((n) => n.profile === s.label)), now)
  const failed = new Set(outcomes.filter((o) => 'failed' in o).map((o) => o.knock))
  const news = profiles.flatMap((s) => {
    const listing = now.news[s.folder] ?? []
    const names = namesOf(listing.map((w) => w.knock))
    return listing.map((w): News => ({ profile: s.label, conversation: names.get(w.knock)!, ...(w.seen ? givenOf(a, w.seen) : failed.has(w.knock) ? { notReadableNow: true as const } : { notOpenedYet: true as const }) }))
  })
  return { news, notChecked }
}

/** The conversation `pick` finds on the profile's list of news taken off it, as read_conversation can no longer find or read it, nor would a later call; then `err` thrown on. */
async function offList(a: Asks, s: Shared, pick: (knocks: string[]) => string, err: unknown): Promise<never> {
  await a.row.change((k) => {
    try {
      dropNews(k, s.folder, pick((k.news[s.folder] ?? []).map((w) => w.knock)))
    } catch {
      // None on the list, or more than one, has that name: nothing to take off.
    }
  })
  throw err
}

/**
 * read_conversation: the conversation `name` of the profile labelled `label`. Its unread messages,
 * oldest first, at most MOST_MESSAGES, its mark moved past only those; with none unread, its latest.
 * With `before`, a message number, the latest before it instead, and no mark moved, so every message
 * can be reached. `earlier` and `later` count the messages shown before and after these. One it can
 * no longer find, as one removed in the app, or that counts for nothing, leaves the list of news.
 */
export async function readMessages(
  a: Asks,
  label: string,
  name: string,
  before?: number,
): Promise<{ profile: string; conversation: string; with: Other; theirHandshake?: boolean; messages: Said[]; earlier: number; later: number; hidden: number }> {
  const s = sharedOf(a.shared, label)
  const me = await speakerOf(s)
  const lead = await leadOf(me, name, a.reach).catch((err: unknown) => (err instanceof NotFound ? offList(a, s, (knocks) => knockNamed(knocks, name), err) : Promise.reject(err)))
  const seen = await seenOf(a, me, lead).catch((err: unknown) => (forNothing(err) ? offList(a, s, () => lead.knock, err) : Promise.reject(err)))
  const shown = shownIn(seen)
  const upTo = readUpTo(seen, me, markOf(await a.row.read(), lead.knock))
  let given: Message[]
  if (before !== undefined) given = shown.filter((m) => m.number < before).slice(-MOST_MESSAGES)
  else {
    const unread = shown.filter((m) => m.number > upTo)
    given = unread.length ? unread.slice(0, MOST_MESSAGES) : shown.slice(-MOST_MESSAGES)
    const last = given.at(-1)
    await a.row.change((k) => {
      if (!last) return
      mark(k, lead.knock, last.number)
      const unreadLeft = shown.filter((m) => m.folder === seen.other && m.number > last.number).length
      const w = k.news[s.folder]?.find((x) => x.knock === lead.knock)
      if (w && unreadLeft && w.seen) w.seen = { ...w.seen, new: false, unread: unreadLeft, theirHandshake: theirsHeld(seen) }
      else if (w && !unreadLeft) dropNews(k, s.folder, lead.knock)
    })
    await clearedIfDone(a, s)
  }
  const after = given.at(-1)?.number ?? (before === undefined ? Number.POSITIVE_INFINITY : before - 1)
  const first = given[0]?.number ?? after + 1
  return {
    profile: s.label,
    conversation: name,
    with: seen.with,
    ...(a.gives('handshakes') && { theirHandshake: theirsHeld(seen) }),
    messages: given.map((m) => saidOf(a, m, me, upTo)),
    earlier: shown.filter((m) => m.number < first).length,
    later: shown.filter((m) => m.number > after).length,
    hidden: seen.read.messages.length - shown.length,
  }
}

/** send_message: `text` written in the conversation `name` of the profile labelled `label`, paid from that profile's own credits. */
export async function sendMessage(a: Asks, label: string, name: string, text: string): Promise<{ sent: true; profile: string; conversation: string }> {
  const s = sharedOf(a.shared, label)
  const me = await speakerOf(s)
  let conversation: ConversationRead
  try {
    conversation = await readConversation(me, await leadOf(me, name, a.reach), {}, a.reach)
  } catch (err) {
    // Nothing is sent before the conversation is read: what went wrong is said, or that nothing was sent.
    throw err instanceof Plain || err instanceof NoRight || err instanceof NotMember || err instanceof CountsForNothing || err instanceof NotStarted || err instanceof Closed ? err : new NotSent()
  }
  try {
    await writePaying(a.row, me, conversation, text, a.reach)
  } catch (err) {
    throw err instanceof OutOfCredits ? new Plain(shortOfCredits(s.label, null, 'Nothing was sent.')) : err
  }
  // Its own message reads what came before it (readUpTo), and raises no flag of its own to bring the
  // conversation back for a check to drop: off the list here. It was sent, whatever the row says.
  await a.row
    .change((k) => dropNews(k, s.folder, conversation.knock))
    .then(() => clearedIfDone(a, s))
    .catch(() => undefined)
  return { sent: true, profile: s.label, conversation: name }
}

/**
 * Where the row carries the profile's push address and nothing is left on its list of news: checked
 * again, as check_messages checks, so what came in since stays news; a conversation listed again only
 * for what was just read opens with nothing unread and goes, and with nothing left the news is
 * cleared at the service. Its answer is not the AI's.
 */
export async function clearedIfDone(a: Asks, s: Shared): Promise<void> {
  if (s.address && !(await a.row.read()).news[s.folder]?.length) await checkMessages(a, s.label).catch(() => undefined)
}

/**
 * The news of each of `profiles` cleared at its notify service, where the row carries its push address
 * and nothing is on its list of news in `kept`, as a listing of its knocks, whole, left it. Never said
 * to the AI: a service that does not answer only leaves a morning email to come.
 */
async function clearRead(a: Asks, profiles: readonly Shared[], kept: { news: { [folder: string]: Waiting[] } }): Promise<void> {
  const by = new Map<string, string[]>()
  for (const s of profiles) if (s.notify && s.address && !kept.news[s.folder]?.length) by.set(s.notify, [...(by.get(s.notify) ?? []), s.address])
  await Promise.all([...by].map(([service, addresses]) => seenAt(service, addresses, a.reach).catch(() => undefined)))
}

/** An error in plain words for the AI: never a folder id, a host or a key, so never an error's own message but ours. */
export function plain(err: unknown): string {
  if (err instanceof Plain || err instanceof RowGone || err instanceof OutOfCredits || err instanceof NotSent || err instanceof MaybeSent) return err.message
  if (err instanceof BodyRefused) return `This message cannot be sent: ${err.why}.`
  if (err instanceof NoRight) return 'This connection’s key no longer counts in this profile: the person connects it again in the Forest app.'
  if (err instanceof NotStarted || err instanceof Closed) return 'This profile’s folder is not started.'
  if (err instanceof NotMember || err instanceof CountsForNothing) return 'This conversation cannot be read here: open the Forest app to see it.'
  if (err instanceof NeedsPieces) return 'This message needs more credits than one call buys for it: send it again to buy more.'
  if (err instanceof TooLarge) return 'This connection keeps too much to buy more pieces now: the person connects again in the Forest app.'
  return 'A host did not answer as it should, and nothing was lost: try again later.'
}
