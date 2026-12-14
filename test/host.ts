// The host, the Forest Foundation's, for the tests: services at the commit in SERVICES, fetched by
// ./services.sh, run in this process on loopback as its own tests run it, a host that charges every
// write from a folder's balance, and a knock with a piece. Credits go in as the host's own tests give
// them: a sponsor it takes, whose ticket for a gift's reference its own client redeems
// (services/host/test/world.ts, `sponsorOf` and `gift`). Pieces come as its tests buy them: a folder
// holding credits at the host buys them from its balance with its own client (`buyer` and
// `piecesOf` there). Packs are sold, where a test asks, through the host's own Stripe client against
// its own stand-in for Stripe (services/host/test/stripe.ts). All are imported by path from there, a
// path made at run time, so the type-check reads none of services/.

import { generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { folderIdOf, giveNotes, listKey, profileEntry, write } from '@foundationforest/hosts'
import { accessKey, mainKey, newAccessKeyId, newSeed } from '@foundationforest/keys'
import { base58, base64urlnopad as b64u } from '@scure/base'

const at = (path: string) => new URL(`../services/host/${path}`, import.meta.url)
if (!existsSync(at('src/host.ts'))) throw new Error('the host is not here: run ./services.sh first')

/** The host's own store, what a test reaches of it: a folder's balance, and taking from it. */
type Store = { balance(holder: { folder: string }): number; take(holder: { folder: string }, millionths: number): boolean; pushesOf(folder: string): string[] }
type Host = { origin: string; store: Store; listen(): Promise<string>; close(): Promise<void> }
type Writer = { folder: string; id: string; key: Awaited<ReturnType<typeof accessKey>> }
type Client = {
  serviceAt(origin: string): Promise<object | null>
  bought(service: object, writer: Writer, count: number): Promise<Array<{ service: string; piece: string }>>
  spendInto(origin: string, into: { conversation: string }, pieces: string[]): Promise<number>
  newSalt(): string
  giftReference(folder: string, salt: string): Promise<string>
  redeemGift(origin: string, folder: string, salt: string, ticket: string): Promise<number>
  ticketMessage(origin: string, reference: string, credits: number): Uint8Array
}
const { Host } = (await import(at('src/host.ts').href)) as { Host: new (options: object) => Host }
const client = (await import(at('client/client.ts').href)) as Client
const { StripeClient } = (await import(at('src/stripe.ts').href)) as { StripeClient: new (options: { secretKey: string; baseUrl: string }) => object }
const { STRIPE_KEY, stripeStub } = (await import(at('test/stripe.ts').href)) as {
  STRIPE_KEY: string
  stripeStub(prices: { [price: string]: { unit_amount: number; currency: string } }): Promise<Stripe>
}

/** Stripe's stand-in: where it listens, the payments' pages it made, by id, where each sends the person back, and the person paying one, or letting its page expire. */
export type Stripe = {
  url: string
  sessions: Map<string, { id: string; url: string; metadata: { [k: string]: string }; success_url: string }>
  pay(id: string): void
  expire(id: string): void
  /** Stripe failing, every request answered 500, while `on`. */
  fail(on: boolean): void
  close(): Promise<void>
}

/** Stripe's stand-in, knowing two prices, as the host's own tests do: a pack of 500 credits at $5, and one of 2,500 at $25. */
export const startStripe = () => stripeStub({ price_small: { unit_amount: 500, currency: 'usd' }, price_large: { unit_amount: 2500, currency: 'usd' } })

/** What a host sells packs through: Stripe's stand-in, and the app origin a payment's page may send the person back to. */
export type Payments = { stripe: Stripe; app: string }

/** A sponsor, as the host's tests make one: an Ed25519 key, its id the public key in base58, and the tickets it signs. */
function sponsorOf() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const id = base58.encode(publicKey.export({ format: 'der', type: 'spki' }).subarray(12))
  const ticket = (origin: string, reference: string, credits: number) => `${id}.${credits}.${b64u.encode(sign(null, client.ticketMessage(origin, reference, credits), privateKey))}`
  return { id, ticket }
}

/**
 * Hosts that charge, on loopback, taking one sponsor's tickets: their origins, credits into a
 * folder's balance at each, that sponsor's ticket for a reference, pieces of one, pieces spent into a
 * conversation's balance at one, as any app may, a folder's balance emptied, and stopping them.
 */
export type Hosts = {
  origins: string[]
  /** Where each listens, on loopback: its origin too, unless it was given another. */
  urls: string[]
  gift(folder: string, credits?: number, at?: readonly string[]): Promise<void>
  ticket(origin: string, reference: string, credits: number): string
  pieces(origin: string, count: number): Promise<string[]>
  spend(origin: string, address: string, pieces: string[]): Promise<void>
  /** A folder's balance at each host, or those given, taken down to nothing, as if spent: in the host's own store. */
  empty(folder: string, at?: readonly string[]): void
  /** A folder's balance at each host, or those given, added up, in millionths: in the host's own store, read with no key. */
  holds(folder: string, at?: readonly string[]): number
  /** The push endpoints a folder has registered, at every host together: in the host's own store. */
  pushesOf(folder: string): string[]
  stop(): Promise<void>
}

/** What a host pings with: the push services' hosts it pings, and how it reaches them (test/notify.ts). */
export type Pushes = { hosts: string[]; fetch: typeof fetch }

/**
 * `count` hosts, each in a scratch directory of its own, taking the tickets of `sponsors` too, each
 * its public key in base58: a verifier's gifts. Each is named by its loopback address unless
 * `origins` gives it another, as a browser test that stands it in for a real host's origin does.
 * With `payments`, each sells the two packs Stripe's stand-in knows; without, none. With `pushes`,
 * each takes push subscriptions at those push hosts, and pings them through that fetch.
 */
export async function startHosts(count: number, sponsors: readonly string[] = [], origins: readonly string[] = [], payments?: Payments, pushes?: Pushes): Promise<Hosts> {
  const sponsor = sponsorOf()
  const dirs: string[] = []
  const hosts: Host[] = []
  const urls: string[] = []
  for (let i = 0; i < count; i++) {
    const dataDir = mkdtempSync(join(tmpdir(), 'forest-app-host-'))
    dirs.push(dataDir)
    const packs = payments && { stripe: new StripeClient({ secretKey: STRIPE_KEY, baseUrl: payments.stripe.url }), packs: { 500: 'price_small', 2500: 'price_large' }, appOrigins: [payments.app] }
    const host = new Host({ dataDir, ...(origins[i] && { origin: origins[i] }), money: { sponsors: [sponsor.id, ...sponsors], ...(packs && { payments: packs }) }, ...(pushes && { pushes }) })
    urls.push(await host.listen())
    hosts.push(host)
  }
  // A gift goes where the host listens, its ticket made for the origin it is named by: a stand-in for
  // a real host's origin is reached on loopback, never at that origin.
  const gift = async (folder: string, credits = 10, at: readonly string[] = hosts.map((h) => h.origin)) => {
    for (const origin of at) {
      const salt = client.newSalt()
      const url = urls[hosts.findIndex((h) => h.origin === origin)] ?? origin
      await client.redeemGift(url, folder, salt, sponsor.ticket(origin, await client.giftReference(folder, salt), credits))
    }
  }
  // At each host, a folder that buys pieces there: given credits, then its first profile entry,
  // paid from them, listing one key with `write`, which signs its buys.
  const banks = new Map<string, Promise<Writer>>()
  const bank = async (origin: string): Promise<Writer> => {
    const main = await mainKey(newSeed(), 'test/bank')
    const id = newAccessKeyId()
    const key = await accessKey(main.secret, id)
    const folder = folderIdOf(main.publicKey)
    await gift(folder, 100, [origin])
    const [outcome] = await write([origin], [profileEntry(main, await giveNotes(main.secret, { hosts: [origin], keys: [listKey(key, id, ['write'])] }), Date.now())])
    if (!outcome!.results[0]?.ok) throw new Error(`the bank's profile entry: ${outcome!.results[0]?.error ?? outcome!.error}`)
    return { folder, id, key }
  }
  return {
    origins: hosts.map((h) => h.origin),
    urls,
    gift,
    ticket: sponsor.ticket,
    async pieces(origin, count) {
      if (!banks.has(origin)) banks.set(origin, bank(origin))
      const bought = await client.bought((await client.serviceAt(origin))!, await banks.get(origin)!, count)
      return bought.map((p) => p.piece)
    },
    async spend(origin, address, pieces) {
      await client.spendInto(origin, { conversation: address }, pieces)
    },
    pushesOf(folder) {
      return hosts.flatMap((h) => h.store.pushesOf(folder))
    },
    empty(folder, at = hosts.map((h) => h.origin)) {
      for (const host of hosts.filter((h) => at.includes(h.origin))) host.store.take({ folder }, host.store.balance({ folder }))
    },
    holds(folder, at = hosts.map((h) => h.origin)) {
      return hosts.filter((h) => at.includes(h.origin)).reduce((sum, h) => sum + h.store.balance({ folder }), 0)
    },
    async stop() {
      await Promise.all(hosts.map((h) => h.close()))
      for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
    },
  }
}
