// The inside's pieces for proving on a device: a proof's setup files fetched from where the caller
// says, through the reach given, their bytes back; the rule for how many threads a run takes, and the
// mark it keeps while one runs; Worker taken away from the proving worker's global, so snarkjs proves
// on one thread and starts no blob: worker; and the cores snarkjs is told, so it starts at most so
// many threads. A profile's proofs are made in verified.test.ts; in a browser, in the browser test.

import assert from 'node:assert/strict'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'

import { type Mark, ONE_THREAD, ProverStopped, SetupNotFetched, UNDER_WAY, fetchSetup, oneThread, provingThreads, runEnds, runStarts, threads } from '../inside/index.ts'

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

/** A mark kept in memory, as a caller keeps it in local storage. */
const markOf = (text: string | null = null): Mark & { text: string | null } => ({
  text,
  kept() {
    return this.text
  },
  keep(text) {
    this.text = text
  },
})

test('a run proves on up to four threads, never more than the device’s cores', () => {
  assert.equal(provingThreads(null, { cores: 8, memory: 8 }), 4)
  assert.equal(provingThreads(null, { cores: 16 }), 4, 'a browser that tells no memory')
  assert.equal(provingThreads(null, { cores: 2, memory: 8 }), 2)
  assert.equal(provingThreads(null, { cores: 1 }), 1)
  assert.equal(provingThreads(null, { cores: 0 }), 1, 'at least one')
})

test('a run proves on one thread where the browser says the device has 4 GB of memory or less', () => {
  for (const memory of [0.25, 0.5, 1, 2, 4]) assert.equal(provingThreads(null, { cores: 8, memory }), 1, `${memory} GB`)
  assert.equal(provingThreads(null, { cores: 8, memory: 8 }), 4)
})

test('a run that did not finish leaves its mark, and every run after it proves on one thread, for good', () => {
  const mark = markOf()
  runStarts(mark)
  assert.equal(mark.text, UNDER_WAY, 'kept while the run runs')
  runEnds(mark)
  assert.equal(mark.text, null, 'a run that finished leaves none')

  runStarts(mark)
  // The page is gone: runEnds never comes. The next run reads the mark.
  assert.equal(provingThreads(mark.kept(), { cores: 8, memory: 8 }), 1)
  runStarts(mark)
  assert.equal(mark.text, ONE_THREAD)
  runEnds(mark)
  assert.equal(mark.text, ONE_THREAD, 'one thread from then on, even after a run that finished')
  assert.equal(provingThreads(mark.kept(), { cores: 8, memory: 8 }), 1)
})

test('a run that failed for want of memory leaves one thread; one that failed for anything else leaves none', () => {
  for (const err of [new RangeError('WebAssembly.Memory(): could not allocate memory'), new ProverStopped('it gave no reason')]) {
    const mark = markOf()
    runStarts(mark)
    runEnds(mark, err)
    assert.equal(mark.text, ONE_THREAD, err.name)
  }
  const mark = markOf()
  runStarts(mark)
  runEnds(mark, new Error('a signature for another proof secret'))
  assert.equal(mark.text, null)
})
