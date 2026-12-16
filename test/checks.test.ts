// The checks (inside/checks.ts), against the verifier on loopback with its own stand-ins for Didit
// and Stripe (test/verifier.ts), beside the host (test/host.ts), which takes the verifier's gifts.
// The face path and the ID path, each kept between steps as plain JSON, as across a reload; a gift
// redeemed into the Profiles folder's balance before the folder exists, only at a host named as the
// person's, and the folder then started with it; a check's signatures kept locked there in one
// write, their standard fields alone, and read back by a second device; face_kept, answered by what
// the verifier holds; deleting a face, at once, with no undo; the gift's refusals; and every answer the
// inside cannot use refused: another name, a page that is not https, a missing field, a valid
// signature for another number, under another name or by another key, a new signature with no facts
// list, an offer whose facts or gift have the wrong form, a gift redeemed for no whole number of
// millionths above zero. The Profiles folder's balance is read once it starts, only at a host its
// profile entry names, and only as a whole number (inside/balance.ts). What a finished check gave
// back opens with its seed alone (inside/finished.ts). After each test, every profile entry the
// inside sent goes through the standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { type Body, folderIdOf, readAll } from '@foundationforest/hosts'
import { newSeed, verifierNumber } from '@foundationforest/keys'
import { type VerifierKey, checkSignature, signPerson, signaturePath, verifierKey } from '@foundationforest/verifiers'

import {
  BAD_ANSWER,
  HostSaid,
  NotOpened,
  NotStarted,
  NotTaken,
  type Offer,
  type Reach,
  VerifierSaid,
  type VerifierSignature,
  TEXTS,
  balanceOf,
  cancelIdCheck,
  checkTexts,
  deleteFace,
  finishFaceCheck,
  finishIdCheck,
  keepSignatures,
  keptSignatures,
  lockFinished,
  lockUnderWay,
  openFaceCheck,
  openFinished,
  openUnderWay,
  openIdCheck,
  payIdCheck,
  readVerifier,
  redeemGift,
  startFolder,
  type Ticket,
  verifierHolds,
  writeEntries,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { APP_ORIGIN, VERIFIER_NAME, type Verifier, startVerifier, verifierSecret } from './verifier.ts'
import { type Log, checkEverySent, entriesSent, newMain, reachOf } from './world.ts'

/** The person's number at a verifier as the verifier takes it: the standard's verifierNumber of the seed and its name, in decimal. */
const numberAt = async (seed: Uint8Array, at: { name: string }) => (await verifierNumber(seed, at.name)).toString()

let hosts: Hosts
let verifier: Verifier
let host: string
let offer: Offer
let faceKey: VerifierKey
before(async () => {
  const secret = await verifierSecret()
  faceKey = secret.faceKey
  hosts = await startHosts(1, [secret.sponsor])
  host = hosts.origins[0]!
  verifier = await startVerifier(secret, host)
  offer = await readVerifier(verifier.address, { name: VERIFIER_NAME })
})
after(async () => {
  await verifier.stop()
  await hosts.stop()
})
afterEach(checkEverySent)

/** A credit, in the millionths a balance counts. */
const CREDIT = 1_000_000
const HOUR = 3_600_000
const RETURN_URL = `${APP_ORIGIN}/checks`

/** What the caller keeps between steps, through a reload: plain JSON. */
const reloaded = <T>(kept: T): T => JSON.parse(JSON.stringify(kept))
/** The verifier's refusal by this code. */
const said = (code: string) => (err: unknown) => err instanceof VerifierSaid && err.code === code
/** A signature as the verifier gives it back later: without its facts list. */
const bare = ({ factList: _, ...signature }: VerifierSignature): VerifierSignature => signature

/** A verifier that answers wrongly: its answer to `path` changed by `change` on the way. */
const lying = (path: string, change: (said: Record<string, unknown>) => unknown): Reach => ({
  fetch: async (input, init) => {
    const res = await fetch(input, init)
    if (new URL(String(input)).pathname !== path) return res
    return new Response(JSON.stringify(change(await res.json())), { status: res.status, headers: { 'content-type': 'application/json' } })
  },
})

/**
 * Valid signatures that are not this person's at this verifier, each wrong in one way only: for
 * another person's number, under another name (signed by the verifier's own face key), and by a key
 * that is not the verifier's.
 */
async function forged(seed: Uint8Array, like: VerifierSignature): Promise<Record<string, VerifierSignature>> {
  const number = BigInt(await numberAt(seed, offer))
  const facts = BigInt(like.facts)
  const made = {
    'another number': signPerson(faceKey, { name: offer.name, number: BigInt(await numberAt(newSeed(), offer)), facts }),
    'another name': signPerson(faceKey, { name: 'another.verifier.example', number, facts }),
    'another key': signPerson(verifierKey(crypto.getRandomValues(new Uint8Array(32))), { name: offer.name, number, facts }),
  }
  for (const s of Object.values(made)) assert.ok(checkSignature(s), 'each checks: only whose it is is wrong')
  return made
}

/** The requests in `sent` that wrote signatures. */
const signatureWrites = (sent: Log) => sent.filter((r) => entriesSent([r]).some((e) => e.fields.path.startsWith('signature/')))

/** A face check opened and approved for a new person: their seed and the check. */
async function approved(at: Verifier = verifier, on: Offer = offer) {
  const seed = newSeed()
  const { check } = await openFaceCheck(seed, on)
  at.face(check.sessionId, `person-${check.sessionId}`)
  return { seed, check }
}

test('what a verifier offers: its name, its keys and their facts, its texts, the strong way’s countries, and its gifts at its host', async () => {
  assert.equal(offer.address, verifier.address)
  assert.equal(offer.name, VERIFIER_NAME)
  for (const key of [offer.face.key, offer.id.key, offer.strong.key]) assert.match(key, /^[0-9a-f]{64}$/)
  assert.deepEqual(offer.face.facts, ['model', 'embedding'])
  for (const text of [offer.face.consent, offer.face.deletion, offer.consent, offer.agree, offer.id.cancelRight, offer.recipe]) assert.ok(text.length > 20 || text === offer.agree)
  assert.equal(offer.id.forSale, true)
  assert.deepEqual(offer.strong.ways.find((w) => w.country === 'ARG'), { country: 'ARG', register: 'arg_renaper' })
  assert.deepEqual(offer.gift && { host: offer.gift.host, face: offer.gift.face, id: offer.gift.id }, { host, face: 10, id: 100 })
  await assert.rejects(readVerifier('ftp://verifier.example'), /origin/)
})

test('a verifier is taken only under its address’s host or the name the caller expects', async () => {
  // At loopback its name is neither its address's host nor, here, the name expected.
  await assert.rejects(readVerifier(verifier.address), said(BAD_ANSWER))
  await assert.rejects(readVerifier(verifier.address, { name: 'verifier.forest.foundation' }), said(BAD_ANSWER))
  await assert.rejects(readVerifier(verifier.address, { name: VERIFIER_NAME }, lying('/', (s) => ({ ...s, name: 'verifier.forest.foundation' }))), said(BAD_ANSWER), 'another verifier’s name')
})

test('the number sent to a verifier is the standard’s, from the seed and the verifier’s name, in decimal', async () => {
  const seed = newSeed()
  const bodies: unknown[] = []
  const reach: Reach = {
    fetch: (input, init) => {
      if (typeof init?.body === 'string') bodies.push(JSON.parse(init.body))
      return fetch(input, init)
    },
  }
  await verifierHolds(seed, offer, reach)
  assert.deepEqual(bodies, [{ number: (await verifierNumber(seed, offer.name)).toString() }])
})

/** A field of an answer, as an object to change. */
const part = (said: Record<string, unknown>, field: string) => said[field] as Record<string, unknown>

test('a verifier is taken only when its offer has the right form: each key’s facts a list of texts; the ID check for sale or not, its tries, its price, and the strong ways; a gift’s three amounts numbers from zero up, its sponsor text', async () => {
  const wrong: [string, (said: Record<string, unknown>) => unknown][] = [
    ['face facts as one text', (s) => ({ ...s, face: { ...part(s, 'face'), facts: 'model, embedding' } })],
    ['ID facts holding a number', (s) => ({ ...s, id: { ...part(s, 'id'), facts: ['name', 3] } })],
    ['no strong facts', (s) => ({ ...s, strong: { ...part(s, 'strong'), facts: undefined } })],
    ['a face gift below zero', (s) => ({ ...s, gift: { ...part(s, 'gift'), face: -1 } })],
    ['an ID gift as text', (s) => ({ ...s, gift: { ...part(s, 'gift'), id: '100' } })],
    ['no strong gift', (s) => ({ ...s, gift: { ...part(s, 'gift'), strong: undefined } })],
    ['a gift with no sponsor', (s) => ({ ...s, gift: { ...part(s, 'gift'), sponsor: undefined } })],
    ['a sponsor that is no text', (s) => ({ ...s, gift: { ...part(s, 'gift'), sponsor: 7 } })],
    ['for sale as text', (s) => ({ ...s, id: { ...part(s, 'id'), forSale: 'yes' } })],
    ['no word on test payments', (s) => ({ ...s, id: { ...part(s, 'id'), testPayments: undefined } })],
    ['no ID tries', (s) => ({ ...s, id: { ...part(s, 'id'), tries: 0 } })],
    ['ID tries as text', (s) => ({ ...s, id: { ...part(s, 'id'), tries: '3' } })],
    ['a price with no currency', (s) => ({ ...s, id: { ...part(s, 'id'), price: { amount: 500 } } })],
    ['a price in parts of a cent', (s) => ({ ...s, id: { ...part(s, 'id'), price: { amount: 4.5, currency: 'usd' } } })],
    ['no strong ways', (s) => ({ ...s, strong: { ...part(s, 'strong'), ways: undefined } })],
    ['a strong way with no country', (s) => ({ ...s, strong: { ...part(s, 'strong'), ways: [{ register: 'arg_renaper' }] } })],
    ['a strong way with both government steps', (s) => ({ ...s, strong: { ...part(s, 'strong'), ways: [{ country: 'ARG', register: 'arg_renaper', wallets: ['x'] }] } })],
    ['a strong way with none', (s) => ({ ...s, strong: { ...part(s, 'strong'), ways: [{ country: 'ARG' }] } })],
    ['a strong way of no tries', (s) => ({ ...s, strong: { ...part(s, 'strong'), ways: [{ country: 'ZAF', register: 'z', tries: 0 }] } })],
    ['no face consent', (s) => ({ ...s, face: { ...part(s, 'face'), consent: undefined } })],
    ['a deletion text that is no text', (s) => ({ ...s, face: { ...part(s, 'face'), deletion: 3 } })],
    ['no ID consent', (s) => ({ ...s, consent: '' })],
    ['no line to tick', (s) => ({ ...s, agree: undefined })],
    ['no right to cancel', (s) => ({ ...s, id: { ...part(s, 'id'), cancelRight: null } })],
    ['free face checks open as text', (s) => ({ ...s, face: { ...part(s, 'face'), open: 'yes' } })],
  ]
  for (const [how, change] of wrong) await assert.rejects(readVerifier(verifier.address, { name: VERIFIER_NAME }, lying('/', change)), said(BAD_ANSWER), how)
  const none = await readVerifier(verifier.address, { name: VERIFIER_NAME }, lying('/', (s) => ({ ...s, gift: { ...part(s, 'gift'), face: 0 } })))
  assert.equal(none.gift?.face, 0, 'no credits for a face check is a number from zero up')
  const unpriced = await readVerifier(verifier.address, { name: VERIFIER_NAME }, lying('/', (s) => ({ ...s, id: { ...part(s, 'id'), forSale: false, price: null } })))
  assert.deepEqual([unpriced.id.forSale, unpriced.id.price], [false, null], 'not for sale, and no price till Stripe says it')
})

test('the verifier’s texts by their keys, word for word; free face checks open unless face.open says not; the ID check’s price as served', async () => {
  const served = (await (await fetch(`${verifier.address}/`)).json()) as { face: { consent: string; deletion: string; open?: unknown }; consent: string; agree: string; id: { cancelRight: string; price: unknown } }
  assert.deepEqual(checkTexts(offer), { 'face.consent': served.face.consent, 'face.deletion': served.face.deletion, consent: served.consent, agree: served.agree, 'id.cancelRight': served.id.cancelRight })
  assert.deepEqual(Object.keys(checkTexts(offer)), [...TEXTS])
  assert.equal(served.face.open, true, 'the verifier at SERVICES says it')
  assert.equal(offer.face.open, true)
  const silent = await readVerifier(verifier.address, { name: VERIFIER_NAME }, lying('/', (s) => ({ ...s, face: { ...part(s, 'face'), open: undefined } })))
  assert.equal(silent.face.open, true, 'open where the verifier says nothing')
  for (const open of [true, false]) {
    const read = await readVerifier(verifier.address, { name: VERIFIER_NAME }, lying('/', (s) => ({ ...s, face: { ...part(s, 'face'), open } })))
    assert.equal(read.face.open, open)
  }
  assert.deepEqual(offer.id.price, served.id.price, 'the price as served, null till Stripe says it')
})

test('the face path: a gift redeemed before the Profiles folder exists starts it, and the signature kept there is read back by a second device', async () => {
  const seed = newSeed()
  const main = await newMain('', seed)
  const { reach, sent } = reachOf()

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
  await assert.rejects(redeemGift(seed, gift, ['https://host.forest.foundation'], reach), /not one of the person's hosts/, 'only at a host named as the person’s')
  assert.equal(await redeemGift(seed, gift, [host], reach), 10 * CREDIT, 'into the balance of a folder not yet started')
  assert.equal(await redeemGift(seed, gift, [host], reach), 0, 'redeemed before, as when the answer was lost')
  await assert.rejects(keepSignatures(seed, offer, [done.signature], [host], reach), NotStarted, 'kept only once the folder is started')
  await assert.rejects(balanceOf(main, host, reach), NotStarted, 'no balance read before the folder starts')
  await startFolder(main, '', { hosts: [host] }, reach)
  const balance = await balanceOf(main, host, reach)
  assert.ok(balance > 9.9 * CREDIT && balance < 10 * CREDIT, `the gift, less the folder's first profile entry: ${balance}`)

  for (const [how, signature] of Object.entries(await forged(seed, done.signature))) {
    await assert.rejects(keepSignatures(seed, offer, [done.signature, signature], [host], reach), /^Error: Not kept/, `${how}: refused, and nothing of the check kept`)
  }
  assert.equal(signatureWrites(sent).length, 0)
  const [path] = await keepSignatures(seed, offer, [{ ...done.signature, addedByTheVerifier: 'not kept' }], [host], reach)
  assert.match(path!, /^signature\/[0-9a-f]{32}$/)

  const second = reachOf().reach
  assert.deepEqual(await keptSignatures(seed, [host], second), [{ path, signature: done.signature }], 'a second device reads it back, with its list, its standard fields alone')
  assert.deepEqual(await keepSignatures(seed, offer, [done.signature], [host], second), [path], 'kept already: not written again')
  const held = (await readAll(host, { folder: folderIdOf(main.publicKey) })).entries.filter((e) => e.fields.path.startsWith('signature/'))
  assert.equal(held.length, 1)
  assert.ok(held[0]!.fields.locked !== undefined && held[0]!.fields.body === undefined, 'locked: the host reads none of it')

  // One for another number, written there by some other app, is not read back as the person's.
  await writeEntries(main, [{ path: signaturePath(), body: (await forged(seed, done.signature))['another number'] as unknown as Body, locked: true }], [host], reach)
  assert.deepEqual(await keptSignatures(seed, [host], second), [{ path, signature: done.signature }])

  const holds = await verifierHolds(seed, offer)
  assert.deepEqual(holds, { face: bare(done.signature), id: [], strong: [], faceTriesLeft: 0, deletion: null })
  await assert.rejects(openFaceCheck(seed, offer), said('face_tries_used'))
})

test('the ID path: paid, opened, finished with a face and an ID signature and its gift; face_kept answered by what the verifier holds; a face deleted at once, done, and nothing left to delete; a payment cancelled', async () => {
  const seed = newSeed()
  const main = await newMain('', seed)
  const { reach, sent } = reachOf()

  const paid = await payIdCheck(seed, offer, { returnUrl: RETURN_URL })
  assert.match(paid.url, /^https:\/\//, 'Stripe’s own page, which sends the person back to the return address')
  await assert.rejects(openIdCheck(offer, reloaded(paid.check), { way: 'photo', country: 'GBR' }), said('not_paid'))
  verifier.pay(paid.check.payment)
  const opened = await openIdCheck(offer, reloaded(paid.check), { way: 'photo', country: 'GBR' })
  assert.equal(opened.triesLeft, offer.id.tries - 1, 'the tries the payment has left after it, as the verifier counts them')
  const check = reloaded(opened.check)
  verifier.id(check.sessionId!, 'grace')
  const done = await finishIdCheck(seed, offer, check)
  assert.equal(done.id?.key, offer.id.key)
  assert.equal(done.face?.key, offer.face.key, 'a face signature beside it: the number held none')
  assert.equal(done.strong, null)
  assert.ok(done.id.factList?.some((f) => f.name === 'confirmed_by' && f.value === 'photo'))
  const gift = done.gift
  assert.ok(gift && 'ticket' in gift)

  assert.equal(await redeemGift(seed, gift, [host], reach), 100 * CREDIT)
  await startFolder(main, '', { hosts: [host] }, reach)
  // The check's two signatures in one write, the face signature as a device that lost the answer
  // would get it back, without its list; then the answer's, with it, takes its path.
  const [idPath, facePath] = await keepSignatures(seed, offer, [done.id, bare(done.face)], [host], reach)
  assert.equal(signatureWrites(sent).length, 1, 'one write')
  assert.deepEqual(await keepSignatures(seed, offer, [done.face], [host], reach), [facePath])
  const kept = await keptSignatures(seed, [host], reachOf().reach)
  assert.deepEqual(new Map(kept.map((k) => [k.path, k.signature])), new Map([[idPath, done.id], [facePath, done.face]]))

  // An hour on, the verifier's provider keeps the face: no face check, and the face signature comes from what the verifier holds.
  verifier.later(HOUR + 60_000)
  await verifier.sweep()
  await assert.rejects(openFaceCheck(seed, offer), said('face_kept'))
  const holds = await verifierHolds(seed, offer)
  assert.deepEqual(holds.face, bare(done.face))
  assert.deepEqual(holds.id, [bare(done.id)])
  assert.deepEqual(await keepSignatures(seed, offer, [holds.face!], [host], reach), [facePath], 'kept already, with its list')

  // Deleted at once: done, the day it ran, and the verifier says so; nothing undoes it, and asked
  // again, there is nothing to delete. The signatures kept stay.
  const deletion = await deleteFace(seed, offer)
  assert.equal(deletion.state, 'done')
  assert.ok(deletion.state === 'done' && /^\d{4}-\d{2}-\d{2}$/.test(deletion.doneOn), JSON.stringify(deletion))
  assert.deepEqual((await verifierHolds(seed, offer)).deletion, deletion)
  await assert.rejects(deleteFace(seed, offer), said('nothing_to_delete'))
  assert.equal((await keptSignatures(seed, [host], reachOf().reach)).length, 2)
  // Where the verifier's provider did not answer, the deletion is asked, with the day it runs, and
  // the verifier finishes it by itself. An answer in no such form is bad_answer.
  const answering = (deletion: unknown): Reach => ({ fetch: async (input, init) => (new URL(String(input)).pathname === '/delete' ? Response.json({ deletion }) : fetch(input, init)) })
  const asked = { state: 'requested', runsOn: '2026-12-17' }
  assert.deepEqual(await deleteFace(seed, offer, answering(asked)), asked)
  for (const deletion of [{ state: 'undone' }, { state: 'done' }, { state: 'requested', runsOn: '' }, null])
    await assert.rejects(deleteFace(seed, offer, answering(deletion)), said(BAD_ANSWER), JSON.stringify(deletion))

  const other = await payIdCheck(seed, offer, { returnUrl: RETURN_URL })
  verifier.pay(other.check.payment)
  await cancelIdCheck(offer, other.check)
  await assert.rejects(openIdCheck(offer, other.check, { way: 'photo', country: 'GBR' }), (err) => err instanceof VerifierSaid && err.status === 402)
})

test('an answer the inside cannot use is refused as bad_answer: a missing field, a page that is not https, tries left that are no whole number from zero up, a signature that is not the person’s', async () => {
  await assert.rejects(openFaceCheck(newSeed(), offer, {}, lying('/face/session', ({ sessionId: _, ...s }) => s)), said(BAD_ANSWER), 'no session')
  await assert.rejects(openFaceCheck(newSeed(), offer, {}, lying('/face/session', (s) => ({ ...s, url: 'http://verify.example/session' }))), said(BAD_ANSWER), 'not https')
  await assert.rejects(payIdCheck(newSeed(), offer, { returnUrl: RETURN_URL }, lying('/id/payment', ({ payment: _, ...s }) => s)), said(BAD_ANSWER), 'no payment')
  for (const triesLeft of [undefined, -1, 1.5, '2']) {
    const paid = await payIdCheck(newSeed(), offer, { returnUrl: RETURN_URL })
    verifier.pay(paid.check.payment)
    const answer = lying('/id/session', (s) => ({ ...s, triesLeft }))
    await assert.rejects(openIdCheck(offer, paid.check, { way: 'photo', country: 'GBR' }, answer), said(BAD_ANSWER), `tries left of ${JSON.stringify(triesLeft)}`)
  }
  const { seed, check } = await approved()
  await assert.rejects(finishFaceCheck(seed, offer, check, lying('/face/signature', ({ signature: _, ...s }) => s)), said(BAD_ANSWER), 'no signature')

  const done = await finishFaceCheck(seed, offer, check)
  for (const [how, signature] of Object.entries(await forged(seed, done.signature))) {
    await assert.rejects(finishFaceCheck(seed, offer, check, lying('/face/signature', (s) => ({ ...s, signature }))), said(BAD_ANSWER), `finished with ${how}`)
    await assert.rejects(verifierHolds(seed, offer, lying('/signature', (s) => ({ ...s, face: signature }))), said(BAD_ANSWER), `held, with ${how}`)
  }
  await assert.rejects(verifierHolds(seed, offer, lying('/signature', (s) => ({ ...s, id: [s.face] }))), said(BAD_ANSWER), 'its face signature given as an ID one: another key than its kind’s')

})

test('a check finished gives each new signature with its facts list: one without is bad_answer, face check or ID check', async () => {
  const { seed, check } = await approved()
  const noList = (field: string) => (s: Record<string, unknown>) => ({ ...s, [field]: bare(s[field] as VerifierSignature) })
  await assert.rejects(finishFaceCheck(seed, offer, check, lying('/face/signature', noList('signature'))), said(BAD_ANSWER), 'a face signature with no list')
  assert.ok((await finishFaceCheck(seed, offer, check)).signature.factList, 'the verifier’s own answer has it')

  const idSeed = newSeed()
  const paid = await payIdCheck(idSeed, offer, { returnUrl: RETURN_URL })
  verifier.pay(paid.check.payment)
  const { check: idCheck } = await openIdCheck(offer, paid.check, { way: 'photo', country: 'GBR' })
  verifier.id(idCheck.sessionId!, `person-${idCheck.sessionId}`)
  for (const field of ['id', 'face']) {
    await assert.rejects(finishIdCheck(idSeed, offer, idCheck, lying('/id/signature', noList(field))), said(BAD_ANSWER), `an ID check’s ${field} signature with no list`)
  }
  const done = await finishIdCheck(idSeed, offer, idCheck)
  assert.ok(done.id?.factList && done.face?.factList, 'the verifier’s own answer has both')
})

test('a gift redeemed is believed only as a whole number of millionths above zero; redeemed before, it adds 0', async () => {
  const { seed, check } = await approved()
  const gift = (await finishFaceCheck(seed, offer, check)).gift as Ticket
  for (const added of [undefined, 0, -1, 1.5, '10000000']) {
    const answer: Reach = { fetch: async () => Response.json(added === undefined ? {} : { added }) }
    await assert.rejects(redeemGift(seed, gift, [host], answer), (err) => err instanceof HostSaid && err.code === BAD_ANSWER, `a host that took it and said ${JSON.stringify(added)}`)
  }
  assert.equal(await redeemGift(seed, gift, [host]), 10 * CREDIT)
  assert.equal(await redeemGift(seed, gift, [host]), 0, 'used before')
})

test('a balance is read only at a host the folder’s profile entry names, with nothing signed sent elsewhere, and believed only as a whole number from zero up', async () => {
  const { seed, check } = await approved()
  const main = await newMain('', seed)
  await redeemGift(seed, (await finishFaceCheck(seed, offer, check)).gift as Ticket, [host])
  await startFolder(main, '', { hosts: [host] })

  // Another host serving the folder as it is, its profile entry naming only `host`.
  const elsewhere = 'https://moved.host.example'
  const asked: string[] = []
  const moved: Reach = {
    fetch: (input, init) => {
      const url = new URL(String(input))
      asked.push(`${url.origin}${url.pathname}`)
      return fetch(url.origin === elsewhere ? `${host}${url.pathname}` : input, init)
    },
  }
  await assert.rejects(balanceOf(main, elsewhere, moved), NotStarted)
  assert.ok(asked.length > 0 && asked.every((a) => a === `${elsewhere}/v1/folder`), `its folder read, and no signed request sent: ${asked.join(', ')}`)

  for (const balance of [undefined, -1, 1.5, '9000000']) {
    const lyingBalance: Reach = {
      fetch: async (input, init) => (new URL(String(input)).pathname === '/credits/balance' ? Response.json(balance === undefined ? {} : { balance }) : fetch(input, init)),
    }
    await assert.rejects(balanceOf(main, host, lyingBalance), (err) => err instanceof HostSaid && err.code === BAD_ANSWER, `a balance of ${JSON.stringify(balance)}`)
  }
  const balance = await balanceOf(main, host)
  assert.ok(Number.isSafeInteger(balance) && balance > 0)
})

test('what a finished check gave back, locked with a key from the seed, opens with that seed alone and unchanged', async () => {
  const { seed, check } = await approved()
  const done = await finishFaceCheck(seed, offer, check)
  const finished = { signatures: [done.signature], gift: done.gift as Ticket }
  const locked = await lockFinished(seed, finished)
  assert.match(locked, /^[A-Za-z0-9_-]+$/, 'one text, base64url')
  assert.deepEqual(await openFinished(seed, locked), finished)
  assert.deepEqual(await openFinished(seed, await lockFinished(seed, { signatures: [done.signature] })), { signatures: [done.signature] }, 'with no gift')
  await assert.rejects(openFinished(newSeed(), locked), NotOpened, 'another seed')
  const changed = `${locked.slice(0, 40)}${locked[40] === 'A' ? 'B' : 'A'}${locked.slice(41)}`
  await assert.rejects(openFinished(seed, changed), NotOpened, 'changed')
})

test('an ID check under way, locked with a key of its own from the seed, opens with that seed alone and unchanged, and never as a finished check', async () => {
  const seed = newSeed()
  const underWay = { check: { payment: 'cs_test_1.x', salt: '12', sessionId: 's' }, way: 'photo', country: 'GBR', left: 2 }
  const locked = await lockUnderWay(seed, underWay)
  assert.match(locked, /^[A-Za-z0-9_-]+$/, 'one text, base64url')
  assert.deepEqual(await openUnderWay(seed, locked), underWay)
  await assert.rejects(openUnderWay(newSeed(), locked), NotOpened, 'another seed')
  const changed = `${locked.slice(0, 40)}${locked[40] === 'A' ? 'B' : 'A'}${locked.slice(41)}`
  await assert.rejects(openUnderWay(seed, changed), NotOpened, 'changed')
  await assert.rejects(openFinished(seed, locked), NotOpened, 'its own key')
  await assert.rejects(openUnderWay(seed, await lockFinished(seed, { signatures: [] })), NotOpened, 'its own key')
})

test('the gift’s refusals: another reference within the hour is given; a verifier giving 0 credits gives none', async () => {
  const { seed, check } = await approved()
  const done = await finishFaceCheck(seed, offer, check)
  assert.ok(done.gift && 'ticket' in done.gift)
  const again = await finishFaceCheck(seed, offer, { ...check, salt: '11111111111111111111111111111111' })
  assert.deepEqual(again.signature, done.signature, 'a gift never holds back the signature')
  assert.deepEqual(again.gift, { error: 'given' })

  const stingy = await startVerifier(await verifierSecret(), host, { FACE_CREDITS: '0' })
  try {
    const at = await readVerifier(stingy.address, { name: VERIFIER_NAME })
    const other = await approved(stingy, at)
    const none = await finishFaceCheck(other.seed, at, other.check)
    assert.equal(none.signature.key, at.face.key)
    assert.deepEqual(none.gift, { error: 'no_gift' })
  } finally {
    await stingy.stop()
  }
})
