// A profile's verification proofs (inside/proofs.ts), against the verifier on loopback and the hosts
// beside it, as in checks.test.ts. A person's face check, its signature kept locked in their Profiles
// folder, and a second key's signature kept there too, signed under the Forest verifier's name; from
// them, a market profile's two proofs made on this device and kept in its folder in one write, then
// read back and checked by a reader that holds only the folder id and the keys it trusts: the second
// key, under a trusted name, is shown as not trusted. Two calls at once make one run, with
// navigator.locks or without it, and a call after them stops at the folder. A proof is left only when it is the profile's own: one copied from another
// folder, one made with another person's secret, and one of a version this app does not know naming
// another profile id are replaced. A reader asks only the hosts it names. A folder not started is
// refused before anything is fetched. The mark, set around a run on several threads, and one thread
// where it was found set. The verification setup's two files are served on loopback and counted:
// fetched once, and only when a proof is made. In Node the threads are Node's own (inside/threads.ts):
// the count a call gives is the rule's; the browser test proves on it. Until the real launch, the
// test people's key counts beside ours, a stand-in key signing as it here. A face deleted at the
// verifier is taken off the folders: its signature and its proofs, the other key's left, and never
// kept again from what the verifier still holds. After each test, every
// profile entry the inside sent goes through the standard's own checks.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, afterEach, before, test } from 'node:test'
import { type Body, folderIdOf, readAll } from '@foundationforest/hosts'
import { newSeed, profileId, profileIdNumber, verifierNumber } from '@foundationforest/keys'
import { VERIFICATION_PATH, VERIFICATION_VERSION, type VerifierSignature, checkVerificationProof, signPerson, signaturePath, verifierKey } from '@foundationforest/verifiers'

import {
  type Mark,
  NotStarted,
  type Offer,
  type Proving,
  TEST_PEOPLE,
  type Trusted,
  VERIFICATION,
  checksState,
  closeAll,
  continueChecks,
  deleteFace,
  finishFaceCheck,
  isClosed,
  keepSignatures,
  keptSignatures,
  makeVerificationProofs,
  memberChecks,
  openFaceCheck,
  provingThreads,
  readStarted,
  readVerificationProofs,
  readVerifier,
  redeemGift,
  refillStock,
  startFolder,
  stockAt,
  takeOffFace,
  takingTurns,
  trustedOf as ourTrusted,
  writeEntries,
  writeStarted,
} from '../inside/index.ts'
import { subjectOf } from '../inside/subject.ts'
import { type Hosts, startHosts } from './host.ts'
import { APP_ORIGIN, VERIFIER_NAME, type Verifier, startVerifier, verifierSecret } from './verifier.ts'
import { type Log, checkEverySent, entriesSent, memoryKeeper, newMain, reachOf } from './world.ts'

// The package's own steps, which its index does not export, by path: to make a proof no app would,
// with one person's secret for another's folder.
import { prove } from '../standard/verifiers/dist/proof.js'
import { madeForOf, secretNumber, signatureFor, verificationInput } from '../standard/verifiers/dist/verification.js'

const SETUP = new URL('../standard/verifiers/proof/verification/setup/', import.meta.url)
const FILES = { wasm: readFileSync(new URL('verification.wasm', SETUP)), zkey: readFileSync(new URL('verification.zkey', SETUP)) }
const LABEL = 'test/verified'
/** A second key, which signs under the Forest verifier's name: no reader here trusts it under that name. */
const OTHER = verifierKey(crypto.getRandomValues(new Uint8Array(32)))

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
  hosts = await startHosts(2, [secret.sponsor])
  host = hosts.origins[0]!
  verifier = await startVerifier(secret, host)
  offer = await readVerifier(verifier.address, { name: VERIFIER_NAME })
  const files: Record<string, Uint8Array> = { '/verification.wasm': FILES.wasm, '/verification.zkey': FILES.zkey }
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
  // The standard's own check, called here beside the inside, builds snarkjs's curve, and in Node its
  // threads, and keeps them: ended here, as the standards' own tests end them, so the process can end.
  await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
  await verifier.stop()
  await hosts.stop()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})
afterEach(checkEverySent)

/** A mark kept in memory, as a caller keeps it in local storage, and each time it was set or cleared. */
const markOf = (on = false) => {
  const mark = { on, sets: [] as boolean[], isSet: () => mark.on, set: (v: boolean) => void ((mark.on = v), mark.sets.push(v)) }
  return mark satisfies Mark
}

/** What a call takes besides the seed, the label and the hosts. */
const proving = (mark: Mark): Proving => ({ setup: setupAt, mark, profiles: [host] })

/** The keys a reader here trusts, each by the name the reader knows it by: the Forest verifier's face key, and, where told, the second key under a name of its own. */
const trustedOf = (other = false): Trusted[] => [{ key: offer.face.key, name: 'the Forest verifier' }, ...(other ? [{ key: OTHER.key, name: 'the second verifier' }] : [])]

/** The second key's signature for `seed`'s number at the Forest verifier's name. */
const otherSignature = async (seed: Uint8Array): Promise<VerifierSignature> => signPerson(OTHER, { name: VERIFIER_NAME, number: await verifierNumber(seed, VERIFIER_NAME), facts: 0n })

/**
 * A person: a face check at the verifier, as `face`; its gift redeemed and the Profiles folder
 * started with it; its signature kept there, and the second key's, written there locked by some
 * other app.
 */
async function person(face: string): Promise<Uint8Array> {
  const seed = newSeed()
  const main = await newMain('', seed)
  const { reach } = reachOf()
  const { check } = await openFaceCheck(seed, offer)
  verifier.face(check.sessionId, face)
  const done = await finishFaceCheck(seed, offer, check)
  await redeemGift(seed, done.gift as { host: string; ticket: string; salt: string }, [host], reach)
  await startFolder(main, '', { hosts: [host] }, reach)
  await keepSignatures(seed, offer, [done.signature], [host], reach)
  await writeEntries(main, [{ path: signaturePath(), body: (await otherSignature(seed)) as unknown as Body, locked: true }], [host], reach)
  return seed
}

/** `label`'s folder of `seed` started at `at`, with credits given to it there first: what buying them will do. */
async function started(seed: Uint8Array, label = LABEL, at: readonly string[] = [host]): Promise<string> {
  const main = await newMain(label, seed)
  const folder = folderIdOf(main.publicKey)
  await hosts.gift(folder, 10, at)
  await startFolder(main, label, { hosts: at }, reachOf().reach)
  return folder
}

/** Entries written into `label`'s folder of `seed`, as some other app of the person's might. */
const written = async (seed: Uint8Array, entries: { path: string; body: unknown }[], label = LABEL) =>
  writeEntries(await newMain(label, seed), entries.map((e) => ({ path: e.path, body: e.body as Body })), [host], reachOf().reach)

/** The writes in `sent` that carried a verification proof. */
const proofWrites = (sent: Log) => sent.filter((r) => r.method === 'POST' && r.path === '/v1/entries' && entriesSent([r]).some((e) => e.fields.path.startsWith(`${VERIFICATION}/`)))

const sorted = (keys: string[]) => [...keys].sort()
const atKey = (key: string) => `${VERIFICATION}/${key}`

let ada: Uint8Array
let adaFolder: string

test('a profile’s proofs are made, one for each verifier key the person holds a signature of, and kept in its folder in one write; a reader holding only the folder id checks each and names its verifier only by a key it trusts: one signed under a trusted name by a key it does not trust is shown as not trusted', async () => {
  assert.equal(VERIFICATION, VERIFICATION_PATH, 'the standard’s own place')
  assert.equal(VERIFICATION_VERSION, '2', 'the version inside/proofs.ts checks before leaving a proof')
  ada = await person('ada')
  adaFolder = await started(ada)
  const mark = markOf()
  const { reach, sent } = reachOf()
  const made = await makeVerificationProofs(ada, memoryKeeper(), LABEL, [host], proving(mark), reach)
  assert.deepEqual(sorted(made.made), sorted([offer.face.key, OTHER.key]))
  assert.deepEqual(made.left, [])
  assert.equal(made.threads, provingThreads(false).threads, 'the rule’s count for this machine')
  assert.deepEqual(made.sent?.took, [host])
  assert.equal(proofWrites(sent).length, 1, 'kept in one write')
  assert.deepEqual(served.sort(), ['/verification.wasm', '/verification.zkey'], 'the setup fetched once, when a proof was first made')
  assert.deepEqual(mark.sets, made.threads > 1 ? [true, false] : [], 'set while a run on several threads ran, cleared when it ended')

  // A reader: the folder id and its host alone, then the standard's own check.
  const page = await readAll(host, { folder: adaFolder })
  const proofs = page.entries.filter((e) => e.fields.path.startsWith(`${VERIFICATION_PATH}/`))
  assert.deepEqual(sorted(proofs.map((e) => e.fields.path)), sorted([offer.face.key, OTHER.key].map(atKey)))
  const id = await profileId(ada, LABEL)
  for (const e of proofs) {
    assert.equal(e.fields.locked, undefined, 'plain: anyone reads it')
    const body = e.fields.body as { name: string; profileId: string; version: string }
    assert.equal(body.version, VERIFICATION_VERSION)
    assert.equal(body.profileId, id)
    assert.equal(body.name, VERIFIER_NAME, 'both name the Forest verifier')
    const checked = await checkVerificationProof({ path: e.fields.path, body, folder: adaFolder, label: LABEL })
    assert.deepEqual(checked, { key: e.fields.path.slice(VERIFICATION_PATH.length + 1), name: VERIFIER_NAME, profileId: id })
  }

  // The inside's own reader: the folder id, the hosts it asks and the keys it trusts.
  const read = await readVerificationProofs(adaFolder, [host], trustedOf(), reachOf().reach)
  assert.equal(read.label, LABEL, 'the label its profile entry states')
  assert.deepEqual(read.held, [])
  const byPath = new Map(read.proofs.map((p) => [p.path, p]))
  assert.deepEqual(byPath.get(atKey(offer.face.key)), { path: atKey(offer.face.key), key: offer.face.key, checks: true, profileId: id, trusted: 'the Forest verifier' })
  assert.deepEqual(byPath.get(atKey(OTHER.key)), { path: atKey(OTHER.key), key: OTHER.key, checks: true, profileId: id, trusted: null }, 'it checks, by a key the reader does not trust, whatever name its body says')
})

test('two calls at once make one run, whichever goes first, and a call after them stops at the folder: nothing missing, so no setup fetched, nothing written, no mark', async () => {
  const dee = await person('dee')
  const keys = sorted([offer.face.key, OTHER.key])

  // Asked twice at once: one call makes both proofs; the other waits its turn, then finds them. With
  // navigator.locks, and with it taken away, as Node 22 and older browsers have none.
  const twice = async (label: string) => {
    await started(dee, label)
    served.length = 0
    const both = reachOf()
    const shared = markOf()
    const calls = await Promise.all([0, 1].map(() => makeVerificationProofs(dee, memoryKeeper(), label, [host], proving(shared), both.reach)))
    const [maker, finder] = [...calls].sort((a, b) => b.made.length - a.made.length)
    assert.deepEqual(sorted(maker!.made), keys, label)
    assert.deepEqual(finder!.made, [], `${label}: nothing made twice`)
    assert.deepEqual(sorted(finder!.left), keys, label)
    assert.equal(proofWrites(both.sent).length, 1, label)
    assert.deepEqual(served.sort(), ['/verification.wasm', '/verification.zkey'], `${label}: the setup fetched for the one run`)
    assert.deepEqual(shared.sets, maker!.threads > 1 ? [true, false] : [], `${label}: one run set the mark and cleared it`)
  }
  await twice(LABEL)
  const before = navigator.locks
  const locks = Object.getOwnPropertyDescriptor(navigator, 'locks')
  Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true })
  try {
    await twice('test/no-locks')
  } finally {
    if (locks) Object.defineProperty(navigator, 'locks', locks)
    else delete (navigator as { locks?: unknown }).locks
  }
  assert.equal(navigator.locks, before, 'navigator.locks as it was')

  // Again, later: it stops at the folder.
  served.length = 0
  const mark = markOf()
  const { reach, sent } = reachOf()
  const again = await makeVerificationProofs(dee, memoryKeeper(), LABEL, [host], proving(mark), reach)
  assert.deepEqual(again, { made: [], left: again.left, threads: 0, sent: null, unread: [], funded: {} })
  assert.deepEqual(sorted(again.left), keys)
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, 0)
  assert.deepEqual(served, [])
  assert.deepEqual(mark.sets, [])
})

test('a proof copied from another folder does not check there, and a call there makes that folder its own; a device whose mark was found set proves on one thread, and the mark stays', async () => {
  const bea = await person('bea')
  const beaFolder = await started(bea)
  const ours = atKey(offer.face.key)
  const copied = (await readAll(host, { folder: adaFolder })).entries.find((e) => e.fields.path === ours)!
  await written(bea, [{ path: ours, body: copied.fields.body }])

  const read = await readVerificationProofs(beaFolder, [host], trustedOf(), reachOf().reach)
  assert.deepEqual(read.proofs, [{ path: ours, key: offer.face.key, checks: false, trusted: 'the Forest verifier' }], 'made for another folder, it checks in no other')

  const mark = markOf(true)
  const made = await makeVerificationProofs(bea, memoryKeeper(), LABEL, [host], proving(mark), reachOf().reach)
  assert.deepEqual(sorted(made.made), sorted([offer.face.key, OTHER.key]), 'the copy, which names another profile id, replaced')
  assert.equal(made.threads, 1)
  assert.deepEqual(mark.sets, [], 'a run on one thread never touches it: one thread from then on')
  const after = await readVerificationProofs(beaFolder, [host], trustedOf(true), reachOf().reach)
  assert.ok(after.proofs.every((p) => p.checks))
})

test('a proof is left only when it is the profile’s own: one made with another person’s secret for this folder, naming this profile’s id, is replaced, as is one of a version this app does not know naming another id; one of such a version naming this id is left', async () => {
  const cara = await person('cara')
  const caraFolder = await started(cara)
  const id = await profileId(cara, LABEL)

  // Dan's secret, his signature, made for Cara's folder, put under her profile id.
  const dan = newSeed()
  const { input, publicNumbers } = verificationInput(await secretNumber(dan), await signatureFor(dan, await otherSignature(dan)), LABEL, profileIdNumber(await profileId(dan, LABEL)), madeForOf(caraFolder))
  const forged = { name: VERIFIER_NAME, profileId: id, version: VERIFICATION_VERSION, proof: await prove(input, publicNumbers, FILES) }
  assert.equal(await checkVerificationProof({ path: atKey(OTHER.key), body: forged, folder: caraFolder, label: LABEL }), null, 'no reader takes it')
  const newer = (profileId: string) => ({ name: VERIFIER_NAME, profileId, version: '3', proof: 'made by a newer app' })
  await written(cara, [
    { path: atKey(OTHER.key), body: forged },
    { path: atKey(offer.face.key), body: newer(await profileId(dan, LABEL)) },
  ])
  const made = await makeVerificationProofs(cara, memoryKeeper(), LABEL, [host], proving(markOf()), reachOf().reach)
  assert.deepEqual(sorted(made.made), sorted([offer.face.key, OTHER.key]))
  assert.deepEqual(made.left, [])
  const read = await readVerificationProofs(caraFolder, [host], trustedOf(true), reachOf().reach)
  assert.ok(read.proofs.every((p) => p.checks && p.profileId === id))

  // A newer app's proof of hers: left, unread, and the call stops there.
  served.length = 0
  await written(cara, [{ path: atKey(offer.face.key), body: newer(id) }])
  const again = await makeVerificationProofs(cara, memoryKeeper(), LABEL, [host], proving(markOf()), reachOf().reach)
  assert.deepEqual(again.made, [])
  assert.deepEqual(sorted(again.left), sorted([offer.face.key, OTHER.key]))
  assert.deepEqual(served, [])
  const shown = (await readVerificationProofs(caraFolder, [host], trustedOf(true), reachOf().reach)).proofs.find((p) => p.key === offer.face.key)
  assert.deepEqual(shown, { path: atKey(offer.face.key), key: offer.face.key, checks: false, unknownVersion: '3', trusted: 'the Forest verifier' })
})

test('a reader asks only the hosts it names, and gives back those a copy names that it did not ask', async () => {
  const [a, b] = hosts.origins as [string, string]
  const folder = await started(newSeed(), LABEL, [a, b])
  const { reach, sent } = reachOf()
  const read = await readVerificationProofs(folder, [a], trustedOf(), reach)
  assert.deepEqual([...new Set(sent.map((r) => r.host))], [a])
  assert.deepEqual(read.held, [b])
  assert.deepEqual(read.proofs, [])
})

test('a profile whose folder is not started is refused, NotStarted, before any setup is fetched or the mark set; one with no signature to prove from makes nothing', async () => {
  served.length = 0
  const mark = markOf()
  await assert.rejects(makeVerificationProofs(ada, memoryKeeper(), 'test/not-started', [host], proving(mark), reachOf().reach), NotStarted)
  await assert.rejects(makeVerificationProofs(ada, memoryKeeper(), '', [host], proving(mark), reachOf().reach), /no profile id/, 'the Profiles folder shows no proof')
  assert.deepEqual(served, [])
  assert.deepEqual(mark.sets, [])

  // Someone whose Profiles folder holds no signature: nothing to prove from.
  const seed = newSeed()
  const main = await newMain('', seed)
  await hosts.gift(folderIdOf(main.publicKey), 10, [host])
  await startFolder(main, '', { hosts: [host] }, reachOf().reach)
  await started(seed)
  const none = await makeVerificationProofs(seed, memoryKeeper(), LABEL, [host], proving(mark), reachOf().reach)
  assert.deepEqual(none, { made: [], left: [], threads: 0, sent: null, unread: [], funded: {} })
  assert.deepEqual(served, [])
})

test('a profile with an empty balance gets its proofs funded from the stock and written, as every write with the app’s key is paid', async () => {
  const gus = await person('gus')
  await hosts.gift(folderIdOf((await newMain('', gus)).publicKey), 10, [host])
  const keeper = memoryKeeper()
  await refillStock(gus, keeper, host)
  const stocked = (await stockAt(gus, keeper, host)).pieces
  const folder = await started(gus)
  hosts.empty(folder)

  const { reach, sent } = reachOf()
  const made = await makeVerificationProofs(gus, keeper, LABEL, [host], proving(markOf()), reach)
  assert.deepEqual(sorted(made.made), sorted([offer.face.key, OTHER.key]))
  assert.equal(proofWrites(sent).length, 2, 'refused for lack of credits, funded, then sent again')
  assert.ok((made.funded[host] ?? 0) > 0, 'funded at the host')
  assert.ok(stocked - (await stockAt(gus, keeper, host)).pieces >= 1, 'with pieces from the stock')
  const read = await readVerificationProofs(folder, [host], trustedOf(true), reachOf().reach)
  assert.deepEqual([read.proofs.length, read.proofs.every((p) => p.checks)], [2, true], 'both kept, and each checks')
})

test('until the real launch the test people’s verifier key counts wherever ours do, as a face check by the name the index gives it: a test person, whose folder shows a proof under it alone, is a member with a check, their page names who checked them, and a review of them names their profile id', async () => {
  // The key, its name and its kind, as the index lists them: the screens' list ends with it, after ours.
  assert.deepEqual(TEST_PEOPLE, { key: 'a6a7b8ae4cf08b5fcc080bca411a8a641d8794268ca1e29cd67efb4360e6442d', name: 'Forest test people, not real', nameFacts: [], kind: 'face' })
  const trusted = ourTrusted(offer)
  assert.deepEqual(
    trusted.map((t) => t.key),
    [offer.face.key, offer.id.key, offer.strong.key, TEST_PEOPLE.key],
  )
  assert.deepEqual(trusted.at(-1), { key: TEST_PEOPLE.key, name: 'Forest test people, not real', nameFacts: [] }, 'it signs no facts that are a name')

  // No secret here signs as the test people's key, so a stand-in key does, under their name: a test
  // person's Profiles folder keeps that signature alone, and their market profile proves it.
  const STAND_IN = verifierKey(crypto.getRandomValues(new Uint8Array(32)))
  const seed = newSeed()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
  await startFolder(profiles, '', { hosts: [host] }, reachOf().reach)
  const signature = signPerson(STAND_IN, { name: TEST_PEOPLE.name, number: await verifierNumber(seed, TEST_PEOPLE.name), facts: 0n })
  await writeEntries(profiles, [{ path: signaturePath(), body: signature as unknown as Body, locked: true }], [host], reachOf().reach)
  const folder = await started(seed)
  const made = await makeVerificationProofs(seed, memoryKeeper(), LABEL, [host], proving(markOf()), reachOf().reach)
  assert.deepEqual(made.made, [STAND_IN.key])
  const id = await profileId(seed, LABEL)
  const ours = trusted.slice(0, -1)
  const withStandIn = [...ours, { key: STAND_IN.key, name: TEST_PEOPLE.name, nameFacts: [] }]

  // The connector's list: a member with a face check by the test people's name, so their messages
  // show; the stand-in is not the real key, so by default none.
  assert.deepEqual(await memberChecks(folder, [host], [offer], reachOf().reach, [{ ...TEST_PEOPLE, key: STAND_IN.key }]), { label: LABEL, checks: [{ verifier: 'Forest test people, not real', kind: 'face' }] })
  assert.deepEqual(await memberChecks(folder, [host], [offer], reachOf().reach), { label: LABEL, checks: [] })

  // Their page: the proof checks, by the name trusted, and shows their profile id.
  const read = await readVerificationProofs(folder, [host], withStandIn, reachOf().reach)
  assert.deepEqual(read.proofs, [{ path: atKey(STAND_IN.key), key: STAND_IN.key, checks: true, profileId: id, trusted: 'Forest test people, not real' }])

  // A review of them: about their profile id, as a review of anyone with a check is; trusting our
  // keys alone, about their folder.
  assert.deepEqual(await subjectOf(folder, [host], withStandIn, reachOf().reach), { subject: { profileId: id }, label: LABEL })
  assert.deepEqual(await subjectOf(folder, [host], ours, reachOf().reach), { subject: { folder }, label: LABEL })
})

test('a face deleted at the verifier is taken off the folders: its signatures in the Profiles folder first, then its proof in every folder started, the other key’s left; again, nothing is sent; and what the verifier still holds is never kept again, on any device', async () => {
  const eve = await person('eve')
  const folder = await started(eve)
  await makeVerificationProofs(eve, memoryKeeper(), LABEL, [host], proving(markOf()), reachOf().reach)
  await writeStarted(eve, [{ label: LABEL, hosts: [host] }], [host], reachOf().reach)
  const proofsThere = async () => (await readAll(host, { folder })).entries.filter((e) => e.fields.path.startsWith(`${VERIFICATION}/`) && e.fields.body !== undefined).map((e) => e.fields.path)
  assert.deepEqual(sorted(await proofsThere()), sorted([offer.face.key, OTHER.key].map(atKey)))

  assert.equal((await deleteFace(eve, offer)).state, 'done')
  const { reach, sent } = reachOf()
  const off = await takeOffFace(eve, memoryKeeper(), offer, [host], reach)
  assert.equal(off.signatures.length, 1)
  assert.deepEqual(off.proofs, [LABEL])
  const writes = sent.filter((r) => r.method === 'POST' && r.path === '/v1/entries')
  assert.equal(writes.length, 2, 'one write for the signatures, one for the folder')
  assert.ok(entriesSent(writes.slice(0, 1)).every((e) => e.fields.path.startsWith('signature/')), 'the signatures first')
  assert.deepEqual((await keptSignatures(eve, [host])).map((k) => k.signature.key), [OTHER.key], 'the other key’s signature stays')
  assert.deepEqual(await proofsThere(), [atKey(OTHER.key)], 'the other key’s proof stays')

  // Again: nothing left to delete, nothing sent.
  const again = reachOf()
  assert.deepEqual(await takeOffFace(eve, memoryKeeper(), offer, [host], again.reach), { signatures: [], proofs: [] })
  assert.equal(again.sent.filter((r) => r.method === 'POST' && r.path === '/v1/entries').length, 0)

  // A device that keeps nothing: the verifier still holds the face signature, which is never kept again.
  const turn = takingTurns()
  let text: string | null = null
  const at = { offer, hosts: [host], keeper: { get: () => text, set: (t: string | null) => void (text = t), turn }, returnUrl: `${APP_ORIGIN}/` }
  assert.equal((await continueChecks(eve, at)).face.at === 'kept', false)
  assert.equal((await checksState(eve, at)).face.at === 'kept', false)
  assert.deepEqual((await keptSignatures(eve, [host])).map((k) => k.signature.key), [OTHER.key])
})

test('a face deleted ends that Forest: every folder the list names closed at its hosts, People and a market profile, then the list taken out of the Profiles folder, which stays open; read again, no folder listed and each closed; again, nothing is sent', async () => {
  const fay = await person('fay')
  const market = await started(fay)
  const people = await started(fay, 'people')
  await writeStarted(fay, [{ label: LABEL, hosts: [host] }, { label: 'people', hosts: [host] }], [host], reachOf().reach)
  const profileOf = async (folder: string) => (await readAll(host, { folder })).entries.find((e) => e.fields.path === 'profile')!.fields.body as Body
  const { reach, sent } = reachOf()
  assert.deepEqual(await closeAll(fay, memoryKeeper(), [host], reach), { closed: ['people', LABEL], listRemoved: true })
  assert.deepEqual((await readStarted(fay, [host])).folders, [], 'no folder listed')
  for (const folder of [market, people]) assert.ok(isClosed(await profileOf(folder)), 'closed, never deleted')
  assert.ok(!isClosed(await profileOf(folderIdOf((await newMain('', fay)).publicKey))), 'the Profiles folder stays open')
  assert.ok(sent.some((r) => r.method === 'POST' && r.path === '/v1/entries'))

  // Again: nothing left to close, nothing sent.
  const again = reachOf()
  assert.deepEqual(await closeAll(fay, memoryKeeper(), [host], again.reach), { closed: [], listRemoved: false })
  assert.equal(again.sent.filter((r) => r.method === 'POST' && r.path === '/v1/entries').length, 0, 'nothing written')
})
