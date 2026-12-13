// What the three message tools do, for the profiles a row shares (README.md, Connecting an AI app):
// check_messages, read_conversation and send_message. Each acts with the access key the person
// handed this connection for that profile, as the app acts with its own (inside/conversations.ts).
//
// The AI never sees a folder id, a host or a key: it names a profile by its label, and a conversation
// by a short name, the first characters of the profile's knock id for it. Of the other member it
// sees their label and which checks they hold. Only conversations of two count, and a message from a
// member with no check, under the verifier this connector trusts, is never shown (inside/members.ts).
//
// Reading goes only to the profile's own hosts, as the app reads: a conversation whose knock leads to
// another host is passed over. There is one host today, ours.
//
// What the AI has seen is kept in the row (kept.ts): check_messages moves each profile's place in its
// knocks, so a conversation shows once, until something new comes in it; read_conversation moves the
// conversation's mark, so a message read once is no longer counted. A message the profile wrote, from
// the AI or the app, counts as having read what came before it.

import { accessKeyFrom } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import type { PlaceValue } from '../format/shapes.ts'
import { BodyRefused } from '../inside/bodies.ts'
import type { Offer } from '../inside/checks.ts'
import { CountsForNothing, type Lead, type Message, NoRight, NotMember, type Opened, type Speaker, knocksAfter, readConversation } from '../inside/conversations.ts'
import { Closed, NotStarted } from '../inside/folders.ts'
import { type Shared, TooLarge } from '../inside/handoff.ts'
import { type CheckKind, memberChecks } from '../inside/members.ts'
import { NeedsPieces } from '../inside/pieces.ts'
import type { Reach } from '../inside/send.ts'
import { RowGone, type RowKept, mark, markOf } from './kept.ts'
import { OutOfCredits, writePaying } from './paying.ts'

/** Characters of the profile's knock id in a conversation's short name. */
const NAME_LENGTH = 8
/** The most messages read_conversation gives: the latest. */
export const MOST_MESSAGES = 50

/** What one call's message tools act with: the row's profiles and what it keeps, the reach for their hosts, and the verifiers trusted, read once a call. */
export type Asks = { shared: readonly Shared[]; row: RowKept; reach: Reach; offers: () => Promise<Offer[]> }

/** What the AI is told, in plain words that hold no folder id, host or key. */
export class Plain extends Error {
  constructor(words: string) {
    super(words)
    this.name = 'Plain'
  }
}

/** The other member as the AI sees them: the label their folder states, null where it states none, and the kinds of check they hold. */
export type Other = { label: string | null; checks: CheckKind[] }

/** A conversation with something not yet read, as check_messages gives it. */
export type News = { profile: string; conversation: string; with: Other; new: boolean; unread: number }

/** A message as the AI sees it. */
export type Said = { from: 'this profile' | 'the other'; time: string; text?: string; place?: PlaceValue; also?: string; new?: true }

/** A conversation's short name, from the profile's knock id for it. */
export const nameOf = (knock: string): string => knock.slice(0, NAME_LENGTH)

/** The shared profile labelled `label`. */
function sharedOf(shared: readonly Shared[], label: string): Shared {
  const found = shared.filter((s) => s.label === label)
  if (found.length === 1) return found[0]!
  if (found.length) throw new Plain(`Two profiles shared with this connection are labelled ${JSON.stringify(label)}: the person renames one in the Forest app.`)
  throw new Plain(`No profile shared with this connection is labelled ${JSON.stringify(label)}: list_my_profiles names them.`)
}

/** The profile as the key the person handed this connection acts in it. */
const speakerOf = async (s: Shared): Promise<Speaker> => ({ folder: s.folder, id: s.id, key: await accessKeyFrom(b64u.decode(s.key)), hosts: s.hosts })

/** Only the leads at the profile's own hosts. */
const ownLeads = (me: Speaker, leads: readonly Lead[]) => leads.filter((l) => me.hosts.includes(l.host))

/** The conversation the profile knows by `name`: its knocks listed whole, as a short name is all the AI holds. */
async function leadOf(me: Speaker, name: string, reach: Reach): Promise<Lead> {
  const lead = name.length === NAME_LENGTH ? ownLeads(me, (await knocksAfter(me, {}, reach)).leads).find((l) => nameOf(l.knock) === name) : undefined
  if (!lead) throw new Plain(`This profile has no conversation named ${JSON.stringify(name)}: check_messages names them.`)
  return lead
}

/** A conversation read, its other member, and what of that member shows. */
type Seen = { opened: Opened; other: string; with: Other }

/** One conversation read whole, and its other member checked, at the conversation's host and the profile's own. */
async function seenOf(a: Asks, me: Speaker, lead: Lead): Promise<Seen> {
  const opened = await readConversation(me, lead, {}, a.reach)
  const other = opened.members.find((m) => m !== me.folder)!
  const { label, checks } = await memberChecks(other, [...new Set([lead.host, ...me.hosts])], await a.offers(), a.reach)
  return { opened, other, with: { label, checks: [...new Set(checks.map((c) => c.kind))] } }
}

/** The messages of `seen` the AI is given: this profile's, and the other's where they hold a check. */
const shownIn = (seen: Seen): Message[] => seen.opened.messages.filter((m) => m.folder !== seen.other || seen.with.checks.length > 0)

/**
 * Where the profile has read a conversation up to: the mark this connection keeps, or the profile's
 * own last message in it, whichever is later, as writing in a conversation, from the AI or the app,
 * answers what came before.
 */
const readUpTo = (seen: Seen, me: Speaker, at: number | null): number => Math.max(at ?? 0, ...seen.opened.messages.filter((m) => m.folder === me.folder).map((m) => m.number))

/** What a message's other fields are, by name only: what the AI cannot see here. */
function alsoIn(m: Message): string | undefined {
  const named = [m.shown.listing && 'a listing', m.unchecked.handshake && 'a handshake', m.unchecked.connect && 'a connect', (m.unchecked.verificationProof || m.unchecked.factsProof) && 'a proof'].filter((n): n is string => !!n)
  if (!named.length) return undefined
  const list = named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`
  return `${list}: open the Forest app to see ${named.length === 1 ? 'it' : 'them'}`
}

/** A message as the AI sees it; `after`, where the profile had read up to before this read, makes the ones past it new. */
function saidOf(m: Message, me: Speaker, after: number): Said {
  const also = alsoIn(m)
  return {
    from: m.folder === me.folder ? 'this profile' : 'the other',
    time: new Date(m.time).toISOString(),
    ...(m.shown.text !== undefined && { text: m.shown.text }),
    ...(m.shown.place !== undefined && { place: m.shown.place }),
    ...(also !== undefined && { also }),
    ...(m.number > after && { new: true as const }),
  }
}

/** Whether reading again may go: an error that is not one about the conversation itself. */
const lasting = (err: unknown) => err instanceof CountsForNothing || err instanceof NotMember

/**
 * What came in for one profile since this connection last looked: its knocks listed after its place,
 * and each conversation they lead to at its own hosts read, with what is not yet read in it from the
 * other member. A knock that only flags one listed before is listed whole again from the start, as
 * the row keeps no conversation's key. The place moves once every host listed; a conversation that
 * could not be read now is named, so nothing is missed.
 */
async function checkOne(a: Asks, s: Shared): Promise<{ news: News[]; later: string[]; late: boolean }> {
  const me = await speakerOf(s)
  const kept = await a.row.read()
  const listed = await knocksAfter(me, kept.cursors[s.folder] ?? {}, a.reach)
  let leads = ownLeads(me, listed.leads)
  if (listed.flagged.length) leads = [...leads, ...ownLeads(me, (await knocksAfter(me, {}, a.reach)).leads).filter((l) => listed.flagged.includes(l.knock))]
  if (leads.length) await a.offers()
  const news: News[] = []
  const later: string[] = []
  await Promise.all(
    leads.map(async (lead) => {
      try {
        const seen = await seenOf(a, me, lead)
        const at = markOf(kept, lead.knock)
        const since = readUpTo(seen, me, at)
        const unread = shownIn(seen).filter((m) => m.folder === seen.other && m.number > since).length
        if (unread) news.push({ profile: s.label, conversation: nameOf(lead.knock), with: seen.with, new: at === null, unread })
      } catch (err) {
        if (!lasting(err)) later.push(nameOf(lead.knock))
      }
    }),
  )
  await a.row.change((k) => {
    k.cursors[s.folder] = listed.cursor
  })
  return { news, later, late: listed.failed.length > 0 }
}

/** check_messages: what came in for each shared profile, or the one labelled `label`. */
export async function checkMessages(a: Asks, label?: string): Promise<{ news: News[]; unreadable: Array<{ profile: string; conversation: string }>; notChecked: Array<{ profile: string; why: string }> }> {
  const profiles = label === undefined ? a.shared : [sharedOf(a.shared, label)]
  const each = await Promise.all(profiles.map((s) => checkOne(a, s).then((got) => ({ s, got }), (err: unknown) => ({ s, err }))))
  const out: Awaited<ReturnType<typeof checkMessages>> = { news: [], unreadable: [], notChecked: [] }
  for (const one of each) {
    const { s } = one
    if ('err' in one) {
      if (one.err instanceof RowGone) throw one.err
      out.notChecked.push({ profile: s.label, why: plain(one.err) })
      continue
    }
    const { got } = one
    out.news.push(...got.news)
    out.unreadable.push(...got.later.map((conversation) => ({ profile: s.label, conversation })))
    if (got.late) out.notChecked.push({ profile: s.label, why: 'Not every host of this profile answered: what came in there shows at a later check.' })
  }
  return out
}

/** read_conversation: the latest messages of the conversation `name` of the profile labelled `label`, its mark moved past them. */
export async function readMessages(a: Asks, label: string, name: string): Promise<{ profile: string; conversation: string; with: Other; messages: Said[]; earlier: number; hidden: number }> {
  const s = sharedOf(a.shared, label)
  const me = await speakerOf(s)
  const lead = await leadOf(me, name, a.reach)
  const seen = await seenOf(a, me, lead)
  const shown = shownIn(seen)
  let at = markOf(await a.row.read(), lead.knock)
  const last = shown.at(-1)?.number
  if (last !== undefined) {
    await a.row.change((k) => {
      at = markOf(k, lead.knock)
      mark(k, lead.knock, last)
    })
  }
  const after = readUpTo(seen, me, at)
  const given = shown.slice(-MOST_MESSAGES)
  return { profile: s.label, conversation: name, with: seen.with, messages: given.map((m) => saidOf(m, me, after)), earlier: shown.length - given.length, hidden: seen.opened.messages.length - shown.length }
}

/** send_message: `text` written in the conversation `name` of the profile labelled `label`, paid from that profile's own credits. */
export async function sendMessage(a: Asks, label: string, name: string, text: string): Promise<{ sent: true; profile: string; conversation: string }> {
  const s = sharedOf(a.shared, label)
  const me = await speakerOf(s)
  const lead = await leadOf(me, name, a.reach)
  const conversation = await readConversation(me, lead, {}, a.reach)
  await writePaying(a.row, me, conversation, text, a.reach)
  return { sent: true, profile: s.label, conversation: name }
}

/** An error in plain words for the AI: never a folder id, a host or a key, so never an error's own message but ours. */
export function plain(err: unknown): string {
  if (err instanceof Plain || err instanceof RowGone || err instanceof OutOfCredits) return err.message
  if (err instanceof BodyRefused) return `This message cannot be sent: ${err.why}.`
  if (err instanceof NoRight) return 'This connection’s key no longer counts in this profile: the person connects it again in the Forest app.'
  if (err instanceof NotStarted || err instanceof Closed) return 'This profile’s folder is not started.'
  if (err instanceof NotMember || err instanceof CountsForNothing) return 'This conversation cannot be read here: open the Forest app to see it.'
  if (err instanceof NeedsPieces) return 'This message needs more credits than one call buys for it: send it again to buy more.'
  if (err instanceof TooLarge) return 'This connection keeps too much to buy more pieces now: the person connects again in the Forest app.'
  return 'A host did not answer as it should, and nothing was lost: try again later.'
}
