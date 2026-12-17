// The checks as the screens run them (inside/check-steps.ts, check-state.ts, check-kept.ts): one
// state and one continue, against the verifier on loopback with its own stand-ins for Didit and
// Stripe (test/verifier.ts), beside the host (test/host.ts). What the device keeps is a keeper held
// in memory; a reload is a new keeper holding the same text, and a new device an empty one. Every
// check and payment is sent back to the site's root, which the verifier takes. A face check left
// half way and finished by continue after a reload; an ID check paid and left, found as paid with
// its tries and cancelled; continue twice redeeming one gift; each refusal the stand-in gives
// arriving as its code, with an ID refusal's tries, and a code the app does not know marked so; what
// each check's gift came to; a face deleted at once, in the state; and the state on a device that
// keeps nothing, from the Profiles folder and the verifier.

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { newSeed } from '@foundationforest/keys'

import {
  type CheckKeeper,
  type ChecksAt,
  type ChecksState,
  type Offer,
  NotTaken,
  type Reach,
  VerifierSaid,
  balanceOf,
  beginFaceCheck,
  beginIdCheck,
  checksState,
  continueChecks,
  deleteFace,
  dropFaceCheck,
  dropIdCheck,
  finishFaceCheck,
  openFaceCheck,
  payForIdCheck,
  readVerifier,
  redeemGift,
  startFolder,
  takingTurns,
} from '../inside/index.ts'
import { readKept } from '../inside/check-kept.ts'
import { type Hosts, startHosts } from './host.ts'
import { APP_ORIGIN, ID_CHECK_FOR_MS, VERIFIER_NAME, type Verifier, doc, startVerifier, verifierSecret } from './verifier.ts'
import { checkEverySent, entriesSent, newMain, reachOf } from './world.ts'

let hosts: Hosts
let verifier: Verifier
let host: string
let offer: Offer
before(async () => {
  const secret = await verifierSecret()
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
/** The one page every check and payment sends the person back to: the site's root. */
const ROOT = `${APP_ORIGIN}/`

/** A keeper in memory, holding `text`: a device's storage, its turns in this process. */
function keeperOf(text: string | null = null): CheckKeeper {
  const turn = takingTurns()
  return { get: () => text, set: (t) => void (text = t), turn }
}

/** What the checks need, on a device whose keeper holds `text`: a reload is the same text in a new keeper. */
const atOf = (text: string | null = null, reach?: Reach): ChecksAt => ({ offer, hosts: [host], keeper: keeperOf(text), returnUrl: ROOT, ...(reach && { reach }) })

/** A new person, their Profiles folder's main key known to the test's checks of what was sent. */
async function person() {
  const seed = newSeed()
  return { seed, main: await newMain('', seed) }
}

/** The session or payment a page is for: its address's last part. */
const lastOf = (page: string) => page.split('/').at(-1)!

/** The page a step sends the person to. */
const pageOf = (step: { page: string } | { state: ChecksState }) => {
  assert.ok('page' in step, `a page, not ${JSON.stringify(step)}`)
  return step.page
}

/** A verifier that answers `path` with the error `code`, at `status`, instead of its own answer. */
const answering = (path: string, status: number, code: string): Reach => ({
  fetch: async (input, init) => {
    if (new URL(String(input)).pathname !== path) return fetch(input, init)
    return new Response(JSON.stringify({ error: code }), { status, headers: { 'content-type': 'application/json' } })
  },
})

test('a face check left half way is finished by continue after a reload: kept, its gift redeemed into the Profiles folder it started, and nothing left on the device', async () => {
  const { seed, main } = await person()
  const at = atOf()
  assert.deepEqual(await checksState(seed, at), { face: { at: 'none', triesLeft: 1 }, id: { at: 'none' } })

  const page = pageOf(await beginFaceCheck(seed, at))
  const sessionId = lastOf(page)
  assert.deepEqual((await checksState(seed, at)).face, { at: 'under_way', triesLeft: 1, page })
  assert.equal(pageOf(await beginFaceCheck(seed, at)), page, 'its page again, no second check opened')

  verifier.face(sessionId, 'ada', 'In Progress')
  assert.deepEqual((await continueChecks(seed, at)).face, { at: 'under_way', triesLeft: 1, page }, 'not done on its page: still under way')

  // A reload: a fresh page, the same text kept on the device.
  const reloaded = atOf(at.keeper.get())
  verifier.face(sessionId, 'ada')
  const kept = { face: { at: 'kept', triesLeft: 0 }, id: { at: 'none' }, gift: { check: 'face', came: 'added', millionths: 10 * CREDIT } }
  assert.deepEqual(await continueChecks(seed, reloaded), kept)
  const balance = await balanceOf(main, host)
  assert.ok(balance > 9.9 * CREDIT && balance < 10 * CREDIT, `the gift, less the folder's first profile entry: ${balance}`)
  assert.deepEqual(await readKept(seed, reloaded.keeper), { gift: kept.gift }, 'nothing left kept on the device but what the gift came to')
  assert.deepEqual(await continueChecks(seed, reloaded), kept)
})

test('every page sends the person back to the site’s root, which the verifier takes; a page on another origin it refuses, and nothing is kept', async () => {
  const { seed } = await person()
  const bodies: Record<string, unknown>[] = []
  const reach: Reach = {
    fetch: (input, init) => {
      if (typeof init?.body === 'string') bodies.push(JSON.parse(init.body) as Record<string, unknown>)
      return fetch(input, init)
    },
  }
  const at = atOf(null, reach)
  pageOf(await beginFaceCheck(seed, at))
  verifier.pay(lastOf((await payForIdCheck(seed, at, { way: 'photo', country: 'GBR' })).page))
  pageOf(await beginIdCheck(seed, at))
  assert.deepEqual(bodies.map((b) => b.returnUrl), [ROOT, ROOT, ROOT], 'the face check, the payment and the ID check')

  const away = { ...atOf(), returnUrl: 'https://elsewhere.example/' }
  await assert.rejects(beginFaceCheck(seed, away), (err) => err instanceof VerifierSaid && err.code === 'bad_return_url' && !err.unknown)
  await assert.rejects(payForIdCheck(seed, away, { way: 'photo', country: 'GBR' }), (err) => err instanceof VerifierSaid && err.code === 'bad_return_url')
  assert.equal(away.keeper.get(), null)
})

test('an ID check paid and left is found as paid with its tries after a reload, and cancelled with nothing charged; one refused with tries left is too', async () => {
  const { seed } = await person()
  const at = atOf()
  const payment = lastOf((await payForIdCheck(seed, at, { way: 'photo', country: 'GBR' })).page)
  await assert.rejects(payForIdCheck(seed, at, { way: 'photo', country: 'GBR' }), /paid for on this device already/)
  verifier.pay(payment)

  const reloaded = atOf(at.keeper.get())
  assert.deepEqual((await continueChecks(seed, reloaded)).id, { at: 'paid', triesLeft: offer.id.tries, cancellable: true }, 'continue opens nothing')
  assert.deepEqual(await dropIdCheck(seed, reloaded), { face: { at: 'none', triesLeft: 1 }, id: { at: 'none' } })
  assert.equal(verifier.hold(payment), 'cancelled')
  assert.equal(reloaded.keeper.get(), null)

  const second = lastOf((await payForIdCheck(seed, reloaded, { way: 'photo', country: 'GBR' })).page)
  verifier.pay(second)
  const page = pageOf(await beginIdCheck(seed, reloaded))
  assert.deepEqual((await checksState(seed, reloaded)).id, { at: 'under_way', page, triesLeft: offer.id.tries - 1, cancellable: true })
  verifier.id(lastOf(page), 'ivy', { risks: ['IMAGE_TOO_BLURRY'] })
  const refused = await continueChecks(seed, atOf(reloaded.keeper.get()))
  assert.deepEqual(refused.id, { at: 'refused', refusal: { code: 'id_unclear' }, triesLeft: offer.id.tries - 1, cancellable: true })
  await dropIdCheck(seed, reloaded)
  assert.equal(verifier.hold(second), 'cancelled')
})

test('continue called twice, at once and again after, redeems one gift and writes the signature once', async () => {
  const { seed, main } = await person()
  const { reach, sent } = reachOf()
  const at = atOf(null, reach)
  verifier.face(lastOf(pageOf(await beginFaceCheck(seed, at))), 'cy')
  const [first, second] = await Promise.all([continueChecks(seed, at), continueChecks(seed, at)])
  assert.deepEqual(first, second)
  assert.deepEqual(await continueChecks(seed, at), first)
  assert.equal(first.face.at, 'kept')
  const balance = await balanceOf(main, host)
  assert.ok(balance > 9.9 * CREDIT && balance < 10 * CREDIT, `one gift, less the folder's first profile entry: ${balance}`)
  assert.equal(entriesSent(sent).filter((e) => e.fields.path.startsWith('signature/')).length, 1, 'one signature written')
})

/** A reach where the verifier's answer at `path` says `gift` for its gift, and the rest as it said. */
const giftSaid = (path: string, gift: unknown): Reach => ({
  fetch: async (input, init) => {
    const res = await fetch(input, init)
    if (new URL(String(input)).pathname !== path || !res.ok) return res
    return Response.json({ ...((await res.json()) as object), gift })
  },
})

/** A reach where the host answers a gift's redeem with `status` and `code`, or does not answer at all with no status. */
const redeemAnswered = (status?: number, code?: string): Reach => ({
  fetch: async (input, init) => {
    if (new URL(String(input)).pathname !== '/credits/redeem') return fetch(input, init)
    if (status === undefined) throw new TypeError('fetch failed')
    return Response.json({ error: code }, { status })
  },
})

test('what the gift came to, from what happened: the credits the host added; none, with the verifier’s or the host’s code; none offered; and waiting while the host does not answer', async () => {
  const added = await person()
  const at = atOf()
  verifier.face(lastOf(pageOf(await beginFaceCheck(added.seed, at))), 'gia')
  assert.deepEqual((await continueChecks(added.seed, at)).gift, { check: 'face', came: 'added', millionths: 10 * CREDIT })

  const given = await person()
  const g = atOf(null, giftSaid('/face/signature', { error: 'given' }))
  verifier.face(lastOf(pageOf(await beginFaceCheck(given.seed, g))), 'gus')
  // With no gift, the Profiles folder has no credits to start with: continue stops there, and says what the gift came to.
  await assert.rejects(continueChecks(given.seed, g), NotTaken)
  assert.deepEqual((await checksState(given.seed, g)).gift, { check: 'face', came: 'none', why: 'given' })

  const refused = await person()
  const r = atOf(null, redeemAnswered(400, 'bad_ticket'))
  verifier.face(lastOf(pageOf(await beginFaceCheck(refused.seed, r))), 'ria')
  await assert.rejects(continueChecks(refused.seed, r), NotTaken)
  const state = await checksState(refused.seed, r)
  assert.equal(state.face.at, 'under_way', 'the signature waits to be kept')
  assert.deepEqual(state.gift, { check: 'face', came: 'none', why: 'bad_ticket' })

  const none = await person()
  const n: ChecksAt = { ...atOf(), offer: { ...offer, gift: undefined } }
  verifier.face(lastOf(pageOf(await beginFaceCheck(none.seed, n))), 'nel')
  await assert.rejects(continueChecks(none.seed, n), NotTaken)
  assert.deepEqual((await checksState(none.seed, n)).gift, { check: 'face', came: 'none', why: 'none_offered' })

  const later = await person()
  const away = atOf(null, redeemAnswered())
  verifier.face(lastOf(pageOf(await beginFaceCheck(later.seed, away))), 'lia')
  await assert.rejects(continueChecks(later.seed, away), 'the host did not answer')
  const back = atOf(away.keeper.get())
  assert.deepEqual((await checksState(later.seed, back)).gift, { check: 'face', came: 'waiting' }, 'the ticket waits, and the screen says so')
  assert.deepEqual((await continueChecks(later.seed, back)).gift, { check: 'face', came: 'added', millionths: 10 * CREDIT })
})

test('what the gift came to lasts till another check opens; a signature the verifier held, with no gift asked, came with none', async () => {
  const { seed } = await person()
  const at = atOf()
  verifier.face(lastOf(pageOf(await beginFaceCheck(seed, at))), 'hal')
  assert.equal((await continueChecks(seed, at)).gift?.came, 'added')
  const paid = lastOf((await payForIdCheck(seed, at, { way: 'photo', country: 'GBR' })).page)
  verifier.pay(paid)
  assert.equal((await checksState(seed, at)).gift?.came, 'added', 'paying opens no check')
  pageOf(await beginIdCheck(seed, at))
  assert.equal((await checksState(seed, at)).gift, undefined, 'an ID check opened: the face check’s gift is no longer the last')

  // Held: the check was finished away from this device, its gift redeemed there, and here the verifier says its session is used.
  const held = await person()
  const opened = atOf()
  verifier.face(lastOf(pageOf(await beginFaceCheck(held.seed, opened))), 'hob')
  const under = (await readKept(held.seed, opened.keeper)).face
  assert.ok(under && 'check' in under)
  const away = await finishFaceCheck(held.seed, offer, under.check)
  await redeemGift(held.seed, away.gift as Parameters<typeof redeemGift>[1], [host])
  const state = await continueChecks(held.seed, { ...opened, reach: answering('/face/signature', 409, 'session_used') })
  assert.equal(state.face.at, 'kept')
  assert.deepEqual(state.gift, { check: 'face', came: 'none', why: 'held' })
})

/** A face check opened through the door for a new person, and Didit's decision on it. */
async function faceCame(status: string, risks?: string[]) {
  const { seed } = await person()
  const at = atOf()
  verifier.face(lastOf(pageOf(await beginFaceCheck(seed, at))), `face-${status}-${risks?.join('') ?? ''}`, { status, risks })
  return { seed, at, state: await continueChecks(seed, at) }
}

/** An ID check paid and opened through the door for a new person, on `choice`. */
async function idOpened(choice = { way: 'photo' as const, country: 'GBR' }, who = newSeed()) {
  await newMain('', who)
  const at = atOf()
  const payment = lastOf((await payForIdCheck(who, at, choice)).page)
  verifier.pay(payment)
  const page = pageOf(await beginIdCheck(who, at))
  return { seed: who, at, sessionId: lastOf(page), payment }
}

test('each refusal the verifier’s stand-in gives reaches the state as its code: the face check’s with the free tries left, the ID check’s with its payment’s', async () => {
  for (const [risks, code] of [
    [[], 'other'],
    [['DUPLICATED_FACE'], 'known_face'],
    [['LOW_LIVENESS_SCORE'], 'face_unclear'],
  ] as const) {
    const { state } = await faceCame('Declined', [...risks])
    assert.deepEqual(state.face, { at: 'refused', triesLeft: 0, refusal: { code } }, code)
  }
  const expired = await faceCame('Expired')
  assert.deepEqual(expired.state.face, { at: 'refused', triesLeft: 1, refusal: { code: 'expired' } }, 'expired: no try used, a new check may open')
  pageOf(await beginFaceCheck(expired.seed, expired.at))
  assert.equal((await checksState(expired.seed, expired.at)).face.at, 'under_way')
  await dropFaceCheck(expired.seed, expired.at)
  assert.deepEqual((await checksState(expired.seed, expired.at)).face, { at: 'none', triesLeft: 1 }, 'dropped: no try used')

  // The free try used: a second check is refused, face_tries_used, and the reason kept stays.
  const used = await faceCame('Declined', [])
  assert.deepEqual(await beginFaceCheck(used.seed, used.at), { state: { face: { at: 'refused', triesLeft: 0, refusal: { code: 'other' } }, id: { at: 'none' } } })

  const tries = offer.id.tries - 1
  for (const [risks, code] of [
    [['DUPLICATED_FACE'], 'known_face'],
    [['COUNTRY_MISMATCH_WITH_PROVIDED'], 'wrong_country'],
    [['LOW_FACE_MATCH_SIMILARITY'], 'face_mismatch'],
    [['IMAGE_TOO_BLURRY'], 'id_unclear'],
    [['NO_FACE_DETECTED'], 'face_unclear'],
    [[], 'other'],
  ] as const) {
    const { seed, at, sessionId } = await idOpened()
    verifier.id(sessionId, `id-${code}`, { risks: [...risks] })
    const left = code === 'known_face' ? 0 : tries
    assert.deepEqual((await continueChecks(seed, at)).id, { at: 'refused', refusal: { code }, triesLeft: left, cancellable: left > 0 }, code)
  }

  // known_document: a document another number holds. The second person shows the first's.
  const first = await idOpened()
  verifier.id(first.sessionId, 'jo', { document: doc('jones') })
  assert.equal((await continueChecks(first.seed, first.at)).id.at, 'kept')
  const second = await idOpened()
  verifier.id(second.sessionId, 'kit', { document: doc('jones') })
  assert.deepEqual((await continueChecks(second.seed, second.at)).id, { at: 'refused', refusal: { code: 'known_document' }, triesLeft: 0, cancellable: false })

  // The check's time over: check_ended, the payment opens no other.
  const late = await idOpened()
  verifier.id(late.sessionId, 'mo')
  verifier.later(ID_CHECK_FOR_MS + 60_000)
  assert.deepEqual((await continueChecks(late.seed, late.at)).id, { at: 'refused', refusal: { code: 'check_ended' }, triesLeft: 0, cancellable: false })

  // Opening: a payment never paid, and a strong way the verifier has not for the country.
  const unpaid = await person()
  const notPaid = atOf()
  await payForIdCheck(unpaid.seed, notPaid, { way: 'photo', country: 'GBR' })
  assert.deepEqual(await beginIdCheck(unpaid.seed, notPaid), { state: { face: { at: 'none', triesLeft: 1 }, id: { at: 'refused', refusal: { code: 'not_paid' }, triesLeft: 0, cancellable: false } } })
  const nowhere = await person()
  const strong = atOf()
  verifier.pay(lastOf((await payForIdCheck(nowhere.seed, strong, { way: 'strong', country: 'GBR' })).page))
  const noWay = await beginIdCheck(nowhere.seed, strong)
  assert.ok('state' in noWay)
  assert.deepEqual(noWay.state.id, { at: 'refused', refusal: { code: 'no_strong_way' }, triesLeft: offer.id.tries, cancellable: true })
  const page = pageOf(await beginIdCheck(nowhere.seed, strong, { way: 'photo', country: 'GBR' }))
  assert.deepEqual((await checksState(nowhere.seed, strong)).id, { at: 'under_way', page, triesLeft: offer.id.tries - 1, cancellable: true }, 'another choice opens, the refusal gone')
})

test('the two age codes come from the verifier as themselves: a face Didit takes for under 16, a free try used; an ID under 18, its payment over and its hold released', async () => {
  const { seed } = await person()
  const at = atOf()
  verifier.face(lastOf(pageOf(await beginFaceCheck(seed, at))), 'kit', { age: 12 })
  assert.deepEqual((await continueChecks(seed, at)).face, { at: 'refused', refusal: { code: 'face_young' }, triesLeft: 0 })

  const minor = await idOpened()
  const birth = new Date(Date.now() - 10 * 365 * 24 * 3_600_000).toISOString().slice(0, 10)
  verifier.id(minor.sessionId, 'lou', { document: doc('lou', { date_of_birth: birth }) })
  assert.deepEqual((await continueChecks(minor.seed, minor.at)).id, { at: 'refused', refusal: { code: 'under_18' }, triesLeft: 0, cancellable: false })
  assert.equal(verifier.hold(minor.payment), 'cancelled', 'the verifier released its hold')
})

test('a code the app does not know arrives as itself, marked unknown', async () => {
  const { seed: who, at, sessionId } = await idOpened()
  verifier.id(sessionId, 'age-unknown')
  const answered = { ...at, reach: answering('/id/signature', 403, 'too_soon_to_say') }
  assert.deepEqual((await continueChecks(who, answered)).id, { at: 'refused', refusal: { code: 'too_soon_to_say', unknown: true }, triesLeft: offer.id.tries - 1, cancellable: true })
  const { seed } = await person()
  await assert.rejects(beginFaceCheck(seed, { ...atOf(), reach: answering('/face/session', 400, 'bad_thing') }), (err) => err instanceof VerifierSaid && err.code === 'bad_thing' && err.unknown)
})

test('a face deleted at the verifier is in the state, done at once, and the checks kept stay kept: their signatures keep working', async () => {
  const { seed } = await person()
  const done = await idOpened(undefined, seed)
  verifier.id(done.sessionId, 'pia')
  assert.equal((await continueChecks(seed, done.at)).deletion, undefined, 'none asked')
  const deletion = await deleteFace(seed, offer)
  assert.equal(deletion.state, 'done')
  const after = await checksState(seed, atOf())
  assert.deepEqual([after.face.at, after.id.at, after.deletion], ['kept', 'kept', deletion])
})

test('the state with nothing kept on the device is right from the Profiles folder and the verifier', async () => {
  // Kept: a face and an ID check done on one device, read on another.
  const { seed } = await person()
  const done = await idOpened(undefined, seed)
  verifier.id(done.sessionId, 'nia')
  const both = { face: { at: 'kept', triesLeft: 1 }, id: { at: 'kept' } }
  const gift = { check: 'id', came: 'added', millionths: 100 * CREDIT }
  assert.deepEqual(await continueChecks(seed, done.at), { ...both, gift }, 'the ID check gave a face signature too, and used no free face try')
  assert.deepEqual(await checksState(seed, atOf()), both, 'what the gift came to is the device’s that finished the check')

  // Refused: the free try used, no face signature.
  const refused = await faceCame('Declined', [])
  assert.deepEqual(await checksState(refused.seed, atOf()), { face: { at: 'refused', triesLeft: 0, refusal: { code: 'face_tries_used' } }, id: { at: 'none' } })

  // Signed, kept nowhere: under way, and continue keeps what the verifier holds.
  const lost = await person()
  const { check } = await openFaceCheck(lost.seed, offer)
  verifier.face(check.sessionId, 'oz')
  const finished = await finishFaceCheck(lost.seed, offer, check)
  assert.ok(finished.gift && 'ticket' in finished.gift)
  await redeemGift(lost.seed, finished.gift, [host])
  await startFolder(lost.main, '', { hosts: [host] })
  const fresh = atOf()
  assert.deepEqual(await checksState(lost.seed, fresh), { face: { at: 'under_way', triesLeft: 0 }, id: { at: 'none' } })
  assert.deepEqual(await continueChecks(lost.seed, fresh), { face: { at: 'kept', triesLeft: 0 }, id: { at: 'none' } })

  // Nothing: a new person.
  assert.deepEqual(await checksState(newSeed(), atOf()), { face: { at: 'none', triesLeft: 1 }, id: { at: 'none' } })
})
