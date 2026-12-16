// A test person's credits for the greeter: enough pieces in their stock before each send, bought
// from their Profiles folder's balance (the app's own refillStock), and, where that balance is too
// low, topped up with a ticket of the cast's own sponsor key, as the cast's gifts are made: the
// verifier's own code derives the key from the cast's secret and writes the ticket
// (services/verifier/src/secret.ts and ticket.ts, fetched by ./standard.sh with the host's client;
// they import nothing the app does not install), and the host's client makes the gift's reference.
// The ticket is redeemed into the Profiles folder (redeemGift). A test person has no privacy to keep,
// so a refill is made due at once in their own kept state, as prove.ts ends the quiet after a buy.
// Imported by path from services/, a path made at run time, so the type-check reads none of it.

import { folderIdOf } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'

import { giftReference, newSalt } from '../../host/client.ts'
import { type Keeper, redeemGift, refillStock, stockAt } from '../../inside/index.ts'
import { changeKept, hostOf } from '../../inside/credits.ts'

const at = (path: string) => new URL(`../../services/verifier/src/${path}`, import.meta.url)
const { INFO, secretFrom } = (await import(at('secret.ts').href)) as {
  INFO: { sponsor: string }
  secretFrom(bytes: Uint8Array): { ed25519(info: string): Promise<Sponsor> }
}
const { ticket, ticketMessage } = (await import(at('ticket.ts').href)) as {
  ticket(sponsor: string, credits: number, signature: Uint8Array): string
  ticketMessage(origin: string, reference: string, credits: number): Uint8Array
}

/** A sponsor key: its public key in base58, and its signature of a ticket. */
export type Sponsor = { publicKey: string; sign(message: Uint8Array): Uint8Array }

/** Credits a top-up gives, as a face check's gift does. */
export const TOP_UP = 10

/** The sponsor key a verifier with this secret signs its gifts' tickets with: the verifier's own recipe. */
export const sponsorOf = (secret: Uint8Array): Promise<Sponsor> => secretFrom(secret).ed25519(INFO.sponsor)

/** A test person as the greeter pays for them: their seed, their keeper, and their id, for the log. */
export type Payer = { id: string; seed: Uint8Array; keeper: Keeper }

/** A refill of `who`'s stock at `host`, made due now: the pieces it bought. */
async function refillNow(who: Payer, host: string): Promise<number> {
  await changeKept(who.seed, who.keeper, (kept) => {
    const here = kept[hostOf(host)]
    if (here) here.due = 0
  })
  return (await refillStock(who.seed, who.keeper, host)).bought
}

/**
 * At least `need` pieces in `who`'s stock at `host`: bought from their Profiles folder's balance, and
 * where it pays for too few, a top-up of TOP_UP credits redeemed into it first, by a ticket of
 * `sponsor`; `log` says so. Throws where even then the stock is short.
 */
export async function enoughPieces(who: Payer, host: string, need: number, sponsor: Sponsor, log: (line: string) => void): Promise<void> {
  const pieces = async () => (await stockAt(who.seed, who.keeper, host)).pieces
  if ((await pieces()) >= need) return
  await refillNow(who, host)
  if ((await pieces()) >= need) return
  const profiles = folderIdOf((await mainKey(who.seed, '')).publicKey)
  const salt = newSalt()
  const reference = await giftReference(profiles, salt)
  const signed = ticket(sponsor.publicKey, TOP_UP, sponsor.sign(ticketMessage(hostOf(host), reference, TOP_UP)))
  await redeemGift(who.seed, { host: hostOf(host), ticket: signed, salt }, [hostOf(host)])
  log(`top up ${who.id}: ${TOP_UP} credits into their Profiles folder`)
  await refillNow(who, host)
  const now = await pieces()
  if (now < need) throw new Error(`${who.id} has ${now} pieces after a top-up, and needs ${need}.`)
}
