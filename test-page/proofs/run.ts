// One run of the proofs page, in its worker: every proof Forest uses, made and checked on this
// device with throwaway keys made here, nothing from a host, a verifier or an index. A throwaway
// verifier key signs for a made-up person; from that signature, a verification proof for one
// profile, one made for one reader, and a facts proof. A throwaway index key writes a small reports
// list and a small trust list (listBytes), which the app takes in (readList); from them, a reports
// proof over 24 labels, six proofs in a row, and a trust proof. For each proof: its setup files
// fetched, the first time in this run, their size and whether the browser's cache served them; the
// time to make it; the time to check it; and whether it checked. Each step is said as it starts and
// said again, with its time, when it ends.

import { folderIdOf } from '@foundationforest/hosts'
import { checkReportsProof, checkTrustProof, indexKey, listBytes, readList, reportsProof, trustProof, type Line as ListLine } from '@foundationforest/indexes'
import { mainKey, newSeed, profileId, verifierNumber } from '@foundationforest/keys'
import { checkFactsProof, checkVerificationProof, checkVerificationProofFor, factsNumber, factsProof, newFact, signPerson, verificationProof, verificationProofFor, verifierKey } from '@foundationforest/verifiers'
import { base58 } from '@scure/base'

import { type FetchedFile, type Setup, fetchSetup } from '../../inside/setups.ts'
import { type Said, type Setups, time } from './said.ts'

/** How many labels the reports list names: six proofs of four. */
const LABELS = 24
/** Lines in each list beside the person's own: a small list, so taking it in is quick. */
const OTHERS = 100

const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`
const came = (f: FetchedFile) => (f.fromCache === undefined ? 'the browser does not say whether from its cache' : f.fromCache ? 'from the browser’s cache' : 'over the network')

/** Make every proof, check each, and say each step; true when every one checked. */
export async function run(urls: Setups, say: (said: Said) => void): Promise<{ ms: number; checked: boolean }> {
  const began = performance.now()
  let lines = 0
  /** A step: said as it starts, said again with its time when it ends. */
  async function step<T>(name: string, doing: () => Promise<T> | T, done: (value: T, ms: number) => string = (_, ms) => time(ms)): Promise<T> {
    const at = lines++
    say({ at, text: `${name}: …` })
    const start = performance.now()
    const value = await doing()
    say({ at, text: `${name}: ${done(value, performance.now() - start)}` })
    return value
  }
  const heading = (text: string) => say({ at: lines++, text })
  const fetched = (setup: Setup) => `${mb(setup.wasm.bytes + setup.zkey.bytes)} in ${time(setup.ms)}: wasm ${mb(setup.wasm.bytes)} ${came(setup.wasm)}, zkey ${mb(setup.zkey.bytes)} ${came(setup.zkey)}`
  const checks = (ok: boolean, ms: number) => `${time(ms)}, ${ok ? 'checked' : 'DID NOT CHECK'}`
  const results: boolean[] = []
  /** A proof: its setup files (fetched here, or fetched for an earlier proof), made, then checked. */
  async function proof<P>(name: string, setup: Setup | Promise<Setup>, make: (artifacts: Setup['artifacts']) => Promise<P>, check: (made: P) => Promise<boolean>) {
    heading(name)
    const files = setup instanceof Promise ? await step('  setup files', () => setup, fetched) : (heading('  setup files: fetched above'), setup)
    const made = await step('  made in', () => make(files.artifacts))
    results.push(await step('  checked in', () => check(made), checks))
    return files
  }

  // The person, and the profile every proof is shown on.
  const seed = newSeed()
  const label = 'test/1'
  const folder = folderIdOf((await mainKey(seed, label)).publicKey)
  const id = await profileId(seed, label)

  // A throwaway verifier signs for the person's number at it, with three facts.
  const verifier = verifierKey(crypto.getRandomValues(new Uint8Array(32)))
  const name = 'verifier.test'
  const factList = [newFact('member since', '2026'), newFact('city', 'Lima'), newFact('over 18', 'yes')]
  const signature = await step('a throwaway verifier signs for a made-up person', async () => signPerson(verifier, { name, number: await verifierNumber(seed, name), facts: factsNumber(factList), factList }))

  // A throwaway index: a reports list naming 24 labels, the person's reports on three of them, and a
  // trust list with the person's numbers on their People profile; each with a hundred other lines.
  const index = indexKey(crypto.getRandomValues(new Uint8Array(32)))
  const labels = Array.from({ length: LABELS }, (_, i) => `test/${i + 1}`)
  const mine = { 'test/1': 2, 'test/5': 1, [`test/${LABELS}`]: 3 }
  const total = Object.values(mine).reduce((a, b) => a + b, 0)
  const people = [80, 3, 12]
  const reportsLines: ListLine[] = [...(await Promise.all(Object.entries(mine).map(async ([l, n]) => ({ profileId: await profileId(seed, l), numbers: [n] })))), ...others(1)]
  const trustLines: ListLine[] = [{ profileId: await profileId(seed, 'people'), numbers: people }, ...others(3)]
  const listed = Date.now()
  const served = await step(`a throwaway index writes a reports list and a trust list, ${OTHERS + 3} and ${OTHERS + 1} lines (listBytes)`, () => ({
    reports: listBytes(index, { kind: 'reports', lines: reportsLines, time: listed, days: 30, labels }),
    trust: listBytes(index, { kind: 'trust', lines: trustLines, time: listed, days: 30 }),
  }))
  const lists = await step('the app takes both in (readList)', () => ({ reports: readList(served.reports, index.key), trust: readList(served.trust, index.key) }))

  // The proofs. The reader of the two made for one reader, and when.
  const to = 'the reader'
  const now = Date.now()
  const reader = { folder, label, to, oldest: now - 60_000 }
  const verification = await proof(
    'verification proof, kept in a folder',
    fetchSetup(urls.verification),
    (artifacts) => verificationProof({ seed, signature, label, artifacts }),
    async ({ path, body }) => keyOf(await checkVerificationProof({ path, body, folder, label })) === verifier.key,
  )
  await proof(
    'verification proof, made for one reader',
    verification,
    (artifacts) => verificationProofFor({ seed, signature, label, time: now, to, artifacts }),
    async (body) => keyOf(await checkVerificationProofFor({ body, ...reader })) === verifier.key,
  )
  await proof(
    'facts proof, one fact shown',
    fetchSetup(urls.facts),
    (artifacts) => factsProof({ seed, signature, label, show: [{ name: 'city', value: 'Lima' }], time: now, to, artifacts }),
    async (body) => {
      const got = await checkFactsProof({ body, ...reader })
      return keyOf(got) === verifier.key && got !== null && 'shown' in got && got.shown.length === 1 && got.shown[0]?.value === 'Lima'
    },
  )
  await proof(
    `reports proof, ${LABELS} labels in ${LABELS / 4} proofs`,
    fetchSetup(urls.reports),
    (artifacts) => reportsProof({ seed, list: lists.reports, label, artifacts }),
    async (made) => {
      const got = await checkReportsProof({ ...made, folder, label, profileId: id })
      return got !== null && 'total' in got && got.total === total
    },
  )
  await proof(
    'trust proof',
    fetchSetup(urls.trust),
    (artifacts) => trustProof({ seed, list: lists.trust, from: 'people', label, artifacts }),
    async (made) => {
      const got = await checkTrustProof({ ...made, folder, label, profileId: id })
      return got !== null && 'numbers' in got && got.numbers.join() === people.join()
    },
  )
  return { ms: performance.now() - began, checked: results.length === 5 && results.every(Boolean) }
}

/** The key a check gave back, when the proof held. */
const keyOf = (got: object | null) => (got !== null && 'key' in got ? got.key : undefined)

/**
 * Lines for other people: random profile ids, each 32 bytes in base58 with its first byte below
 * 0x20, so below BN254's order, as a profile id is; and small numbers.
 */
function others(width: number): ListLine[] {
  return Array.from({ length: OTHERS }, () => {
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    bytes[0] &= 0x1f
    return { profileId: base58.encode(bytes), numbers: Array.from({ length: width }, () => 1 + Math.floor(Math.random() * 9)) }
  })
}
