// The host, the Forest Foundation's, for the tests: services at the commit in SERVICES, fetched by
// ./services.sh, run in this process on loopback as its own tests run it, a host that charges every
// write from a folder's balance, and a knock with a piece. Credits go in as the host's own tests give
// them: a sponsor it takes, whose ticket for a gift's reference its own client redeems
// (services/host/test/world.ts, `sponsorOf` and `gift`). Pieces come as its tests buy them: a folder
// holding credits at the host buys them from its balance with its own client (`buyer` and
// `piecesOf` there). Both are imported by path from there, a path made at run time, so the
// type-check reads none of services/.

import { generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { folderIdOf, giveNotes, listKey, profileEntry, write } from '@foundationforest/hosts'
import { accessKey, mainKey, newAccessKeyId, newSeed } from '@foundationforest/keys'
import { base58, base64urlnopad as b64u } from '@scure/base'

const at = (path: string) => new URL(`../services/host/${path}`, import.meta.url)
if (!existsSync(at('src/host.ts'))) throw new Error('the host is not here: run ./services.sh first')

type Host = { origin: string; listen(): Promise<string>; close(): Promise<void> }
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
 * conversation's balance at one, as any app may, and stopping them.
 */
export type Hosts = {
  origins: string[]
  /** Where each listens, on loopback: its origin too, unless it was given another. */
  urls: string[]
  gift(folder: string, credits?: number, at?: readonly string[]): Promise<void>
  ticket(origin: string, reference: string, credits: number): string
  pieces(origin: string, count: number): Promise<string[]>
  spend(origin: string, address: string, pieces: string[]): Promise<void>
  stop(): Promise<void>
}

/**
 * `count` hosts, each in a scratch directory of its own, taking the tickets of `sponsors` too, each
 * its public key in base58: a verifier's gifts. Each is named by its loopback address unless
 * `origins` gives it another, as a browser test that stands it in for a real host's origin does.
 */
export async function startHosts(count: number, sponsors: readonly string[] = [], origins: readonly string[] = []): Promise<Hosts> {
  const sponsor = sponsorOf()
  const dirs: string[] = []
  const hosts: Host[] = []
  const urls: string[] = []
  for (let i = 0; i < count; i++) {
    const dataDir = mkdtempSync(join(tmpdir(), 'forest-app-host-'))
    dirs.push(dataDir)
    const host = new Host({ dataDir, ...(origins[i] && { origin: origins[i] }), money: { sponsors: [sponsor.id, ...sponsors] } })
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
    async stop() {
      await Promise.all(hosts.map((h) => h.close()))
      for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
    },
  }
}
