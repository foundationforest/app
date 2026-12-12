// The inside's pieces for proving on a device: a proof's setup files fetched from where the caller
// says, timed, each file's size and whether a cache served it; Worker taken away from the proving
// worker's global, so snarkjs proves on one thread and starts no blob: worker; and the cores snarkjs
// is told, so it starts at most so many threads. The proofs themselves run in Chromium, in the
// browser test.

import assert from 'node:assert/strict'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'

import { SetupNotFetched, fetchSetup, oneThread, threads } from '../inside/index.ts'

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

test('a setup is both its files, fetched: their bytes as the proofs take them, each one’s size, and the time both took', async () => {
  const setup = await fetchSetup({ wasm: `${origin}/a.wasm`, zkey: `${origin}/a.zkey` })
  assert.deepEqual(setup.artifacts.wasm, FILES['/a.wasm'])
  assert.deepEqual(setup.artifacts.zkey, FILES['/a.zkey'])
  assert.equal(setup.wasm.bytes, 3000)
  assert.equal(setup.zkey.bytes, 50_000)
  assert.ok(setup.ms >= 0)
  for (const file of [setup.wasm, setup.zkey]) assert.notEqual(file.fromCache, true, 'Node keeps no cache: never said to come from one')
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
