// What a host sells, and buying a pack of credits for the Profiles folder: never for any other
// folder, since credits come in only there and leave it as pieces (stock.ts). The person pays on
// Stripe's page and comes back, maybe after the page closed, so the payment's id is kept first and
// redeemed on coming back, or at the next start, one payment a request: each is dropped only once
// the host added credits for it, or said it never will. See README.md, Credits.

import { folderIdOf } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'

import { HostSaid, PATHS, type Pack, type Rates, type Service, checkout, serviceAt } from '../host/client.ts'
import { asAnswer, badAnswer, noting } from './answers.ts'
import { type Keeper, atHost, changeKept, hostOf, readKept, withAdded, withoutThem } from './credits.ts'
import { type Reach, oneAtATime } from './send.ts'

/** A payment's id: a Stripe Checkout Session's, `cs_test_…` or `cs_live_…`, as the host checks it. */
const PAYMENT = /^cs_(test|live)_[A-Za-z0-9]{1,200}$/

/** How long a redeem waits for the host, as the host's client waits. */
const TIMEOUT_MS = 60_000

/** The host at `host`, from its own directory; null when it sells no pieces. A directory it gave with 200 that does not check is HostSaid `bad_answer`. */
export async function directoryAt(host: string, reach: Reach = {}): Promise<Service | null> {
  const at = hostOf(host)
  const n = noting(reach)
  try {
    return await serviceAt(at, n.fetch)
  } catch (err) {
    throw asAnswer(err, n.status(), at, 'gave a directory that does not check')
  }
}

/** What a host sells: what one credit buys there, in its words; what a piece is worth, and what each write costs per 1,000 bytes, in millionths of a credit; its packs, none when it sells none. */
export type ForSale = { unit: string; piece: number; rates: Rates; packs: Pack[] }

/** What `host` sells, from its own directory; null when it sells no pieces. */
export async function forSaleAt(host: string, reach: Reach = {}): Promise<ForSale | null> {
  const service = await directoryAt(host, reach)
  return service && { unit: service.unit, piece: service.piece, rates: service.rates, packs: service.packs }
}

/**
 * A pack of `credits` for the Profiles folder at `host`: Stripe's page to send the person to, once
 * the payment's id is kept with the keeper. An id not in Stripe's form is kept never, and HostSaid
 * `bad_answer`; one kept whose page is not https is taken back out, and HostSaid `bad_answer`. Coming
 * back, at `returnUrl`, or at the next start, the caller redeems it (redeemPacks). A host that sells
 * none says `not_for_sale`.
 */
export function payForPack(seed: Uint8Array, keeper: Keeper, host: string, credits: number, returnUrl: string, reach: Reach = {}): Promise<string> {
  const at = hostOf(host)
  return oneAtATime(reach, async (reach) => {
    const folder = folderIdOf((await mainKey(seed, '')).publicKey)
    let kept: string | undefined
    const keep = async (payment: unknown) => {
      if (typeof payment !== 'string' || !PAYMENT.test(payment)) throw badAnswer(at, "opened a payment whose id is not in Stripe's form")
      await changeKept(seed, keeper, (k) => {
        const h = atHost(k, at)
        h.payments = withAdded(h.payments, [payment])
      })
      kept = payment
    }
    const url: unknown = await checkout(at, folder, credits, returnUrl, keep, reach.fetch ?? fetch)
    if (typeof url !== 'string' || !URL.canParse(url) || new URL(url).protocol !== 'https:') {
      await changeKept(seed, keeper, (k) => {
        const h = atHost(k, at)
        h.payments = withoutThem(h.payments, [kept!])
      })
      throw badAnswer(at, 'gave a payment page that is not https')
    }
    return url
  })
}

/**
 * Every payment kept, each redeemed at its host, one a request: the millionths each host added. A
 * payment leaves what is kept only once its host added a whole number of millionths above 0 for it,
 * or said it was redeemed before (`used`), its page expired unpaid (`expired`), or it made no such
 * payment (`unknown`). One not yet paid stays kept, and so does one with any other answer: once every
 * payment was tried, the first such answer is given as it is, a request that failed or a host's
 * refusal; an answer with 200 adding no whole number above 0 is HostSaid `bad_answer`.
 */
export function redeemPacks(seed: Uint8Array, keeper: Keeper, reach: Reach = {}): Promise<{ [host: string]: number }> {
  return oneAtATime(reach, async (reach) => {
    const added: { [host: string]: number } = {}
    let failed: unknown
    for (const [host, at] of Object.entries(await readKept(seed, keeper))) {
      for (const payment of at.payments ?? []) {
        try {
          const got = await redeemed(host, payment, reach)
          if (got === 'kept') continue
          await changeKept(seed, keeper, (k) => {
            const h = atHost(k, host)
            h.payments = withoutThem(h.payments, [payment])
          })
          if (got !== 'dropped') added[host] = (added[host] ?? 0) + got
        } catch (err) {
          failed ??= err
        }
      }
    }
    if (failed !== undefined) throw failed
    return added
  })
}

/**
 * One payment redeemed at `host`, as the host's API has it (`POST /credits/redeem`): the millionths
 * the host added, 'dropped' when it never will, 'kept' while not yet paid; anything else throws. The
 * host's client's redeemPayments sums what several add and drops by its own rules, so each payment
 * is its own request here, judged by its own answer.
 */
async function redeemed(host: string, payment: string, reach: Reach): Promise<number | 'dropped' | 'kept'> {
  const res = await (reach.fetch ?? fetch)(`${host}${PATHS.redeem}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ payment }),
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const said = (await res.json().catch(() => null)) as { added?: unknown; error?: unknown; detail?: unknown } | null
  if (res.status === 200) {
    const added = said?.added
    if (typeof added !== 'number' || !Number.isSafeInteger(added) || added <= 0) throw badAnswer(host, 'redeemed a payment and said it added no whole number of millionths above 0')
    return added
  }
  const code = typeof said?.error === 'string' ? said.error : undefined
  if (res.status >= 400 && res.status < 500 && (code === 'used' || code === 'expired' || code === 'unknown')) return 'dropped'
  if (res.status === 402 && code === 'not_paid') return 'kept'
  throw new HostSaid(res.status, code, `${host} redeemed no payment: ${[code ?? res.status, typeof said?.detail === 'string' ? said.detail : undefined].filter(Boolean).join(', ')}`)
}
