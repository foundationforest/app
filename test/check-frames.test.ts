// Paying and the checks in frames of the app's page (inside/check-frames.ts, check-steps.ts), against
// the verifier on loopback with its own stand-ins for Didit and Stripe (test/verifier.ts), beside the
// host (test/host.ts). The app's window is a stand-in here: the messages a frame's page posts, its
// frames and its camera permission are the test's. The browser test runs them in Chromium, with the
// verifier's own payment page. `payment_done` from another origin or frame ignored, and from the
// verifier's page the check opened; a frame that never answers ending at the door, and the door
// paying on Stripe's page; Didit's done message closing the frame, continue finishing the check; a
// camera refused; and which pages are framed at all.

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { newSeed } from '@foundationforest/keys'

import {
  type Around,
  type CheckKeeper,
  type ChecksAt,
  type ChecksState,
  type FrameEnd,
  type Offer,
  beginFaceCheck,
  beginIdCheck,
  checksState,
  continueChecks,
  dropIdCheck,
  governmentStep,
  payForIdCheck,
  payInFrame,
  readVerifier,
  takingTurns,
  watchCheck,
  watchPayment,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { APP_ORIGIN, VERIFIER_NAME, type Verifier, startVerifier, verifierSecret } from './verifier.ts'
import { checkEverySent, newMain, reachOf } from './world.ts'

let hosts: Hosts
let verifier: Verifier
let offer: Offer
let host: string
/** The verifier's origin, which its payment page posts from. */
let verifierOrigin: string
before(async () => {
  const secret = await verifierSecret()
  hosts = await startHosts(1, [secret.sponsor])
  host = hosts.origins[0]!
  verifier = await startVerifier(secret, host)
  offer = await readVerifier(verifier.address, { name: VERIFIER_NAME })
  verifierOrigin = new URL(verifier.address).origin
})
after(async () => {
  await verifier.stop()
  await hosts.stop()
})
afterEach(checkEverySent)

/** What the checks need on a new device, every page sending the person back to the site's root, every profile entry it sends checked. */
function atOf(): ChecksAt {
  let text: string | null = null
  const keeper: CheckKeeper = { get: () => text, set: (t) => void (text = t), turn: takingTurns() }
  return { offer, hosts: [host], keeper, returnUrl: `${APP_ORIGIN}/`, reach: reachOf().reach }
}

/** A new person, their Profiles folder's main key known to the test's checks of what was sent. */
async function person() {
  const seed = newSeed()
  await newMain('', seed)
  return { seed, at: atOf() }
}

/** A frame's window, as the app's page sees one of another origin: how many frames it holds, and nothing else. */
type FrameWindow = { length: number }

/** A frame, its page's window inside it. */
const frameOf = (inside: FrameWindow = { length: 0 }) => ({ contentWindow: inside })

/** The camera permission as a browser answers it, and the person refusing it. */
class Camera extends EventTarget {
  state = 'prompt'
  refuse() {
    this.state = 'denied'
    this.dispatchEvent(new Event('change'))
  }
}

/** The app's window: its frames' messages, posted by the test, and its permissions, the camera's `camera` or, as Firefox, none it says. */
function windowOf(camera?: Camera) {
  const listeners = new Set<(event: { origin: string; source: unknown; data: unknown }) => void>()
  const around: Around & { post(origin: string, source: unknown, data: unknown): void; listening(): number } = {
    addEventListener: (_type, listener) => void listeners.add(listener),
    removeEventListener: (_type, listener) => void listeners.delete(listener),
    navigator: { permissions: { query: async () => camera ?? Promise.reject(new TypeError("'camera' is not a permission this browser names")) } },
    post: (origin, source, data) => [...listeners].forEach((listener) => listener({ origin, source, data })),
    listening: () => listeners.size,
  }
  return around
}

/** What a watch has come to after a moment: its end, or still waiting. */
const after50 = (watch: Promise<FrameEnd>) => Promise.race([watch, new Promise<'waiting'>((resolve) => setTimeout(() => resolve('waiting'), 50))])

/** The page a step sends the person to, and whether it is framed. */
function pageOf(step: { page: string; frame: boolean } | { state: ChecksState }) {
  assert.ok('page' in step, `a page, not ${JSON.stringify(step)}`)
  return step
}

const lastOf = (page: string) => page.split('/').at(-1)!

test("the payment page in a frame: payment_done from another origin, another frame, or anything else said, is ignored; from the verifier's page it ends as done, and the check opens", async () => {
  const { seed, at } = await person()
  const { frame } = await payInFrame(seed, at, { way: 'photo', country: 'GBR' })
  const [address, clientSecret] = frame.split('#')
  assert.equal(address, `${verifierOrigin}/id/pay`)
  assert.ok(clientSecret, 'the client secret after the #')
  const page = await fetch(address!)
  assert.equal(page.status, 200)
  assert.equal(page.headers.get('content-security-policy'), `frame-ancestors ${APP_ORIGIN}`, 'framed by the app alone')
  assert.deepEqual((await checksState(seed, at)).id, { at: 'paid', triesLeft: offer.id.tries, cancellable: true }, 'the payment is kept before the frame')

  const around = windowOf()
  const inside = { length: 1 }
  const watch = watchPayment(offer, frameOf(inside), { around, within: 20 })
  const other = { length: 1 }
  around.post('https://elsewhere.example', inside, 'payment_done')
  around.post(verifierOrigin, other, 'payment_done')
  around.post(verifierOrigin, inside, 'paid')
  around.post(verifierOrigin, inside, { type: 'payment_done' })
  assert.equal(await after50(watch), 'waiting', 'Stripe’s form inside it, past the time to answer, and nothing heard that counts')

  const payment = clientSecret!.split('_secret_')[0]!
  verifier.pay(payment)
  around.post(verifierOrigin, inside, 'payment_done')
  assert.equal(await watch, 'done')
  assert.equal(around.listening(), 0, 'it stops listening once it ends')

  const opened = pageOf(await beginIdCheck(seed, at))
  assert.equal(opened.frame, true)
  assert.deepEqual((await checksState(seed, at)).id, { at: 'under_way', page: opened.page, triesLeft: offer.id.tries - 1, cancellable: true })
})

test("a frame that never answers ends at the door, the payment page's and a check's; at the door the person pays on Stripe's page, a hold made meanwhile released", async () => {
  const empty = windowOf(new Camera())
  assert.equal(await watchPayment(offer, frameOf(), { around: empty, within: 20 }), 'door', 'no Stripe form inside it')
  assert.equal(await watchCheck('https://verify.didit.me/session/s', frameOf(), { around: empty, within: 20 }), 'door', 'no word from Didit')
  assert.equal(empty.listening(), 0)

  // Paid in the frame after all, its message lost: the door releases that hold and pays anew.
  const { seed, at } = await person()
  const framed = (await payInFrame(seed, at, { way: 'photo', country: 'GBR' })).frame.split('#')[1]!.split('_secret_')[0]!
  verifier.pay(framed)
  assert.deepEqual((await dropIdCheck(seed, at)).id, { at: 'none' })
  assert.equal(verifier.hold(framed), 'cancelled')
  const { page } = await payForIdCheck(seed, at, { way: 'photo', country: 'GBR' })
  assert.match(page, /^https:\/\/checkout\.stripe\.example\//)
  assert.deepEqual((await checksState(seed, at)).id, { at: 'paid', triesLeft: offer.id.tries, cancellable: true })

  // Left before paying: nothing held, nothing to release.
  const unpaid = await person()
  await payInFrame(unpaid.seed, unpaid.at, { way: 'photo', country: 'GBR' })
  assert.deepEqual((await dropIdCheck(unpaid.seed, unpaid.at)).id, { at: 'none' })

  // The screens' own way out ends the watch as left.
  const leaving = new AbortController()
  const watch = watchPayment(offer, frameOf({ length: 1 }), { around: empty, within: 20, signal: leaving.signal })
  assert.equal(await after50(watch), 'waiting')
  leaving.abort()
  assert.equal(await watch, 'left')
})

test("Didit's done message, from its page's origin and frame, closes the frame whatever it says, and continue finishes the check; left, the check stays under way", async () => {
  const { seed, at } = await person()
  const step = pageOf(await beginFaceCheck(seed, at))
  assert.equal(step.frame, true)
  const origin = new URL(step.page).origin
  const around = windowOf(new Camera())
  const inside = { length: 0 }
  const watch = watchCheck(step.page, frameOf(inside), { around, within: 20 })
  around.post(origin, inside, { type: 'didit:ready', data: { sessionId: lastOf(step.page) } })
  around.post('https://elsewhere.example', inside, { type: 'didit:completed', data: {} })
  around.post(origin, { length: 0 }, { type: 'didit:completed', data: {} })
  around.post(origin, inside, 'didit:completed')
  assert.equal(await after50(watch), 'waiting', 'it answered; nothing else counts')

  verifier.face(lastOf(step.page), 'ada')
  around.post(origin, inside, { type: 'didit:completed', data: { sessionId: lastOf(step.page), status: 'Declined' }, timestamp: Date.now() })
  assert.equal(await watch, 'done', 'its status is never read')
  assert.deepEqual((await continueChecks(seed, at)).face, { at: 'kept', triesLeft: 0 })

  const left = await person()
  const open = pageOf(await beginFaceCheck(left.seed, left.at))
  const frame = frameOf()
  const leaving = watchCheck(open.page, frame, { around, within: 20 })
  around.post(new URL(open.page).origin, frame.contentWindow, { type: 'didit:cancelled', data: {} })
  assert.equal(await leaving, 'left')
  assert.deepEqual((await checksState(left.seed, left.at)).face, { at: 'under_way', page: open.page, triesLeft: 1 })
  assert.deepEqual(pageOf(await beginFaceCheck(left.seed, left.at)), open, 'the same page again, in a frame')
})

test("a camera the app's origin is refused ends a check's frame at the door, refused before or while it is open; a browser that does not say changes nothing", async () => {
  const page = 'https://verify.didit.me/session/s'
  const ready = (around: ReturnType<typeof windowOf>, frame: { contentWindow: unknown }) => around.post('https://verify.didit.me', frame.contentWindow, { type: 'didit:ready', data: {} })

  const refused = new Camera()
  refused.refuse()
  assert.equal(await watchCheck(page, frameOf(), { around: windowOf(refused), within: 1_000 }), 'door', 'refused before')

  const camera = new Camera()
  const around = windowOf(camera)
  const frame = frameOf()
  const watch = watchCheck(page, frame, { around, within: 20 })
  ready(around, frame)
  assert.equal(await after50(watch), 'waiting')
  camera.refuse()
  assert.equal(await watch, 'door', 'refused while open')

  const firefox = windowOf()
  const leaving = new AbortController()
  const quiet = watchCheck(page, frame, { around: firefox, within: 20, signal: leaving.signal })
  ready(firefox, frame)
  assert.equal(await after50(quiet), 'waiting')
  leaving.abort()
  assert.equal(await quiet, 'left')
})

test("which pages are framed: the face check's, the photo way's and a register's; never the strong way's in a country of identity apps, which leaves for the person's app", async () => {
  assert.deepEqual(governmentStep(offer, 'ARG'), { register: 'arg_renaper' })
  assert.deepEqual(governmentStep(offer, 'EST'), { wallets: ['smart_id', 'mobile_id'] })
  assert.equal(governmentStep(offer, 'GBR'), null)

  for (const [choice, framed] of [
    [{ way: 'photo', country: 'GBR' }, true],
    [{ way: 'strong', country: 'ARG' }, true],
    [{ way: 'strong', country: 'SWE' }, false],
  ] as const) {
    const { seed, at } = await person()
    verifier.pay(lastOf((await payForIdCheck(seed, at, choice)).page))
    const step = pageOf(await beginIdCheck(seed, at))
    assert.equal(step.frame, framed, `${choice.way} ${choice.country}`)
    assert.deepEqual(pageOf(await beginIdCheck(seed, at)), step, 'the open check again, the same')
  }
})
