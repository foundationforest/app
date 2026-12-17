// The test page's reviews and reports, at the hosts in hosts.ts: a profile picked by its label; its
// conversations read, each handshake in them checked; a conversation started with a folder id, from
// the stock, and a handshake given in one, so two people can try it; then a review or a report of
// the other member written in this profile's folder, carrying the last handshake that holds from
// them, listed, and one removed, each write paid as a listing is (inside/README.md, Reviews and reports).
// Bare: a conversation is picked by its number in the list read last, and a listing is typed as JSON.

import { mainKey } from '@foundationforest/keys'

import { creditsText } from '../host/client.ts'
import {
  type FeedbackKind,
  type FeedbackRead,
  type Opened,
  type Speaker,
  type Writing,
  feedbackId,
  giveHandshake,
  marketLabels,
  newestHandshake,
  readConversations,
  readFeedback,
  removeFeedback,
  startConversation,
  withStock,
  writeReport,
  writeReview,
  writerAt,
} from '../inside/index.ts'
import { keeperOf } from './credits.ts'
import type { Seeds } from './first-run.ts'
import { HOSTS } from './hosts.ts'
import { $, type Steps, button } from './steps.ts'
import { trustedKeys } from './verified.ts'

const HOST = HOSTS[0]!
const credits = (millionths: number) => `${creditsText(millionths)} credits`
const value = (id: string) => $<HTMLInputElement | HTMLSelectElement>(id).value

/** The app's key of `label`'s folder, as a speaker at the page's hosts. */
const speaker = async (seed: Uint8Array, label: string): Promise<Speaker> => ({ ...(await writerAt(await mainKey(seed, label), HOST)), hosts: HOSTS })

/** A review or a report read back, as lines. */
const readLines = (steps: Steps, kind: string, list: FeedbackRead[]) => {
  steps.say(`${kind}: ${list.length}`)
  for (const r of list) {
    steps.say(`about ${r.folder ?? `the id ${r.id}`}, ${new Date(r.time).toISOString()}: ${r.why === null ? 'fits' : `does not fit: ${r.why}`}`)
    steps.say(`  ${JSON.stringify(r.body)}`)
  }
}

/** The Reviews and reports section's buttons. */
export function feedbackPart({ current, withSeed }: Seeds): void {
  const labels = $<HTMLSelectElement>('feedback-label')
  for (const label of [...marketLabels(), 'people']) labels.append(new Option(label, label))
  /** The conversations read last, and the label they were read for. */
  let read: { label: string; conversations: Opened[] } = { label: '', conversations: [] }

  /** What writing takes, for the label picked. */
  const writing = async (seed: Uint8Array): Promise<Writing> => {
    const label = labels.value
    return { seed, label, me: await speaker(seed, label), credits: await keeperOf(seed), trusted: await trustedKeys() }
  }
  /** The conversation the number picks, from the list read last for this label. */
  const picked = (): Opened => {
    const c = read.label === labels.value ? read.conversations[Number(value('feedback-number'))] : undefined
    if (!c) throw new Error("Read this profile's conversations first, then give the number of one.")
    return c
  }
  const step = (id: string, action: (steps: Steps) => Promise<void>) => button(id, `${id}-out`, action)

  step('feedback-read', (steps) =>
    withSeed(current(), async (seed) => {
      const w = await writing(seed)
      steps.say(`this profile's folder: ${w.me.folder}`)
      const found = await steps.time(`read ${w.label}'s conversations`, () => readConversations(w.me))
      const { conversations } = found
      read = { label: w.label, conversations }
      steps.say(`conversations: ${conversations.length}`)
      conversations.forEach((c, i) => {
        const last = newestHandshake(c)
        const shown = new Set(c.messages.map((m) => m.number))
        steps.say(`${i}: with ${c.members.find((m) => m !== w.me.folder)}, ${c.messages.length} message${c.messages.length === 1 ? '' : 's'}`)
        for (const m of c.messages.filter((m) => m.handshake)) steps.say(`  message ${m.number}, ${m.folder === w.me.folder ? 'from this profile' : 'from them'}: a handshake ${m.handshake!.holds ? 'that holds' : `that does not hold: ${m.handshake!.why}`}`)
        for (const h of c.handshakes.filter((h) => !shown.has(h.number))) steps.say(`  item ${h.number}, a message not shown: a handshake that holds`)
        steps.say(`  the last that holds from them: ${last ? `dated ${new Date(last.time).toISOString()}` : 'none'}`)
      })
      for (const failed of found.failed) steps.say(`not read: ${failed.host}`)
    }),
  )

  step('feedback-start', (steps) =>
    withSeed(current(), async (seed) => {
      const w = await writing(seed)
      const folder = value('feedback-folder')
      const started = await steps.time(`start a conversation with ${folder}, paid from the stock`, () =>
        withStock(seed, w.credits, (pieces, reach) => startConversation(w.me, { folder, hosts: HOSTS }, { text: 'Hello.' }, pieces, reach)),
      )
      steps.say(`started at: ${started.conversation.host}`)
      for (const k of started.knocks) steps.say(`knock for ${k.folder} at ${k.host}: ${k.ok ? 'taken' : `not taken: ${k.error}`}`)
    }),
  )

  step('feedback-give', (steps) =>
    withSeed(current(), async (seed) => {
      const w = await writing(seed)
      const c = picked()
      const main = await mainKey(seed, w.label)
      const given = await steps.time('give the other member a handshake, paid from the stock where the conversation asks', () => withStock(seed, w.credits, (pieces, reach) => giveHandshake(w.me, main, c, {}, pieces, reach)))
      steps.say(`given as message: ${given.number}`)
    }),
  )

  /** A review or a report written, its lines said. */
  const written = (kind: FeedbackKind) => (steps: Steps) =>
    withSeed(current(), async (seed) => {
      const w = await writing(seed)
      const c = picked()
      const text = value('feedback-text')
      const listing = value('feedback-listing')
      const out = await steps.time(`write a ${kind} in ${w.label}, funded where the host asks`, () =>
        kind === 'review'
          ? writeReview(w, c, { score: value('feedback-score'), ...(text !== '' && { text }), ...(listing !== '' && { listing: JSON.parse(listing) }) })
          : writeReport(w, c, { ...(text !== '' && { text }) }),
      )
      const other = c.members.find((m) => m !== w.me.folder)!
      steps.say(`written at: ${kind}/${feedbackId(other)}${out.entries.length ? '' : ', which every host held already'}`)
      steps.say(`about: ${JSON.stringify(out.subject)}`)
      steps.say(`carrying the handshake dated: ${new Date(out.handshake.time).toISOString()}`)
      const funded = out.funded[HOST]
      steps.say(`funded with: ${funded === undefined ? 'nothing' : credits(funded)}`)
    })
  step('feedback-review', written('review'))
  step('feedback-report', written('report'))

  step('feedback-list', (steps) =>
    withSeed(current(), async (seed) => {
      const label = labels.value
      const mine = await steps.time(`read ${label}'s reviews and reports`, () => readFeedback(seed, label, HOSTS))
      readLines(steps, 'reviews', mine.reviews)
      readLines(steps, 'reports', mine.reports)
      for (const failed of mine.failed) steps.say(`not read: ${failed.host}`)
    }),
  )

  step('feedback-remove', (steps) =>
    withSeed(current(), async (seed) => {
      const label = labels.value
      const kind = value('feedback-kind') as FeedbackKind
      const folder = value('feedback-folder')
      const removed = await steps.time(`remove the ${kind} about ${folder} from ${label}`, async () => removeFeedback(seed, await keeperOf(seed), label, kind, folder, HOSTS))
      steps.say(`removed: ${kind}/${feedbackId(folder)}${removed.entries.length ? '' : ', which was removed already'}`)
    }),
  )
}
