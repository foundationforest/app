// host-next, the Forest Foundation's host on the new standard, for the tests: services at the commit
// in SERVICES, fetched by ./services.sh, run in this process on loopback as its own tests run it, a
// host that charges every write from a folder's balance. Credits go in as host-next's own tests give
// them: a sponsor it takes, whose ticket for a gift's reference its own client redeems
// (services/host-next/test/world.ts, `sponsorOf` and `gift`). Both are imported by path from there, a
// path made at run time, so the type-check reads none of services/.

import { generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { base58, base64urlnopad as b64u } from '@scure/base'

const at = (path: string) => new URL(`../services/host-next/${path}`, import.meta.url)
if (!existsSync(at('src/host.ts'))) throw new Error('host-next is not here: run ./services.sh first')

type HostNext = { origin: string; listen(): Promise<string>; close(): Promise<void> }
type Client = {
  newSalt(): string
  giftReference(folder: string, salt: string): Promise<string>
  redeemGift(origin: string, folder: string, salt: string, ticket: string): Promise<number>
  ticketMessage(origin: string, reference: string, credits: number): Uint8Array
}
const { Host } = (await import(at('src/host.ts').href)) as { Host: new (options: object) => HostNext }
const client = (await import(at('client/client.ts').href)) as Client

/** A sponsor, as host-next's tests make one: an Ed25519 key, its id the public key in base58, and the tickets it signs. */
function sponsorOf() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const id = base58.encode(publicKey.export({ format: 'der', type: 'spki' }).subarray(12))
  const ticket = (origin: string, reference: string, credits: number) => `${id}.${credits}.${b64u.encode(sign(null, client.ticketMessage(origin, reference, credits), privateKey))}`
  return { id, ticket }
}

/** Hosts that charge, on loopback, taking one sponsor's tickets: their origins, credits into a folder's balance at each, and stopping them. */
export type Hosts = { origins: string[]; gift(folder: string, credits?: number, at?: readonly string[]): Promise<void>; stop(): Promise<void> }

/** `count` host-next hosts, each in a scratch directory of its own, taking the tickets of `sponsors` too, each its public key in base58: a verifier's gifts. */
export async function startHosts(count: number, sponsors: readonly string[] = []): Promise<Hosts> {
  const sponsor = sponsorOf()
  const dirs: string[] = []
  const hosts: HostNext[] = []
  for (let i = 0; i < count; i++) {
    const dataDir = mkdtempSync(join(tmpdir(), 'forest-app-host-'))
    dirs.push(dataDir)
    const host = new Host({ dataDir, money: { sponsors: [sponsor.id, ...sponsors] } })
    await host.listen()
    hosts.push(host)
  }
  return {
    origins: hosts.map((h) => h.origin),
    async gift(folder, credits = 10, at = hosts.map((h) => h.origin)) {
      for (const origin of at) {
        const salt = client.newSalt()
        await client.redeemGift(origin, folder, salt, sponsor.ticket(origin, await client.giftReference(folder, salt), credits))
      }
    },
    async stop() {
      await Promise.all(hosts.map((h) => h.close()))
      for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
    },
  }
}
