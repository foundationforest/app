// The inside's pieces for proving on a device: a proof's setup files fetched from where the caller
// says, through the reach given, their bytes back; the rule for how many threads a run takes, and the
// mark, one bit, set while a run on several threads is under way; Worker taken away from the proving
// worker's global, so snarkjs proves on one thread and starts no blob: worker; and the cores snarkjs
// is told, so it starts at most so many threads. A profile's proofs are made in verified.test.ts; in
// a browser, in the browser test.

import assert from 'node:assert/strict'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'

import { SetupNotFetched, fetchSetup, provingThreads } from '../inside/index.ts'
import { type Mark, isWebKit, oneThread, thisDevice, threads, underWay } from '../inside/threads.ts'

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

/** User agents as each browser sends them. */
const AGENTS = {
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  safariIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  chromeIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  firefoxIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15',
  playwrightWebkit: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  chromeMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  headless: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
  firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
  node: 'Node.js/24',
}

test('WebKit proves on one thread: Safari, and every browser on an iPhone; Chromium\'s browsers and Firefox keep the rule', () => {
  const webkit = Object.entries(AGENTS)
    .filter(([, agent]) => isWebKit(agent))
    .map(([name]) => name)
  assert.deepEqual(webkit, ['safariMac', 'safariIphone', 'chromeIphone', 'firefoxIphone', 'playwrightWebkit'])
  assert.deepEqual(provingThreads(false, { cores: 6, webkit: true }), { threads: 1, why: 'webkit' })
  assert.deepEqual(provingThreads(true, { cores: 6, webkit: true }), { threads: 1, why: 'unfinished' }, 'a run that did not finish says so first')
  assert.deepEqual(provingThreads(false, { cores: 6, webkit: false }), { threads: 4, why: 'cores' })
  assert.equal(thisDevice().webkit, undefined, 'Node is not WebKit')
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
