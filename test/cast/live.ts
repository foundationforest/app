// What the cast plays against: the live host and index, and the test verifier, which is no service
// but the real verifier's code run in this process with its stand-ins for Didit (test/verifier.ts),
// under the cast's secret, CAST_SECRET, read from the environment and never written out. That
// secret gives the face key the index lists as "Forest test people, not real" and the sponsor key
// whose gift tickets the host takes: both are checked before anything is written. The proofs' setup
// files are served on loopback from the standards' checkout, as the story serves them. Each test
// person's seed comes from the secret and their id, and their stock is kept in a file of their own
// under .cast/ (not committed), or the directory CAST_STATE names: a lost file loses only its pieces.
// The verifier's code is loaded only where it is asked for: the greeter's image installs none of its
// packages (test/cast/Dockerfile).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { pathToFileURL } from 'node:url'
import { hkdf } from '@foundationforest/keys'
import { hex } from '@scure/base'

import { type Keeper, type Offer, readVerifier, takingTurns } from '../../inside/index.ts'
import type { Proving } from '../../inside/proofs.ts'
import type { SetupUrls } from '../../inside/setups.ts'
import type { Verifier } from '../verifier.ts'

export const HOST = 'https://host.forest.foundation'
export const INDEX = 'https://index.forest.foundation'
/** The name the index gives the cast's face key: the test verifier signs under exactly it. */
export const VERIFIER_NAME = 'Forest test people, not real'
/** The face key the index lists under that name, and the sponsor key the host takes gift tickets from: what CAST_SECRET must give. */
export const FACE_KEY = 'a6a7b8ae4cf08b5fcc080bca411a8a641d8794268ca1e29cd67efb4360e6442d'
export const SPONSOR = 'BoZ5PCF2FQWDFpiiQbqGLz5uEVcU4tZCUqDrqh7kNVuw'

/** Where the cast keeps what it keeps: each person's stock, the places it looked up, its log, the greeter's memory. */
export const STATE = process.env.CAST_STATE ? pathToFileURL(`${process.env.CAST_STATE.replace(/\/$/, '')}/`) : new URL('../../.cast/', import.meta.url)

const STANDARD = new URL('../../standard/', import.meta.url)
const SETUPS = { verification: 'verifiers/proof/verification/setup/verification', reports: 'indexes/proof/reports/setup/reports', trust: 'indexes/proof/trust/setup/trust' }

/** The cast's secret, from the environment: 32 bytes as hex. */
export function castSecret(): Uint8Array {
  const text = process.env.CAST_SECRET ?? ''
  if (!/^[0-9a-f]{64}$/.test(text)) throw new Error('CAST_SECRET is not set: the cast secret, 64 hex characters, in the environment.')
  return hex.decode(text)
}

export type Live = {
  host: string
  index: string
  /** The verifier's offer, where this process runs one: only getting people in needs it. */
  offer: Offer | null
  verifier: Verifier | null
  /** What a market profile's start proves with, and proveDue's settings. */
  proving: Proving
  setups: { verification: SetupUrls; reports: SetupUrls; trust: SetupUrls }
  seedOf(id: string): Promise<Uint8Array>
  keeperOf(id: string): Keeper
  stop(): Promise<void>
}

/** The live services, and the test verifier where `verifier` is asked: its keys checked to be the cast's. */
export async function startLive({ verifier: withVerifier }: { verifier: boolean }): Promise<Live> {
  const secret = castSecret()
  mkdirSync(new URL('keepers/', STATE), { recursive: true, mode: 0o700 })
  const files = new Map<string, Uint8Array>()
  for (const [name, at] of Object.entries(SETUPS)) for (const ext of ['wasm', 'zkey']) files.set(`/${name}.${ext}`, readFileSync(new URL(`${at}.${ext}`, STANDARD)))
  const server: Server = createServer((req, res) => {
    const body = files.get(req.url ?? '')
    if (body) res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
    else res.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const at = (name: string) => ({ wasm: `${origin}/${name}.wasm`, zkey: `${origin}/${name}.zkey` })
  const setups = { verification: at('verification'), reports: at('reports'), trust: at('trust') }

  let verifier: Verifier | null = null
  let offer: Offer | null = null
  if (withVerifier) {
    const { startVerifier } = await import('../verifier.ts')
    verifier = await startVerifier({ json: JSON.stringify({ secret: hex.encode(secret) }) }, HOST, { VERIFIER_NAME })
    offer = await readVerifier(verifier.address, { name: VERIFIER_NAME })
    if (offer.face.key !== FACE_KEY) throw new Error('CAST_SECRET gives another face key than the one the index lists for the cast.')
    if (offer.gift?.sponsor !== SPONSOR) throw new Error('CAST_SECRET gives another sponsor key than the one the host takes the cast’s gifts from.')
  }
  const turns = new Map<string, ReturnType<typeof takingTurns>>()
  return {
    host: HOST,
    index: INDEX,
    offer,
    verifier,
    proving: { setup: setups.verification, mark: { isSet: () => false, set: () => undefined }, profiles: [HOST] },
    setups,
    seedOf: (id) => hkdf(secret, `cast/person/${id}`, 32),
    keeperOf(id) {
      // A keeper in a file, one a person: what the app keeps on a device, the stock and its times.
      const path = new URL(`keepers/${id.replaceAll('/', '__')}.txt`, STATE)
      const turn = turns.get(id) ?? takingTurns()
      turns.set(id, turn)
      return {
        update: (change) =>
          turn(async () => {
            const text = existsSync(path) ? readFileSync(path, 'utf8') : null
            const next = (await change(text)) ?? text
            if (next !== null && next !== text) writeFileSync(path, next, { mode: 0o600 })
          }),
      }
    },
    async stop() {
      // snarkjs's curve keeps its threads: ended here, as the story ends them.
      await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
      await verifier?.stop()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}
