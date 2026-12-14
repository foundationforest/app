// The first run, by hand: one real face check at the Forest Foundation's verifier and what it brings,
// each step its own button showing its result and its time, so a failure shows where it happened.
// Read the verifier and show its face check's texts and the line the person ticks; open a face
// check, once that line is ticked, and go to its page, or take it in a frame of this page (2b),
// which goes to its page all the same where the frame cannot carry on; back here, finish it; redeem its gift into the
// Profiles folder's balance at the host; start the Profiles folder there; keep the signature in it,
// which ends the run; show the folder's balance and what the verifier holds for this person.
//
// What must survive the trip to the check's page is kept on the device (kept.ts), what finishing gave
// back locked, all of it till the run ends. Nothing kept is replaced: step 2 opens nothing while a
// run is kept, and Forget this run clears it, after saying what is lost. Where the verifier opens no
// face check, `face_kept` or `face_tries_used`, the run goes on with the face signature it holds,
// with no facts list and no gift, when it holds one.
//
// A check opens only from the app's own page: Didit sends the person back to the page that opened
// it, and the verifier takes no other origin than the app's (`bad_return_url`). A check opened
// elsewhere, under a passkey made for that page, would put the person's real face at Didit under
// that passkey's number, and their own passkey's check would then be refused as a face seen before.

import { mainKey } from '@foundationforest/keys'

import { creditsText } from '../host/client.ts'
import {
  APP_HOST,
  CHECK_FRAME_ALLOW,
  type Known,
  type Offer,
  VerifierSaid,
  balanceOf,
  finishFaceCheck,
  keepSignatures,
  lockFinished,
  openFaceCheck,
  openFinished,
  readVerifier,
  redeemGift,
  startFolder,
  verifierHolds,
  watchCheck,
} from '../inside/index.ts'
import { inFrame } from './frames.ts'
import { HOSTS, VERIFIER } from './hosts.ts'
import { forgetRun, keep, keepsARun, kept, next } from './kept.ts'
import { $, type Steps, button } from './steps.ts'

/** The codes on which the verifier opens no face check, as it may have one for this person already. */
const HAS_ONE = ['face_kept', 'face_tries_used']
/** The page a face check opens from: the app's own. */
const APP_PAGE = `https://${APP_HOST}/test`
/** Forget this run takes a second press within this long. */
const AGAIN_MS = 10_000
const FORGET_AGAIN = 'Tap again to forget this run'

const credits = (millionths: number) => `${creditsText(millionths)} credits`
const short = (text: string) => `${text.slice(0, 8)}…`

export type Seeds = {
  /** The passkey the page uses now, if any. */
  current(): Known | null
  /** `action` with the seed of passkey `k`, asking for it when it is not held. */
  withSeed<T>(k: Known | null, action: (seed: Uint8Array) => Promise<T>): Promise<T>
}

/** The first run's buttons. `shown` says again which step is next and which passkey the run uses: call it when the passkey in use changes. */
export function firstRun({ current, withSeed }: Seeds): { shown(): void } {
  const shown = () => {
    $('run-next').textContent = `Next: ${next()}`
    const run = kept('passkey')
    const now = current()
    $('run-passkey').textContent =
      run && run.id !== now?.id ? `This run uses the passkey ${short(run.id)}, ${run.kind}, not the one in use above${now ? `, ${short(now.id)}` : ''}: its steps ask for that one.` : ''
  }
  /** The run's passkey: the one it began with, while it keeps anything, else the one in use. */
  const runPasskey = () => kept('passkey') ?? current()
  const withRunSeed = <T>(action: (seed: Uint8Array) => Promise<T>) => withSeed(runPasskey(), action)
  const step = (id: string, action: (steps: Steps) => Promise<void>) => button(id, `${id}-out`, action, shown)

  /** What the verifier offers, read once a page unless step 1 reads it again. */
  let offer: Promise<Offer> | null = null
  const offerFor = (steps: Steps, again = false): Promise<Offer> => {
    if (again || !offer) {
      const reading = steps.time('read the verifier', () => readVerifier(VERIFIER))
      offer = reading
      reading.catch(() => void (offer === reading && (offer = null)))
    }
    return offer
  }

  /** What a finished check gave back, kept locked, opened with the run's seed. */
  const openKept = async (steps: Steps, seed: Uint8Array) => {
    const locked = kept('finished')
    if (!locked) throw new Error(`No finished check is kept on this device: next is ${next()}.`)
    return steps.time('open what this device keeps', () => openFinished(seed, locked))
  }

  step('run-read', async (steps) => {
    $('run-face').hidden = true
    $<HTMLInputElement>('run-agree').checked = false
    const o = await offerFor(steps, true)
    steps.say(`name: ${o.name}`)
    steps.say(`face key: ${short(o.face.key)}, its facts: ${o.face.facts.join(', ')}`)
    steps.say(o.gift ? `gift: ${o.gift.face} credits for a first face check, at ${o.gift.host}` : 'gift: none')
    const texts = [o.face.consent, o.face.deletion, o.agree]
    if (!texts.every((t) => typeof t === 'string' && t !== '')) throw new Error('The verifier serves no texts for a face check: none is opened without them.')
    $('run-consent').textContent = o.face.consent
    $('run-deletion').textContent = o.face.deletion
    $('run-agree-text').textContent = o.agree
    $('run-face').hidden = false
    steps.say('its texts for a face check are below: read them, and tick the line under them to open one (2)')
  })

  /** A face check opened and its page gone to, or, `framed`, taken in the frame below. */
  const open = async (steps: Steps, framed: boolean) => {
    if (keepsARun()) throw new Error(`This device keeps ${kept('finished') ? 'a finished check' : 'a check under way'}: next is ${next()}. To start again, forget this run first.`)
    if ($('run-face').hidden || !$<HTMLInputElement>('run-agree').checked) throw new Error('Read the verifier first (1), then tick the line under its texts: no check is opened before.')
    const k = current()
    await withSeed(k, async (seed) => {
      const o = await offerFor(steps)
      try {
        const { check, url } = await steps.time('open a face check', () => openFaceCheck(seed, o, { returnUrl: location.origin + location.pathname }))
        keep('passkey', k!)
        keep('check', check)
        steps.say(`kept on this device: the check, ${short(check.sessionId)}`)
        if (framed) {
          steps.say(`its page in the frame below, from ${new URL(url).host}`)
          const end = await inFrame('run-check-frame', url, CHECK_FRAME_ALLOW, (frame) => watchCheck(url, frame))
          if (end === 'done') return steps.say('its page says the person is through: finish the check (3), which says how it went')
          if (end === 'left') return steps.say('the person left its page: the check stays open; finish it (3) once done, or forget this run')
          steps.say('the frame did not answer, or the camera is refused in it: going to its page, which sends the person back here')
        } else steps.say(`going to its page at ${new URL(url).host}`)
        location.assign(url)
      } catch (err) {
        if (err instanceof VerifierSaid && err.code === 'bad_return_url') {
          steps.say(
            `the verifier sends no one back to ${location.origin}: a face check opens only from ${APP_PAGE}, since one opened here, under a passkey made for this page, would put the person's real face at Didit under its number, and their own passkey's check would then be refused as a face seen before`,
          )
          steps.say('nothing is kept')
        }
        if (!(err instanceof VerifierSaid && HAS_ONE.includes(err.code!))) throw err
        steps.say(`the verifier opened no face check: VerifierSaid ${err.code}`)
        const holds = await steps.time('fetch what the verifier holds', () => verifierHolds(seed, o))
        if (!holds.face) {
          steps.say('it holds no face signature for this person: nothing is kept, and the run ends here')
          return
        }
        steps.say('it has a face check for this person already: it holds their face signature')
        keep('passkey', k!)
        keep('finished', await lockFinished(seed, { signatures: [holds.face] }))
        steps.say('kept on this device, locked: that signature, with no facts list and no gift')
      }
    })
  }
  step('run-open', (steps) => open(steps, false))
  step('run-frame', (steps) => open(steps, true))

  step('run-finish', (steps) =>
    withRunSeed(async (seed) => {
      const check = kept('check')
      if (!check) throw new Error(`No check under way is kept on this device: next is ${next()}.`)
      const o = await offerFor(steps)
      const done = await steps.time('finish the check', () => finishFaceCheck(seed, o, check))
      const ticket = done.gift && 'ticket' in done.gift ? done.gift : undefined
      // Finished again, within the hour after it signed: the same signature and the same ticket. A
      // gift redeemed since stays redeemed: what is kept says so.
      const locked = kept('finished')
      const had = locked ? await steps.time('open what this device keeps', () => openFinished(seed, locked)) : null
      const keeping = had ? had.gift : ticket
      keep('finished', await lockFinished(seed, { signatures: [done.signature], ...(keeping && { gift: keeping }) }))
      const gift = done.gift
      steps.say(`signature: by the face key, for this person's number, with ${done.signature.factList!.length} facts`)
      steps.say(!gift ? 'gift: none offered' : 'ticket' in gift ? `gift: a ticket for ${gift.host}` : `gift: none, the verifier said ${gift.error}`)
      steps.say(had ? 'kept on this device, locked, again: the signature, and the gift unless it was redeemed' : 'kept on this device, locked: the signature with its facts list, and the gift; the check stays till the run ends')
    }),
  )

  step('run-redeem', (steps) =>
    withRunSeed(async (seed) => {
      const finished = await openKept(steps, seed)
      if (!finished.gift) {
        steps.say('no gift is left in what this device keeps: it was redeemed, or the check gave none')
        return
      }
      const gift = finished.gift
      const added = await steps.time('redeem the gift', () => redeemGift(seed, gift, HOSTS))
      keep('finished', await lockFinished(seed, { signatures: finished.signatures }))
      steps.say(added ? `added: ${credits(added)}` : 'added: nothing, it was redeemed before')
      steps.say('the gift removed from what this device keeps')
    }),
  )

  step('run-start', (steps) =>
    withRunSeed(async (seed) => {
      const started = await steps.time('start the Profiles folder', async () => startFolder(await mainKey(seed, ''), '', { hosts: HOSTS }))
      steps.say(`folder id: ${started.app.folder}`)
      steps.say(`taken by: ${started.sent.took.join(', ')}`)
    }),
  )

  step('run-keep', (steps) =>
    withRunSeed(async (seed) => {
      const finished = await openKept(steps, seed)
      if (finished.gift) throw new Error('Its gift is not redeemed yet: redeem it first (4), since keeping the signature ends the run.')
      const o = await offerFor(steps)
      const paths = await steps.time('keep the signature', () => keepSignatures(seed, o, finished.signatures, HOSTS))
      forgetRun()
      steps.say(`kept in the Profiles folder at: ${paths.join(', ')}`)
      steps.say('the run ends: nothing of it is kept on this device now')
    }),
  )

  step('run-show', (steps) =>
    withRunSeed(async (seed) => {
      const host = HOSTS[0]!
      const balance = await steps.time('read the balance', async () => balanceOf(await mainKey(seed, ''), host))
      steps.say(`the Profiles folder's balance at ${host}: ${credits(balance)}`)
      const holds = await steps.time('read what the verifier holds', async () => verifierHolds(seed, await offerFor(steps)))
      steps.say(`the verifier holds: a face signature ${holds.face ? 'yes' : 'no'}, ID signatures ${holds.id.length}, strong ones ${holds.strong.length}`)
      steps.say(`free face tries left: ${holds.faceTriesLeft}; a face deletion: ${holds.deletion?.state ?? 'none'}`)
    }),
  )

  const FORGET = $('run-forget').textContent
  let again: ReturnType<typeof setTimeout> | undefined
  step('run-forget', async (steps) => {
    if (!keepsARun()) {
      forgetRun()
      steps.say('nothing of a run is kept on this device')
      return
    }
    if (again === undefined) {
      $('run-forget').textContent = FORGET_AGAIN
      again = setTimeout(() => {
        again = undefined
        $('run-forget').textContent = FORGET
      }, AGAIN_MS)
      steps.say('tap again within 10 seconds to forget this run; this device then loses:')
      if (kept('check')) steps.say('- the check under way: this device can no longer finish it')
      if (kept('finished')) {
        steps.say("- the finished check, locked: its signature's facts list (the verifier gives the signature again, but without it), and its gift's ticket if it is not redeemed")
      }
      steps.say('nothing changes at the verifier or the host')
      return
    }
    clearTimeout(again)
    again = undefined
    $('run-forget').textContent = FORGET
    forgetRun()
    steps.say('forgotten: nothing of a run is kept on this device')
  })

  shown()
  return { shown }
}
