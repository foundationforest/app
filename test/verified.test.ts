// A profile's verification proofs (inside/proofs.ts), against the verifier on loopback and the host
// beside it, as in checks.test.ts. A person's face check, its signature kept locked in their Profiles
// folder, and a second verifier's signature kept there too; from them, a market profile's two proofs
// made on this device and kept in its folder in one write, then read back and checked by a reader
// that holds only the folder id and the verifier's key. A second call makes nothing, and two calls at
// once make each proof once. A proof copied into another folder fails there, and a call there makes
// that folder its own. A folder not started is refused before anything is fetched. The mark kept
// around a run, and one thread where a run did not finish. The verification setup's two files are
// served on loopback and counted: fetched once, and only when a proof is made. In Node the threads
// are Node's own (inside/prover.ts): the count a call gives is the rule's; the browser test proves on
// it. After each test, every profile entry the inside sent goes through the standard's own checks.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, afterEach, before, test } from 'node:test'
import { type Body, folderIdOf, readAll } from '@foundationforest/hosts'
import { newSeed, profileId, verifierNumber } from '@foundationforest/keys'
import { VERIFICATION_PATH, VERIFICATION_VERSION, checkVerificationProof, signPerson, signaturePath, verifierKey } from '@foundationforest/verifiers'

import {
  type Mark,
  NotStarted,
  ONE_THREAD,
  type Offer,
  type Proving,
  UNDER_WAY,
  VERIFICATION,
  finishFaceCheck,
  keepSignatures,
  makeVerificationProofs,
  openFaceCheck,
  readVerificationProofs,
  readVerifier,
  redeemGift,
  startFolder,
  writeEntries,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { VERIFIER_NAME, type Verifier, startVerifier, verifierSecret } from './verifier.ts'
import { type Log, checkEverySent, entriesSent, newMain, reachOf } from './world.ts'

const SETUP = new URL('../standard/verifiers/proof/verification/setup/', import.meta.url)
const LABEL = 'test/verified'
/** A second verifier, which signs the person's number at its name: its key the reader trusts too. */
const OTHER = verifierKey(crypto.getRandomValues(new Uint8Array(32)))
const OTHER_NAME = 'other.verifier.test'

let hosts: Hosts
let host: string
let verifier: Verifier
let offer: Offer
let server: Server
let setupAt: { wasm: string; zkey: string }
/** The setup files served, each request. */
const served: string[] = []

before(async () => {
  const secret = await verifierSecret()
  hosts = await startHosts(1, [secret.sponsor])
  host = hosts.origins[0]!
  verifier = await startVerifier(secret, host)
  offer = await readVerifier(verifier.address, { name: VERIFIER_NAME })
  const files: Record<string, Uint8Array> = { '/verification.wasm': readFileSync(new URL('verification.wasm', SETUP)), '/verification.zkey': readFileSync(new URL('verification.zkey', SETUP)) }
  server = createServer((req, res) => {
    served.push(req.url ?? '')
    const body = files[req.url ?? '']
    if (body) res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
    else res.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  setupAt = { wasm: `${origin}/verification.wasm`, zkey: `${origin}/verification.zkey` }
})
after(async () => {
  // snarkjs keeps the curve it built, and in Node its threads, for the next proof: ended here, as the
  // standards' own tests end it, so the process can end.
  await (globalThis as { curve_bn128?: { terminate(): Promise<void> } }).curve_bn128?.terminate()
  await verifier.stop()
  await hosts.stop()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})
afterEach(checkEverySent)

/** A mark kept in memory, as a caller keeps it in local storage, and how often it was written. */
const markOf = (text: string | null = null): Mark & { text: string | null; writes: number } => ({
  text,
  writes: 0,
  kept() {
    return this.text
  },
  keep(text) {
    this.text = text
    this.writes++
  },
})

/** What a call takes besides the seed, the label and the hosts: on a device with eight cores and 8 GB, unless told. */
const proving = (mark: Mark, device = { cores: 8, memory: 8 }): Proving => ({ setup: setupAt, mark, profiles: [host], device })

/**
 * A person: a face check at the verifier, as `face`; its gift redeemed and the Profiles folder
 * started with it; its signature kept there, and, unless told, a second verifier's signature for
 * their number at its name, written there locked by some other app.
 */
async function person(face: string, other = true): Promise<Uint8Array> {
  const seed = newSeed()
  const main = await newMain('', seed)
  const { reach } = reachOf()
  const { check } = await openFaceCheck(seed, offer)
  verifier.face(check.sessionId, face)
  const done = await finishFaceCheck(seed, offer, check)
  await redeemGift(seed, done.gift as { host: string; ticket: string; salt: string }, [host], reach)
  await startFolder(main, '', { hosts: [host] }, reach)
  await keepSignatures(seed, offer, [done.signature], [host], reach)
  if (other) {
    const signature = signPerson(OTHER, { name: OTHER_NAME, number: await verifierNumber(seed, OTHER_NAME), facts: 0n })
    await writeEntries(main, [{ path: signaturePath(), body: signature as unknown as Body, locked: true }], [host], reach)
  }
  return seed
}

/** `label`'s folder of `seed` started at the host, with credits given to it first: what buying them will do. */
async function started(seed: Uint8Array, label = LABEL): Promise<string> {
  const main = await newMain(label, seed)
  const folder = folderIdOf(main.publicKey)
  await hosts.gift(folder)
  await startFolder(main, label, { hosts: [host] }, reachOf().reach)
  return folder
}

/** The writes in `sent` that carried a verification proof. */
const proofWrites = (sent: Log) => sent.filter((r) => r.method === 'POST' && r.path === '/v1/entries' && entriesSent([r]).some((e) => e.fields.path.startsWith(`${VERIFICATION}/`)))

const sorted = (keys: string[]) => [...keys].sort()

let ada: Uint8Array
let adaFolder: string

test('a profile’s proofs are made, one for each verifier key the person holds a signature of, kept in its folder in one write, and checked by a reader that holds only the folder and the verifier’s key', async () => {
  assert.equal(VERIFICATION, VERIFICATION_PATH, 'the standard’s own place')
  ada = await person('ada')
  adaFolder = await started(ada)
  const mark = markOf()
  const { reach, sent } = reachOf()
  const made = await makeVerificationProofs(ada, LABEL, [host], proving(mark), reach)
  assert.deepEqual(sorted(made.made), sorted([offer.face.key, OTHER.key]))
  assert.deepEqual(made.left, [])
  assert.equal(made.threads, 4, 'up to four, never more than its cores')
  assert.deepEqual(made.sent?.took, [host])
  assert.equal(proofWrites(sent).length, 1, 'kept in one write')
  assert.deepEqual(served.sort(), ['/verification.wasm', '/verification.zkey'], 'the setup fetched once, when a proof was first made')
  assert.equal(mark.text, null, 'the run finished: no mark')
  assert.equal(mark.writes, 2, 'kept while it ran, removed when it ended')

  // A reader: the folder id and its host alone, then the standard's own check.
  const page = await readAll(host, { folder: adaFolder })
  const proofs = page.entries.filter((e) => e.fields.path.startsWith(`${VERIFICATION_PATH}/`))
  assert.deepEqual(sorted(proofs.map((e) => e.fields.path)), sorted([offer.face.key, OTHER.key].map((k) => `${VERIFICATION_PATH}/${k}`)))
  const id = await profileId(ada, LABEL)
  for (const e of proofs) {
    assert.equal(e.fields.locked, undefined, 'plain: anyone reads it')
    const body = e.fields.body as { name: string; profileId: string; version: string }
    assert.equal(body.version, VERIFICATION_VERSION)
    assert.equal(body.profileId, id)
    const checked = await checkVerificationProof({ path: e.fields.path, body, folder: adaFolder, label: LABEL })
    assert.deepEqual(checked, { key: e.fields.path.slice(VERIFICATION_PATH.length + 1), name: body.name, profileId: id })
  }

  // The inside's own reader says the same, from the folder id alone.
  const read = await readVerificationProofs(adaFolder, [host], reachOf().reach)
  assert.equal(read.label, LABEL, 'the label its profile entry states')
  const byKey = new Map(read.proofs.map((p) => [p.path, p.checked]))
  assert.deepEqual(byKey.get(`${VERIFICATION}/${offer.face.key}`), { key: offer.face.key, name: VERIFIER_NAME, profileId: id })
  assert.deepEqual(byKey.get(`${VERIFICATION}/${OTHER.key}`), { key: OTHER.key, name: OTHER_NAME, profileId: id })
})

test('a second call makes nothing new: no proof made, no setup fetched, nothing written, the mark untouched; two calls at once make each proof once', async () => {
  served.length = 0
  const mark = markOf()
  const { reach, sent } = reachOf()
  const again = await makeVerificationProofs(ada, LABEL, [host], proving(mark), reach)
  assert.deepEqual(again.made, [])
  assert.deepEqual(sorted(again.left), sorted([offer.face.key, OTHER.key]), 'each still checks: left alone')
  assert.equal(again.sent, null)
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, 0)
  assert.deepEqual(served, [])
  assert.equal(mark.writes, 0)

  // Another profile of hers, asked twice at once: the second waits for the first, then finds its proofs.
  await started(ada, 'test/twice')
  const both = reachOf()
  const [first, second] = await Promise.all([0, 1].map(() => makeVerificationProofs(ada, 'test/twice', [host], proving(markOf()), both.reach)))
  assert.deepEqual(sorted(first!.made), sorted([offer.face.key, OTHER.key]))
  assert.deepEqual(second!.made, [])
  assert.deepEqual(sorted(second!.left), sorted([offer.face.key, OTHER.key]))
  assert.equal(proofWrites(both.sent).length, 1)
  assert.equal(served.length, 2, 'the setup fetched for the one call that proved')
})

test('a proof made for one folder fails in another: copied into a folder of another seed with the same label, it does not check there, and a call there makes that folder its own; a device where a run did not finish proves on one thread', async () => {
  const bea = await person('bea', false)
  const beaFolder = await started(bea)
  const ours = `${VERIFICATION}/${offer.face.key}`
  const copied = (await readAll(host, { folder: adaFolder })).entries.find((e) => e.fields.path === ours)!
  const { reach } = reachOf()
  await writeEntries(await newMain(LABEL, bea), [{ path: ours, body: copied.fields.body! }], [host], reach)

  const read = await readVerificationProofs(beaFolder, [host], reach)
  assert.deepEqual(read.proofs, [{ path: ours, checked: null }], 'made for her folder, it checks in no other')
  assert.equal(await checkVerificationProof({ path: ours, body: copied.fields.body, folder: beaFolder, label: LABEL }), null)

  // The last run on this device did not finish: its mark is still there.
  const mark = markOf(UNDER_WAY)
  const made = await makeVerificationProofs(bea, LABEL, [host], proving(mark), reach)
  assert.deepEqual(made.made, [offer.face.key], 'the copy replaced: only her own signature’s, as she holds no other')
  assert.equal(made.threads, 1)
  assert.equal(mark.text, ONE_THREAD, 'one thread from then on')
  const after = await readVerificationProofs(beaFolder, [host], reach)
  assert.deepEqual(after.proofs, [{ path: ours, checked: { key: offer.face.key, name: VERIFIER_NAME, profileId: await profileId(bea, LABEL) } }])
})

test('a profile whose folder is not started is refused, NotStarted, before any setup is fetched or any mark kept; one with no signature to prove from makes nothing', async () => {
  served.length = 0
  const mark = markOf()
  await assert.rejects(makeVerificationProofs(ada, 'test/not-started', [host], proving(mark), reachOf().reach), NotStarted)
  await assert.rejects(makeVerificationProofs(ada, '', [host], proving(mark), reachOf().reach), /no profile id/, 'the Profiles folder shows no proof')
  assert.deepEqual(served, [])
  assert.equal(mark.writes, 0)

  // Someone whose Profiles folder holds no signature: nothing to prove from.
  const seed = newSeed()
  const main = await newMain('', seed)
  await hosts.gift(folderIdOf(main.publicKey))
  await startFolder(main, '', { hosts: [host] }, reachOf().reach)
  await started(seed)
  const none = await makeVerificationProofs(seed, LABEL, [host], proving(mark), reachOf().reach)
  assert.deepEqual(none, { made: [], left: [], threads: 0, sent: null, unread: [] })
  assert.deepEqual(served, [])
})
