// Keeping a person's trust showing (src/flows/trust.ts), on Node's thread, against services' own
// verifier and host (world.ts) and services' own index, reading that host, each of its passes run
// when the test says: the personal profile made as the reference app makes it, its reports proof on
// the index's reports list, the market profile's trust proof once the trust list holds the personal
// profile, and the index then counting both; when a proof is due again, and when it is not; a test
// seed, for which none of it is done. And the index's own settings, which the app reads from its two
// lists: how old a signing a proof may name, and the seconds between its passes.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'

import { type Body, proofsOf, readFolder, reportsCheck, trustCheck } from '@foundationforest/folders'
import { mainKey } from '@foundationforest/keys'
import { checkReports, checkTrust } from '@foundationforest/proofs'

import { App } from '../services/mcp/test/app.ts'
import { type Index, startIndex } from '../services/index/src/index.ts'
import { config } from '../src/config.ts'
import * as device from '../src/device.ts'
import { type CopyTrust, type ProveSlice, aged, leafOf, makePersonal, personOf, personalOf, reportsDue, reportsItem, shownOf, showProof, slicesOf, totalOf, trustDue, trustItem } from '../src/flows/trust.ts'
import { findProfiles, keepFound } from '../src/flows/found.ts'
import { openProfiles } from '../src/flows/profiles.ts'
import { PERSONAL, markets } from '../src/markets.ts'
import { fitting, withVerifications } from '../src/flows/stamps.ts'
import { sliceOn, trustOn } from '../src/proof/make.ts'
import { type ReportsList, type TrustList, readReportsList, readTrustList, trustCounts } from '../src/services/index.ts'
import { OFFERS, REQUESTS } from './labels.ts'
import { VERIFIER_NAME, type World, freePort, freshDevice, proveHere, verifiedWith, world } from './world.ts'

const services = new URL('../services/', import.meta.url).pathname
const files = (circuit: string) => ({ wasm: `${services}../standard/proofs/${circuit}/setup/${circuit}.wasm`, zkey: `${services}../standard/proofs/${circuit}/setup/${circuit}.zkey` })
/** A slice and a trust proof made as the app's worker makes them, here on Node's thread. */
const sliceHere: ProveSlice = (seed, labels, list) => sliceOn(seed, labels, list, PERSONAL, files('reports'))
const trustHere: CopyTrust = (seed, list, profileLabel) => trustOn(seed, PERSONAL, list, profileLabel, files('trust'))

const DAY = 86_400_000

test("a proof made again waits between the config's two times, the first the shorter", () => {
  expect(config.renewWait[0]).toBeLessThan(config.renewWait[1])
})

describe('when a proof is due', () => {
  const signed = { index: 'IDX', root: '00'.repeat(32), signature: 'S'.repeat(86) }
  const now = 100 * DAY
  const reports: ReportsList = { ...signed, proofDays: 30, readSeconds: 30, time: now - DAY, labels: ['a/b'], leaves: [] }
  const trust: TrustList = { ...signed, proofDays: 30, readSeconds: 30, time: now - DAY, leaves: [{ profile: 'me', trust: 50, voice: 40, new: 1 }] }
  const base = { list: reports, total: 0, trust, personal: 'me', written: now - 10 * DAY, passMs: 30_000, days: 30, now }
  const item = (more: Body) => ({ circuit: 'reports', index: 'IDX', time: reports.time, total: 0, ...more })

  test('a signing is old once it is not its list\'s newest and is past two thirds of its window', () => {
    expect(aged(now - 21 * DAY, now - DAY, 30, now)).toBe(true)
    expect(aged(now - 19 * DAY, now - DAY, 30, now), 'before two thirds').toBe(false)
    expect(aged(now - 40 * DAY, now - 40 * DAY, 30, now), 'the newest, however old').toBe(false)
  })

  test('the reports proof: none, another index, another total either way, old, or not counted three passes on', () => {
    expect(reportsDue(undefined, base)).toBe(true)
    expect(reportsDue(item({}), base), 'nothing changed').toBe(false)
    expect(reportsDue(item({ index: 'OTHER' }), base)).toBe(true)
    expect(reportsDue(item({ total: 40 }), base), 'the list holds less than it shows').toBe(true)
    expect(reportsDue(item({}), { ...base, total: 40 }), 'the list holds more').toBe(true)
    expect(reportsDue(item({ time: now - 21 * DAY }), base), 'old').toBe(true)
    expect(reportsDue(item({ time: now - 19 * DAY }), base), 'not old yet').toBe(false)
    const none = { ...trust, leaves: [] }
    expect(reportsDue(item({}), { ...base, trust: none }), 'the trust list holds no numbers for it').toBe(true)
    expect(reportsDue(item({}), { ...base, trust: none, written: now - 60_000 }), 'two passes on, the index may not have read it yet').toBe(false)
  })

  test('a trust proof: none, another index or label, not counted, other numbers either way, or old', () => {
    const shown = { circuit: 'trust', index: 'IDX', label: PERSONAL, time: trust.time, numbers: [50, 40, 1] }
    const o = { list: trust, numbers: [50, 40, 1], counts: true as boolean | null, days: 30, now }
    expect(trustDue(undefined, o)).toBe(true)
    expect(trustDue(shown, o), 'nothing changed').toBe(false)
    expect(trustDue(shown, { ...o, counts: null }), 'the index has not read it yet').toBe(false)
    expect(trustDue(shown, { ...o, counts: false }), 'the index says it does not count').toBe(true)
    expect(trustDue({ ...shown, index: 'OTHER' }, o)).toBe(true)
    expect(trustDue({ ...shown, label: 'tutoring/tutor' }, o)).toBe(true)
    expect(trustDue(shown, { ...o, numbers: [30, 25, 1] }), 'down').toBe(true)
    expect(trustDue(shown, { ...o, numbers: [60, 45, 1] }), 'up').toBe(true)
    expect(trustDue(shown, { ...o, numbers: [50, 40, 0] }), 'New gone').toBe(true)
    expect(trustDue({ ...shown, time: now - 21 * DAY }, o), 'old').toBe(true)
  })

  test('a new verification goes beside the others, before the one other proof, four at most: past four, the newest of each verifier key first, then the newest of the rest', () => {
    const v = (key: string, n: number) => ({ circuit: 'verification', verifier: key, n })
    const trusted = { circuit: 'trust' }
    expect(withVerifications({ proofs: [v('face', 1), trusted] }, [v('id', 2)])).toEqual([v('face', 1), v('id', 2), trusted])
    expect(withVerifications({}, [v('face', 1)])).toEqual([v('face', 1)])
    // Two ID stamps and a face one, and a third ID stamp: the face's only one stays, and the two newest IDs.
    expect(withVerifications({ proofs: [v('face', 1), v('id', 2), v('id', 3), trusted] }, [v('id', 4)])).toEqual([v('face', 1), v('id', 3), v('id', 4), trusted])
    // An older key's only one, a retired one, stays before a second under the same current key.
    expect(fitting([v('old', 1), v('face', 2), v('face', 3), v('id', 4)], 3)).toEqual([v('old', 1), v('face', 3), v('id', 4)])
    // More keys than room: the newest keys' newest ones.
    expect(fitting([v('a', 1), v('b', 2), v('c', 3), v('d', 4)], 3)).toEqual([v('b', 2), v('c', 3), v('d', 4)])
    expect(fitting([v('a', 1), v('a', 2)], 3), 'room for all: all, in their order').toEqual([v('a', 1), v('a', 2)])
  })

  test('every label the signing stands for, in slices of four, in its order; the markets\' every label but personal, in six', () => {
    expect(slicesOf(['a', 'b', 'c', 'd', 'e'])).toEqual([['a', 'b', 'c', 'd'], ['e']])
    const labels = markets.labels.filter((l) => l !== PERSONAL)
    expect(slicesOf(labels).flat()).toEqual(labels)
    expect(slicesOf(labels).length).toBe(Math.ceil(labels.length / 4))
  })
})

describe("against services' own index", () => {
  let w: World
  let ix: Index
  let dir: string
  let s: World & { index: string }

  beforeAll(async () => {
    w = await world()
    dir = mkdtempSync(join(tmpdir(), 'forest-app-index-'))
    // The index's own lists, beside index/config, as the browser test writes them (browser/services.ts).
    const lists = join(dir, 'lists-root')
    mkdirSync(join(lists, 'lists'), { recursive: true })
    cpSync(`${services}index/config`, join(lists, 'config'), { recursive: true })
    const list = (file: string, body: object) => writeFileSync(join(lists, 'lists', file), JSON.stringify({ about: 'This test.', ...body }))
    list('hosts.json', { hosts: [w.host] })
    list('verifiers.json', { keys: [{ key: w.keys.face, verifier: VERIFIER_NAME, label: 'face check', confidence: 0.75 }, { key: w.keys.id, verifier: VERIFIER_NAME, label: 'ID check', confidence: 0.95 }] })
    const port = await freePort()
    ix = await startIndex({ dataDir: join(dir, 'index'), publicUrl: `http://127.0.0.1:${port}`, readSeconds: 0, listsRoot: lists, port, hostname: '127.0.0.1', log: () => undefined })
    s = { ...w, index: ix.url! }
  }, 60_000)
  afterAll(async () => {
    await ix?.close()
    await w?.close()
    rmSync(dir, { recursive: true, force: true })
  })
  beforeEach(freshDevice)

  /** The personal profile's reports proof, made on the list as it is now. */
  const reportsOn = async (seed: Uint8Array, list: ReportsList) => {
    const slices = []
    for (const labels of slicesOf(list.labels)) slices.push(await sliceHere(seed, labels, list))
    return reportsItem(list, slices)
  }

  test("the index's settings, read from its two lists as it serves them: how old a signing each list's proofs may name, and the seconds between its passes", async () => {
    await verifiedWith(w, OFFERS)
    await ix.pass()
    const scoring = JSON.parse(readFileSync(`${services}index/config/scoring.json`, 'utf8')) as { reportsProofDays: number; trustProofDays: number }
    const [reports, trust] = [(await readReportsList(s.index))!, (await readTrustList(s.index))!]
    expect([reports.proofDays, reports.readSeconds]).toEqual([scoring.reportsProofDays, 0])
    expect([trust.proofDays, trust.readSeconds]).toEqual([scoring.trustProofDays, 0])
  })

  test(
    'a new person with a market profile: the personal profile made as the reference app makes it, funded once, with its reports proof, nothing in the Profiles folder; then the trust proof; the index counts both: trust 50 and New; then nothing is due',
    async () => {
      const p = await verifiedWith(w, OFFERS)
      const person = (await personOf(s, p.seed))!
      expect(person.markets).toEqual([OFFERS])
      await ix.pass()
      const reports = (await readReportsList(s.index))!
      expect(reports.labels, 'every label the markets have had, but personal').toEqual(markets.labels.filter((l) => l !== PERSONAL))
      expect(await totalOf(p.seed, reports)).toBe(0)

      const before = await w.balance(person.folder.key)
      const entries = async () => [...(await readFolder([s.host], person.folder.key.address, Date.now())).current.keys()].sort()
      const held = await entries()
      const item = await reportsOn(p.seed, reports)
      await makePersonal(s, p.seed, person, item, proveHere)
      const personal = await personalOf(s, p.seed)
      expect(personal.address).toBe((await mainKey(p.seed, PERSONAL)).address)
      const body = personal.body!
      expect(Object.keys(body).sort()).toEqual(['hosts', 'label', 'openKey', 'pay', 'proofs'])
      expect(body.label).toBe(PERSONAL)
      expect(proofsOf(body).map((x) => x.circuit)).toEqual(['verification', 'reports'])
      const r = reportsCheck(shownOf(body, 'reports'), personal.address)!
      expect(await checkReports({ ...r, labels: reports.labels }), 'it checks as any reader checks it').toBe(true)
      // Funded as any new profile: one credit from the wallet, and nothing else: no entry in the Profiles folder.
      const spent = before - (await w.balance(person.folder.key))
      expect(spent).toBeCloseTo(1, 6)
      expect(await entries(), 'the Profiles folder as it was: no label/ entry').toEqual(held)
      const main = await mainKey(p.seed, PERSONAL)
      expect(await w.balance(main)).toBeGreaterThan(0.97)
      // Made again, as a page closed halfway might: nothing more funded, nothing more written.
      const again = (await personOf(s, p.seed))!
      await makePersonal(s, p.seed, again, item, proveHere)
      expect(await w.balance(main)).toBeGreaterThan(0.97)
      expect(await w.balance(person.folder.key)).toBe(before - spent)
      expect(await entries()).toEqual(held)
      // The reference app, from the same seed, finds it as one of the person's profiles.
      expect((await App.find(p.seed, [s.host], markets.labels)).labels).toEqual([OFFERS, PERSONAL].sort())
      // Not a profile the device lists.
      expect(device.profiles().map((x) => x.label)).toEqual([OFFERS])
      // A new device finds it from the seed, the personal profile among them: listed nowhere, its address kept for Credits.
      freshDevice()
      keepFound([], await findProfiles(s, p.seed, await openProfiles(p.seed, s.host)))
      expect(device.profiles().map((x) => x.label)).toEqual([OFFERS])
      expect(device.personal()).toBe(personal.address)

      await ix.pass()
      const trust = (await readTrustList(s.index))!
      const leaf = leafOf(trust, personal.address)!
      expect(leaf, 'the trust list holds the personal profile').toBeDefined()
      expect([leaf.trust, leaf.new]).toEqual([50, 1])
      const copied = await trustHere(p.seed, trust, OFFERS)
      expect(copied.numbers).toEqual([leaf.trust, leaf.voice, leaf.new])
      expect(await showProof(s, p.seed, OFFERS, trustItem(trust, copied))).toBe(true)
      const market = p.profiles[0]!.address
      const shown = (await readFolder([s.host], market, Date.now())).current.get('profile')!.entry.body!
      expect(proofsOf(shown).map((x) => x.circuit), 'its verification, then the trust proof').toEqual(['verification', 'trust'])
      const t = trustCheck(shownOf(shown, 'trust'), market)!
      expect(await checkTrust({ ...t })).toBe(true)

      await ix.pass()
      const page = (await (await fetch(`${s.index}/profiles/${market}.json`)).json()) as { trust: number; new: boolean; voice: number }
      expect([page.trust, page.new]).toEqual([50, true])
      expect(page.voice).toBe(leaf.voice)
      expect(await trustCounts(s.index, market, trust.time)).toBe(true)

      // Nothing changed: nothing is due.
      const [reportsNow, trustNow] = [(await readReportsList(s.index))!, (await readTrustList(s.index))!]
      const now = await personalOf(s, p.seed)
      expect(reportsDue(shownOf(now.body, 'reports'), { list: reportsNow, total: await totalOf(p.seed, reportsNow), trust: trustNow, personal: now.address, written: now.written, passMs: 30_000, days: 30, now: Date.now() })).toBe(false)
      const l = leafOf(trustNow, now.address)!
      expect(trustDue(shownOf(shown, 'trust'), { list: trustNow, numbers: [l.trust, l.voice, l.new], counts: true, days: 30, now: Date.now() })).toBe(false)
    },
    180_000,
  )

  test('a test seed: none of it', async () => {
    const p = await verifiedWith(w, REQUESTS)
    const folder = (await mainKey(p.seed, '')).address
    expect(await personOf({ ...s, testSeeds: [folder] }, p.seed)).toBeNull()
  })

  test('a verified person with no market profile: none of it yet', async () => {
    const p = await verifiedWith(w)
    expect(await personOf(s, p.seed)).toBeNull()
  })
})
