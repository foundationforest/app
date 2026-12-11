// The checks (inside/checks.ts), against verifier-next on loopback with its own stand-ins for Didit
// and Stripe (test/verifier-next.ts), beside host-next (test/host-next.ts), which takes the
// verifier's gifts. The face path and the ID path, each kept between steps as plain JSON, as across a
// reload; a gift redeemed into the Profiles folder's balance before the folder exists, and the folder
// then started with it; each signature kept locked there, only one that checks, and read back by a
// second device; face_kept, answered by what the verifier holds; deleting a face and undoing it; and
// the verifier's refusals, each by its own code. After each test, every profile entry the inside sent goes through the
// standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf, readAll } from '@foundationforest/hosts'
import { newSeed, verifierNumber } from '@foundationforest/keys'

import {
  NotStarted,
  NotTaken,
  type Offer,
  VerifierSaid,
  type VerifierSignature,
  cancelIdCheck,
  deleteFace,
  finishFaceCheck,
  finishIdCheck,
  keepSignature,
  keptSignatures,
  numberAt,
  openFaceCheck,
  openIdCheck,
  payIdCheck,
  readVerifier,
  redeemGift,
  startFolder,
  undoDeleteFace,
  verifierHolds,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host-next.ts'
import { type Verifier, startVerifierNext, verifierSecret } from './verifier-next.ts'
import { checkEverySent, newMain, reachOf } from './world.ts'

let hosts: Hosts
let verifier: Verifier
let host: string
let offer: Offer
before(async () => {
  const secret = await verifierSecret()
  hosts = await startHosts(1, [secret.sponsor])
  host = hosts.origins[0]!
  verifier = await startVerifierNext(secret, host)
  offer = await readVerifier(verifier.address)
})
after(async () => {
  await verifier.stop()
  await hosts.stop()
})
afterEach(checkEverySent)

/** A credit, in the millionths a balance counts. */
const CREDIT = 1_000_000
const HOUR = 3_600_000

/** What the caller keeps between steps, through a reload: plain JSON. */
const reloaded = <T>(kept: T): T => JSON.parse(JSON.stringify(kept))
/** The verifier's refusal by this code. */
const said = (code: string) => (err: unknown) => err instanceof VerifierSaid && err.code === code
/** A signature as the verifier gives it back later: without its facts list. */
const bare = ({ factList: _, ...signature }: VerifierSignature): VerifierSignature => signature

test('what a verifier offers: its name, its keys and their facts, its texts, the strong way’s countries, and its gifts at its host', async () => {
  assert.equal(offer.address, verifier.address)
  assert.equal(offer.name, 'verifier.test.forest.example')
  for (const key of [offer.face.key, offer.id.key, offer.strong.key]) assert.match(key, /^[0-9a-f]{64}$/)
  assert.deepEqual(offer.face.facts, ['model', 'embedding'])
  for (const text of [offer.face.consent, offer.face.deletion, offer.consent, offer.agree, offer.id.cancelRight, offer.recipe]) assert.ok(text.length > 20 || text === offer.agree)
  assert.equal(offer.id.forSale, true)
  assert.deepEqual(offer.strong.ways.find((w) => w.country === 'ARG'), { country: 'ARG', register: 'arg_renaper' })
  assert.deepEqual(offer.gift && { host: offer.gift.host, face: offer.gift.face, id: offer.gift.id }, { host, face: 10, id: 100 })
  await assert.rejects(readVerifier('ftp://verifier.example'), /origin/)
})

test('the number at a verifier is the standard’s, from the seed and the verifier’s name, in decimal', async () => {
  const seed = newSeed()
  assert.equal(await numberAt(seed, offer), (await verifierNumber(seed, offer.name)).toString())
  assert.notEqual(await numberAt(seed, offer), await numberAt(seed, { name: 'another.verifier.example' }))
})

test('the face path: a gift redeemed before the Profiles folder exists starts it, and the signature kept there is read back by a second device', async () => {
  const seed = newSeed()
  const main = await newMain('', seed)
  const { reach } = reachOf()

  const opened = await openFaceCheck(seed, offer)
  assert.match(opened.url, /^https:\/\//, 'the page the person goes to')
  const check = reloaded(opened.check)
  verifier.face(check.sessionId, 'ada', 'In Progress')
  await assert.rejects(finishFaceCheck(seed, offer, check), said('not_approved'), 'not done yet: ask again')
  verifier.face(check.sessionId, 'ada')
  const done = await finishFaceCheck(seed, offer, check)
  assert.equal(done.signature.key, offer.face.key)
  assert.equal(done.signature.number, await numberAt(seed, offer))
  assert.deepEqual(done.signature.factList?.map((f) => f.name), offer.face.facts, 'with its facts list')
  assert.deepEqual(await finishFaceCheck(seed, offer, reloaded(check)), done, 'asked again within the hour: the same signature, the same ticket')
  const gift = done.gift
  assert.ok(gift && 'ticket' in gift && gift.host === host)

  // With no credits the host takes no start (another reach: a device that tried, alone).
  await assert.rejects(startFolder(main, '', { hosts: [host] }, reachOf().reach), NotTaken)
  assert.equal(await redeemGift(seed, gift, reach), 10 * CREDIT, 'into the balance of a folder not yet started')
  assert.equal(await redeemGift(seed, gift, reach), 0, 'redeemed before, as when the answer was lost')
  await assert.rejects(keepSignature(seed, done.signature, [host], reach), NotStarted, 'kept only once the folder is started')
  await startFolder(main, '', { hosts: [host] }, reach)
  await assert.rejects(keepSignature(seed, { ...done.signature, number: '1' }, [host], reach), /does not check/, 'one its key did not sign is not kept')
  const path = await keepSignature(seed, done.signature, [host], reach)
  assert.match(path, /^signature\/[0-9a-f]{32}$/)

  const second = reachOf().reach
  assert.deepEqual(await keptSignatures(seed, [host], second), [{ path, signature: done.signature }], 'a second device reads it back, with its list')
  assert.equal(await keepSignature(seed, done.signature, [host], second), path, 'kept already: not written again')
  const held = (await readAll(host, { folder: folderIdOf(main.publicKey) })).entries.filter((e) => e.fields.path.startsWith('signature/'))
  assert.equal(held.length, 1)
  assert.ok(held[0]!.fields.locked !== undefined && held[0]!.fields.body === undefined, 'locked: the host reads none of it')

  const holds = await verifierHolds(seed, offer)
  assert.deepEqual(holds, { face: bare(done.signature), id: [], strong: [], faceTriesLeft: 0, deletion: null })
  await assert.rejects(openFaceCheck(seed, offer), said('face_tries_used'))
})

test('the ID path: paid, opened, finished with a face and an ID signature and its gift; face_kept answered by what the verifier holds; a face deleted and undone; a payment cancelled', async () => {
  const seed = newSeed()
  const main = await newMain('', seed)
  const { reach } = reachOf()

  const paid = await payIdCheck(seed, offer)
  assert.ok(paid.url.startsWith(`${verifier.address}/id/pay#`), 'the verifier’s payment page, framed in the app')
  await assert.rejects(openIdCheck(offer, reloaded(paid.check), { way: 'photo', country: 'GBR' }), said('not_paid'))
  verifier.pay(paid.check.payment)
  const opened = await openIdCheck(offer, reloaded(paid.check), { way: 'photo', country: 'GBR' })
  const check = reloaded(opened.check)
  verifier.id(check.sessionId!, 'grace')
  const done = await finishIdCheck(seed, offer, check)
  assert.equal(done.id?.key, offer.id.key)
  assert.equal(done.face?.key, offer.face.key, 'a face signature beside it: the number held none')
  assert.equal(done.strong, null)
  assert.ok(done.id.factList?.some((f) => f.name === 'confirmed_by' && f.value === 'photo'))
  const gift = done.gift
  assert.ok(gift && 'ticket' in gift)

  assert.equal(await redeemGift(seed, gift, reach), 100 * CREDIT)
  await startFolder(main, '', { hosts: [host] }, reach)
  const idPath = await keepSignature(seed, done.id, [host], reach)
  // The face signature as a device that lost the answer would get it back, without its list; then the
  // answer's, with it, takes its path.
  const facePath = await keepSignature(seed, bare(done.face), [host], reach)
  assert.equal(await keepSignature(seed, done.face, [host], reach), facePath)
  const kept = await keptSignatures(seed, [host], reachOf().reach)
  assert.deepEqual(new Map(kept.map((k) => [k.path, k.signature])), new Map([[idPath, done.id], [facePath, done.face]]))

  // An hour on, the verifier's provider keeps the face: no face check, and the face signature comes from what the verifier holds.
  verifier.later(HOUR + 60_000)
  await verifier.sweep()
  await assert.rejects(openFaceCheck(seed, offer), said('face_kept'))
  const holds = await verifierHolds(seed, offer)
  assert.deepEqual(holds.face, bare(done.face))
  assert.deepEqual(holds.id, [bare(done.id)])
  assert.equal(await keepSignature(seed, holds.face!, [host], reach), facePath, 'kept already, with its list')

  const deletion = await deleteFace(seed, offer)
  assert.equal(deletion.state, 'requested')
  assert.deepEqual((await verifierHolds(seed, offer)).deletion, deletion)
  assert.deepEqual(await undoDeleteFace(seed, offer), { state: 'undone' })
  await assert.rejects(undoDeleteFace(seed, offer), said('nothing_to_undo'))

  const other = await payIdCheck(seed, offer)
  verifier.pay(other.check.payment)
  await cancelIdCheck(offer, other.check)
  await assert.rejects(openIdCheck(offer, other.check, { way: 'photo', country: 'GBR' }), (err) => err instanceof VerifierSaid && err.status === 402)
})
