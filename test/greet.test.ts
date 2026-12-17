// The greeter (test/cast/greet.ts), the cast's unlist (test/cast/unlist.ts) and its refresh
// (test/cast/refresh.ts) on loopback, as the
// story runs: one host that takes gifts from two sponsors, two verifiers with keys of their own, the
// cast's ("Forest test people, not real") and a real one, and an index that counts both. Two test
// people, a student and a tutor, brought in as the cast brings people in, and three "real" people,
// checked by the real verifier, who each start a tutoring profile: Rosa a tutor's, posts a listing and
// replies with no handshake, as the app does today; Ben a tutor's, posts none and replies with one,
// as the app is about to. Each step is a
// test, in order, on what the one before left. Cleo starts a student's profile with no listing: an
// online tutor writes to her, offering, as a student writes to Ben, asking.

import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { folderIdOf } from '@foundationforest/hosts'
import * as keys from '@foundationforest/keys'
import { hex } from '@scure/base'

import {
  type Keeper,
  type Offer,
  type Opened,
  type Speaker,
  feedbackId,
  finishFaceCheck,
  giveHandshake,
  keepSignatures,
  newListingId,
  openFaceCheck,
  readConversation,
  readConversations,
  readFeedback,
  readHandshakes,
  readListings,
  readVerifier,
  redeemGift,
  refillStock,
  startFolder,
  startMarketProfile,
  takingTurns,
  withStock,
  writeListing,
  writeMessage,
  writeReview,
  writeStarted,
} from '../inside/index.ts'
import { chooseSender } from './cast/greet-choose.ts'
import { type Sponsor, sponsorOf } from './cast/greet-credits.ts'
import type { Memory } from './cast/greet-memory.ts'
import { ANSWER, FIRST, REVIEWS } from './cast/greet-words.ts'
import { type Greeter, startGreeter } from './cast/greet.ts'
import type { Live } from './cast/live.ts'
import { VERIFIER_NAME as CAST_NAME } from './cast/live.ts'
import { bringIn } from './cast/person.ts'
import { DROPPED, EVERY, type Person, castOf } from './cast/recipe.ts'
import { refresh } from './cast/refresh.ts'
import { unlist } from './cast/unlist.ts'
import { type Hosts, startHosts } from './host.ts'
import { type TestIndex, startIndex } from './index.ts'
import { VERIFIER_NAME, type Verifier, startVerifier, verifierSecret } from './verifier.ts'

const STANDARD = new URL('../standard/', import.meta.url)
const FILES: Record<string, Uint8Array> = Object.fromEntries(
  [['verification', 'verifiers/proof/verification/setup/verification']].flatMap(([name, at]) => ['wasm', 'zkey'].map((ext) => [`/${name}.${ext}`, readFileSync(new URL(`${at}.${ext}`, STANDARD))])),
)
const PLACE = { lat: '0', lon: '0' }

function memoryKeeper(): Keeper {
  let text: string | null = null
  const turn = takingTurns()
  return { update: (change) => turn(async () => void (text = (await change(text)) ?? text)) }
}

type Real = { seed: Uint8Array; keeper: Keeper; label: string; main: keys.MainKey; folder: string; profileId: string; me: Speaker; listing: string | null }

let hosts: Hosts
let host: string
let castVerifier: Verifier
let realVerifier: Verifier
let realOffer: Offer
let index: TestIndex
let setupServer: Server
let live: Live
let sponsor: Sponsor
let cast: Person[]
let student: Person
let tutor: Person
let dir: string
let file: string
/** The greeter's clock: moved on by the test, never back. */
let clock = Date.now()
const lines: string[] = []

/** What the steps leave for the next. */
const s: { rosa?: Real; ben?: Real; cleo?: Real; studentFolder?: string; tutorFolder?: string; chats?: Map<Real, Opened>; local?: Person } = {}

before(async () => {
  const castSecret = crypto.getRandomValues(new Uint8Array(32))
  sponsor = await sponsorOf(castSecret)
  const real = await verifierSecret()
  hosts = await startHosts(1, [real.sponsor, sponsor.publicKey])
  host = hosts.origins[0]!
  castVerifier = await startVerifier({ json: JSON.stringify({ secret: hex.encode(castSecret) }) }, host, { VERIFIER_NAME: CAST_NAME })
  realVerifier = await startVerifier(real, host)
  const castOffer = await readVerifier(castVerifier.address, { name: CAST_NAME })
  realOffer = await readVerifier(realVerifier.address, { name: VERIFIER_NAME })
  assert.notEqual(castOffer.face.key, realOffer.face.key)
  assert.equal(castOffer.gift?.sponsor, sponsor.publicKey, "the cast's sponsor key is the one the greeter tops up with")
  index = await startIndex([host], [{ key: castOffer.face.key, name: CAST_NAME }, { key: realOffer.face.key, name: VERIFIER_NAME }])
  setupServer = createServer((req, res) => {
    const body = FILES[req.url ?? '']
    if (body) res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
    else res.writeHead(404).end()
  })
  await new Promise<void>((resolve) => setupServer.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(setupServer.address() as AddressInfo).port}`
  const setup = { wasm: `${origin}/verification.wasm`, zkey: `${origin}/verification.zkey` }
  const keepers = new Map<string, Keeper>()
  live = {
    host,
    index: index.url,
    offer: castOffer,
    verifier: castVerifier,
    proving: { setup, mark: { isSet: () => false, set: () => undefined }, profiles: [host] },
    setups: { verification: setup, reports: setup, trust: setup },
    seedOf: (id) => keys.hkdf(castSecret, `cast/person/${id}`, 32),
    keeperOf(id) {
      if (!keepers.has(id)) keepers.set(id, memoryKeeper())
      return keepers.get(id)!
    },
    stop: async () => undefined,
  }
  cast = castOf(1, () => PLACE, new Date()).people
  student = cast.find((p) => p.id === 'online/student-01')!
  tutor = cast.find((p) => p.id === 'online/tutor-01')!
  dir = mkdtempSync(join(tmpdir(), 'forest-greeter-'))
  file = join(dir, 'greeter.json')
})
after(async () => {
  await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
  await index?.stop()
  await castVerifier?.stop()
  await realVerifier?.stop()
  await hosts?.stop()
  await new Promise<void>((resolve) => setupServer.close(() => resolve()))
  rmSync(dir, { recursive: true, force: true })
})

/** A greeter on the test's clock, with the two test people, a keeper of their own for each (the service's, not the cast's), and `send`. */
const greeterKeepers = new Map<string, Keeper>()
function greeter(send: boolean, people: readonly Person[] = [student, tutor], at = file): Promise<Greeter> {
  return startGreeter({
    host,
    index: index.url,
    testKey: live.offer!.face.key,
    sponsor,
    people,
    placeOf: () => PLACE,
    seedOf: live.seedOf,
    keeperOf(id) {
      if (!greeterKeepers.has(id)) greeterKeepers.set(id, memoryKeeper())
      return greeterKeepers.get(id)!
    },
    file: at,
    send,
    now: () => clock,
    log: (line) => lines.push(line),
  })
}

/** A real person: a face check at the real verifier, a tutoring profile `label` with its proof, and a listing where `listing`. */
async function realPerson(face: string, listing: boolean, label = 'tutoring/tutor'): Promise<Real> {
  const seed = keys.newSeed()
  const keeper = memoryKeeper()
  const { check } = await openFaceCheck(seed, realOffer)
  realVerifier.face(check.sessionId, face)
  const done = await finishFaceCheck(seed, realOffer, check)
  await redeemGift(seed, done.gift as { host: string; ticket: string; salt: string }, [host])
  await startFolder(await keys.mainKey(seed, ''), '', { hosts: [host] })
  await keepSignatures(seed, realOffer, [done.signature], [host])
  await refillStock(seed, keeper, host)
  const started = await startMarketProfile(seed, keeper, label, [host], live.proving)
  assert.deepEqual([started.proofs, started.owed], [[realOffer.face.key], null])
  await writeStarted(seed, [{ label, hosts: [host] }], [host])
  const id = listing ? newListingId() : null
  if (id) await writeListing(seed, keeper, label, id, { body: { title: 'Maths for secondary school', subjects: ['maths'], levels: ['secondary'], mode: ['online'], price: { amount: '30', currency: 'EUR', per: 'hour' } } }, [host])
  const main = await keys.mainKey(seed, label)
  return { seed, keeper, label, main, folder: folderIdOf(main.publicKey), profileId: await keys.profileId(seed, label), me: { ...started.app, hosts: [host] }, listing: id }
}

/** What the test person wrote to `real`, and the test person's handshakes that hold for them, as `real` reads the conversation. */
async function seen(real: Real): Promise<{ texts: (string | undefined)[]; handshakes: number }> {
  const opened = await readConversation(real.me, s.chats!.get(real)!)
  return { texts: opened.messages.filter((m) => m.folder === s.studentFolder).map((m) => m.shown.text), handshakes: opened.handshakes.length }
}

/** The test person's reviews of `real`. */
async function reviewsOf(real: Real) {
  return (await readFeedback(await live.seedOf(student.id), student.labels[0]!, [host])).reviews.filter((r) => r.id === feedbackId(real.folder))
}

const reply = (real: Real, text: string) => withStock(real.seed, real.keeper, (pieces, reach) => writeMessage(real.me, s.chats!.get(real)!, { text }, pieces, reach))
const shake = async (real: Real, text?: string) => {
  const opened = await readConversation(real.me, s.chats!.get(real)!)
  return withStock(real.seed, real.keeper, (pieces, reach) => giveHandshake(real.me, real.main, opened, text === undefined ? {} : { text }, pieces, reach))
}
const fails = () => lines.filter((l) => l.startsWith('fail'))
const short = (real: Real) => real.profileId.slice(0, 12)

test('1. two test people are brought in; three real people, checked by another verifier, start tutoring profiles, one with a listing', async () => {
  await bringIn(live, student)
  await bringIn(live, tutor)
  s.studentFolder = folderIdOf((await keys.mainKey(await live.seedOf(student.id), student.labels[0]!)).publicKey)
  s.tutorFolder = folderIdOf((await keys.mainKey(await live.seedOf(tutor.id), tutor.labels[0]!)).publicKey)
  s.rosa = await realPerson('rosa', true)
  s.ben = await realPerson('ben', false)
  s.cleo = await realPerson('cleo', false, 'tutoring/student')
  await index.pass()
})

test('2. a test person is never greeted: one the greeter does not know is skipped by its key alone', async () => {
  const blind = await greeter(false, [], join(dir, 'blind.json'))
  await blind.round()
  assert.deepEqual(blind.memory.skipped, {
    [await keys.profileId(await live.seedOf(student.id), student.labels[0]!)]: 'it counts only under the test key',
    [await keys.profileId(await live.seedOf(tutor.id), tutor.labels[0]!)]: 'it counts only under the test key',
    [s.rosa!.profileId]: 'no test person deals in tutoring/tutor',
    [s.ben!.profileId]: 'no test person deals in tutoring/tutor',
    [s.cleo!.profileId]: 'no test person deals in tutoring/student',
  })
  assert.ok(!existsSync(join(dir, 'blind.json')), 'with send off, no file is written')
})

test('3. with GREET=off the greeter says whom it would greet, once, and sends and writes nothing', async () => {
  const { rosa, ben, cleo } = s as Required<typeof s>
  const off = await greeter(false)
  await off.round()
  assert.deepEqual(Object.keys(off.memory.seen).sort(), [rosa.profileId, ben.profileId, cleo.profileId].sort(), 'only the real profiles are seen: the test people are known by their folders')
  await off.round()
  assert.deepEqual(lines.filter((l) => l.startsWith('would greet')).sort(), [
    `would greet ${short(ben)} tutoring/tutor from online/student-01 (tutoring/student) about the sender's listing`,
    `would greet ${short(cleo)} tutoring/student from online/tutor-01 (tutoring/tutor) about the sender's listing`,
    `would greet ${short(rosa)} tutoring/tutor from online/student-01 (tutoring/student) about their listing`,
  ].sort())
  assert.ok(!existsSync(file), 'no memory written')
  for (const real of [rosa, ben, cleo]) assert.equal((await readConversations(real.me)).conversations.length, 0, 'nothing sent')
})

/** A sender's line about a listing that teaches or asks for maths alone: the one test person's listing, and Rosa's, are maths. */
const maths = (label: string) => FIRST[label]!.own.find(([, when]) => when?.subjects === 'maths' && Object.keys(when).length === 1)![0]

test('4. on the first round after a profile counts, one message carrying the test person’s handshake, from a test person topped up first: a request to a tutor, an offer to a student, each naming a listing, never a welcome', async () => {
  const { rosa, ben, cleo } = s as Required<typeof s>
  const profiles = folderIdOf((await keys.mainKey(await live.seedOf(student.id), '')).publicKey)
  // The service's stock is its own, and the Profiles folder's balance is spent: only a top-up pays.
  hosts.empty(profiles)
  // A test person never brought in, whom the choice would take first: passed over. Each one tried
  // is weighed against the one test person's draw, which is low one time in n for n tried, so a fixed
  // 20 found none one run in 21: up to a million are tried, which fails one run in a million.
  const found = { folder: rosa.folder, id: rosa.listing!, label: rosa.label, body: null }
  let ghost: Person | undefined
  for (let n = 80; !ghost && n < 1_000_080; n++) {
    const p: Person = { id: `online/student-${n}`, kind: 'asker', labels: ['tutoring/student'], listings: [] }
    if (chooseSender([p, student], () => PLACE, new Map(), rosa.profileId, rosa.label, found, () => '')?.sender.id === p.id) ghost = p
  }
  assert.ok(ghost, 'a test person the choice takes before the one brought in')
  const on = await greeter(true, [ghost, student, tutor])
  await on.round()
  assert.deepEqual(Object.keys(on.memory.greeted).sort(), [rosa.profileId, ben.profileId, cleo.profileId].sort(), 'all three on the first round')
  for (const [real, sender] of [[rosa, student], [ben, student], [cleo, tutor]] as const) assert.deepEqual([on.memory.greeted[real.profileId]!.sender, on.memory.greeted[real.profileId]!.start], [sender.id, 'done'])
  assert.deepEqual(lines.filter((l) => l.startsWith('pass over')), [`pass over ${ghost.id}: ${host} holds no tutoring/student of theirs`])
  assert.ok(lines.includes('top up online/student-01: 10 credits into their Profiles folder'), lines.filter((l) => l.startsWith('top up')).join('; '))
  assert.ok(hosts.holds(profiles) > 0, 'the top-up is in their Profiles folder')
  const greeted = lines.filter((l) => l.startsWith('greeted '))
  assert.equal(greeted.length, 3)
  for (const line of greeted) assert.match(line, /^greeted \S+, \d+ s after its start$/)
  await on.round()
  assert.deepEqual(fails(), [])

  s.chats = new Map()
  for (const [real, from, text, listing] of [
    [rosa, s.studentFolder, maths('tutoring/student'), { folder: rosa.folder, id: rosa.listing }],
    [ben, s.studentFolder, maths('tutoring/student'), { folder: s.studentFolder, id: student.listings[0]!.id }],
    [cleo, s.tutorFolder, maths('tutoring/tutor'), { folder: s.tutorFolder, id: tutor.listings[0]!.id }],
  ] as const) {
    const { conversations } = await readConversations(real.me)
    assert.equal(conversations.length, 1)
    const [c] = conversations
    s.chats.set(real, c!)
    assert.equal(c!.starter, from)
    assert.deepEqual(c!.messages.map((m) => [m.folder, m.shown.text, m.shown.listing]), [[from, text, listing]])
    assert.ok(text.endsWith(' (test)') && !/welcome/i.test(text), text)
    assert.equal(c!.messages[0]!.handshake?.holds, true, 'the first message carries the test person’s handshake, and it holds')
    assert.deepEqual(c!.handshakes.map((h) => h.number), [c!.messages[0]!.number])
  }
})

test('5. a reply with no handshake gets one answer and no review, until one holds; a second reply gets nothing', async () => {
  const rosa = s.rosa!
  await reply(rosa, 'Hi! Yes, it is open.')
  const on = await greeter(true)
  await on.round()
  assert.deepEqual(await seen(rosa), { texts: [maths('tutoring/student'), ANSWER], handshakes: 1 })
  assert.deepEqual(await reviewsOf(rosa), [], 'no handshake of hers holds: no review')
  await reply(rosa, 'When would you like to start?')
  clock += 60_000
  await on.round()
  await on.round()
  assert.deepEqual(await seen(rosa), { texts: [maths('tutoring/student'), ANSWER], handshakes: 1 })
  assert.deepEqual(await reviewsOf(rosa), [])
  const record = on.memory.greeted[rosa.profileId]!
  assert.deepEqual([record.answer, record.review], ['done', undefined])
  assert.deepEqual(fails(), [])
})

test("6. the real person's review of the test person is written with the greeting's handshake", async () => {
  const rosa = s.rosa!
  const opened = await readConversation(rosa.me, s.chats!.get(rosa)!)
  const trusted = [{ key: live.offer!.face.key, name: CAST_NAME }, { key: realOffer.face.key, name: VERIFIER_NAME }]
  const written = await writeReview({ seed: rosa.seed, label: rosa.label, me: rosa.me, credits: rosa.keeper, trusted }, opened, { score: '9', text: 'Quick to answer. (test)' })
  const given = await readHandshakes({ folder: rosa.folder }, s.chats!.get(rosa)!)
  assert.deepEqual(given.handshakes.map((h) => h.number), [opened.messages[0]!.number], 'the one handshake is the greeting’s')
  assert.equal(written.handshake.handshake, given.handshakes[0]!.handshake.handshake)
  assert.ok(written.sent.took.includes(host))
})

test('7. once her handshake holds, one review of her, about her listing, carrying it; a second handshake gets nothing', async () => {
  const rosa = s.rosa!
  await shake(rosa)
  const on = await greeter(true)
  await on.round()
  const [review, ...more] = await reviewsOf(rosa)
  assert.equal(more.length, 0)
  const theirs = await readHandshakes({ folder: s.studentFolder! }, s.chats!.get(rosa)!)
  const body = review!.body as { score: string; text: string; listing: unknown; handshake: string }
  assert.ok(['8', '9', '10'].includes(body.score), body.score)
  assert.ok(REVIEWS['tutoring/student']!.includes(body.text), body.text)
  assert.deepEqual(body.listing, { folder: rosa.folder, id: rosa.listing })
  assert.equal(body.handshake, theirs.handshakes.at(-1)!.handshake.handshake)
  assert.equal(review!.why, null, 'it fits the format')

  await shake(rosa, 'Thanks')
  await on.round()
  assert.deepEqual((await reviewsOf(rosa)).map((r) => r.time), [review!.time])
  assert.deepEqual(await seen(rosa), { texts: [maths('tutoring/student'), ANSWER], handshakes: 1 }, 'no second answer')
  assert.equal(on.memory.greeted[rosa.profileId]!.review, 'done')
  assert.deepEqual(fails(), [])
})

test('8. a first reply that carries a handshake gets one answer and one review at once, about the test person’s own listing, the one the first message named, where they have none', async () => {
  const ben = s.ben!
  await shake(ben, 'Hi, how does this work?')
  const on = await greeter(true)
  await on.round()
  assert.deepEqual(await seen(ben), { texts: [maths('tutoring/student'), ANSWER], handshakes: 1 })
  const [review, ...more] = await reviewsOf(ben)
  assert.equal(more.length, 0)
  const theirs = await readHandshakes({ folder: s.studentFolder! }, s.chats!.get(ben)!)
  const body = review!.body as { text: string; listing: unknown; handshake: string }
  assert.ok(REVIEWS['tutoring/student']!.includes(body.text), body.text)
  assert.deepEqual([body.listing, body.handshake], [{ folder: s.studentFolder, id: student.listings[0]!.id }, theirs.handshakes[0]!.handshake.handshake])
  assert.deepEqual(fails(), [])
})

test('9. a restart greets, answers and reviews nobody again, also where it stopped mid-step', async () => {
  const { rosa, ben } = s as Required<typeof s>
  const state = async () => ({ rosa: await seen(rosa), ben: await seen(ben), reviews: [(await reviewsOf(rosa)).map((r) => r.time), (await reviewsOf(ben)).map((r) => r.time)] })
  const before = await state()
  const again = await greeter(true)
  await again.round()
  clock += 60_000
  await again.round()
  assert.deepEqual(await state(), before)

  // Each step written down as under way, as a stop before its outcome was saved leaves it.
  const memory = JSON.parse(readFileSync(file, 'utf8')) as Memory
  for (const real of [rosa, ben]) Object.assign(memory.greeted[real.profileId]!, { start: 'sending', answer: 'sending', review: 'sending' })
  writeFileSync(file, JSON.stringify(memory))
  const resumed = await greeter(true)
  await resumed.round()
  await resumed.round()
  assert.deepEqual(await state(), before)
  for (const real of [rosa, ben]) {
    const record = resumed.memory.greeted[real.profileId]!
    assert.deepEqual([record.start, record.answer, record.review], ['done', 'done', 'done'])
  }
  assert.deepEqual(fails(), [])
  assert.equal(lines.filter((l) => l.startsWith('top up online/student-01')).length, 1, 'one top-up of the student in the whole story')
  for (const words of ['Yes, it is open', 'When would you like', 'Quick to answer', 'Thanks', 'how does this work']) assert.ok(!lines.some((l) => l.includes(words)), `the log holds no word a real person wrote: ${words}`)
})

test('10. unlist removes only the cast’s listings in the markets named, and nothing the second time', async () => {
  const rosa = s.rosa!
  // A local as the cast was first played, with its two listings, one in a market since dropped, and
  // only those two profiles; unlisted, as ./cast.sh unlist does, from the cast of that market alone.
  const market = (label: string) => label.split('/')[0]!
  const recipe = castOf(1, () => PLACE, new Date(), EVERY).people.find((p) => p.id.endsWith('/local-1'))!
  const local: Person = { ...recipe, labels: [...new Set(recipe.listings.map((l) => l.label))] }
  assert.equal(local.labels.length, 2)
  await bringIn(live, local)
  s.local = local
  const named = local.listings.map((l) => market(l.label)).find((m) => DROPPED.includes(m))!
  const other = local.listings.map((l) => market(l.label)).find((m) => m !== named)!
  assert.ok(named && other && !DROPPED.includes(other), local.labels.join(' '))
  assert.equal(cast.find((p) => p.id === local.id)?.listings.some((l) => market(l.label) === named), false, 'the cast played now lists nothing there')
  const unlisting = castOf(1, () => PLACE, new Date(), [named]).people.find((p) => p.id === local.id)!
  assert.deepEqual(unlisting.listings.map((l) => l.id), local.listings.filter((l) => market(l.label) === named).map((l) => l.id), 'the cast of that market finds the listing as it was')
  const listed = async (who: Person | Real, label: string) => {
    const seed = 'id' in who ? await live.seedOf(who.id) : who.seed
    return (await readListings(seed, label, [host])).listings.map((l) => l.id)
  }

  const labelIn = (m: string) => local.labels.find((l) => market(l) === m)!
  assert.equal(await unlist(live, unlisting, [named]), 1)
  assert.equal(await unlist(live, student, ['tutoring']), 1)
  assert.deepEqual(await listed(local, labelIn(named)), [])
  assert.deepEqual(await listed(local, labelIn(other)), local.listings.filter((l) => market(l.label) === other).map((l) => l.id), 'its listing in a market not named stays')
  assert.deepEqual(await listed(student, student.labels[0]!), [])
  assert.deepEqual(await listed(rosa, rosa.label), [rosa.listing], 'a real person’s listing in a market named stays')
  assert.deepEqual([await unlist(live, unlisting, [named]), await unlist(live, student, ['tutoring'])], [0, 0])
})

test('11. refresh writes a listing again at its own id where its words changed, and nothing where they did not, nor where the folder lacks it; with all, as --mix does, it writes it again anyway, first on Newest', async () => {
  // The local of the step before still lists in the market not named, as the recipe first wrote it;
  // its listing in the market named was removed there.
  const local = s.local!
  const kept = local.listings.filter((l) => !DROPPED.includes(l.label.split('/')[0]!))
  assert.equal(kept.length, 1)
  const listing = kept[0]!
  const read = async () => (await readListings(await live.seedOf(local.id), listing.label, [host])).listings.find((l) => l.id === listing.id)!
  const first = await read()
  assert.deepEqual(await refresh(live, local), { written: 0, same: 1, missing: 1 }, 'as the recipe wrote it, nothing is written')
  assert.equal((await read()).time, first.time)

  // The recipe's words change: a new title, and the answers it names.
  const reworded = { ...listing, body: { ...listing.body, title: 'A new title (test)' } }
  const renamed: Person = { ...local, listings: local.listings.map((l) => (l.id === listing.id ? reworded : l)) }
  assert.deepEqual(await refresh(live, renamed), { written: 1, same: 0, missing: 1 })
  const after = await read()
  assert.equal(after.id, listing.id, 'at its own id, so a review that names it still finds it')
  assert.equal((after.body as { title: string }).title, 'A new title (test)')
  assert.equal(after.why, null)
  assert.ok(after.time > first.time)
  assert.deepEqual(after.files, first.files, 'its photo is the same file')
  assert.deepEqual(await refresh(live, renamed), { written: 0, same: 1, missing: 1 }, 'a second time writes nothing')
  assert.equal((await read()).time, after.time)

  assert.deepEqual(await refresh(live, renamed, true), { written: 1, same: 0, missing: 1 })
  const again = await read()
  assert.deepEqual([again.id, again.body, again.files], [listing.id, after.body, first.files], 'the same words, id and photo')
  assert.ok(again.time > after.time)
  await index.pass()
  const newest = (await (await fetch(`${index.url}/v1/listings?side=requests`)).json()) as { listings: { id: string }[] }
  assert.equal(newest.listings[0]?.id, listing.id, 'first on Newest')
})
