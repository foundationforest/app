// The inside's pieces for proving on a device: a proof's setup files fetched from where the caller
// says, through the reach given, their bytes back; the rule for how many threads a run takes, and the
// mark, one bit, set while a run on several threads is under way; a run on several threads whose
// first proof does not come in its time, ended and made again on one, with stand-in provers; Worker
// taken away from the proving worker's global, so snarkjs proves on one thread and starts no blob:
// worker; and the cores snarkjs is told, so it starts at most so many threads. A profile's proofs
// are made in verified.test.ts; in a browser, in the browser test.

import assert from 'node:assert/strict'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'

import { proveOn } from '../inside/fallback.ts'
import { FIRST_PROOF, NoProofInTime, SetupNotFetched, fetchSetup, provingThreads } from '../inside/index.ts'
import type { Prover } from '../inside/prover.ts'
import type { SetupBytes } from '../inside/setups.ts'
import { type Mark, oneThread, threads, underWay } from '../inside/threads.ts'

const FILES: Record<string, Uint8Array> = { '/a.wasm': crypto.getRandomValues(new Uint8Array(3000)), '/a.zkey': crypto.getRandomValues(new Uint8Array(50_000)) }
let server: Server
let origin: string

before(async () => {
  server = createServer((req, res) => {
    const body = FILES[req.url ?? '']
    if (body) res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
    else res.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
after(() => new Promise<void>((resolve) => server.close(() => resolve())))

test('a setup is both its files, fetched at once through the reach given: their bytes, as the proofs take them', async () => {
  const asked: string[] = []
  const reach = { fetch: (url: string | URL | Request, init?: RequestInit) => (asked.push(String(url)), fetch(url, init)) }
  const setup = await fetchSetup({ wasm: `${origin}/a.wasm`, zkey: `${origin}/a.zkey` }, reach)
  assert.deepEqual(setup.wasm, FILES['/a.wasm'])
  assert.deepEqual(setup.zkey, FILES['/a.zkey'])
  assert.deepEqual(asked.sort(), [`${origin}/a.wasm`, `${origin}/a.zkey`])
})

test('a setup file the server does not give is refused with its address and status, never handed to a proof', async () => {
  await assert.rejects(fetchSetup({ wasm: `${origin}/a.wasm`, zkey: `${origin}/gone.zkey` }), (err: unknown) => err instanceof SetupNotFetched && err.status === 404 && err.url === `${origin}/gone.zkey`)
})

test('the proving worker has no Worker once oneThread runs, so snarkjs proves on its own thread', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'Worker')
  try {
    Object.defineProperty(globalThis, 'Worker', { value: class {}, configurable: true, writable: true })
    oneThread()
    assert.equal((globalThis as { Worker?: unknown }).Worker, undefined)
  } finally {
    if (had) Object.defineProperty(globalThis, 'Worker', had)
    else delete (globalThis as { Worker?: unknown }).Worker
  }
})

test('threads tells snarkjs at most the count it is given, and never more cores than the device has', () => {
  const had = Object.getOwnPropertyDescriptor(navigator, 'hardwareConcurrency')
  const cores = navigator.hardwareConcurrency
  try {
    assert.equal(threads(2), Math.min(2, cores))
    assert.equal(navigator.hardwareConcurrency, Math.min(2, cores), 'what snarkjs reads')
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 3, configurable: true })
    assert.equal(threads(4), 3, 'the device’s cores, when fewer')
    assert.equal(threads(0), 1, 'at least one')
  } finally {
    if (had) Object.defineProperty(navigator, 'hardwareConcurrency', had)
    else delete (navigator as { hardwareConcurrency?: number }).hardwareConcurrency
  }
  assert.equal(navigator.hardwareConcurrency, cores)
})

/** A mark kept in memory, as a caller keeps it in local storage, and each time it was set or cleared. */
const markOf = (on = false) => {
  const mark = { on, sets: [] as boolean[], isSet: () => mark.on, set: (v: boolean) => void ((mark.on = v), mark.sets.push(v)) }
  return mark satisfies Mark
}

test('a run proves on up to four threads, never more than the device’s cores', () => {
  assert.deepEqual(provingThreads(false, { cores: 8, memory: 8 }), { threads: 4, why: 'cores' })
  assert.deepEqual(provingThreads(false, { cores: 16 }), { threads: 4, why: 'cores' }, 'a browser that tells no memory')
  assert.equal(provingThreads(false, { cores: 2, memory: 8 }).threads, 2)
  assert.equal(provingThreads(false, { cores: 1 }).threads, 1)
  assert.equal(provingThreads(false, { cores: 0 }).threads, 1, 'at least one')
})

test('a run proves on one thread where the browser says the device has less than 4 GB of memory; one that says 4 keeps up to four', () => {
  for (const memory of [0.25, 0.5, 1, 2]) assert.deepEqual(provingThreads(false, { cores: 8, memory }), { threads: 1, why: 'memory' }, `${memory} GB`)
  assert.deepEqual(provingThreads(false, { cores: 8, memory: 4 }), { threads: 4, why: 'cores' })
})

test('the mark is set while a run on several threads is under way and cleared when it ends; found set, every run after proves on one thread, and a run on one thread never touches it', async () => {
  const mark = markOf()
  assert.equal(await underWay(mark, 4, async () => (assert.equal(mark.on, true, 'set while it runs'), 'done')), 'done')
  assert.deepEqual(mark.sets, [true, false], 'cleared when it ended')
  await assert.rejects(underWay(mark, 4, () => Promise.reject(new Error('a signature for another proof secret'))))
  assert.equal(mark.on, false, 'cleared by a run that failed')

  // The browser ended the run and the page with it: nothing cleared the mark.
  mark.set(true)
  assert.deepEqual(provingThreads(mark.isSet(), { cores: 8, memory: 8 }), { threads: 1, why: 'unfinished' })
  mark.sets.length = 0
  await underWay(mark, 1, async () => 'done')
  assert.deepEqual(mark.sets, [], 'a run on one thread never touches it: one thread for good')
})

test('a run that stopped because WebAssembly could not get its memory leaves the mark set', async () => {
  const mark = markOf()
  await assert.rejects(underWay(mark, 4, () => Promise.reject(new RangeError('WebAssembly.Memory(): could not allocate memory'))), RangeError)
  assert.equal(mark.on, true)
})

test('the mark is cleared when the page is hidden: a closed tab does not slow a device for good', async () => {
  const page = new EventTarget()
  const g = globalThis as { addEventListener?: unknown; removeEventListener?: unknown }
  g.addEventListener = page.addEventListener.bind(page)
  g.removeEventListener = page.removeEventListener.bind(page)
  try {
    const mark = markOf()
    await underWay(mark, 4, async () => {
      page.dispatchEvent(new Event('pagehide'))
      assert.equal(mark.on, false)
    })
    mark.sets.length = 0
    page.dispatchEvent(new Event('pagehide'))
    assert.deepEqual(mark.sets, [], 'not listened for once the run ended')
  } finally {
    delete g.addEventListener
    delete g.removeEventListener
  }
})

test('a run that made no proof in its time leaves the mark set, even where the page was hidden and cleared it', async () => {
  const page = new EventTarget()
  const g = globalThis as { addEventListener?: unknown; removeEventListener?: unknown }
  g.addEventListener = page.addEventListener.bind(page)
  g.removeEventListener = page.removeEventListener.bind(page)
  try {
    const mark = markOf()
    await assert.rejects(
      underWay(mark, 4, async () => {
        page.dispatchEvent(new Event('pagehide'))
        throw new NoProofInTime(60_000)
      }),
      NoProofInTime,
    )
    assert.deepEqual(mark.sets, [true, false, true])
  } finally {
    delete g.addEventListener
    delete g.removeEventListener
  }
})

/** A setup's bytes, as fetched. */
const SETUP: SetupBytes = { wasm: new Uint8Array([1, 2, 3]), zkey: new Uint8Array([4, 5, 6, 7]) }

/** A wait of `ms`. */
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Stand-in provers, each started with the threads it is told and the setup it is handed, which it
 * takes as the worker does (its buffers moved away, so the giver's copy is empty), and ended. `prove`
 * stands in for each proof, by the threads its prover was started on: a proof a run never makes is
 * a promise that never settles. `takeIn` stands in for taking a list in.
 */
function provers(prove: (threads: number, call: number) => Promise<unknown>, takeIn: () => Promise<unknown> = async () => undefined) {
  const started: number[] = []
  const ended: number[] = []
  const held: SetupBytes[] = []
  const start = (setup: SetupBytes | null, threads: number): Prover => {
    started.push(threads)
    held.push(structuredClone(setup!, { transfer: [setup!.wasm.buffer, setup!.zkey.buffer] }))
    let calls = 0
    const proof = () => prove(threads, calls++) as Promise<never>
    return { check: proof, prove: proof, proveFor: proof, factsFor: proof, checkFor: proof, reports: proof, trust: proof, takeIn: () => takeIn() as Promise<never>, end: async () => void ended.push(threads) }
  }
  return { start, started, ended, held }
}

/** A fresh copy of SETUP, as each call fetches its own. */
const fetched = (): SetupBytes => ({ wasm: SETUP.wasm.slice(), zkey: SETUP.zkey.slice() })

test(`a run on several threads has ${FIRST_PROOF / 1000} s for its first proof; when they pass, its worker is ended, the mark set, and the proofs made again on one thread inside the same call; the next run starts on one`, async () => {
  const mark = markOf()
  const p = provers((threads) => (threads > 1 ? new Promise(() => {}) : Promise.resolve('made')))
  const step = async (prover: Prover) => [await prover.prove(new Uint8Array(32), {} as never, 'a/b'), await prover.prove(new Uint8Array(32), {} as never, 'a/b')]
  const began = performance.now()
  assert.deepEqual(await proveOn(fetched(), 4, mark, step, p.start, 100), { value: ['made', 'made'], threads: 1 })
  assert.ok(performance.now() - began >= 95, 'the caller waited the limit, then one thread')
  assert.deepEqual(p.started, [4, 1], 'on four, then on one')
  assert.deepEqual(p.ended, [4, 1], 'the run on four was ended')
  assert.deepEqual(p.held, [SETUP, SETUP], 'the setup, whole, for each: the worker on four took a copy')
  assert.deepEqual(mark.sets, [true, true], 'set, and set again when cut: never cleared')
  assert.deepEqual(provingThreads(mark.isSet(), { cores: 8, memory: 8 }), { threads: 1, why: 'unfinished' })

  // The next run starts on one thread, and never touches the mark.
  const next = provers(() => Promise.resolve('made'))
  assert.deepEqual(await proveOn(fetched(), provingThreads(mark.isSet(), { cores: 8 }).threads, mark, step, next.start, 100), { value: ['made', 'made'], threads: 1 })
  assert.deepEqual(next.started, [1])
  assert.deepEqual(mark.sets, [true, true])
})

test('a slow run on several threads whose first proof comes inside its time is not cut, however long the proofs after it take; one on one thread has no limit', async () => {
  const mark = markOf()
  const p = provers(async (_, call) => (await wait(call === 0 ? 150 : 200), `proof ${call}`))
  const step = async (prover: Prover) => {
    const made = []
    for (let i = 0; i < 3; i++) made.push(await prover.prove(new Uint8Array(32), {} as never, 'a/b'))
    return made
  }
  assert.deepEqual(await proveOn(fetched(), 4, mark, step, p.start, 300), { value: ['proof 0', 'proof 1', 'proof 2'], threads: 4 })
  assert.deepEqual(p.started, [4])
  assert.deepEqual(mark.sets, [true, false], 'cleared when it ended')

  const one = provers(async () => (await wait(150), 'made'))
  assert.deepEqual(await proveOn(fetched(), 1, mark, async (prover) => prover.prove(new Uint8Array(32), {} as never, 'a/b'), one.start, 50), { value: 'made', threads: 1 })
  assert.deepEqual(mark.sets, [true, false], 'a run on one thread never touches the mark')
})

test('a run whose first proof fails is not made again: the call fails, and the mark is cleared', async () => {
  const mark = markOf()
  const p = provers(() => Promise.reject(new Error('a signature for another proof secret')))
  await assert.rejects(proveOn(fetched(), 4, mark, async (prover) => prover.prove(new Uint8Array(32), {} as never, 'a/b'), p.start, 1000), /another proof secret/)
  assert.deepEqual(p.started, [4])
  assert.deepEqual(mark.sets, [true, false])
})

test('the time a page is hidden is not counted: a phone that suspends a page in the background suspends its run with it', async () => {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState })
  const g = globalThis as { document?: unknown }
  g.document = page
  try {
    const mark = markOf()
    const p = provers(async () => (await wait(250), 'made'))
    const hide = (state: DocumentVisibilityState) => ((page.visibilityState = state), page.dispatchEvent(new Event('visibilitychange')))
    setTimeout(() => hide('hidden'), 30)
    setTimeout(() => hide('visible'), 200)
    assert.deepEqual(await proveOn(fetched(), 4, mark, async (prover) => prover.prove(new Uint8Array(32), {} as never, 'a/b'), p.start, 150), { value: 'made', threads: 4 }, 'about 80 ms seen of 250')
    assert.deepEqual(mark.sets, [true, false])

    // Seen the whole time, the same run is cut.
    const cut = provers(async (threads) => (await wait(threads > 1 ? 250 : 0), 'made'))
    assert.deepEqual(await proveOn(fetched(), 4, mark, async (prover) => prover.prove(new Uint8Array(32), {} as never, 'a/b'), cut.start, 150), { value: 'made', threads: 1 })
    assert.equal(mark.on, true)
  } finally {
    delete g.document
  }
})

test('the time a list is taken in is not counted: hashing it starts no thread, and the proofs on it, reports or trust, are timed as any', async () => {
  const mark = markOf()
  const p = provers(async () => (await wait(100), 'made'), async () => wait(250))
  const step = async (prover: Prover) => {
    await prover.takeIn(new Uint8Array(0), 'a key', new Uint8Array(32))
    return prover.reports(new Uint8Array(32), 'people')
  }
  assert.deepEqual(await proveOn(fetched(), 4, mark, step, p.start, 150), { value: 'made', threads: 4 }, '100 ms counted of 350')
  assert.deepEqual(mark.sets, [true, false])

  // A trust proof that does not come in its time is cut, and made again on one thread, its list taken in again.
  const cut = provers(async (threads) => (await wait(threads > 1 ? 250 : 0), 'made'))
  let taken = 0
  const trust = async (prover: Prover) => (await prover.takeIn(new Uint8Array(0), 'a key', new Uint8Array(32)), taken++, prover.trust(new Uint8Array(32), 'a/b'))
  assert.deepEqual(await proveOn(fetched(), 4, mark, trust, cut.start, 150), { value: 'made', threads: 1 })
  assert.equal(taken, 2)
})
