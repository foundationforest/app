// start_conversation: a first message from a shared profile to the profile behind a listing the index
// lists, naming that listing (inside/README.md, Connecting an AI app). The listing is read from the index,
// which must answer for that listing, and the other profile's hosts from the index's answer for its
// folder. Then the start is kept in the row, its key and host, before anything is sent, as a buy is
// kept; and the conversation is started on that key (inside/conversations.ts, finishStart) with the
// access key the person handed this connection, paid with pieces bought from the profile's own
// balance, as send_message pays (paying.ts): as many at the conversation's host as the start and the
// first message cost there, and one for each knock. Never to a profile the person shared with this
// connection, and never from a listing that is not listed.
//
// It is started only once both members are knocked at every host each folder names. Short of that,
// the start stays kept, and the next start_conversation for that listing from that profile finishes
// the same conversation, from what its host holds: the start and the first message are added once.
//
// Its own knock raises a ping for the profile, as a message sent does: once the conversation is at
// its host, finished or not, its news is cleared where nothing unread is left on its list
// (messages.ts, clearedIfDone), so the person's own start brings no morning email.

import { newKey } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import { bodyToSend } from '../inside/bodies.ts'
import { type Knocked, type Speaker, TakesNoKnocks, finishStart, startHostFor } from '../inside/conversations.ts'
import { NoRight, NotStarted } from '../inside/folders.ts'
import { type Shared, TooLarge } from '../inside/handoff.ts'
import { NO_LISTING, WHY_FOLDER, checkIds, hostsAt, listingAt } from './index-api.ts'
import type { Start } from './kept.ts'
import { type Asks, Plain, clearedIfDone, namesOf, sharedOf, speakerOf } from './messages.ts'
import { OutOfCredits, paying } from './paying.ts'
import { shortOfCredits } from './short.ts'

/** What the AI is told when a start is kept and not finished: what is known, and that calling again finishes it. */
const KEPT = 'The conversation is not started yet, or only part way. This start is kept: start_conversation again for this listing from this profile finishes the same conversation, and its first message is sent once.'

/** A new start for the listing `id` of `folder`, kept in the row before anything is sent: refused in plain words, with nothing sent, where the listing or either profile is no place for one. */
async function newStart(a: Asks, s: Shared, me: Speaker, folder: string, id: string): Promise<Start> {
  const get = a.reach.fetch ?? fetch
  const listing = await listingAt(get, a.index, folder, id)
  if (!listing) throw new Plain(`${NO_LISTING} Nothing was sent.`)
  if (listing.listed !== true) {
    const why = typeof listing.why === 'string' ? ` (${listing.why}${listing.why === 'folder' ? `: ${WHY_FOLDER}` : ''})` : ''
    throw new Plain(`The index does not list this listing${why}: a conversation starts from a listed one. Nothing was sent.`)
  }
  const hosts = await hostsAt(get, a.index, folder)
  if (!hosts) throw new Plain('The index does not know where the profile behind this listing is now. Nothing was sent.')
  const host = await startHostFor(me, { folder, hosts }, a.reach).catch((err: unknown) => {
    if (err instanceof TakesNoKnocks) throw new Plain('The profile behind this listing takes no new conversations now. Nothing was sent.')
    if (err instanceof NotStarted) throw new Plain('This profile, or the one behind the listing, has no started folder now. Nothing was sent.')
    if (err instanceof NoRight) throw err
    throw new Plain('A host did not answer as it should. Nothing was sent: try again later.')
  })
  const start: Start = { key: b64u.encode(newKey()), host, folder, listing: id }
  await a.row
    .change((k) => {
      ;(k.starts[s.folder] ??= []).push(start)
    })
    .catch((err: unknown) => {
      throw err instanceof TooLarge ? new Plain('This connection keeps too much to keep one more start now: the person connects again in the Forest app. Nothing was sent.') : err
    })
  return start
}

/** Each knock not left, in plain words: whose, and what its host said where it said why. */
const notLeft = (knocks: readonly Knocked[], me: string): string[] =>
  knocks.filter((k) => !k.ok).map((k) => `${k.folder === me ? 'this profile’s' : 'the other profile’s'} knock at one of its hosts${k.error ? ` (${k.error})` : ''}`)

/** start_conversation: `text` to the profile behind the listing `id` of `folder`, from the shared profile `label`: the conversation's short name, once both members are knocked. */
export async function startFromListing(a: Asks, label: string, folder: string, id: string, text: string): Promise<{ started: true; profile: string; conversation: string }> {
  const s = sharedOf(a.shared, label)
  checkIds(folder, id)
  if (a.shared.some((o) => o.folder === folder)) throw new Plain('This listing is in a profile the person shared with this connection: a conversation is with someone else. Nothing was sent.')
  const body = { text, listing: { folder, id } }
  bodyToSend(body)
  const me = await speakerOf(s)
  const kept = (await a.row.read()).starts[s.folder]?.find((x) => x.folder === folder && x.listing === id)
  const start = kept ?? (await newStart(a, s, me, folder, id))
  let done: Awaited<ReturnType<typeof finishStart>>
  try {
    done = await paying(a.row, me, [start.host], (pieces) => finishStart(me, { key: b64u.decode(start.key), host: start.host, other: folder }, body, pieces, a.reach), a.reach)
  } catch (err) {
    if (err instanceof OutOfCredits) throw new Plain(shortOfCredits(s.label, null, KEPT))
    if (err instanceof TakesNoKnocks) throw new Plain(`The profile behind this listing takes no new conversations now. ${KEPT}`)
    if (err instanceof NoRight) throw err
    throw new Plain(KEPT)
  }
  // Its own knock brings a ping for this profile, as send_message's message does: where nothing unread
  // is left on its list, its news is cleared, so the person gets no morning email for their AI's start.
  await clearedIfDone(a, s).catch(() => undefined)
  const missing = notLeft(done.knocks, me.folder)
  if (missing.length) throw new Plain(`The conversation and its first message are at its host, but not every knock was left: ${missing.join('; ')}. ${KEPT}`)
  // Started: the start is no longer kept. Where taking it out fails, the next call for this listing finds it all there, and says so.
  await a.row
    .change((k) => {
      k.starts[s.folder] = (k.starts[s.folder] ?? []).filter((x) => x.key !== start.key)
    })
    .catch(() => undefined)
  return { started: true, profile: s.label, conversation: namesOf([done.conversation.knock]).get(done.conversation.knock)! }
}
