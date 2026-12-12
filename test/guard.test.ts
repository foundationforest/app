// The guard (connector/guard.ts), the one way the connector reaches an address someone else names:
// it refuses what is not https, a private address written as numbers or looked up, a redirect, an
// upgrade, an answer in a content coding, an answer over its size and an exchange past its time or
// past its caller's. Its servers run on loopback, which only the tests' `loopback` lets through.

import assert from 'node:assert/strict'
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, test } from 'node:test'

import { Refused, allowedAddress, guarded } from '../connector/guard.ts'

const stops: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const stop of stops.splice(0)) await stop()
})

/** A server on loopback, answering each request with `answer`; its address. */
async function loopbackServer(answer: (req: IncomingMessage, res: ServerResponse) => void): Promise<string> {
  const server = createServer(answer)
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  stops.push(async () => {
    server.closeAllConnections()
    await new Promise((done) => server.close(done))
  })
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

const refused = (why: RegExp) => (err: unknown) => err instanceof Refused && why.test(err.message)

test('the guard refuses a private address, written as numbers or looked up, anything but https, and a user in the address', async () => {
  const get = guarded({ maxBytes: 1_024, timeoutMs: 2_000 })
  for (const address of [
    'https://10.0.0.1/',
    'https://127.0.0.1/',
    'https://169.254.169.254/latest/meta-data/',
    'https://192.168.1.1/',
    'https://100.64.0.1/',
    'https://[::1]/',
    'https://[fd00::1]/',
    'https://[fe80::1]/',
    'https://[::ffff:127.0.0.1]/',
    'https://[2002:7f00:1::1]/',
    'https://localhost/',
  ]) await assert.rejects(get(address), refused(/not a public address/), address)
  await assert.rejects(get('http://example.com/'), refused(/only https/))
  await assert.rejects(get('https://someone:secret@example.com/'), /credentials/)

  for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) assert.ok(allowedAddress(address), address)
  for (const address of ['0.0.0.0', '172.16.0.1', '198.18.0.1', '224.0.0.1', '255.255.255.255', '::', '2001:db8::1', '2001::1', 'fc00::1', 'ff02::1']) assert.ok(!allowedAddress(address), address)
  assert.ok(!allowedAddress('127.0.0.1'))
  assert.ok(allowedAddress('127.0.0.1', true), 'loopback, for the tests alone')
})

test('the guard refuses a redirect, never following it', async () => {
  let followed = false
  const target = await loopbackServer((_, res) => {
    followed = true
    res.end('here')
  })
  const redirects = await loopbackServer((_, res) => void res.writeHead(302, { location: `${target}/` }).end())
  await assert.rejects(guarded({ maxBytes: 1_024, timeoutMs: 2_000, loopback: true })(`${redirects}/`), refused(/it redirects/))
  assert.equal(followed, false)
})

test('the guard refuses an answer over its size, whether it says its size or not', async () => {
  const says = await loopbackServer((_, res) => void res.writeHead(200, { 'content-length': '2048' }).end(Buffer.alloc(2_048)))
  const streams = await loopbackServer((_, res) => {
    res.writeHead(200)
    for (let i = 0; i < 4; i++) res.write(Buffer.alloc(512))
    res.end()
  })
  const fits = await loopbackServer((_, res) => void res.end(Buffer.alloc(1_024)))
  const get = guarded({ maxBytes: 1_024, timeoutMs: 2_000, loopback: true })
  await assert.rejects(get(`${says}/`), refused(/too large/))
  await assert.rejects(get(`${streams}/`), refused(/too large/))
  assert.equal((await (await get(`${fits}/`)).arrayBuffer()).byteLength, 1_024)
})

test('the guard ends an exchange past its time', async () => {
  const silent = await loopbackServer(() => {})
  await assert.rejects(guarded({ maxBytes: 1_024, timeoutMs: 200, loopback: true })(`${silent}/`), refused(/too slow/))
})

test('the guard refuses an answer in any content coding, and an upgrade', async () => {
  let asked = ''
  const zipped = await loopbackServer((req, res) => {
    asked = req.headers['accept-encoding'] ?? ''
    res.writeHead(200, { 'content-encoding': 'gzip' }).end(Buffer.alloc(16))
  })
  const upgrades = await loopbackServer((_, res) => void res.writeHead(101, { connection: 'upgrade', upgrade: 'websocket' }).end())
  const get = guarded({ maxBytes: 1_024, timeoutMs: 2_000, loopback: true })
  await assert.rejects(get(`${zipped}/`), refused(/content coding/))
  assert.equal(asked, 'identity', 'it asks for none')
  await assert.rejects(get(`${upgrades}/`, { headers: { connection: 'upgrade', upgrade: 'websocket' } }), refused(/upgrades/))
})

test('the guard ends an exchange when its caller’s signal does, so one limit covers a whole tool call', async () => {
  const silent = await loopbackServer(() => {})
  const began = Date.now()
  await assert.rejects(guarded({ maxBytes: 1_024, timeoutMs: 5_000, loopback: true })(`${silent}/`, { signal: AbortSignal.timeout(200) }))
  assert.ok(Date.now() - began < 2_000)
})
