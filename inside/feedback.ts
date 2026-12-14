// A profile's own reviews and reports (format/README.md, What entries hold), each about the other
// member of one of its conversations of two, in this profile's own folder, so the profile it is about
// cannot erase it: a review at review/<id> in a market profile, a report at report/<id> in any. <id> is
// made from that member's folder id, so there is one of each for each other folder: writing again
// replaces it, and removing deletes the same path. Each carries the last handshake that holds from
// that member, in the conversation read now, whether its start still counts or not: our index will
// count neither without one, so none is written without one. Checked with the format's own checkEntry before anything is sent, and paid as
// a listing is (funding.ts). Read back from the folder, each checked again. Reviews and reports about
// this profile are in other people's folders: they come with the index. See README.md, Reviews and
// reports.

import { type Entry, checkProfileSignature, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'
import { base58, hex } from '@scure/base'

import type { ListingAt, Subject } from '../format/shapes.ts'
import { type Conversation, type Speaker, readHandshakes } from './conversations.ts'
import type { Keeper } from './credits.ts'
import { NotStarted } from './folders.ts'
import { type PaidWrite, writePaid } from './funding.ts'
import { type Holding, newestHandshake } from './handshakes.ts'
import { shapes } from './markets.ts'
import type { Trusted } from './proofs.ts'
import { type Failed, NotAnswered, readFolderAt } from './read.ts'
import type { Reach } from './send.ts'
import { isMyFolder, isMyProfileId, subjectOf } from './subject.ts'

/** The kinds this module writes: each at `<kind>/<id>` in the writer's folder. */
export type FeedbackKind = 'review' | 'report'
const KINDS: readonly FeedbackKind[] = ['review', 'report']

/** The most characters a review's or a report's text holds, counted as characters, as the format counts a title's. The format sets no limit of its own. */
export const MAX_TEXT = 500

/** A review as the person writes it: a score from "1" to "10", at most one decimal; words, if any; and the deal's listing, if any, in the writer's folder or the subject's. */
export type Review = { score: string; text?: string; listing?: ListingAt }
/** A report as the person writes it: "This profile is fake or a scam", with words, if any. */
export type Report = { text?: string }

/** What writing one takes besides what it says: the seed, the label of the profile the conversation is in and its app's key as a speaker, where the device keeps credits, and the verifier keys the person trusts. */
export type Writing = { seed: Uint8Array; label: string; me: Speaker; credits: Keeper; trusted: readonly Trusted[] }

/** A review or a report not written, and why: nothing was sent or paid. `why` is the format's own words where its check said it. */
export class FeedbackRefused extends Error {
  readonly why: string
  constructor(why: string) {
    super(`This is not written: ${why}.`)
    this.name = 'FeedbackRefused'
    this.why = why
  }
}

/** One written: whom it names, the handshake it carries, and what the write came to (PaidWrite). */
export type FeedbackWritten = PaidWrite & { subject: Subject; handshake: Holding }

/** The id a review or a report about the folder `folder` has: its 32 bytes in lowercase hex, one path segment. */
export function feedbackId(folder: string): string {
  let bytes: Uint8Array | undefined
  try {
    bytes = base58.decode(folder)
  } catch {
    bytes = undefined
  }
  if (bytes?.length !== 32 || base58.encode(bytes) !== folder) throw new Error('A folder id is 32 bytes in base58.')
  return hex.encode(bytes)
}

/** The folder an id names, or null for one not made from a folder id. */
const folderOfId = (id: string): string | null => (/^[0-9a-f]{64}$/.test(id) ? base58.encode(hex.decode(id)) : null)

/** A market profile's market: the first part of its label. */
const marketOf = (label: string) => label.split('/')[0]

/** What the caller gave, copied: a review's score, words and listing, or a report's words. */
type Given = { score?: string; text?: string; listing?: ListingAt }

/** The body about `subject`, from what was given, with the handshake when there is one. */
const bodyOf = (subject: Subject, given: Given, handshake?: string) => ({
  subject,
  ...(given.listing !== undefined && { listing: given.listing }),
  ...(given.score !== undefined && { score: given.score }),
  ...(given.text !== undefined && { text: given.text }),
  ...(handshake !== undefined && { handshake }),
})

/**
 * The label a member's profile entry the device kept states, where the entry is that folder's, signed
 * by its main key: the label the main key was made from (hosts/README.md), so one stated before is the
 * folder's still, after it is deleted too.
 */
function keptLabel(folder: string, e: Entry | null): string | undefined {
  if (!e || isDelete(e) || e.fields.folder !== folder || !checkProfileSignature(e)) return undefined
  const label = (e.fields.body as { label?: unknown }).label
  return typeof label === 'string' ? label : undefined
}

/** Whether two lists of members name the same folders. */
const sameMembers = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join()

/**
 * A review or a report about the other member of `conversation`, built, checked and written; refused,
 * FeedbackRefused, with nothing written, where it may not be. What the caller gave is copied before
 * anything is awaited, so what is checked is what is written. Then, before anything is read, what the
 * format can check without the subject; then the conversation read now, which alone says who the
 * other member is, and their handshake, found as readHandshakes finds it; then their folder's proofs,
 * read now, the subject their folder where none can be read.
 */
async function write(kind: FeedbackKind, w: Writing, conversation: Conversation, fields: Review | Report, reach: Reach): Promise<FeedbackWritten> {
  const given: Given = structuredClone(kind === 'review' ? { score: (fields as Review).score, text: fields.text, listing: (fields as Review).listing } : { text: fields.text })
  const at = { host: conversation.host, key: Uint8Array.from(conversation.key), members: [...conversation.members] }
  const kept = new Map([...conversation.profiles].map(([folder, e]) => [folder, keptLabel(folder, e)]))
  const { seed, label, credits } = w
  const me = { ...w.me, hosts: [...w.me.hosts] }
  const trusted = [...w.trusted]

  if (folderIdOf((await mainKey(seed, label)).publicKey) !== me.folder) throw new Error(`The speaker is not ${label}'s.`)
  if (kind === 'review' && given.score === undefined) throw new FeedbackRefused('a review holds a score')
  // The place, the score, the words and the listing's shape, in the format's words, before anything is
  // read: this profile's own folder stands in for the subject, whom only the read gives.
  const early = shapes.checkEntry(label, kind, bodyOf({ folder: me.folder }, given), [])
  if (early) throw new FeedbackRefused(early)
  if (given.text !== undefined && [...given.text].length > MAX_TEXT) throw new FeedbackRefused(`text is at most ${MAX_TEXT} characters`)

  // Who the other member is comes from the conversation read now, never from what the caller holds.
  // Its start is read and not checked: a giver who deleted the folder since still gave the handshake.
  const read = await readHandshakes(me, at, reach)
  const members = read.members ?? []
  const other = members.length === 2 && members.includes(me.folder) ? members.find((m) => m !== me.folder) : undefined
  if (!other) throw new FeedbackRefused(`a ${kind} is written from a conversation of two this profile is in`)
  if (!sameMembers(members, at.members)) throw new FeedbackRefused('its key reads a conversation with other members than the ones given')
  if (given.listing && given.listing.folder !== me.folder && given.listing.folder !== other) throw new FeedbackRefused("its listing is in neither this profile's folder nor the subject's")
  if (await isMyFolder(seed, other)) throw new FeedbackRefused(`a ${kind} is never about your own profile`)
  const handshake = newestHandshake(read)
  if (!handshake) throw new FeedbackRefused(`no handshake from them holds, and a ${kind} without one would not count`)

  const about = await subjectOf(other, [...me.hosts, at.host], trusted, reach)
  if ('profileId' in about.subject && (await isMyProfileId(seed, about.subject.profileId, about.label!))) throw new FeedbackRefused(`a ${kind} is never about your own profile`)
  if (kind === 'review') {
    // Their label as their folder states it now, or else as the entry the device kept states it.
    const their = about.label ?? kept.get(other)
    if (their === undefined) throw new FeedbackRefused('their profile states no label, so its market is not known')
    if (marketOf(their) !== marketOf(label)) throw new FeedbackRefused('a review needs both profiles in one market')
    // A role the shapes hold in that market, as this profile's is: the format's words otherwise.
    const theirs = shapes.checkEntry(their, 'review', { subject: { folder: me.folder } }, [])
    if (theirs) throw new FeedbackRefused(`the other profile's label does not fit (${theirs})`)
  }

  const body = bodyOf(about.subject, given, handshake.handshake)
  const why = shapes.checkEntry(label, kind, body, [])
  if (why) throw new FeedbackRefused(why)
  const written = await writePaid(seed, credits, label, [{ path: `${kind}/${feedbackId(other)}`, body }], [], me.hosts, reach)
  return { ...written, subject: about.subject, handshake }
}

/**
 * A review of the other member of `conversation`, written in this market profile's folder at
 * review/<id>, the one for that folder, replacing any before: about them by their profile id where a
 * verification proof under a trusted key backs it, or else by their folder, also where none can be
 * read; carrying the last handshake that holds from them in the conversation read now, its start
 * counting or not. Refused, FeedbackRefused, with nothing
 * written, where it would not count or may not be: the format refuses its score, words or listing,
 * before anything is read; the conversation read now is not of two, or not between the members
 * given; its listing is in neither folder; it is about the person's own profile; no handshake holds;
 * neither their folder now nor the profile entry the device kept for them states a label, so its
 * market is not known; the two profiles are not roles of one market. Where the
 * conversation cannot be read now, the read's own error, nothing written.
 */
export function writeReview(w: Writing, conversation: Conversation, review: Review, reach: Reach = {}): Promise<FeedbackWritten> {
  return write('review', w, conversation, review, reach)
}

/** A report of the other member of `conversation`, written in this profile's folder at report/<id>, market or People, as writeReview writes a review: in any market, or none. */
export function writeReport(w: Writing, conversation: Conversation, report: Report = {}, reach: Reach = {}): Promise<FeedbackWritten> {
  return write('report', w, conversation, report, reach)
}

/** The review or the report about the folder `folder` removed from `label`'s folder: a delete at its path, paid as a write is, sent only where the folder holds one there (writePaid), so removing what is not there sends nothing. Never in the Profiles folder. */
export async function removeFeedback(seed: Uint8Array, credits: Keeper, label: string, kind: FeedbackKind, folder: string, hosts: readonly string[], reach: Reach = {}): Promise<PaidWrite> {
  if (!KINDS.includes(kind)) throw new Error(`No such kind here: ${String(kind)}.`)
  if (label === '') throw new FeedbackRefused(`the Profiles folder holds no ${kind}`)
  return writePaid(seed, credits, label, [{ path: `${kind}/${feedbackId(folder)}`, body: null }], [], hosts, reach)
}

/** A review or a report read from its folder: its id, the folder that id is made from (null for one this app did not make), its body, its time, and why it does not fit, or null when it does. */
export type FeedbackRead = { id: string; folder: string | null; body: unknown; time: number; why: string | null }

/**
 * `label`'s own reviews and reports, from its folder at `hosts` and every host it names, the newest
 * first, each checked with the format's checkEntry: one that does not fit is given with why, never
 * left out. A removed one is not given. NotStarted when no host holds the folder started; NotAnswered
 * when none that holds it answered.
 */
export async function readFeedback(seed: Uint8Array, label: string, hosts: readonly string[], reach: Reach = {}): Promise<{ reviews: FeedbackRead[]; reports: FeedbackRead[]; failed: Failed[] }> {
  const read = await readFolderAt(folderIdOf((await mainKey(seed, label)).publicKey), hosts, reach, [...KINDS])
  if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
  if (!read.profile || isDelete(read.profile)) throw new NotStarted()
  const each: { [kind in FeedbackKind]: FeedbackRead[] } = { review: [], report: [] }
  for (const [path, e] of read.current) {
    const [kind, id, ...rest] = path.split('/') as [FeedbackKind, string | undefined, ...string[]]
    if (!KINDS.includes(kind) || id === undefined || rest.length || isDelete(e)) continue
    // A locked entry holds its body inside, where no reader of the host's public feed sees it.
    const why = e.fields.locked !== undefined ? `it is locked, and a ${kind} is public` : shapes.checkEntry(label, kind, e.fields.body, e.fields.files ?? [])
    each[kind].push({ id, folder: folderOfId(id), body: e.fields.body ?? null, time: e.fields.time, why })
  }
  const newest = (list: FeedbackRead[]) => list.sort((a, b) => b.time - a.time || (a.id < b.id ? -1 : 1))
  return { reviews: newest(each.review), reports: newest(each.report), failed: read.failed }
}
