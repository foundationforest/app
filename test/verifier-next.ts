// verifier-next, the Forest Foundation's verifier on the new standard, for the tests: services at the
// commit in SERVICES, fetched and installed by ./services.sh, run in this process on loopback as its
// own tests run it (services/verifier-next/test/verifier.test.ts): its own stand-ins for Didit and
// Stripe (test/fakes.ts there), an embedder that knows people by name, a real SQLite file and real
// HTTP, on a clock the test moves. Its gifts go to a host-next given here, which takes the tickets of
// its sponsor key, so its secret is made first: the host needs that key before the verifier needs
// the host's origin. Imported by path from there, a path made at run time, so the type-check reads
// none of services/.

import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const at = (path: string) => new URL(`../services/verifier-next/${path}`, import.meta.url)
if (!existsSync(at('node_modules'))) throw new Error('verifier-next is not here: run ./services.sh first')

type Decision = object
type FaceCheck = { set(sessionId: string, decision: Decision): void }
type Running = { url: string; sweep(): Promise<void>; close(): Promise<void> }
const { readConfig, startVerifier } = (await import(at('src/service.ts').href)) as {
  readConfig(env: Record<string, string>): object
  startVerifier(config: object, overrides: object): Promise<Running>
}
const { INFO, SECRET_FILE, secretFrom } = (await import(at('src/secret.ts').href)) as {
  INFO: { sponsor: string }
  SECRET_FILE: string
  secretFrom(bytes: Uint8Array): { ed25519(info: string): Promise<{ publicKey: string }> }
}
const fakes = (await import(at('test/fakes.ts').href)) as {
  FACE_WORKFLOW: string
  ID_WORKFLOW: string
  STRONG_WORKFLOW: string
  FakeApplication: new () => { clock: () => number }
  FakeFaceCheck: new (application: object) => FaceCheck
  FakePayments: new (clock: () => number) => { pay(payment: string): void }
  namedFaces(): object
  passed(person: string, over?: object): Decision
  passedId(person: string): Decision
  secretJson(): { json: string; bytes: Uint8Array }
}

/** A verifier's secret, made before it starts, and its sponsor key's public key, which a host takes tickets from. */
export async function verifierSecret(): Promise<{ json: string; sponsor: string }> {
  const { json, bytes } = fakes.secretJson()
  return { json, sponsor: (await secretFrom(bytes).ed25519(INFO.sponsor)).publicKey }
}

/** A verifier on loopback, and what its stand-ins let a test do: say how a check came out, pay, move its clock on, sweep, stop. */
export type Verifier = {
  address: string
  /** The face check of `sessionId` came to `status` at Didit, Approved unless told, as `person`'s face. */
  face(sessionId: string, person: string, status?: string): void
  /** The ID check of `sessionId` passed, on the photo way, as `person`'s face and passport. */
  id(sessionId: string, person: string): void
  /** The payment paid at Stripe, its price held. */
  pay(payment: string): void
  later(ms: number): void
  sweep(): Promise<void>
  stop(): Promise<void>
}

/** verifier-next with `secret`, its gifts at the host `hostUrl`, each check's credits as it gives them unless told, its ID check for sale. */
export async function startVerifierNext(secret: { json: string }, hostUrl: string): Promise<Verifier> {
  const dir = mkdtempSync(join(tmpdir(), 'forest-app-verifier-'))
  writeFileSync(join(dir, SECRET_FILE), secret.json, { mode: 0o600 })
  let clock = Date.now()
  const application = new fakes.FakeApplication()
  application.clock = () => clock
  const faces = new fakes.FakeFaceCheck(application)
  const ids = new fakes.FakeFaceCheck(application)
  const payments = new fakes.FakePayments(() => clock)
  const config = readConfig({
    VERIFIER_NAME: 'verifier.test.forest.example',
    DIDIT_API_KEY: 'not-used',
    DIDIT_FACE_WORKFLOW_ID: fakes.FACE_WORKFLOW,
    DIDIT_ID_WORKFLOW_ID: fakes.ID_WORKFLOW,
    DIDIT_STRONG_WORKFLOW_ID: fakes.STRONG_WORKFLOW,
    DATABASE_PATH: join(dir, 'verifier.sqlite'),
    PORT: '0',
    HOST_URL: hostUrl,
  })
  const verifier = await startVerifier(config, {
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
    face: (sessionId, person, status = 'Approved') => faces.set(sessionId, fakes.passed(person, { status })),
    id: (sessionId, person) => ids.set(sessionId, fakes.passedId(person)),
    pay: (payment) => payments.pay(payment),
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
