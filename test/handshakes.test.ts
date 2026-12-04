// Handshakes, against services' own host (world.ts): a tap from one market profile to another, left
// in their inbox and kept in the sender's folder; where a handshake stands, each of its five ways;
// their tap kept only once it makes a handshake with one of the person's, never one that pairs with
// nothing; and the handshake carried by every review and report about the other: one written after
// it, one written before (by the person's own tap, or the background's keeping), and one written
// again, which keeps it. A tap shows in no thread, new no more once opened, and every kept tap is the
// same size.

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'

import { type Body, entry, liveContent, nextTime, signMessage } from '@foundationforest/folders'
import { inboxEntryOf } from '@foundationforest/folders/locked'
import { mainKey } from '@foundationforest/keys'

import { inboxPayment } from '../services/host/client/client.ts'
import type { Profile } from '../src/device.ts'
import { check, post, readEntries, subjectOf } from '../src/flows/entries.ts'
import { DAY_MS, type Standing, handshakeWith, isHandshake, keepHandshakes, tap } from '../src/flows/handshakes.ts'
import { openAll } from '../src/flows/inbox.ts'
import { hold, unopenedOf } from '../src/opened.ts'
import { HANDSHAKE, PEOPLE, TAP_BODY, type Tap, markets } from '../src/markets.ts'
import { leaveAll, readAllInbox, readView, writeAll } from '../src/services/host.ts'
import { Said } from '../src/words.ts'
import { OFFERS, REQUESTS, split } from './labels.ts'
import { type World, checkHere, freshDevice, verifiedWith, world } from './world.ts'

let w: World
beforeAll(async () => void (w = await world()))
afterAll(() => w?.close())
beforeEach(() => {
  freshDevice()
  w.decideAll('approved')
})

type Person = Awaited<ReturnType<typeof verifiedWith>>

/** A seller and a buyer, each with one market profile, on the two sides of a market. */
async function two(): Promise<{ seller: Person; buyer: Person; s: Profile; b: Profile }> {
  const seller = await verifiedWith(w, OFFERS)
  const buyer = await verifiedWith(w, REQUESTS)
  return { seller, buyer, s: seller.profiles[0]!, b: buyer.profiles[0]! }
}

/** `p`'s tap to `them`, checked as a review's subject first, as a screen will. */
const tapFrom = async (p: Person, them: Profile) => tap(w, p.seed, p.profiles[0]!, await subjectOf(w, p.profiles[0]!, them.address, p.profiles))

/** Where the handshake stands, from `p`'s side. */
const standing = async (p: Person, them: Profile): Promise<Standing> => (await handshakeWith(w, p.seed, p.profiles[0]!, them.address)).standing

/** The sent/ entries of a folder: each a locked body, its bytes as written. */
const sentIn = async (address: string) => [...liveContent(await readView(w.host, address))].filter(([path]) => path.startsWith('sent/')).map(([path, { entry: e }]) => ({ path, size: JSON.stringify(e.body).length }))

/** A tap signed by `from`'s main key, dated `time`, left in `to`'s inbox, paid from `from`'s folder: as another app taps. */
async function tapAt(from: Person, to: Profile, time: number): Promise<Tap> {
  const main = await mainKey(from.seed, from.profiles[0]!.label)
  const t = signMessage(main, to.address, { ...TAP_BODY }, time) as Tap
  const theirs = (await readView(w.host, to.address)).current.get('profile')!.entry.body
  await leaveAll(w.host, [await inboxEntryOf(t, theirs)], inboxPayment(main))
  return t
}

describe('a tap', () => {
  test('none, mine, theirs, made; their tap kept only once it makes one; every kept tap the same size; none in a thread', async () => {
    const { seller, buyer, s, b } = await two()
    expect([await standing(buyer, s), await standing(seller, b)]).toEqual(['none', 'none'])

    expect((await tapFrom(buyer, s)).standing, "the buyer's tap: theirs alone").toBe('mine')
    expect(await standing(seller, b), 'the seller reads it in the inbox').toBe('theirs')
    expect(await sentIn(s.address), 'nothing written in the seller’s folder: a tap that pairs with nothing is never kept').toEqual([])
    expect(await sentIn(b.address), "the buyer's folder keeps its own").toHaveLength(1)
    expect(await keepHandshakes(w, seller.seed, s.label), 'the background keeps nothing either').toBe(0)

    const made = await tapFrom(seller, b)
    expect(made.standing, "the seller's tap makes it, with the buyer's in its inbox").toBe('made')
    expect(isHandshake(made.taps, s.address, b.address)).toBe(true)
    expect(made.taps![0].from, "the seller's own tap first").toBe(s.address)
    expect(await sentIn(s.address), 'the seller keeps both: its own, and the one that made it').toHaveLength(2)
    expect(await standing(buyer, s), "the buyer reads the seller's in its inbox").toBe('made')
    expect(await sentIn(b.address), 'the buyer has kept nothing more yet').toHaveLength(1)
    expect(await keepHandshakes(w, buyer.seed, b.label), "the background keeps the seller's tap").toBe(1)
    expect(await keepHandshakes(w, buyer.seed, b.label), 'once').toBe(0)
    const kept = [...(await sentIn(s.address)), ...(await sentIn(b.address))]
    expect(new Set(kept.map((k) => k.size)).size, 'every tap kept is the same size, whichever way it went').toBe(1)

    const got = await openAll(w, buyer.seed, [b], checkHere)
    expect(got.threads, 'a tap is no message: no thread shows it').toEqual([])
    // Before the messages are opened, a tap is a new inbox entry as any is, the dot (counts.ts); once opened, new no more.
    const found = { [b.address]: (await readAllInbox(w.host, b.address)).entries.map((e) => e.id) }
    expect([found[b.address]!.length, got.read]).toEqual([1, found[b.address]])
    expect(unopenedOf(found)[b.address], 'not opened yet').toHaveLength(1)
    hold(got.threads, found[b.address], got.read)
    expect(unopenedOf(found)[b.address], 'opened: nothing to show, and new no more').toEqual([])
  })

  test('apart: two taps dated more than a day from each other make none', async () => {
    const { seller, buyer, s, b } = await two()
    await tapFrom(buyer, s)
    await tapAt(seller, b, Date.now() - DAY_MS - 60_000)
    expect(await standing(buyer, s)).toBe('apart')
    expect(await keepHandshakes(w, buyer.seed, b.label), 'and nothing kept').toBe(0)
    expect(await sentIn(b.address)).toHaveLength(1)
  })

  test("a stranger's tap, and one from a profile the person never tapped, is never written", async () => {
    const { seller, s } = await two()
    const stranger = await verifiedWith(w, REQUESTS)
    await tapAt(stranger, s, Date.now())
    expect(await keepHandshakes(w, seller.seed, s.label)).toBe(0)
    expect(await sentIn(s.address)).toEqual([])
  })

  test("refused, as a review's subject is: the person's own profile, and one on the same side", async () => {
    const { buyer, s } = await two()
    const mine = await verifiedWith(w, REQUESTS, OFFERS)
    const refusal = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => (e instanceof Said ? e.message : e))
    expect(await refusal(subjectOf(w, mine.profiles[0]!, mine.profiles[1]!.address, mine.profiles)), 'never one of their own').toBe("That's one of your profiles.")
    const same = await verifiedWith(w, REQUESTS)
    expect(await refusal(subjectOf(w, buyer.profiles[0]!, same.profiles[0]!.address, buyer.profiles)), 'a deal is between two sides').toBe("This profile isn't on the other side of this market.")
    expect(await standing(buyer, s)).toBe('none')
  })
})

describe('a review or a report carries the handshake', () => {
  const REVIEW = { score: '9', text: 'As described.' }
  const REPORT = { text: 'Never came.' }
  const bodyAt = async (address: string, path: string) => (await readView(w.host, address)).current.get(path)!.entry.body!
  const fits = (label: string, kind: string, body: Body) => markets.checkEntry(split(label).market, split(label).role, kind, body, split(OFFERS).role)

  test('written after it, it carries it; written again, it keeps it; a report too, the same handshake', async () => {
    const { seller, buyer, s, b } = await two()
    await tapFrom(buyer, s)
    const { taps } = await tapFrom(seller, b)
    const review = { subject: s.address, ...REVIEW }
    await check(w, b, 'review', review, buyer.profiles)
    const path = await post(w, buyer.seed, b, 'review', review)
    const written = await bodyAt(b.address, path)
    expect(isHandshake(written[HANDSHAKE], b.address, s.address), 'it carries the handshake').toBe(true)
    expect(fits(b.label, 'review', written), 'it fits its market').toBeNull()
    expect((written[HANDSHAKE] as Tap[]).map((t) => t.sig).sort()).toEqual(taps!.map((t) => t.sig).sort())

    await post(w, buyer.seed, b, 'review', { ...review, text: 'As described, and quick.' }, path)
    expect((await bodyAt(b.address, path))[HANDSHAKE], 'written again, it keeps it').toEqual(written[HANDSHAKE])

    const reported = await post(w, seller.seed, s, 'report', { subject: b.address, ...REPORT })
    const report = await bodyAt(s.address, reported)
    expect(isHandshake(report[HANDSHAKE], s.address, b.address), "the seller's report, from the market profile that dealt").toBe(true)
    expect((report[HANDSHAKE] as Tap[]).map((t) => t.sig).sort(), 'the same two taps serve both').toEqual(taps!.map((t) => t.sig).sort())
  })

  test("written before it: the person's own tap that makes it adds it; with no handshake, nothing is added", async () => {
    const { seller, buyer, s, b } = await two()
    const path = await post(w, buyer.seed, b, 'review', { subject: s.address, ...REVIEW })
    expect(HANDSHAKE in (await bodyAt(b.address, path)), 'none yet').toBe(false)
    await tapFrom(seller, b)
    expect(HANDSHAKE in (await bodyAt(b.address, path)), "the seller's tap alone adds nothing to the buyer's review").toBe(false)
    expect((await tapFrom(buyer, s)).standing).toBe('made')
    const now = await bodyAt(b.address, path)
    expect(isHandshake(now[HANDSHAKE], b.address, s.address), "the buyer's tap made it, and added it at once").toBe(true)
    expect(now.text, 'its fields as they were').toBe(REVIEW.text)
  })

  test('written before it, or again without it by an AI app: the background adds it, once', async () => {
    const { seller, buyer, s, b } = await two()
    const path = await post(w, buyer.seed, b, 'review', { subject: s.address, ...REVIEW })
    const report = await post(w, buyer.seed, b, 'report', { subject: s.address, ...REPORT })
    await tapFrom(buyer, s)
    await tapFrom(seller, b)
    expect(HANDSHAKE in (await bodyAt(b.address, path)), "the seller's tap made it; the buyer's review waits").toBe(false)
    let waited = 0
    expect(await keepHandshakes(w, buyer.seed, b.label, async () => void waited++), "the seller's tap kept, the review and the report written again").toBe(3)
    expect(waited, 'each write waits first').toBe(3)
    for (const at of [path, report]) expect(isHandshake((await bodyAt(b.address, at))[HANDSHAKE], b.address, s.address)).toBe(true)

    // An AI app writes the review again with none: the next unlock adds it back.
    const main = await mainKey(buyer.seed, b.label)
    const view = await readView(w.host, b.address)
    await writeAll(w.host, [entry(main, path, { subject: s.address, score: '7', text: 'Fine.' }, nextTime(Date.now(), view, path))])
    expect(await keepHandshakes(w, buyer.seed, b.label)).toBe(1)
    const again = await bodyAt(b.address, path)
    expect([again.score, isHandshake(again[HANDSHAKE], b.address, s.address)]).toEqual(['7', true])
    expect(await keepHandshakes(w, buyer.seed, b.label), 'nothing more to add').toBe(0)
    expect((await readEntries(w, b.address)).map((e) => e.kind).sort()).toEqual(['report', 'review'])
  })

  test('a report comes only from a market profile, never from People', async () => {
    const { buyer, s } = await two()
    const people = { label: PEOPLE, address: (await mainKey(buyer.seed, PEOPLE)).address }
    const said = await check(w, people, 'report', { subject: s.address, ...REPORT }, buyer.profiles).then(() => null, (e: unknown) => (e instanceof Said ? [e.message, e.red] : e))
    expect(said).toEqual(['A report comes only from the profile that dealt with them.', true])
  })
})
