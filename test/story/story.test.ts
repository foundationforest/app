// One story, end to end, run by ./story.sh against every repo's main (or the pins, with `pins`), so
// a break where two repos meet shows before a pin moves. Two strangers, Ana and Ben, each on a
// device of their own: each gets in with a seed, takes the face check at the verifier through its
// own stand-ins for Didit (test/verifier.ts), keeps its signature in their Profiles folder, buys
// their stock and starts a market profile in tutoring, with its verification proof. Ana posts a
// listing; Ben finds it at the index (test/story/index.ts) by searching; Ben writes to Ana about it
// and Ana gives a handshake; Ben writes a review of Ana from the conversation, carrying that
// handshake; the review counts at the index. Ben's app makes Ben's proofs on the index's lists when
// they are due, People's first, then the market profile's once the trust list holds Ben, an hour
// apart, as the app spaces its own writes; the story moves the one clock of this process on for
// those hours, never back. Then the review, weighed by Ben's voice, gives Ana a rating in the
// index's search.
//
// Each step is its own test, in order, and says which step it needs: a step that breaks names the
// seam, and the steps after it say they could not run; where a step can go on another way, as
// another app would, it does, so one break does not hide the next. What the app does, the app's own
// functions do. What it does not do yet, finding at an index, is done with the index's own API. The app's own tests cover each part on its own, against the pins: this one is only the
// parts together, on main.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { signText } from '@foundationforest/conversations'
import { type Body, folderIdOf } from '@foundationforest/hosts'
import { type MainKey, newSeed, profileId } from '@foundationforest/keys'
import * as keys from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import {
  type Conversation,
  type Keeper,
  type Offer,
  PEOPLE,
  type Speaker,
  feedbackId,
  finishFaceCheck,
  giveHandshake,
  keepSignatures,
  makeVerificationProofs,
  newListingId,
  newestHandshake,
  openFaceCheck,
  proveDue,
  readConversations,
  readVerifier,
  redeemGift,
  refillStock,
  startConversation,
  startFolder,
  startMarketProfile,
  takingTurns,
  withStock,
  writeListing,
  writePaid,
  writeReview,
  writeStarted,
} from '../../inside/index.ts'
import { shapes } from '../../inside/markets.ts'
import { type Hosts, startHosts } from '../host.ts'
import { VERIFIER_NAME, type Verifier, startVerifier, verifierSecret } from '../verifier.ts'
import { type Index, startIndex } from './index.ts'

const STANDARD = new URL('../../standard/', import.meta.url)
const FILES: Record<string, Uint8Array> = Object.fromEntries(
  [
    ['verification', 'verifiers/proof/verification/setup/verification'],
    ['reports', 'indexes/proof/reports/setup/reports'],
    ['trust', 'indexes/proof/trust/setup/trust'],
  ].flatMap(([name, at]) => ['wasm', 'zkey'].map((ext) => [`/${name}.${ext}`, readFileSync(new URL(`${at}.${ext}`, STANDARD))])),
)
const HOUR = 3_600_000

/**
 * The clock this process reads, the host's, the index's and the apps' alike: real time, moved on by
 * step 7 for the hours the app waits between its own writes, never back. Set before anything starts.
 */
const real = Date.now
let ahead = 0
Date.now = () => real() + ahead

let hosts: Hosts
let host: string
let verifier: Verifier
let offer: Offer
let index: Index
let setupServer: Server
let setup: { wasm: string; zkey: string }
let setups: { verification: { wasm: string; zkey: string }; reports: { wasm: string; zkey: string }; trust: { wasm: string; zkey: string } }

before(async () => {
  const secret = await verifierSecret()
  hosts = await startHosts(1, [secret.sponsor])
  host = hosts.origins[0]!
  verifier = await startVerifier(secret, host)
  offer = await readVerifier(verifier.address, { name: VERIFIER_NAME })
  index = await startIndex([host], [{ key: offer.face.key, name: VERIFIER_NAME, confidence: 75 }])
  setupServer = createServer((req, res) => {
    const body = FILES[req.url ?? '']
    if (body) res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
    else res.writeHead(404).end()
  })
  await new Promise<void>((resolve) => setupServer.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(setupServer.address() as AddressInfo).port}`
  const at = (name: string) => ({ wasm: `${origin}/${name}.wasm`, zkey: `${origin}/${name}.zkey` })
  setup = at('verification')
  setups = { verification: setup, reports: at('reports'), trust: at('trust') }
})
after(async () => {
  // snarkjs's curve keeps its threads: ended here, as the app's own proof tests end them.
  await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
  await index?.stop()
  await verifier?.stop()
  await hosts?.stop()
  await new Promise<void>((resolve) => setupServer.close(() => resolve()))
  Date.now = real
})

/** A keeper in memory, as a page's storage is, each change in its turn. */
function memoryKeeper(): Keeper {
  let text: string | null = null
  const turn = takingTurns()
  return { update: (change) => turn(async () => void (text = (await change(text)) ?? text)) }
}

type Person = { name: string; seed: Uint8Array; keeper: Keeper; label: string; main: MainKey; folder: string; profileId: string; me: Speaker }

/** What each step leaves for the next. */
const story: {
  ana?: Person
  ben?: Person
  listing?: { folder: string; id: string; title: string }
  found?: { folder: string; id: string; hosts: string[] }
  conversation?: Conversation
  handshake?: { bytes: string; by: 'the app' | 'hand' }
  review?: string
  trusted?: true
} = {}

/** The step `name` ran: its result, or the steps after it say they could not run. */
function needs<K extends keyof typeof story>(key: K, step: string): NonNullable<(typeof story)[K]> {
  const v = story[key]
  assert.ok(v, `not run: it needs "${step}", which broke`)
  return v as NonNullable<(typeof story)[K]>
}

/**
 * A stranger: a new seed; the face check at the verifier, as Didit's stand-in passes `face`; the
 * gift redeemed and the Profiles folder started with it, the signature kept there; the stock bought
 * from its balance; the market profile `label` started, funded from the stock, and listed; and its
 * verification proof made from the signature and kept in its folder.
 */
async function stranger(name: string, label: string): Promise<Person> {
  const seed = newSeed()
  const keeper = memoryKeeper()
  const { check } = await openFaceCheck(seed, offer)
  verifier.face(check.sessionId, name)
  const done = await finishFaceCheck(seed, offer, check)
  assert.ok(done.gift, 'the face check gives its gift of credits')
  await redeemGift(seed, done.gift as { host: string; ticket: string; salt: string }, [host])
  const profiles = await keys.mainKey(seed, '')
  await startFolder(profiles, '', { hosts: [host] })
  await keepSignatures(seed, offer, [done.signature], [host])
  const { bought } = await refillStock(seed, keeper, host)
  assert.ok(bought > 0, 'the stock is bought from the gift')
  const started = await startMarketProfile(seed, keeper, label, [host])
  // Listed in the Profiles folder, as the screens list a profile they start (screens/flows/profiles.ts).
  await writeStarted(seed, [{ label, hosts: [host] }], [host])
  const made = await makeVerificationProofs(seed, keeper, label, [host], { setup, mark: { isSet: () => false, set: () => undefined }, profiles: [host] })
  assert.deepEqual(made.made, [offer.face.key], 'its proof made from the face signature')
  const main = await keys.mainKey(seed, label)
  return { name, seed, keeper, label, main, folder: folderIdOf(main.publicKey), profileId: await profileId(seed, label), me: { ...started.app, hosts: [host] } }
}

test('1. two strangers each get in, take the face check, buy their stock and start a market profile with its proof', async () => {
  story.ana = await stranger('ana', 'tutoring/tutor')
  story.ben = await stranger('ben', 'tutoring/student')
  assert.notEqual(story.ana.profileId, story.ben.profileId)
})

test('2. Ana posts a listing', async () => {
  const ana = needs('ana', '1. two strangers')
  const id = newListingId()
  const title = 'Maths for secondary school'
  const body = { title, subjects: ['maths'], levels: ['secondary'], mode: ['online'], price: { amount: '30', currency: 'EUR', per: 'hour' } }
  const written = await writeListing(ana.seed, ana.keeper, ana.label, id, { body }, [host])
  assert.equal(written.entries[0]!.fields.path, `listing/${id}`)
  story.listing = { folder: ana.folder, id, title }
})

test('3. Ben finds it at the index, by searching tutoring offers for maths; its folder counts as a verified profile', async () => {
  const listing = needs('listing', '2. Ana posts a listing')
  const ana = needs('ana', '1. two strangers')
  await index.pass()
  const folder = await index.get(`/v1/folders/${listing.folder}`)
  assert.equal(folder.status, 200)
  assert.deepEqual([folder.body.counts, folder.body.why, folder.body.profileId], [true, null, ana.profileId], `Ana's folder counts at the index; it says: ${JSON.stringify(folder.body)}`)
  const search = await index.get('/v1/listings?market=tutoring&side=offers&q=maths')
  assert.equal(search.status, 200, JSON.stringify(search.body))
  const hit = search.body.listings.find((l: { folder: string; id: string }) => l.folder === listing.folder && l.id === listing.id)
  assert.ok(hit, `the search finds Ana's listing; it gave ${JSON.stringify(search.body.listings.map((l: { id: string }) => l.id))}; the listing says ${JSON.stringify((await index.get(`/v1/listings/${listing.folder}/${listing.id}`)).body)}`)
  assert.deepEqual([hit.listed, hit.profileId, hit.role, hit.body.title], [true, ana.profileId, 'tutor', listing.title])
  story.found = { folder: hit.folder, id: hit.id, hosts: folder.body.profile.hosts }
})

test('4. Ben writes to Ana about the listing, and Ana gives a handshake that holds for Ben', async () => {
  const found = needs('found', '3. Ben finds it at the index')
  const ana = needs('ana', '1. two strangers')
  const ben = needs('ben', '1. two strangers')
  const started = await withStock(ben.seed, ben.keeper, (pieces, reach) => startConversation(ben.me, { folder: found.folder, hosts: found.hosts }, { text: 'Can we start Thursday at 5?', listing: { folder: found.folder, id: found.id } }, pieces, reach))
  story.conversation = started.conversation
  const [atAna] = (await readConversations(ana.me)).conversations
  assert.ok(atAna, 'Ana sees the conversation')
  assert.equal(atAna.messages[0]!.shown.text, 'Can we start Thursday at 5?')

  try {
    await withStock(ana.seed, ana.keeper, (pieces, reach) => giveHandshake(ana.me, ana.main, atAna, { text: 'Deal.' }, pieces, reach))
  } catch (err) {
    // The review steps still run with a handshake as the shapes on main define it, signed by Ana's
    // main key by hand, so a break here does not hide one at the index.
    story.handshake = { bytes: b64u.encode(signText({ v: 1, folder: ana.folder, time: Date.now(), handshake: { folder: ben.folder } }, (bytes) => keys.signMain(ana.main, bytes)).bytes), by: 'hand' }
    throw err
  }
  const [atBen] = (await readConversations(ben.me)).conversations
  const holding = newestHandshake(atBen!)
  assert.ok(holding, `Ben reads Ana's handshake as holding; the messages say ${JSON.stringify(atBen!.messages.map((m) => m.handshake))}`)
  story.handshake = { bytes: holding.handshake, by: 'the app' }
})

test("5. Ben writes a review of Ana from their conversation, about the listing, carrying Ana's handshake", async () => {
  const handshake = needs('handshake', '4. the handshake')
  const conversation = needs('conversation', '4. the conversation')
  const found = needs('found', '3. Ben finds it at the index')
  const ana = needs('ana', '1. two strangers')
  const ben = needs('ben', '1. two strangers')
  const review = { score: '9', text: 'Clear and patient.', listing: { folder: found.folder, id: found.id } }
  try {
    const written = await writeReview({ seed: ben.seed, label: ben.label, me: ben.me, credits: ben.keeper, trusted: [{ key: offer.face.key, name: 'the Forest verifier' }] }, conversation, review)
    assert.deepEqual(written.subject, { profileId: ana.profileId }, 'about Ana, by her profile id')
    assert.deepEqual(written.sent.took, [host])
    story.review = written.entries[0]!.fields.path
  } catch (err) {
    // The index steps still run with the review written by hand, as another app would, carrying the
    // handshake step 4 left, so a break here does not hide one at the index.
    const body = { subject: { profileId: ana.profileId }, ...review, handshake: handshake.bytes }
    assert.equal(shapes.checkEntry(ben.label, 'review', body), null, 'the review written by hand fits the shapes')
    const path = `review/${feedbackId(ana.folder)}`
    const paid = await writePaid(ben.seed, ben.keeper, ben.label, [{ path, body: body as Body }], [], [host])
    assert.deepEqual(paid.sent.took, [host], `the host took the review written by hand: ${JSON.stringify(paid.sent)}`)
    story.review = path
    throw err
  }
})

test("6. the review counts at the index: it reads review/, and Ana's profile holds Ben's review", async () => {
  const review = needs('review', '5. Ben writes a review')
  const ben = needs('ben', '1. two strangers')
  await index.pass()
  const about = await index.get('/')
  assert.ok(about.body.paths.includes('review/<id>'), `the index reads reviews; it reads only ${JSON.stringify(about.body.paths)}`)
  const folder = await index.get(`/v1/folders/${ben.folder}`)
  assert.ok(!folder.body.ignored.some((i: { path: string }) => i.path === review), `Ben's review counts; the index says ${JSON.stringify(folder.body.ignored)}`)
})

test("7. Ben's app makes Ben's proofs on the index's lists when they are due: People with its reports proof, then, an hour later and once the trust list holds Ben, the market profile's trust proof; the index shows Ben's trust", async () => {
  needs('review', '5. Ben writes a review')
  const ben = needs('ben', '1. two strangers')
  const settings = { hosts: [host], index: index.url, setups, mark: { isSet: () => false, set: () => undefined } }
  // An hour on: the quiet after Ben's stock was bought is over.
  ahead += HOUR
  const first = await proveDue(ben.seed, ben.keeper, settings)
  assert.deepEqual(first.wrote, { label: PEOPLE, how: 'proved' }, `People started with its reports proof; the call gave ${JSON.stringify(first)}, the index says ${JSON.stringify((await index.get('/')).body.signings)}`)
  await index.pass()
  // An hour on again: the app's own writes at a host go an hour apart.
  ahead += HOUR
  const second = await proveDue(ben.seed, ben.keeper, settings)
  assert.deepEqual(second.wrote, { label: ben.label, how: 'proved' }, `the market profile's trust proof; the call gave ${JSON.stringify(second)}, the index says ${JSON.stringify((await index.get('/')).body.signings)}`)
  await index.pass()
  const shown = await index.get(`/v1/profiles/${ben.profileId}`)
  assert.equal(typeof shown.body.trust, 'number', `Ben's trust at the index; it says ${JSON.stringify(shown.body)}`)
  story.trusted = true
})

test("8. the review shows in search: Ana's listing carries Ana's rating from Ben's review, weighed by Ben's voice", async () => {
  needs('review', '5. Ben writes a review')
  needs('trusted', "7. Ben's proofs on the index's lists")
  const listing = needs('listing', '2. Ana posts a listing')
  const search = await index.get('/v1/listings?market=tutoring&side=offers&q=maths')
  const hit = search.body.listings.find((l: { id: string }) => l.id === listing.id)
  assert.ok(hit, 'the search still finds the listing')
  assert.deepEqual(hit.by?.rating, { value: 9, count: 1 }, `Ana's rating from Ben's 9; the listing's numbers are ${JSON.stringify(hit.by)}`)
})
