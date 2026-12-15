// A review or a report about the other member of a conversation, written from this profile through
// the inside (inside/feedback.ts), which writes neither without that member's handshake. One of each
// for each other folder: writing again replaces it, and either is removed at the same place. The one
// already written opens filled in, read from this profile's own folder.

import { type FeedbackKind, type FeedbackRead, type Opened, type Speaker, feedbackId, readFeedback, removeFeedback, trustedOf, writeReport, writeReview } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { theOffer } from './checks.ts'
import { otherOf } from './names.ts'
import { keeper } from './profiles.ts'
import { listingAtOf } from './talk.ts'

/** What writing one takes. */
async function writing(seed: Uint8Array, label: string, me: Speaker) {
  return { seed, label, me, credits: await keeper(seed), trusted: trustedOf(await theOffer()) }
}

/** The review and the report this profile wrote about the other member of `c`, where it wrote one. */
export async function writtenAbout(seed: Uint8Array, label: string, me: Speaker, c: Opened): Promise<{ review: FeedbackRead | null; report: FeedbackRead | null }> {
  const id = feedbackId(otherOf(c, me.folder))
  const read = await readFeedback(seed, label, HOSTS)
  return { review: read.reviews.find((r) => r.id === id) ?? null, report: read.reports.find((r) => r.id === id) ?? null }
}

/** The review written, about the deal's listing where the conversation names one. */
export async function postReview(seed: Uint8Array, label: string, me: Speaker, c: Opened, score: number, text: string): Promise<void> {
  const listing = listingAtOf(c)
  await writeReview(await writing(seed, label, me), c, { score: String(score), ...(text.trim() && { text: text.trim() }), ...(listing && { listing }) })
}

export async function postReport(seed: Uint8Array, label: string, me: Speaker, c: Opened, text: string): Promise<void> {
  await writeReport(await writing(seed, label, me), c, text.trim() ? { text: text.trim() } : {})
}

export async function removeWritten(seed: Uint8Array, label: string, me: Speaker, c: Opened, kind: FeedbackKind): Promise<void> {
  await removeFeedback(seed, await keeper(seed), label, kind, otherOf(c, me.folder), HOSTS)
}
