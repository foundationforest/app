// The proofs on an index's lists, made on the device when due (inside/index-proofs.ts), and a
// start's verification proofs, which the index counts a folder by (inside/start.ts), against the
// host and the index on loopback (test/host.ts, test/index.ts), in this process, all on one clock,
// which the tests move on by minutes, never back, and a verifier key of the test's own, listed at the index, whose signatures are
// kept locked in each person's Profiles folder as a check's app keeps one. A newcomer's People starts
// with its verification and reports proofs; minutes later, once the index signs a trust list holding
// them, a market profile gets its trust proof beside its own verification proof, and the index shows
// its trust number. Nothing is fetched of the lists or the setups, and nothing written, while no
// proof is due, nor asked of the index at all without a signature. Two market profiles get their
// first trust proofs a minute apart, not an hour. A list signed again unchanged renews the proof by
// its signing alone; one whose root moved has its proof made again, an hour after the renewal before
// it. A market profile's start carries its verification proof (inside/start.ts): a listing posted at
// once is listed as verified. A start whose proving fails still starts, and the next run brings its
// verification proofs, before any trust proof; a person with no signature starts with none, and
// nothing is fetched of the setups. After each test, every profile entry the inside sent goes
// through the standard's checks.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, afterEach, before, test } from 'node:test'
import { type Body, folderIdOf, isDelete, splitEntries } from '@foundationforest/hosts'
import { REPORTS_PATH, TRUST_PATH } from '@foundationforest/indexes'
import { mainKey, newSeed, profileId, verifierNumber } from '@foundationforest/keys'
import { VERIFICATION_PATH, factsNumber, newFact, signPerson, signaturePath, verifierKey } from '@foundationforest/verifiers'

import { type DueSettings, type Keeper, type Mark, PEOPLE, type Proving, SIGNED_WITHIN, newListingId, proveDue, readFolderAt, refillStock, startFolder, startMarketProfile, startPeople, writeEntries, writeListing, writeStarted } from '../inside/index.ts'
import { REPORTS, TRUST } from '../inside/index-lists.ts'
import { type Hosts, startHosts } from './host.ts'
import { type TestIndex, startIndex } from './index.ts'
import { type Log, checkEverySent, memoryKeeper, newMain, reachOf } from './world.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** The longest quiet after a buy (stock.ts, quietDelay): under half an hour. */
const QUIET = 30 * MINUTE

/**
 * The clock this process reads, the host's, the index's and the app's alike: real time, moved on by
 * the tests, never back. Set before the host and the index start, which keep it; the app also signs
 * its requests to the host with it, which the host takes within ten minutes of its own.
 */
const real = Date.now
let ahead = 0
Date.now = () => real() + ahead
const now = () => Date.now()

/** A verifier key of the test's own, listed at the index. */
const ID = { name: 'Test ID verifier', key: verifierKey(crypto.getRandomValues(new Uint8Array(32))) }
const LIST = [newFact('date_of_birth', '1815-12-10'), newFact('full_name', 'Ada Lovelace')]

const SETUPS: Record<string, URL> = {
  '/verification.wasm': new URL('../standard/verifiers/proof/verification/setup/verification.wasm', import.meta.url),
  '/verification.zkey': new URL('../standard/verifiers/proof/verification/setup/verification.zkey', import.meta.url),
  '/reports.wasm': new URL('../standard/indexes/proof/reports/setup/reports.wasm', import.meta.url),
  '/reports.zkey': new URL('../standard/indexes/proof/reports/setup/reports.zkey', import.meta.url),
  '/trust.wasm': new URL('../standard/indexes/proof/trust/setup/trust.wasm', import.meta.url),
  '/trust.zkey': new URL('../standard/indexes/proof/trust/setup/trust.zkey', import.meta.url),
}

let hosts: Hosts
let host: string
let index: TestIndex
let server: Server
let setups: string
let settings: DueSettings

before(async () => {
  hosts = await startHosts(1)
  host = hosts.origins[0]!
  index = await startIndex([host], [{ key: ID.key.key, name: ID.name }])
  const files = Object.fromEntries(Object.entries(SETUPS).map(([path, url]) => [path, readFileSync(url)]))
  server = createServer((req, res) => {
    const body = files[req.url ?? '']
    if (body) res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
    else res.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  setups = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const at = (name: string) => ({ wasm: `${setups}/${name}.wasm`, zkey: `${setups}/${name}.zkey` })
  settings = { hosts: [host], index: index.url, setups: { verification: at('verification'), reports: at('reports'), trust: at('trust') }, mark: markOf() }
})
after(async () => {
  await index.stop()
  await hosts.stop()
  await new Promise<void>((resolve) => server.close(() => resolve()))
  Date.now = real
})
afterEach(checkEverySent)

/** A mark kept in memory, as a caller keeps it in local storage. */
function markOf(): Mark {
  let on = false
  return { isSet: () => on, set: (v) => void (on = v) }
}

type Person = { seed: Uint8Array; keeper: Keeper }

/** What a start proves with: the verification setup the test serves, or one it does not, where `setup` is 'missing'. */
const proving = (setup: 'served' | 'missing' = 'served'): Proving => ({
  setup: setup === 'served' ? settings.setups.verification : { wasm: `${setups}/missing.wasm`, zkey: `${setups}/missing.zkey` },
  mark: settings.mark,
  profiles: [host],
})

/**
 * A person: their Profiles folder started at the host with credits, a signature by the test's
 * verifier key kept there unless `signed` is false, their stock bought, and a market profile started
 * and listed for each label given, as the screens start one; then half an hour on, past the quiet
 * after the buy (stock.ts), which no write the app makes by itself sits in. Their People folder is
 * not started.
 */
async function person(labels: string[], signed = true): Promise<Person> {
  const seed = newSeed()
  const { reach } = reachOf()
  const profiles = await newMain('', seed)
  for (const label of [PEOPLE, ...labels]) await newMain(label, seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
  await startFolder(profiles, '', { hosts: [host] }, reach)
  if (signed) {
    const signature = signPerson(ID.key, { name: ID.name, number: await verifierNumber(seed, ID.name), facts: factsNumber(LIST), factList: LIST })
    await writeEntries(profiles, [{ path: signaturePath(), body: signature as unknown as Body, locked: true }], [host], reach)
  }
  const keeper = memoryKeeper()
  await refillStock(seed, keeper, host, reach)
  for (const label of labels) await startMarketProfile(seed, keeper, label, [host], proving(), reach)
  if (labels.length) await writeStarted(seed, labels.map((label) => ({ label, hosts: [host] })), [host], reach)
  ahead += QUIET
  return { seed, keeper }
}

/** The proofs `label`'s folder of `p` holds now, by path, each body. */
async function proofsOf(p: Person, label: string): Promise<{ [path: string]: { [field: string]: unknown } }> {
  const main = await mainKey(p.seed, label)
  const read = await readFolderAt(folderIdOf(main.publicKey), [host], reachOf().reach, [VERIFICATION_PATH, REPORTS_PATH, TRUST_PATH])
  return Object.fromEntries([...read.current].filter(([path, e]) => path.startsWith('proof/') && !isDelete(e)).map(([path, e]) => [path, e.fields.body as { [field: string]: unknown }]))
}

/** What the index says of itself, and of a profile id. */
const indexed = async (path = '/') => (await fetch(index.url + path)).json() as Promise<any>

/** The requests in `sent` that fetched a list or a setup's file, or wrote entries. */
const heavy = (sent: Log) => sent.filter((r) => r.path === '/v1/reports' || r.path === '/v1/trust' || r.host === setups || r.path === '/v1/entries').map((r) => `${r.method} ${r.path}`)

let ada: Person
let indexKey: string

test("the paths a folder keeps an index's proofs at are the standard's", () => {
  assert.equal(REPORTS, REPORTS_PATH)
  assert.equal(TRUST, TRUST_PATH)
})

test("a newcomer verified, with a market profile started: People's reports proof at once, the profile's trust proof soon after the index signs, and the index shows its trust number", async () => {
  ada = await person(['tutoring/tutor'])
  await index.pass()
  indexKey = (await indexed()).indexKey
  const { reach, sent } = reachOf()

  const first = await proveDue(ada.seed, ada.keeper, settings, reach)
  assert.deepEqual(first.wrote, { label: PEOPLE, how: 'proved' })
  assert.equal(first.states[PEOPLE]?.state, 'fresh')
  assert.deepEqual(first.states['tutoring/tutor'], { state: 'waiting' })
  const people = await proofsOf(ada, PEOPLE)
  assert.deepEqual(Object.keys(people).sort(), [`${REPORTS_PATH}/${indexKey}`, `${VERIFICATION_PATH}/${ID.key.key}`])
  assert.equal(people[`${REPORTS_PATH}/${indexKey}`]!.total, 0, 'an empty reports list proves a total of 0')
  assert.ok(first.next! <= now() + SIGNED_WITHIN, 'asked again once the index can have signed, not in an hour')

  // Before the index signs again, its trust list was signed before People's proof and cannot hold
  // the person: it is not taken in, and nothing is fetched of the setups.
  sent.length = 0
  const early = await proveDue(ada.seed, ada.keeper, settings, reach)
  assert.equal(early.wrote, null)
  assert.deepEqual(heavy(sent), [])

  // A minute on, the index reads People and signs a trust list holding the person; a minute more,
  // the next run.
  ahead += MINUTE
  await index.pass()
  ahead += MINUTE
  const second = await proveDue(ada.seed, ada.keeper, settings, reach)
  assert.deepEqual(second.wrote, { label: 'tutoring/tutor', how: 'proved' })
  assert.equal(second.states['tutoring/tutor']?.state, 'fresh')
  assert.deepEqual(Object.keys(await proofsOf(ada, 'tutoring/tutor')).sort(), [`${TRUST_PATH}/${indexKey}`, `${VERIFICATION_PATH}/${ID.key.key}`], 'with its own verification proof')

  await index.pass()
  const shown = await indexed(`/v1/profiles/${await profileId(ada.seed, 'tutoring/tutor')}`)
  assert.equal(typeof shown.trust, 'number', `a trust number: ${JSON.stringify(shown)}`)
})

test('nothing is fetched of the lists or the setups, and nothing written, while no proof is due; without a signature the index is not even asked', async () => {
  ahead += HOUR
  const { reach, sent } = reachOf()
  const quiet = await proveDue(ada.seed, ada.keeper, settings, reach)
  assert.equal(quiet.wrote, null)
  assert.deepEqual(heavy(sent), [])
  assert.ok(quiet.next! > now() + 13 * DAY, `next when a proof nears its end: ${new Date(quiet.next!).toISOString()}`)

  const unsigned = await person(['tutoring/student'], false)
  const asked = reachOf()
  assert.deepEqual(await proveDue(unsigned.seed, unsigned.keeper, settings, asked.reach), { wrote: null, states: {}, next: null })
  assert.deepEqual(asked.sent.filter((r) => r.host === new URL(index.url).origin), [])
})

test('two market profiles get their first trust proofs a minute apart, not an hour, the list taken in only for the write that goes', async () => {
  const ben = await person(['tutoring/student', 'tutoring/tutor'])
  const { reach, sent } = reachOf()
  assert.deepEqual((await proveDue(ben.seed, ben.keeper, settings, reach)).wrote, { label: PEOPLE, how: 'proved' })
  ahead += MINUTE
  await index.pass()
  ahead += MINUTE

  sent.length = 0
  const first = await proveDue(ben.seed, ben.keeper, settings, reach)
  assert.deepEqual(first.wrote, { label: 'tutoring/student', how: 'proved' })
  assert.deepEqual(first.states['tutoring/tutor'], { state: 'waiting' })
  assert.equal(sent.filter((r) => r.path === '/v1/trust').length, 1, 'the list taken in once, for the write that goes')
  assert.ok(first.next! <= now(), 'the other due at once')

  // The screens' next run, a minute on (screens/flows/trust.ts).
  ahead += MINUTE
  assert.deepEqual((await proveDue(ben.seed, ben.keeper, settings, reach)).wrote, { label: 'tutoring/tutor', how: 'proved' })
  await index.pass()
})

test('a list signed again unchanged renews the proof by its signing alone; one whose root moved has its proof made again, an hour after the renewal', async () => {
  const people = `${REPORTS_PATH}/${indexKey}`
  const trust = `${TRUST_PATH}/${indexKey}`
  const before = { people: (await proofsOf(ada, PEOPLE))[people]!, trust: (await proofsOf(ada, 'tutoring/tutor'))[trust]! }

  // Sixteen days on, the index signs both lists again: the reports list unchanged, the trust list
  // with Ben since Ada's trust proof was made. Both of Ada's proofs have under half their days left.
  ahead += 16 * DAY
  await index.pass()
  const { reach, sent } = reachOf()
  const renewed = await proveDue(ada.seed, ada.keeper, settings, reach)
  assert.deepEqual(renewed.wrote, { label: PEOPLE, how: 'renewed' })
  const after = (await proofsOf(ada, PEOPLE))[people]!
  assert.notEqual(after.signing, before.people.signing, 'the newer signing')
  assert.deepEqual({ ...after, signing: null }, { ...before.people, signing: null }, 'the same proof')
  assert.deepEqual(sent.filter((r) => r.host === setups), [], 'no setup fetched')
  assert.ok(renewed.states[PEOPLE]?.state === 'fresh' && renewed.states[PEOPLE].until > now() + 29 * DAY)

  // The trust proof made again repeats too: it waits its hour after the renewal's write.
  sent.length = 0
  for (const on of [MINUTE, HOUR - 3 * MINUTE]) {
    ahead += on
    assert.equal((await proveDue(ada.seed, ada.keeper, settings, reach)).wrote, null, 'within the hour')
  }
  assert.deepEqual(heavy(sent), [], 'nothing fetched within the hour')

  ahead += 2 * MINUTE
  sent.length = 0
  const remade = await proveDue(ada.seed, ada.keeper, settings, reach)
  assert.deepEqual(remade.wrote, { label: 'tutoring/tutor', how: 'proved' })
  assert.ok(sent.some((r) => r.path === '/trust.zkey'), 'the trust setup fetched')
  assert.notEqual((await proofsOf(ada, 'tutoring/tutor'))[trust]!.proof, before.trust.proof, 'a new proof')
  await index.pass()
  assert.equal(typeof (await indexed(`/v1/profiles/${await profileId(ada.seed, 'tutoring/tutor')}`)).trust, 'number')
})

test('a verified person starts a market profile with its verification proof in its start, posts a listing at once, and the index lists it as verified', async () => {
  const cy = await person([])
  const label = 'tutoring/tutor'
  await newMain(label, cy.seed)
  const { reach, sent } = reachOf()
  const started = await startMarketProfile(cy.seed, cy.keeper, label, [host], proving(), reach)
  assert.deepEqual([started.proofs, started.owed], [[ID.key.key], null])
  const writes = sent.filter((r) => r.path === '/v1/entries' && r.method === 'POST')
  assert.equal(writes.length, 2, 'tried, then funded and started')
  assert.deepEqual(writes.map((w) => splitEntries(w.body!).length), [2, 2], 'each time the profile entry and the proof, in one request: funded once for both')
  assert.deepEqual(Object.keys(await proofsOf(cy, label)), [`${VERIFICATION_PATH}/${ID.key.key}`])

  const id = newListingId()
  const body = { title: 'Physics for secondary school', subjects: ['physics'], levels: ['secondary'], mode: ['online'], price: { amount: '30', currency: 'EUR', per: 'hour' } }
  await writeListing(cy.seed, cy.keeper, label, id, { body }, [host], reach)
  await index.pass()
  const folder = folderIdOf((await mainKey(cy.seed, label)).publicKey)
  const profile = await profileId(cy.seed, label)
  const counted = await indexed(`/v1/folders/${folder}`)
  assert.deepEqual([counted.counts, counted.why, counted.profileId], [true, null, profile], JSON.stringify(counted))
  const hit = (await indexed('/v1/listings?market=tutoring&side=offers&q=physics')).listings.find((l: { folder: string; id: string }) => l.folder === folder && l.id === id)
  assert.deepEqual([hit?.listed, hit?.profileId], [true, profile], 'listed, by the profile id its proof names')
})

test('a start whose proving fails still starts and says its proofs are owed; the next run brings them, before any trust proof', async () => {
  const dee = await person([])
  const label = 'tutoring/tutor'
  await newMain(label, dee.seed)
  const { reach } = reachOf()
  const started = await startPeople(dee.seed, dee.keeper, [host], proving('missing'), reach)
  assert.deepEqual(started.proofs, [])
  assert.match(started.owed ?? '', /./, 'owed, with why')
  assert.ok(started.profile, 'started all the same')
  const market = await startMarketProfile(dee.seed, dee.keeper, label, [host], proving('missing'), reach)
  assert.deepEqual(market.proofs, [])
  assert.match(market.owed ?? '', /./)
  await writeStarted(dee.seed, [{ label, hosts: [host] }], [host], reach)
  assert.deepEqual([await proofsOf(dee, PEOPLE), await proofsOf(dee, label)], [{}, {}])
  await index.pass()

  // The market profile's owed proof first, on its own; then People's reports proof, which carries
  // People's owed one; each as soon as it can be, a minute apart.
  const owed = await proveDue(dee.seed, dee.keeper, settings, reach)
  assert.deepEqual(owed.wrote, { label, how: 'owed' })
  assert.deepEqual(Object.keys(await proofsOf(dee, label)), [`${VERIFICATION_PATH}/${ID.key.key}`])
  assert.ok(owed.next! <= now(), 'People due at once')
  ahead += MINUTE
  assert.deepEqual((await proveDue(dee.seed, dee.keeper, settings, reach)).wrote, { label: PEOPLE, how: 'proved' })
  assert.deepEqual(Object.keys(await proofsOf(dee, PEOPLE)).sort(), [`${REPORTS_PATH}/${indexKey}`, `${VERIFICATION_PATH}/${ID.key.key}`])

  // And its trust proof once the index signs a trust list holding the person.
  ahead += MINUTE
  await index.pass()
  ahead += MINUTE
  assert.deepEqual((await proveDue(dee.seed, dee.keeper, settings, reach)).wrote, { label, how: 'proved' })
})

test('a started folder that lacks only its verification proof gets it at the next run, with nothing on the lists due', async () => {
  const fay = await person(['tutoring/student'])
  const { reach } = reachOf()
  assert.deepEqual((await proveDue(fay.seed, fay.keeper, settings, reach)).wrote, { label: PEOPLE, how: 'proved' })
  ahead += MINUTE
  await index.pass()
  ahead += MINUTE
  assert.deepEqual((await proveDue(fay.seed, fay.keeper, settings, reach)).wrote, { label: 'tutoring/student', how: 'proved' })

  // A new market profile whose start could not prove, with nothing else due.
  const label = 'tutoring/tutor'
  await newMain(label, fay.seed)
  assert.match((await startMarketProfile(fay.seed, fay.keeper, label, [host], proving('missing'), reach)).owed ?? '', /./)
  await writeStarted(fay.seed, [{ label, hosts: [host] }], [host], reach)
  ahead += MINUTE
  const owed = await proveDue(fay.seed, fay.keeper, settings, reach)
  assert.deepEqual(owed.wrote, { label, how: 'owed' })
  assert.deepEqual(Object.keys(await proofsOf(fay, label)), [`${VERIFICATION_PATH}/${ID.key.key}`])
})

test('a person with no signature starts a profile with no proof and no error, and nothing is fetched of the setups', async () => {
  const eve = await person([], false)
  await newMain('tutoring/student', eve.seed)
  const { reach, sent } = reachOf()
  const started = await startMarketProfile(eve.seed, eve.keeper, 'tutoring/student', [host], proving(), reach)
  assert.deepEqual([started.proofs, started.owed], [[], null])
  assert.deepEqual(sent.filter((r) => r.host === setups), [])
  assert.deepEqual(await proofsOf(eve, 'tutoring/student'), {})
})
