// The verifier, the Forest Foundation's, for the tests: services at the commit in SERVICES, fetched
// and installed by ./services.sh, run in this process on loopback as its own tests run it
// (services/verifier/test/verifier.test.ts): its own stand-ins for Didit and Stripe (test/fakes.ts
// there), an embedder that knows people by name, a real SQLite file and real HTTP, on a clock the
// test moves. Its gifts go to a host given here, which takes the tickets of its sponsor key, so its
// secret is made first: the host needs that key before the verifier needs the host's origin.
// Imported by path from there, a path made at run time, so the type-check reads none of services/.

import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type VerifierKey, verifierKey } from '@foundationforest/verifiers'

const at = (path: string) => new URL(`../services/verifier/${path}`, import.meta.url)
if (!existsSync(at('node_modules'))) throw new Error('the verifier is not here: run ./services.sh first')

/** The name the test verifier gives, never its address's host (loopback), so a test names it as the one it expects. */
export const VERIFIER_NAME = 'verifier.test.forest.example'
/** The app's origin the test verifier takes return addresses on. */
export const APP_ORIGIN = 'https://app.forest.foundation'

type Decision = object
type FaceCheck = { set(sessionId: string, decision: Decision): void }
type Running = { url: string; sweep(): Promise<void>; close(): Promise<void> }
const { readConfig, startVerifier: run } = (await import(at('src/service.ts').href)) as {
  readConfig(env: Record<string, string>): object
  startVerifier(config: object, overrides: object): Promise<Running>
}
const { INFO, SECRET_FILE, secretFrom } = (await import(at('src/secret.ts').href)) as {
  INFO: { sponsor: string; face: string }
  SECRET_FILE: string
  secretFrom(bytes: Uint8Array): { derive(info: string): Promise<Uint8Array>; ed25519(info: string): Promise<{ publicKey: string }> }
}
/** How long after its payment was held an ID check may give its signatures: the verifier's own, so a test moves its clock past it naming no time. */
export const { ID_CHECK_FOR_MS } = (await import(at('src/server.ts').href)) as { ID_CHECK_FOR_MS: number }
const fakes = (await import(at('test/fakes.ts').href)) as {
  FACE_WORKFLOW: string
  ID_WORKFLOW: string
  STRONG_WORKFLOW: string
  FakeApplication: new () => { clock: () => number }
  FakeFaceCheck: new (application: object) => FaceCheck
  FakePayments: new (clock: () => number) => { pay(payment: string): void; state(payment: string): string | undefined }
  namedFaces(): object
  passed(person: string, over?: object): Decision
  passedId(person: string, document?: object, over?: object): Decision
  doc(lastName: string, over?: object): object
  secretJson(): { json: string; bytes: Uint8Array }
}

/** A document as Didit reads one, Ada `lastName`'s British passport, with any field in `over`. */
export const doc = (lastName: string, over: object = {}): object => fakes.doc(lastName, over)

/** A verifier's secret, made before it starts; its sponsor key's public key, which a host takes tickets from; and its face key, as it derives it, for a test to sign what it would not. */
export async function verifierSecret(): Promise<{ json: string; sponsor: string; faceKey: VerifierKey }> {
  const { json, bytes } = fakes.secretJson()
  const secret = secretFrom(bytes)
  return { json, sponsor: (await secret.ed25519(INFO.sponsor)).publicKey, faceKey: verifierKey(await secret.derive(INFO.face)) }
}

/** A verifier on loopback, and what its stand-ins let a test do: say how a check came out, pay, move its clock on, sweep, stop. */
export type Verifier = {
  address: string
  /**
   * The face check of `sessionId` came to `status` at Didit, Approved unless told, as `person`'s
   * face; or, given Didit's `risks`, Declined for them. Didit estimates their age at 30, or `age`.
   */
  face(sessionId: string, person: string, how?: string | { status?: string; risks?: string[]; age?: number }): void
  /** The ID check of `sessionId` passed, on the photo way, as `person`'s face and passport, or `document`; or, given Didit's `risks`, Declined for them. */
  id(sessionId: string, person: string, how?: { risks?: string[]; document?: object }): void
  /** The payment paid at Stripe, its price held, by its Checkout Session's id or as the verifier answered it. */
  pay(payment: string): void
  /** What became of a payment's hold at Stripe: held, taken or cancelled; undefined for none. */
  hold(payment: string): string | undefined
  later(ms: number): void
  sweep(): Promise<void>
  stop(): Promise<void>
}

/** The verifier with `secret`, its gifts at the host `hostUrl`, its ID check for sale, return addresses on APP_ORIGIN, and any other setting in `env`, as FACE_CREDITS. */
export async function startVerifier(secret: { json: string }, hostUrl: string, env: Record<string, string> = {}): Promise<Verifier> {
  const dir = mkdtempSync(join(tmpdir(), 'forest-app-verifier-'))
  writeFileSync(join(dir, SECRET_FILE), secret.json, { mode: 0o600 })
  let clock = Date.now()
  const application = new fakes.FakeApplication()
  application.clock = () => clock
  const faces = new fakes.FakeFaceCheck(application)
  const ids = new fakes.FakeFaceCheck(application)
  const payments = new fakes.FakePayments(() => clock)
  const config = readConfig({
    VERIFIER_NAME,
    APP_ORIGINS: APP_ORIGIN,
    DIDIT_API_KEY: 'not-used',
    DIDIT_FACE_WORKFLOW_ID: fakes.FACE_WORKFLOW,
    DIDIT_ID_WORKFLOW_ID: fakes.ID_WORKFLOW,
    DIDIT_STRONG_WORKFLOW_ID: fakes.STRONG_WORKFLOW,
    DATABASE_PATH: join(dir, 'verifier.sqlite'),
    PORT: '0',
    HOST_URL: hostUrl,
    ...env,
  })
  const verifier = await run(config, {
    faceCheck: faces,
    idCheck: ids,
    strongCheck: new fakes.FakeFaceCheck(application),
    embedder: fakes.namedFaces(),
    payments,
    log: () => undefined,
    now: () => clock,
  })
  return {
    address: verifier.url,
    face(sessionId, person, how = {}) {
      const { status = 'Approved', risks, age } = typeof how === 'string' ? { status: how } : how
      faces.set(sessionId, fakes.passed(person, { ...(risks ? { status: 'Declined', risks } : { status }), ...(age !== undefined && { age }) }))
    },
    id: (sessionId, person, { risks, document = fakes.doc(person) } = {}) => ids.set(sessionId, fakes.passedId(person, document, risks && { status: 'Declined', risks })),
    pay: (payment) => payments.pay(payment),
    hold: (payment) => payments.state(payment),
    later(ms) {
      clock += ms
    },
    sweep: () => verifier.sweep(),
    async stop() {
      await verifier.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
