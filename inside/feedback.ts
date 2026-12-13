// A profile's own reviews and reports (format/README.md, What entries hold), each about the other
// member of one of its conversations of two, in this profile's own folder, so the profile it is about
// cannot erase it: a review at review/<id> in a market profile, a report at report/<id> in any. <id> is
// made from that member's folder id, so there is one of each for each other folder: writing again
// replaces it, and removing deletes the same path. Each carries the last handshake that holds from
// that member, in the conversation read now: our index will count neither without one, so none is
// written without one. Checked with the format's own
// checkEntry before anything is sent, and paid as a listing is (funding.ts). Read back from the
// folder, each checked again. Reviews and reports about this profile are in other people's folders:
// they come with the index. See README.md, Reviews and reports.

import { type Entry, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'
import { base58, hex } from '@scure/base'

import type { ListingAt, Subject } from '../format/shapes.ts'
import { type Conversation, type Speaker, readConversation } from './conversations.ts'
import type { Keeper } from './credits.ts'
import { NotStarted } from './folders.ts'
import { type Written, writePaid } from './funding.ts'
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

/** One written: whom it names, the handshake it carries, and what the write came to (Written). */
export type FeedbackWritten = Written & { subject: Subject; handshake: Holding }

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

/** The label a profile entry states, unless it is a delete. */
const labelIn = (e: Entry | null | undefined): string | undefined => {
  const label = e && !isDelete(e) ? e.fields.body?.label : undefined
  return typeof label === 'string' ? label : undefined
}

/**
 * The last handshake that holds in `conversation`, read now: each message's checked against its
 * giver's entry as read now (handshakes.ts), and only one the other member wrote, given by them, for
 * this profile, holds. Null where none holds; where the conversation cannot be read, the read's own
 * error.
 */
async function lastHandshake(w: Writing, conversation: Conversation, reach: Reach): Promise<Holding | null> {
  return newestHandshake(await readConversation(w.me, conversation, {}, reach))
}

/** A review or a report about the other member of `conversation`, built, checked and written; refused, FeedbackRefused, with nothing sent, where it may not be. */
async function write(kind: FeedbackKind, w: Writing, conversation: Conversation, fields: Review | Report, reach: Reach): Promise<FeedbackWritten> {
  if (folderIdOf((await mainKey(w.seed, w.label)).publicKey) !== w.me.folder) throw new Error(`The speaker is not ${w.label}'s.`)
  const other = conversation.members.length === 2 && conversation.members.includes(w.me.folder) ? conversation.members.find((m) => m !== w.me.folder) : undefined
  if (!other) throw new FeedbackRefused(`a ${kind} is written from a conversation of two this profile is in`)
  // The place first: the format's own words where this profile holds no such entry.
  const place = shapes.checkEntry(w.label, kind, { subject: { folder: other } }, [])
  if (place) throw new FeedbackRefused(place)
  if (fields.text !== undefined && [...fields.text].length > MAX_TEXT) throw new FeedbackRefused(`text is at most ${MAX_TEXT} characters`)
  const listing = 'listing' in fields ? fields.listing : undefined
  if (listing && listing.folder !== w.me.folder && listing.folder !== other) throw new FeedbackRefused("its listing is in neither this profile's folder nor the subject's")
  if (await isMyFolder(w.seed, other)) throw new FeedbackRefused(`a ${kind} is never about your own profile`)

  const handshake = await lastHandshake(w, conversation, reach)
  if (!handshake) throw new FeedbackRefused(`no handshake from them holds, and a ${kind} without one would not count`)

  const about = await subjectOf(other, [...w.me.hosts, conversation.host], w.trusted, reach)
  const label = about.label ?? labelIn(conversation.profiles.get(other))
  if ('profileId' in about.subject && (await isMyProfileId(w.seed, about.subject.profileId, about.label!))) throw new FeedbackRefused(`a ${kind} is never about your own profile`)
  if (kind === 'review') {
    if (label === undefined) throw new FeedbackRefused("the subject's market could not be read")
    if (marketOf(label) !== marketOf(w.label)) throw new FeedbackRefused('a review needs both profiles in one market')
  }

  const body = {
    subject: about.subject,
    ...(listing && { listing }),
    ...('score' in fields && { score: fields.score }),
    ...(fields.text !== undefined && { text: fields.text }),
    handshake: handshake.handshake,
  }
  const why = shapes.checkEntry(w.label, kind, body, [])
  if (why) throw new FeedbackRefused(why)
  const written = await writePaid(w.seed, w.credits, w.label, { path: `${kind}/${feedbackId(other)}`, body }, [], w.me.hosts, reach)
  return { ...written, subject: about.subject, handshake }
}

/**
 * A review of the other member of `conversation`, written in this market profile's folder at
 * review/<id>, the one for that folder, replacing any before: about them by their profile id where a
 * verification proof under a trusted key backs it, or else by their folder; carrying the last
 * handshake that holds from them in the conversation read now. Refused, FeedbackRefused, with nothing
 * sent, where it would not count or may not be: no handshake holds; the two profiles are in different
 * markets; its listing is in neither folder; it is about the person's own profile; or the format's
 * check refuses it. Where the conversation cannot be read now, the read's own error, nothing sent.
 */
export function writeReview(w: Writing, conversation: Conversation, review: Review, reach: Reach = {}): Promise<FeedbackWritten> {
  return write('review', w, conversation, review, reach)
}

/** A report of the other member of `conversation`, written in this profile's folder at report/<id>, market or People, as writeReview writes a review: in any market, or none. */
export function writeReport(w: Writing, conversation: Conversation, report: Report = {}, reach: Reach = {}): Promise<FeedbackWritten> {
  return write('report', w, conversation, report, reach)
}

/** The review or the report about the folder `folder` removed from `label`'s folder: a delete at its path, paid as a write is. Removing it again writes nothing. */
export function removeFeedback(seed: Uint8Array, credits: Keeper, label: string, kind: FeedbackKind, folder: string, hosts: readonly string[], reach: Reach = {}): Promise<Written> {
  if (!KINDS.includes(kind)) throw new Error(`No such kind here: ${String(kind)}.`)
  return writePaid(seed, credits, label, { path: `${kind}/${feedbackId(folder)}`, body: null }, [], hosts, reach)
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
