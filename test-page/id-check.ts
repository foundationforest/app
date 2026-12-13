// The ID check, by hand: one real ID check at the Forest Foundation's verifier, paid at Stripe, and
// what it brings, each step its own button showing its result and its time, as the first run does.
// Read the verifier, show its ID check's texts, and pick the document's country and a way: photo, any
// country; strong, where the verifier lists the country. Pay, once both lines are ticked, on Stripe's
// own page, which sends the person back here. Open the check and go to its page; back here, finish
// it; redeem its gift into the Profiles folder, which the first run started; keep its signatures
// there, which ends it. Cancel cancels a payment whose price was not taken.
//
// What must survive the trips is kept on the device (id-kept.ts): the payment and the choice before
// Stripe's page opens, since the payment comes back nowhere else; what finishing gave back, locked.
// Nothing kept is replaced: paying opens nothing while an ID check is kept. Each refusal shows its
// code and what the person can do about it (id-refusals.ts), and the line above the buttons says
// which step is next and how many tries the payment has left.
//
// It opens only from the app's own page, by the first run's rule: Stripe and Didit send the person
// back to the page that sent them, and the verifier takes no origin but the app's (`bad_return_url`).
// A check taken elsewhere, under a passkey made for that page, would put the person's real face and
// ID at Didit under that passkey's number, and their own passkey's check would then be refused as a
// person counted already.

import { creditsText } from '../host/client.ts'
import {
  APP_HOST,
  type Offer,
  VerifierSaid,
  type VerifierSignature,
  cancelIdCheck,
  finishIdCheck,
  keepSignatures,
  lockFinished,
  openFinished,
  openIdCheck,
  payIdCheck,
  readVerifier,
  redeemGift,
} from '../inside/index.ts'
import { countries } from './countries.ts'
import type { Seeds } from './first-run.ts'
import { HOSTS, VERIFIER } from './hosts.ts'
import { forgetIdCheck, idKeep, idKept, idNext, keepsAnIdCheck } from './id-kept.ts'
import { type IdStep, afterRefusal } from './id-refusals.ts'
import { $, Plain, type Steps, button, errorLine } from './steps.ts'

const short = (text: string) => `${text.slice(0, 8)}…`
const credits = (millionths: number) => `${creditsText(millionths)} credits`

/** A price as Stripe's Price gives it, in the currency's smallest unit, as text. */
function priceText({ amount, currency }: { amount: number; currency: string }): string {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() })
  return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2))
}

/** The ID check's buttons. `shown` says again which step is next and which passkey it uses: call it when the passkey in use changes. */
export function idCheck({ current, withSeed }: Seeds): { shown(): void } {
  const shown = () => {
    $('id-next').textContent = `Next: ${idNext()}`
    const uses = idKept('passkey')
    const now = current()
    $('id-passkey').textContent =
      uses && uses.id !== now?.id ? `This ID check uses the passkey ${short(uses.id)}, ${uses.kind}, not the one in use above${now ? `, ${short(now.id)}` : ''}: its steps ask for that one.` : ''
  }
  /** The ID check's passkey: the one it began with, while it keeps anything, else the one in use. */
  const withIdSeed = <T>(action: (seed: Uint8Array) => Promise<T>) => withSeed(idKept('passkey') ?? current(), action)
  /** This page, where Stripe and Didit send the person back. */
  const here = () => location.origin + location.pathname

  /** A step's button: a refusal says its code and what the person can do, and what it changes of what is kept. */
  const step = (id: string, at: IdStep, action: (steps: Steps) => Promise<void>) =>
    button(
      id,
      `${id}-out`,
      async (steps) => {
        try {
          await action(steps)
        } catch (err) {
          if (err instanceof Plain) throw err
          steps.say(errorLine(err))
          const run = idKept('run')
          const after = afterRefusal(at, err, run?.left ?? 0)
          if (run && (after.over || after.gone)) {
            const { sessionId: _, ...check } = run.check
            idKeep('run', { ...run, ...(after.gone && { check }), ...(after.over && { left: 0 }) })
          }
          steps.say(`what you can do: ${after.say}`)
        }
      },
      shown,
    )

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

  /** What a finished check gave back, kept locked, opened with the ID check's seed. */
  const openKept = async (steps: Steps, seed: Uint8Array) => {
    const locked = idKept('finished')
    if (!locked) throw new Plain(`No finished ID check is kept on this device. Next: ${idNext()}`)
    return steps.time('open what this device keeps', () => openFinished(seed, locked))
  }

  const country = $<HTMLSelectElement>('id-country')
  const way = $<HTMLSelectElement>('id-way')
  const option = (value: string, text: string) => Object.assign(document.createElement('option'), { value, textContent: text })
  /** The ways for the country picked: photo always, strong where the verifier lists the country, with its government step. */
  const waysFor = (o: Offer) => {
    const strong = o.strong.ways.find((w) => w.country === country.value)
    way.replaceChildren(
      option('photo', 'photo: a photo of the document'),
      ...(strong ? [option('strong', `strong: the photo, then ${strong.register ? `the register, ${strong.register}` : `an identity app: ${strong.wallets?.join(', ')}`}`)] : []),
    )
  }

  step('id-read', 'read', async (steps) => {
    $('id-pick').hidden = true
    for (const tick of ['id-agree', 'id-cancel-right']) $<HTMLInputElement>(tick).checked = false
    const o = await offerFor(steps, true)
    steps.say(`name: ${o.name}`)
    steps.say(`ID key: ${short(o.id.key)}, ${o.id.facts.length} facts; strong key: ${short(o.strong.key)}, ${o.strong.facts.length} facts`)
    steps.say(`the strong way's countries: ${o.strong.ways.map((w) => w.country).join(', ') || 'none'}`)
    if (!o.id.forSale) {
      steps.say('for sale: no')
      steps.say('what you can do: nothing more: the verifier sells no ID check now')
      return
    }
    steps.say(`for sale: ${o.id.price ? priceText(o.id.price) : 'at a price Stripe has not said yet'}, for ${o.id.tries} tries`)
    if (o.id.testPayments) steps.say("Stripe is in test mode: no card is charged, and Stripe's test card pays: 4242 4242 4242 4242, any date ahead, any CVC")
    steps.say(o.gift ? `gift: ${o.gift.id} credits for a new ID signature, ${o.gift.strong} for a new strong one, at ${o.gift.host}` : 'gift: none')
    const texts = [o.consent, o.agree, o.id.cancelRight]
    if (!texts.every((t) => typeof t === 'string' && t !== '')) throw new Error('The verifier serves no texts for an ID check: none is paid for without them.')
    $('id-consent').textContent = o.consent
    $('id-agree-text').textContent = o.agree
    $('id-cancel-right-text').textContent = o.id.cancelRight
    if (country.options.length === 0) country.replaceChildren(option('', 'the country of your document'), ...countries().map((c) => option(c.code, `${c.name} (${c.code})`)))
    country.onchange = () => waysFor(o)
    waysFor(o)
    $('id-pick').hidden = false
    steps.say('its texts for an ID check are below: read them, pick the country of your document and a way, and tick both lines to pay (2)')
  })

  step('id-pay', 'pay', async (steps) => {
    if (keepsAnIdCheck()) throw new Plain(`This device keeps an ID check. Next: ${idNext()} To pay for a new one, cancel this one first.`)
    const ticked = ['id-agree', 'id-cancel-right'].every((tick) => $<HTMLInputElement>(tick).checked)
    if ($('id-pick').hidden || !ticked) throw new Plain('Read the verifier first (1), then tick both lines under its texts: nothing is paid before.')
    if (!country.value) throw new Plain('Pick the country of your document first: nothing is paid before.')
    const picked = { way: way.value as 'photo' | 'strong', country: country.value }
    const k = current()
    await withSeed(k, async (seed) => {
      const o = await offerFor(steps)
      try {
        const { check, url } = await steps.time('pay for an ID check', () => payIdCheck(seed, o, { returnUrl: here() }))
        idKeep('passkey', k!)
        idKeep('run', { check, ...picked, left: o.id.tries })
        steps.say(`kept on this device: the payment, ${short(check.payment)}, the ${picked.way} way and ${picked.country}`)
        steps.say(`going to Stripe's page at ${new URL(url).host}`)
        location.assign(url)
      } catch (err) {
        if (err instanceof VerifierSaid && err.code === 'bad_return_url') {
          steps.say(
            `the verifier sends no one back to ${location.origin}: an ID check opens only from https://${APP_HOST}/test, since one taken here, under a passkey made for this page, would put the person's real face and ID at Didit under its number, and their own passkey's check would then be refused as a person counted already`,
          )
          steps.say('nothing is kept')
        }
        throw err
      }
    })
  })

  step('id-open', 'open', async (steps) => {
    if (idKept('finished')) throw new Plain(`This device keeps a finished ID check. Next: ${idNext()}`)
    const run = idKept('run')
    if (!run) throw new Plain(`No paid ID check is kept on this device. Next: ${idNext()}`)
    const o = await offerFor(steps)
    const { check, url } = await steps.time('open the check', () => openIdCheck(o, run.check, { way: run.way, country: run.country, returnUrl: here() }))
    // Didit may answer the same unfinished check again: the verifier then gives its try back.
    const same = check.sessionId === run.check.sessionId
    const left = same ? run.left : Math.max(0, run.left - 1)
    idKeep('run', { ...run, check, left })
    steps.say(same ? `the same check again, ${short(check.sessionId!)}: no try used` : `kept on this device: the check, ${short(check.sessionId!)}; this payment has ${left} left after it`)
    steps.say(`going to its page at ${new URL(url).host}`)
    location.assign(url)
  })

  step('id-finish', 'finish', (steps) =>
    withIdSeed(async (seed) => {
      const run = idKept('run')
      if (!run?.check.sessionId) throw new Plain(`No ID check under way is kept on this device. Next: ${idNext()}`)
      const o = await offerFor(steps)
      const done = await steps.time('finish the check', () => finishIdCheck(seed, o, run.check))
      const signatures = [done.face, done.id, done.strong].filter((s): s is VerifierSignature => s !== null)
      const ticket = done.gift && 'ticket' in done.gift ? done.gift : undefined
      // Finished again, within the hour after it signed: the same signatures and the same ticket. A
      // gift redeemed since stays redeemed: what is kept says so.
      const locked = idKept('finished')
      const had = locked ? await steps.time('open what this device keeps', () => openFinished(seed, locked)) : null
      const keeping = had ? had.gift : ticket
      idKeep('finished', await lockFinished(seed, { signatures, ...(keeping && { gift: keeping }) }))
      for (const [kind, s] of [['face', done.face], ['ID', done.id], ['strong', done.strong]] as const) {
        if (s) steps.say(`signature: by the ${kind} key, for this person's number, with ${s.factList!.length} facts`)
      }
      const gift = done.gift
      steps.say(!gift ? 'gift: none offered' : 'ticket' in gift ? `gift: a ticket for ${gift.host}` : `gift: none, the verifier said ${gift.error}`)
      steps.say(had ? 'kept on this device, locked, again: the signatures, and the gift unless it was redeemed' : 'kept on this device, locked: the signatures with their facts lists, and the gift')
    }),
  )

  step('id-redeem', 'redeem', (steps) =>
    withIdSeed(async (seed) => {
      const finished = await openKept(steps, seed)
      if (!finished.gift) {
        steps.say('no gift is left in what this device keeps: it was redeemed, or the check gave none')
        return
      }
      const gift = finished.gift
      const added = await steps.time('redeem the gift', () => redeemGift(seed, gift, HOSTS))
      idKeep('finished', await lockFinished(seed, { signatures: finished.signatures }))
      steps.say(added ? `added: ${credits(added)}` : 'added: nothing, it was redeemed before')
      steps.say('the gift removed from what this device keeps')
    }),
  )

  step('id-keep', 'keep', (steps) =>
    withIdSeed(async (seed) => {
      const finished = await openKept(steps, seed)
      if (finished.gift) throw new Plain('Its gift is not redeemed yet: redeem it first (5), since keeping the signatures ends the ID check.')
      const o = await offerFor(steps)
      const paths = await steps.time('keep the signatures', () => keepSignatures(seed, o, finished.signatures, HOSTS))
      forgetIdCheck()
      steps.say(`kept in the Profiles folder at: ${paths.join(', ')}`)
      steps.say('the ID check ends: nothing of it is kept on this device now')
    }),
  )

  step('id-cancel', 'cancel', async (steps) => {
    const run = idKept('run')
    if (!run) {
      steps.say(`no paid ID check is kept on this device: nothing to cancel. Next: ${idNext()}`)
      return
    }
    const o = await offerFor(steps)
    const finished = idKept('finished') !== null
    try {
      await steps.time('cancel the payment', () => cancelIdCheck(o, run.check))
      steps.say('cancelled: its hold at Stripe is released, and its price is not taken')
    } catch (err) {
      if (!(err instanceof VerifierSaid) || !['not_paid', 'payment_used'].includes(err.code!)) throw err
      if (err.code === 'not_paid') steps.say(`nothing to cancel: this payment holds no money at Stripe (${err.code})`)
      else {
        steps.say(`nothing to cancel: its price was taken, as the check gave a new signature (${err.code})`)
        if (!finished && run.check.sessionId) {
          steps.say('finish the check (4) to get its signatures, within the hour after it signed: nothing is forgotten')
          return
        }
      }
    }
    if (finished) {
      steps.say(`this device still keeps the finished check. Next: ${idNext()}`)
      return
    }
    forgetIdCheck()
    steps.say('the ID check is forgotten on this device')
  })

  shown()
  return { shown }
}
