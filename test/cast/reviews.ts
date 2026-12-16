// A review of the cast, written the story's way "by hand" (test/story/story.test.ts, steps 4 and 5),
// with no conversation: the subject's main key signs the handshake, which checks with nothing but
// itself, and the writer puts it in the review, about the subject's profile id, naming the deal's
// listing. The body is checked with the shapes' checkEntry before anything is sent, then written at
// `review/<the subject's folder id>`, paid as the app pays a review (writePaid). A review the
// writer's folder already holds at that path is left as it is: one review a pair, however often the
// cast is played.

import { signText } from '@foundationforest/conversations'
import { type Body, folderIdOf } from '@foundationforest/hosts'
import * as keys from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import { feedbackId, readFeedback, writePaid } from '../../inside/index.ts'
import { shapes } from '../../inside/markets.ts'
import type { Live } from './live.ts'
import type { Cast, CastReview } from './recipe.ts'

/** The folder id and profile id of `id`'s profile `label`, and its main key. */
async function profileOf(live: Live, id: string, label: string) {
  const seed = await live.seedOf(id)
  const main = await keys.mainKey(seed, label)
  return { seed, main, folder: folderIdOf(main.publicKey), profileId: await keys.profileId(seed, label) }
}

/** The reviews `by` writes, each written where its writer's folder lacks it: how many were written. */
export async function writeReviews(live: Live, cast: Cast, by: string): Promise<number> {
  const mine = cast.reviews.filter((r) => r.by === by)
  let wrote = 0
  for (const label of new Set(mine.map((r) => r.byLabel))) {
    const writer = await profileOf(live, by, label)
    const held = new Set((await readFeedback(writer.seed, label, [live.host])).reviews.map((r) => r.id))
    for (const review of mine.filter((r) => r.byLabel === label)) {
      const subject = await profileOf(live, review.about, review.aboutLabel)
      if (held.has(feedbackId(subject.folder))) continue
      await writeOne(live, writer, subject, review)
      wrote++
    }
  }
  return wrote
}

async function writeOne(live: Live, writer: { seed: Uint8Array; folder: string }, subject: { main: keys.MainKey; folder: string; profileId: string }, review: CastReview): Promise<void> {
  const handshake = signText({ v: 1, folder: subject.folder, time: Date.now(), handshake: { folder: writer.folder } }, (bytes) => keys.signMain(subject.main, bytes))
  const listed = await profileOf(live, review.listing.person, review.listing.person === review.by ? review.byLabel : review.aboutLabel)
  const body = {
    subject: { profileId: subject.profileId },
    score: review.score,
    text: review.text,
    listing: { folder: listed.folder, id: review.listing.id },
    handshake: b64u.encode(handshake.bytes),
  }
  const wrong = shapes.checkEntry(review.byLabel, 'review', body, [])
  if (wrong) throw new Error(`The review of ${review.about} by ${review.by} does not fit: ${wrong}`)
  const paid = await writePaid(writer.seed, live.keeperOf(review.by), review.byLabel, [{ path: `review/${feedbackId(subject.folder)}`, body: body as Body }], [], [live.host])
  if (!paid.sent.took.includes(live.host)) throw new Error(`The host did not take the review of ${review.about} by ${review.by}: ${JSON.stringify(paid.sent)}`)
}
