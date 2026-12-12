// The first run, by hand: one real face check at the Forest Foundation's verifier and what it brings,
// each step its own button showing its result and its time, so a failure shows where it happened.
// Read the verifier; open a face check and go to its page; back here, finish it; redeem its gift
// into the Profiles folder's balance at the host; start the Profiles folder there; keep the
// signature in it; show the folder's balance and what the verifier holds for this person. What must
// survive the trip to the check's page is kept on the device (kept.ts), and the line above the
// buttons says which step is next. Where the verifier opens no face check because it has one for
// this person already, `face_kept` or `face_tries_used`, the face signature it holds is fetched and
// the run goes on from there, with no gift: that signature has no facts list, and its gift was given.

import { mainKey } from '@foundationforest/keys'

import { MILLION } from '../host/client.ts'
import { type Known, type Offer, VerifierSaid, balanceOf, finishFaceCheck, keepSignatures, openFaceCheck, readVerifier, redeemGift, startFolder, verifierHolds } from '../inside/index.ts'
import { HOSTS, VERIFIER } from './hosts.ts'
import { drop, keep, kept, next } from './kept.ts'
import { $, type Steps, button } from './steps.ts'

/** The verifier's name, which the person's number there is made from: its address's host. */
const NAME = new URL(VERIFIER).host
/** Where the check's page sends the person back to: this page, on the app's own host, an origin the verifier takes. */
const RETURN_URL = 'https://app.forest.foundation/test'
/** The codes on which the verifier opens no face check, as it has one for this person already. */
const HAS_ONE = ['face_kept', 'face_tries_used']

const credits = (millionths: number) => `${millionths / MILLION} credits`
const short = (text: string) => `${text.slice(0, 8)}…`

export type Seeds = {
  /** The passkey the page uses now, if any. */
  current(): Known | null
  /** `action` with the seed of passkey `k`, asking for it when it is not held. */
  withSeed<T>(k: Known | null, action: (seed: Uint8Array) => Promise<T>): Promise<T>
}

export function firstRun({ current, withSeed }: Seeds) {
  const shown = () => void ($('run-next').textContent = `Next: ${next()}`)
  /** The run's passkey: the one it began with, while it keeps anything, else the one in use. */
  const runPasskey = () => kept('passkey') ?? current()
  const withRunSeed = <T>(action: (seed: Uint8Array) => Promise<T>) => withSeed(runPasskey(), action)
  const step = (id: string, action: (steps: Steps) => Promise<void>) => button(id, `${id}-out`, action, shown)

  /** What the verifier offers, read once a page unless step 1 reads it again. */
  let offer: Promise<Offer> | null = null
  const offerFor = (steps: Steps, again = false): Promise<Offer> => {
    if (again || !offer) {
      const reading = steps.time('read the verifier', () => readVerifier(VERIFIER, { name: NAME }))
      offer = reading
      reading.catch(() => void (offer === reading && (offer = null)))
    }
    return offer
  }

  step('run-read', async (steps) => {
    const o = await offerFor(steps, true)
    steps.say(`name: ${o.name}`)
    steps.say(`face key: ${short(o.face.key)}, its facts: ${o.face.facts.join(', ')}`)
    steps.say(o.gift ? `gift: ${o.gift.face} credits for a first face check, at ${o.gift.host}` : 'gift: none')
  })

  step('run-open', async (steps) => {
    const k = runPasskey()
    await withSeed(k, async (seed) => {
      const o = await offerFor(steps)
      try {
        const { check, url } = await steps.time('open a face check', () => openFaceCheck(seed, o, { returnUrl: RETURN_URL }))
        keep('passkey', k!)
        keep('check', check)
        steps.say(`kept on this device: the check, ${short(check.sessionId)}`)
        steps.say(`going to its page at ${new URL(url).host}`)
        location.assign(url)
      } catch (err) {
        if (!(err instanceof VerifierSaid && HAS_ONE.includes(err.code!))) throw err
        steps.say(`the verifier refused: VerifierSaid ${err.code}, as it has a face check for this person already`)
        const holds = await steps.time('fetch what the verifier holds', () => verifierHolds(seed, o))
        if (!holds.face) throw new Error('The verifier holds no face signature for this person.')
        keep('passkey', k!)
        keep('signature', holds.face)
        steps.say('kept on this device: the face signature it holds, with no facts list and no gift')
      }
    })
  })

  step('run-finish', (steps) =>
    withRunSeed(async (seed) => {
      const check = kept('check')
      if (!check) throw new Error('No check is under way on this device: open one first (2).')
      const o = await offerFor(steps)
      const done = await steps.time('finish the check', () => finishFaceCheck(seed, o, check))
      keep('signature', done.signature)
      if (done.gift && 'ticket' in done.gift) keep('gift', done.gift)
      drop('check')
      steps.say(`signature: by the face key, for this person's number, with ${done.signature.factList?.length ?? 0} facts`)
      steps.say(!done.gift ? 'gift: none offered' : 'ticket' in done.gift ? `gift: a ticket for ${done.gift.host}` : `gift: none, the verifier said ${done.gift.error}`)
      steps.say('kept on this device: the signature and the gift; the check removed')
    }),
  )

  step('run-redeem', (steps) =>
    withRunSeed(async (seed) => {
      const gift = kept('gift')
      if (!gift) throw new Error('No gift is kept on this device: finish a check first (3).')
      const added = await steps.time('redeem the gift', () => redeemGift(seed, gift, HOSTS))
      drop('gift')
      steps.say(added ? `added: ${credits(added)}` : 'added: nothing, it was redeemed before')
      steps.say('the gift removed from this device')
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
      const signature = kept('signature')
      if (!signature) throw new Error('No signature is kept on this device: finish a check first (3).')
      const o = await offerFor(steps)
      const paths = await steps.time('keep the signature', () => keepSignatures(seed, o, [signature], HOSTS))
      drop('signature')
      steps.say(`kept in the Profiles folder at: ${paths.join(', ')}`)
      steps.say('the signature removed from this device')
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

  shown()
}
