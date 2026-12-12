// What a host sells, and buying a pack of credits for the Profiles folder: never for any other
// folder, since credits come in only there and leave it as pieces (stock.ts). The person pays on
// Stripe's page and comes back, maybe after the page closed, so the payment's id is kept first and
// redeemed on coming back, or at the next start. See README.md, Credits.

import { folderIdOf } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'

import { HostSaid, type Pack, type Service, checkout, redeemPayments, serviceAt } from '../host/client.ts'
import { asAnswer, noting } from './answers.ts'
import { BAD_ANSWER } from './checks.ts'
import { type Keeper, opened } from './credits.ts'
import { type Reach, oneAtATime } from './send.ts'

/** The host at `host`, from its own directory; null when it sells no pieces. A directory that does not check is HostSaid `bad_answer`. */
export async function directoryAt(host: string, reach: Reach = {}): Promise<Service | null> {
  const n = noting(reach)
  try {
    return await serviceAt(host, n.fetch)
  } catch (err) {
    throw asAnswer(err, n.answered(), host, 'gave a directory that does not check')
  }
}

/** What a host sells: what one credit buys there, in its words; what a piece is worth, in millionths of a credit; its packs, none when it sells none. */
export type ForSale = { unit: string; piece: number; packs: Pack[] }

/** What `host` sells, from its own directory; null when it sells no pieces. */
export async function forSaleAt(host: string, reach: Reach = {}): Promise<ForSale | null> {
  const service = await directoryAt(host, reach)
  return service && { unit: service.unit, piece: service.piece, packs: service.packs }
}

/**
 * A pack of `credits` for the Profiles folder at `host`: Stripe's page to send the person to, once
 * the payment's id is kept with the keeper. Coming back, at `returnUrl`, or at the next start, the
 * caller redeems it (redeemPacks). A host that sells none says `not_for_sale`.
 */
export function payForPack(seed: Uint8Array, keeper: Keeper, host: string, credits: number, returnUrl: string, reach: Reach = {}): Promise<string> {
  return oneAtATime(reach, async (reach) => {
    const folder = folderIdOf((await mainKey(seed, '')).publicKey)
    const { kept, save } = await opened(seed, keeper)
    const n = noting(reach)
    const keep = async (payment: string) => {
      if (typeof payment !== 'string' || !payment) throw new HostSaid(200, BAD_ANSWER, `${host} opened a payment with no id`)
      const at = (kept[host] ??= { pieces: [] })
      at.payments = [...(at.payments ?? []), payment]
      await save()
    }
    let url: unknown
    try {
      url = await checkout(host, folder, credits, returnUrl, keep, n.fetch)
    } catch (err) {
      throw asAnswer(err, n.answered(), host, 'opened a payment the app cannot use')
    }
    if (typeof url !== 'string' || !URL.canParse(url) || new URL(url).protocol !== 'https:') throw new HostSaid(200, BAD_ANSWER, `${host} gave a payment page that is not https`)
    return url
  })
}

/**
 * Every payment kept, redeemed at its host: the millionths each host added. A payment not yet paid
 * stays kept; one redeemed before, or whose page expired unpaid, is dropped, so each adds once. A host
 * that said it added no whole number from zero up is HostSaid `bad_answer`, after what it redeemed is
 * dropped.
 */
export function redeemPacks(seed: Uint8Array, keeper: Keeper, reach: Reach = {}): Promise<{ [host: string]: number }> {
  return oneAtATime(reach, async (reach) => {
    const { kept, save } = await opened(seed, keeper)
    const added: { [host: string]: number } = {}
    for (const [host, at] of Object.entries(kept)) {
      if (!at.payments?.length) continue
      const redeemed = await redeemPayments(host, at.payments, reach.fetch ?? fetch)
      if (redeemed.left.length) at.payments = redeemed.left
      else delete at.payments
      await save()
      if (!Number.isSafeInteger(redeemed.added) || redeemed.added < 0) throw new HostSaid(200, BAD_ANSWER, `${host} redeemed a payment and said no whole number of millionths from zero up`)
      added[host] = redeemed.added
    }
    return added
  })
}
