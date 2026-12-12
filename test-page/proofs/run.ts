// One run of the proofs page, in its worker: every proof Forest uses, made and checked on this
// device with throwaway keys made here, nothing from a host, a verifier or an index. A throwaway
// verifier key signs for a made-up person; from that signature, a verification proof for one
// profile, one made for one reader, and a facts proof. A throwaway index key writes a small reports
// list and a small trust list (listBytes), which the app takes in (readList); from them, a reports
// proof over 24 labels, six proofs in a row, and a trust proof. For each proof: its setup files
// fetched, the first time in this run, their size and whether the browser's cache served them; the
// time to make it; the time to check it, and whether it checked; then the JS memory, which the
// page reads while the run waits. Each step is said as it starts and said again, with its time,
// when it ends: one row of the page's table each.

import { folderIdOf } from '@foundationforest/hosts'
import { checkReportsProof, checkTrustProof, indexKey, listBytes, readList, reportsProof, trustProof, type Line as ListLine } from '@foundationforest/indexes'
import { mainKey, newSeed, profileId, verifierNumber } from '@foundationforest/keys'
import { checkFactsProof, checkVerificationProof, checkVerificationProofFor, factsNumber, factsProof, newFact, signPerson, verificationProof, verificationProofFor, verifierKey } from '@foundationforest/verifiers'
import { base58 } from '@scure/base'

import { type Setup, fetchSetup } from '../../inside/setups.ts'
import { type Said, type Setups, time } from './said.ts'

/** How many labels the reports list names: six proofs of four. */
const LABELS = 24
/** Lines in each list beside the person's own: a small list, so taking it in is quick. */
const OTHERS = 100

/** Where a proof's setup files came from: the network, the browser's cache, part of each, or not told. */
const came = ({ wasm, zkey }: Setup) => {
  const from = [wasm.fromCache, zkey.fromCache]
  return from.includes(undefined) ? 'not told' : from.every(Boolean) ? 'cache' : from.some(Boolean) ? 'part cache' : 'network'
}

/**
 * Make every proof, check each, say each step, and wait after each proof while the page reads the
 * memory (`measured`); true when every one checked.
 */
export async function run(urls: Setups, say: (said: Said) => void, measured: (at: number) => Promise<void>): Promise<boolean> {
  let rows = 0
  /** A step: said as it starts, said again with its time when it ends. */
  async function step<T>(name: string, doing: () => Promise<T> | T, done: (value: T, ms: number) => string = (_, ms) => time(ms)): Promise<T> {
    const at = rows++
    say({ at, name, shows: '…' })
    const start = performance.now()
    const value = await doing()
    say({ at, name, shows: done(value, performance.now() - start) })
    return value
  }
  const row = (name: string, shows = '') => say({ at: rows++, name, shows })
  /** A proof's setup files: the row named with their size once they come, and shows the time they took and where from. */
  async function fetched(setup: Promise<Setup>): Promise<Setup> {
    const at = rows++
    say({ at, name: '  setup files', shows: '…' })
    const files = await setup
    say({ at, name: `  setup files, ${((files.wasm.bytes + files.zkey.bytes) / 1e6).toFixed(1)} MB`, shows: `${time(files.ms)}, ${came(files)}` })
    return files
  }
  const results: boolean[] = []
  /** A proof: its setup files (fetched here, or fetched for an earlier proof), made, checked, then the memory read. */
  async function proof<P>(name: string, setup: Setup | Promise<Setup>, make: (artifacts: Setup['artifacts']) => Promise<P>, check: (made: P) => Promise<boolean>) {
    row(name)
    const files = setup instanceof Promise ? await fetched(setup) : (row('  setup files', 'above'), setup)
    const made = await step('  made in', () => make(files.artifacts))
    results.push(await step('  checked in', () => check(made), (ok, ms) => `${time(ms)}, ${ok ? 'checked' : 'NOT CHECKED'}`))
    const at = rows++
    say({ at, name: '  JS memory after it', shows: '…' })
    await measured(at)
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
  const signature = await step('a throwaway verifier signs', async () => signPerson(verifier, { name, number: await verifierNumber(seed, name), facts: factsNumber(factList), factList }))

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
  const served = await step('a throwaway index writes two lists', () => ({
    reports: listBytes(index, { kind: 'reports', lines: reportsLines, time: listed, days: 30, labels }),
    trust: listBytes(index, { kind: 'trust', lines: trustLines, time: listed, days: 30 }),
  }))
  const lists = await step('the app takes them in', () => ({ reports: readList(served.reports, index.key), trust: readList(served.trust, index.key) }))

  // The proofs. The reader of the two made for one reader, and when.
  const to = 'the reader'
  const now = Date.now()
  const reader = { folder, label, to, oldest: now - 60_000 }
  const verification = await proof(
    'verification proof, in a folder',
    fetchSetup(urls.verification),
    (artifacts) => verificationProof({ seed, signature, label, artifacts }),
    async ({ path, body }) => keyOf(await checkVerificationProof({ path, body, folder, label })) === verifier.key,
  )
  await proof(
    'verification proof, for one reader',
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
    `reports proof, ${LABELS} labels, ${LABELS / 4} proofs`,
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
  return results.length === 5 && results.every(Boolean)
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
