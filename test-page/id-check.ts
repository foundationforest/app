// The ID check, by hand: one real ID check at the Forest Foundation's verifier, paid at Stripe, and
// what it brings, each step its own button showing its result and its time, as the first run does.
// Read the verifier, show its ID check's texts, and pick the document's country and a way: photo, any
// country; strong, where the verifier lists the country. Pay, once both lines are ticked, on Stripe's
// own page, which sends the person back here, or in a frame of this page (2b), the verifier's own
// payment page, which falls back to Stripe's where the frame cannot carry on. Open the check, on the
// way and country picked, which can change before each open, and go to its page, or take it in a
// frame (3b), which goes to its page where it cannot carry on there; back here, finish it; redeem its gift into the
// Profiles folder, which the first run started; keep its signatures there. Cancel cancels a payment
// whose price was not taken; Forget this check clears the device, after saying what is lost.
//
// What must survive the trips is kept on the device (id-kept.ts): in the clear, only the step to take
// next and the passkey that opens the rest; locked with the seed, the check under way, from before
// Stripe's page opens till its finish is kept, then what the finish gave back. Nothing is replaced:
// paying is refused while an ID check is kept, and opening while a check is open, as one that passed
// would be deleted at Didit and a try used. Each refusal shows its code and what the person can do
// about it (id-refusals.ts); the line above the buttons says which step is next and how many tries
// are left. A finish whose answer came over an hour late (`session_used`) keeps what the verifier
// holds instead, without the facts lists and the gift that came only with the answer.
//
// It opens only from the app's own page, by the first run's rule: Stripe and Didit send the person
// back to the page that sent them, and the verifier takes no origin but the app's (`bad_return_url`).
// A check taken elsewhere, under a passkey made for that page, would put the person's real face and
// ID at Didit under that passkey's number, and their own passkey's check would then be refused as a
// person counted already.

import { creditsText } from '../host/client.ts'
import {
  APP_HOST,
  CHECK_FRAME_ALLOW,
  type Finished,
  PAY_FRAME_ALLOW,
  type Offer,
  VerifierSaid,
  type VerifierSignature,
  cancelIdCheck,
  finishIdCheck,
  governmentStep,
  keepSignatures,
  lockFinished,
  lockUnderWay,
  openFinished,
  openIdCheck,
  openUnderWay,
  payIdCheck,
  payIdCheckInFrame,
  readVerifier,
  redeemGift,
  verifierHolds,
  watchCheck,
  watchPayment,
} from '../inside/index.ts'
import { countries } from './countries.ts'
import { inFrame } from './frames.ts'
import type { Seeds } from './first-run.ts'
import { HOSTS, VERIFIER } from './hosts.ts'
import { type IdNext, type IdRun, forgetIdCheck, idDrop, idKeep, idKept, idNext, tries } from './id-kept.ts'
import { type After, type IdStep, type Tries, afterRefusal } from './id-refusals.ts'
import { $, Plain, type Steps, button, errorLine } from './steps.ts'

/** The section's buttons, all off while one of its steps runs. */
const BUTTONS = ['id-read', 'id-pay', 'id-pay-frame', 'id-open', 'id-open-frame', 'id-back', 'id-finish', 'id-redeem', 'id-keep', 'id-cancel', 'id-forget']
/** The steps at which a payment is kept, for Cancel. */
const PAID: IdNext[] = ['open', 'finish', 'spent']
const NOT_FOR_SALE = 'The verifier sells no ID check now: none can be paid for.'
/** Forget this check takes a second press within this long. */
const AGAIN_MS = 10_000
const FORGET_AGAIN = 'Tap again to forget this check'
const HOLD_LATER = 'the verifier cancels its hold later on its own, its price not taken'
const NO_FACTS = "its signatures' facts lists (the verifier gives the signatures again, but without them)"
/** What Forget this check loses, by the step that is next. */
const LOST: Record<IdNext, string> = {
  open: `- the payment: this device can no longer open a check with it, or cancel it; ${HOLD_LATER}`,
  finish: `- the check open and its payment: this device can no longer finish it, or cancel the payment; ${HOLD_LATER}`,
  spent: '- the payment, which opens no check any more: this device can no longer cancel it',
  redeem: `- the finished check, locked: ${NO_FACTS}, and its gift's ticket`,
  keep: `- the finished check, locked: ${NO_FACTS}`,
  gift: "- the gift's ticket: it can no longer be redeemed",
}

const short = (text: string) => `${text.slice(0, 8)}…`
/** A cancel that found nothing to release: nothing held, or its price taken. */
const isNothingHeld = (err: unknown) => err instanceof VerifierSaid && (err.code === 'not_paid' || err.code === 'payment_used')
const credits = (millionths: number) => `${creditsText(millionths)} credits`

/** A price as Stripe's Price gives it, in the currency's smallest unit, as text. */
function priceText({ amount, currency }: { amount: number; currency: string }): string {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() })
  return format.format(amount / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2))
}

/** A refusal whose change to what is kept is made already: the step says it, and what the person can do. */
class Refused extends Error {
  readonly refusal: unknown
  readonly after: After
  constructor(refusal: unknown, after: After) {
    super()
    this.refusal = refusal
    this.after = after
  }
}

type Choice = { way: 'photo' | 'strong'; country: string }

/** The ID check's buttons. `shown` says again which step is next and which passkey it uses: call it when the passkey in use changes. */
export function idCheck({ current, withSeed }: Seeds): { shown(): void } {
  /** The check under way as a step on this page last opened or kept it, and the verifier's offer as last read: for the tries left. */
  let run: IdRun | null = null
  let read: Offer | null = null

  const country = $<HTMLSelectElement>('id-country')
  const way = $<HTMLSelectElement>('id-way')
  /** The way and country picked under step 1, once a country is. */
  const picked = (): Choice | null => (!$('id-pick').hidden && country.value ? { way: way.value as Choice['way'], country: country.value } : null)
  /** The choice the next check opens on: the one picked under step 1, else the one kept. */
  const choiceFor = (r: IdRun): Choice => picked() ?? { way: r.way, country: r.country }
  /**
   * The tries `r` has left on `choice`: the payment's, as the verifier said when a check last opened (before the first, as
   * many as `GET /` says), or fewer where the verifier gives a country's strong way its own, which it does not count here.
   */
  const triesOf = (r: IdRun, choice: Choice): Tries => {
    const own = choice.way === 'strong' ? read?.strong.ways.find((w) => w.country === choice.country)?.tries : undefined
    return { payment: r.left, way: own === undefined ? r.left : Math.min(r.left, Math.max(0, own - (r.strong[choice.country] ?? 0))) }
  }

  const shown = () => {
    const next = idKept('next')
    let known = ''
    if (next === 'open' || next === 'finish') {
      if (!run) known = 'Its tries left show once a step here has asked for its passkey.'
      else if (next === 'open') {
        const c = choiceFor(run)
        known = `This payment has ${tries(triesOf(run, c).way)} left for the ${c.way} way and ${c.country}.`
      } else known = `This payment has ${tries(run.left)} left after this one.`
    }
    $('id-next').textContent = `Next: ${idNext(known)}`
    for (const back of ['id-back', 'id-back-out']) $(back).hidden = next !== 'finish'
    const uses = idKept('passkey')
    const now = current()
    $('id-passkey').textContent =
      next && uses && uses.id !== now?.id ? `This ID check uses the passkey ${short(uses.id)}, ${uses.kind}, not the one in use above${now ? `, ${short(now.id)}` : ''}: its steps ask for that one.` : ''
  }
  /** The ID check's passkey: the one it began with, while it keeps anything, else the one in use. */
  const withIdSeed = <T>(action: (seed: Uint8Array) => Promise<T>) => withSeed(idKept('passkey') ?? current(), action)
  /** This page, where Stripe and Didit send the person back. */
  const here = () => location.origin + location.pathname

  /** A step's button: all the section's buttons off while it runs; a refusal says its code and what the person can do. */
  const step = (id: string, at: IdStep, action: (steps: Steps) => Promise<void>) =>
    button(
      id,
      `${id}-out`,
      async (steps) => {
        for (const b of BUTTONS) $<HTMLButtonElement>(b).disabled = true
        try {
          await action(steps)
        } catch (err) {
          if (err instanceof Plain) throw err
          const [refusal, after] = err instanceof Refused ? [err.refusal, err.after] : [err, afterRefusal(at, err)]
          steps.say(errorLine(refusal))
          steps.say(`what you can do: ${after.say}`)
        }
      },
      () => {
        for (const b of BUTTONS) $<HTMLButtonElement>(b).disabled = false
        shown()
      },
    )

  /** What the verifier offers, read once a page unless step 1 reads it again. */
  let offer: Promise<Offer> | null = null
  const offerFor = (steps: Steps, again = false): Promise<Offer> => {
    if (again || !offer) {
      const reading = steps.time('read the verifier', () => readVerifier(VERIFIER))
      offer = reading
      reading.then(
        (o) => void (read = o),
        () => void (offer === reading && (offer = null)),
      )
    }
    return offer
  }

  /** The check under way, kept locked, opened with the ID check's seed. */
  const openRun = async (steps: Steps, seed: Uint8Array) => {
    const locked = idKept('run')
    if (!locked) throw new Plain(`No paid ID check is kept on this device. Next: ${idNext()}`)
    run = await steps.time('open what this device keeps', () => openUnderWay<IdRun>(seed, locked))
    return run
  }
  /** The check under way kept, locked, with the step that is next. */
  const keepRun = async (seed: Uint8Array, r: IdRun, next: IdNext) => {
    idKeep('run', await lockUnderWay(seed, r))
    idKeep('next', next)
    run = r
  }
  /** What a finish gave back kept, locked, with the step that is next; the check under way removed. */
  const keepFinished = async (seed: Uint8Array, finished: Finished, next: IdNext) => {
    idKeep('finished', await lockFinished(seed, finished))
    idKeep('next', next)
    idDrop('run')
    run = null
  }
  const forget = () => {
    forgetIdCheck()
    run = null
  }
  /** What a finished check gave back, kept locked, opened with the ID check's seed. */
  const openKept = (steps: Steps, seed: Uint8Array) => {
    const locked = idKept('finished')
    if (!locked) throw new Plain(`No finished ID check is kept on this device. Next: ${idNext()}`)
    return steps.time('open what this device keeps', () => openFinished(seed, locked))
  }

  const option = (value: string, text: string) => Object.assign(document.createElement('option'), { value, textContent: text })
  /** The ways for the country picked: photo always, strong where the verifier lists the country, with its government step; the way picked kept while offered. */
  const waysFor = (o: Offer) => {
    const was = way.value
    const strong = o.strong.ways.find((w) => w.country === country.value)
    way.replaceChildren(
      option('photo', 'photo: a photo of the document'),
      ...(strong ? [option('strong', `strong: the photo, then ${strong.register ? `the register, ${strong.register}` : `an identity app: ${strong.wallets?.join(', ')}`}`)] : []),
    )
    if ([...way.options].some((w) => w.value === was)) way.value = was
  }

  step('id-read', 'read', async (steps) => {
    $('id-pick').hidden = true
    for (const tick of ['id-agree', 'id-cancel-right']) $<HTMLInputElement>(tick).checked = false
    const o = await offerFor(steps, true)
    steps.say(`name: ${o.name}`)
    steps.say(`ID key: ${short(o.id.key)}, ${o.id.facts.length} facts; strong key: ${short(o.strong.key)}, ${o.strong.facts.length} facts`)
    steps.say(`the strong way's countries: ${o.strong.ways.map((w) => (w.tries ? `${w.country} (${tries(w.tries)})` : w.country)).join(', ') || 'none'}`)
    if (!o.id.forSale) {
      steps.say(NOT_FOR_SALE)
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
    country.onchange = () => {
      waysFor(o)
      shown()
    }
    way.onchange = shown
    waysFor(o)
    $('id-pick').hidden = false
    steps.say('its texts for an ID check are below: read them, pick the country of your document and a way, and tick both lines to pay (2); the way and country can change before each check opens (3)')
  })

  /** An ID check paid for on Stripe's page, gone to, or, `framed`, on the verifier's payment page in the frame below. */
  const pay = async (steps: Steps, framed: boolean) => {
    const next = idKept('next')
    if (next) throw new Plain(`This device keeps an ID check. Next: ${idNext()}${PAID.includes(next) ? ' To pay for a new one, cancel this one first.' : ''}`)
    if (read && !read.id.forSale) throw new Plain(NOT_FOR_SALE)
    const ticked = ['id-agree', 'id-cancel-right'].every((tick) => $<HTMLInputElement>(tick).checked)
    if ($('id-pick').hidden || !ticked) throw new Plain('Read the verifier first (1), then tick both lines under its texts: nothing is paid before.')
    const choice = picked()
    if (!choice) throw new Plain('Pick the country of your document first: nothing is paid before.')
    const k = current()
    await withSeed(k, async (seed) => {
      const o = await offerFor(steps)
      try {
        if (framed) {
          const { check, frame } = await steps.time('pay for an ID check in a frame', () => payIdCheckInFrame(seed, o))
          idKeep('passkey', k!)
          await keepRun(seed, { check, ...choice, left: o.id.tries, strong: {} }, 'open')
          steps.say(`kept on this device, locked: the payment, ${short(check.payment)}, the ${choice.way} way and ${choice.country}`)
          steps.say(`the verifier's payment page in the frame below, from ${new URL(frame).host}`)
          const end = await inFrame('id-pay-view', frame, PAY_FRAME_ALLOW, (view) => watchPayment(o, view))
          if (end === 'done') return steps.say('its page says the person has paid: open the check (3 or 3b)')
          // Paid after all, its message lost: the hold is released, as Cancel releases it.
          steps.say("the frame did not answer: this payment is cancelled, and a new one made on Stripe's page")
          await steps.time('cancel the payment', async () => {
            try {
              await cancelIdCheck(o, check)
            } catch (err) {
              if (!isNothingHeld(err)) throw err
            }
          })
          forget()
        }
        const { check, url } = await steps.time('pay for an ID check', () => payIdCheck(seed, o, { returnUrl: here() }))
        idKeep('passkey', k!)
        await keepRun(seed, { check, ...choice, left: o.id.tries, strong: {} }, 'open')
        steps.say(`kept on this device, locked: the payment, ${short(check.payment)}, the ${choice.way} way and ${choice.country}`)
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
  }
  step('id-pay', 'pay', (steps) => pay(steps, false))
  step('id-pay-frame', 'pay', (steps) => pay(steps, true))

  /** A check opened on the payment kept and its page gone to, or, `framed`, taken in the frame below where it can be. */
  const open = async (steps: Steps, framed: boolean) => {
    const next = idKept('next')
    if (next === 'finish') {
      throw new Plain("A check is open, and it may have passed: opening another would delete it at Didit and use a try. Go back to its page (Back to the check's page), then finish it (4).")
    }
    if (next !== 'open') throw new Plain(`${next ? 'This ID check opens no check now' : 'No paid ID check is kept on this device'}. Next: ${idNext()}`)
    await withIdSeed(async (seed) => {
      const r = await openRun(steps, seed)
      const choice = choiceFor(r)
      const o = await offerFor(steps)
      try {
        const { check, url, triesLeft } = await steps.time('open the check', () => openIdCheck(o, r.check, { ...choice, returnUrl: here() }))
        const strong = choice.way === 'strong' ? { ...r.strong, [choice.country]: (r.strong[choice.country] ?? 0) + 1 } : r.strong
        await keepRun(seed, { ...r, ...choice, check, url, left: triesLeft, strong }, 'finish')
        steps.say(`kept on this device, locked: the check, ${short(check.sessionId!)}, on the ${choice.way} way and ${choice.country}; this payment has ${tries(triesLeft)} left after it`)
        if (framed && choice.way === 'strong' && 'apps' in (governmentStep(o, choice.country) ?? {})) {
          steps.say("the strong way in this country leaves for the person's identity app: its page opens on its own, not in a frame")
        } else if (framed) {
          steps.say(`its page in the frame below, from ${new URL(url).host}`)
          const end = await inFrame('id-check-frame', url, CHECK_FRAME_ALLOW, (frame) => watchCheck(url, frame))
          if (end === 'done') return steps.say('its page says the person is through: finish the check (4), which says how it went')
          if (end === 'left') return steps.say("the person left its page: the check stays open; go back to its page, or finish it (4) once done")
          steps.say('the frame did not answer, or the camera is refused in it: its page opens on its own, and sends the person back here')
        }
        steps.say(`going to its page at ${new URL(url).host}`)
        location.assign(url)
      } catch (err) {
        const after = afterRefusal('open', err)
        const own = o.strong.ways.find((w) => w.country === choice.country)?.tries
        if (after.over) await keepRun(seed, { ...r, left: 0 }, 'spent')
        else if (err instanceof VerifierSaid && err.code === 'strong_tries_used' && own) await keepRun(seed, { ...r, strong: { ...r.strong, [choice.country]: own } }, 'open')
        throw new Refused(err, after)
      }
    })
  }
  step('id-open', 'open', (steps) => open(steps, false))
  step('id-open-frame', 'open', (steps) => open(steps, true))

  step('id-back', 'back', async (steps) => {
    if (idKept('next') !== 'finish') throw new Plain(`No check is open on this device. Next: ${idNext()}`)
    await withIdSeed(async (seed) => {
      const { url } = await openRun(steps, seed)
      steps.say(`going back to its page at ${new URL(url!).host}: no try is used`)
      location.assign(url!)
    })
  })

  /** After `session_used`: the finish's answer is not given again, so keep the signatures the verifier holds for this person's number. */
  const keepHeld = async (steps: Steps, seed: Uint8Array, o: Offer, r: IdRun) => {
    const holds = await steps.time('read what the verifier holds', () => verifierHolds(seed, o))
    const held = [...holds.id, ...holds.strong]
    if (held.length === 0) {
      await keepRun(seed, { ...r, left: 0 }, 'spent')
      steps.say('the verifier holds no ID signature for this person\'s number: this check signed for another number')
      steps.say('what you can do: nothing more for this check; cancel this one, then pay for a new one (2)')
      return
    }
    await keepFinished(seed, { signatures: [...held, ...(holds.face ? [holds.face] : [])] }, 'keep')
    steps.say(`kept on this device, locked, from what the verifier holds for this person's number: ${held.length} ID or strong signature${held.length === 1 ? '' : 's'}${holds.face ? ' and the face one' : ''}`)
    steps.say("gone: their facts lists and the gift, which came only with the check's answer, and the verifier gives that again only within the hour after it signed")
    steps.say('what you can do: keep the signatures (6)')
  }

  step('id-finish', 'finish', async (steps) => {
    if (idKept('next') !== 'finish') throw new Plain(`No check is open on this device. Next: ${idNext()}`)
    await withIdSeed(async (seed) => {
      const r = await openRun(steps, seed)
      const o = await offerFor(steps)
      let done: Awaited<ReturnType<typeof finishIdCheck>>
      try {
        done = await steps.time('finish the check', () => finishIdCheck(seed, o, r.check))
      } catch (err) {
        if (err instanceof VerifierSaid && err.code === 'session_used') {
          steps.say(errorLine(err))
          return keepHeld(steps, seed, o, r)
        }
        const after = afterRefusal('finish', err, triesOf(r, r))
        if (after.gone) {
          // The verifier keeps this check's refusal, or Didit has it no more: the next try opens a new one.
          const { sessionId: _, ...check } = r.check
          const { url: __, ...rest } = r
          await keepRun(seed, { ...rest, check, ...(after.over && { left: 0 }) }, after.over ? 'spent' : 'open')
        }
        throw new Refused(err, after)
      }
      const signatures = [done.face, done.id, done.strong].filter((s): s is VerifierSignature => s !== null)
      const gift = done.gift && 'ticket' in done.gift ? done.gift : undefined
      await keepFinished(seed, { signatures, ...(gift && { gift }) }, gift ? 'redeem' : 'keep')
      for (const [kind, s] of [['face', done.face], ['ID', done.id], ['strong', done.strong]] as const) {
        if (s) steps.say(`signature: by the ${kind} key, for this person's number, with ${s.factList!.length} facts`)
      }
      steps.say(!done.gift ? 'gift: none offered' : 'ticket' in done.gift ? `gift: a ticket for ${done.gift.host}` : `gift: none, the verifier said ${done.gift.error}`)
      steps.say('kept on this device, locked: the signatures with their facts lists, and the gift; the check under way removed')
    })
  })

  step('id-redeem', 'redeem', async (steps) => {
    const next = idKept('next')
    if (next !== 'redeem' && next !== 'gift') throw new Plain(`No gift is kept on this device. Next: ${idNext()}`)
    await withIdSeed(async (seed) => {
      const finished = await openKept(steps, seed)
      const gift = finished.gift
      if (!gift) throw new Plain(`No gift is kept on this device. Next: ${idNext()}`)
      const added = await steps.time('redeem the gift', () => redeemGift(seed, gift, HOSTS))
      steps.say(added ? `added: ${credits(added)}` : 'added: nothing, it was redeemed before')
      if (finished.signatures.length === 0) {
        forget()
        steps.say('the ID check ends: nothing of it is kept on this device now')
        return
      }
      await keepFinished(seed, { signatures: finished.signatures }, 'keep')
      steps.say('the gift removed from what this device keeps')
    })
  })

  step('id-keep', 'keep', async (steps) => {
    const next = idKept('next')
    if (next === 'gift') throw new Plain(`The signatures are kept already. Next: ${idNext()}`)
    if (next !== 'redeem' && next !== 'keep') throw new Plain(`No finished ID check is kept on this device. Next: ${idNext()}`)
    await withIdSeed(async (seed) => {
      const finished = await openKept(steps, seed)
      const o = await offerFor(steps)
      const paths = await steps.time('keep the signatures', () => keepSignatures(seed, o, finished.signatures, HOSTS))
      steps.say(`kept in the Profiles folder at: ${paths.join(', ')}`)
      if (finished.gift) {
        await keepFinished(seed, { signatures: [], gift: finished.gift }, 'gift')
        steps.say('the gift is not redeemed yet: this device keeps it alone, locked; redeem it (5)')
        return
      }
      forget()
      steps.say('the ID check ends: nothing of it is kept on this device now')
    })
  })

  step('id-cancel', 'cancel', async (steps) => {
    const next = idKept('next')
    if (next === null) {
      steps.say('no ID check is kept on this device: nothing to cancel')
      return
    }
    if (!PAID.includes(next)) {
      steps.say(`nothing to cancel: the check finished, which ended its payment. Next: ${idNext()}`)
      return
    }
    await withIdSeed(async (seed) => {
      const r = await openRun(steps, seed)
      const o = await offerFor(steps)
      try {
        await steps.time('cancel the payment', () => cancelIdCheck(o, r.check))
        steps.say('cancelled: its hold at Stripe is released, and its price is not taken')
      } catch (err) {
        if (!(err instanceof VerifierSaid) || !['not_paid', 'payment_used'].includes(err.code!)) throw err
        if (err.code === 'not_paid') steps.say(`nothing to cancel: this payment holds no money at Stripe (${err.code})`)
        else if (next === 'finish') {
          steps.say(`nothing to cancel: its price was taken, as the check open gave a new signature (${err.code})`)
          steps.say('what you can do: finish it (4) to get its signatures; nothing is forgotten')
          return
        } else steps.say(`nothing to cancel: its price was taken (${err.code})`)
      }
      forget()
      steps.say('the ID check is forgotten on this device')
    })
  })

  const FORGET = $('id-forget').textContent
  let again: ReturnType<typeof setTimeout> | undefined
  step('id-forget', 'forget', async (steps) => {
    const next = idKept('next')
    if (next === null) {
      forget()
      steps.say('nothing of an ID check is kept on this device')
      return
    }
    if (again === undefined) {
      $('id-forget').textContent = FORGET_AGAIN
      again = setTimeout(() => {
        again = undefined
        $('id-forget').textContent = FORGET
      }, AGAIN_MS)
      steps.say('tap again within 10 seconds to forget this check; this device then loses:')
      steps.say(LOST[next])
      steps.say('nothing changes at the verifier, at Stripe or at the host')
      return
    }
    clearTimeout(again)
    again = undefined
    $('id-forget').textContent = FORGET
    forget()
    steps.say('forgotten: nothing of an ID check is kept on this device')
  })

  shown()
  return { shown }
}
