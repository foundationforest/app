// The notice the index sets (readNotice, inside/notice.ts): its words from `notice` at `GET /`, asked
// for as JSON; anything else is no notice, quietly. Against a stand-in on loopback for each answer an
// index could give, and against the index at the commit in SERVICES (test/index.ts), whose answer
// carries no `notice` yet.

import assert from 'node:assert/strict'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'

import { readNotice } from '../inside/index.ts'
import { startIndex } from './index.ts'

/** What the stand-in answers next: a status, a body and its type; or no answer at all. */
let next: { status: number; body: string; type?: string } | 'hang' = { status: 200, body: '{}' }
const asked: Array<string | undefined> = []
let server: Server
let url: string

before(async () => {
  server = createServer((req, res) => {
    asked.push(req.headers.accept)
    if (next === 'hang') return req.socket.destroy()
    res.writeHead(next.status, { 'content-type': next.type ?? 'application/json' })
    res.end(next.body)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
after(() => new Promise<void>((resolve) => server.close(() => resolve())))

test('the notice set: its words, asked for as JSON at GET /', async () => {
  next = { status: 200, body: JSON.stringify({ name: 'index', notice: '  Test network: everything here is deleted before launch.  ' }) }
  assert.equal(await readNotice(url), 'Test network: everything here is deleted before launch.')
  assert.equal(asked.at(-1), 'application/json')
})

test('the words are text as the index gave them, markup and all: the screens show them as text', async () => {
  next = { status: 200, body: JSON.stringify({ notice: '<b>Test</b> & more' }) }
  assert.equal(await readNotice(url), '<b>Test</b> & more')
})

test('no notice, quietly: null, a missing field, an empty string, spaces, a number, not JSON, JSON not an object, a status not 200, no answer, nothing listening', async () => {
  const answers: Array<typeof next> = [
    { status: 200, body: JSON.stringify({ notice: null }) },
    { status: 200, body: JSON.stringify({ name: 'index' }) },
    { status: 200, body: JSON.stringify({ notice: '' }) },
    { status: 200, body: JSON.stringify({ notice: '   ' }) },
    { status: 200, body: JSON.stringify({ notice: 7 }) },
    { status: 200, body: '<!doctype html><p>Search</p>', type: 'text/html' },
    { status: 200, body: '"Test network"' },
    { status: 200, body: 'null' },
    { status: 500, body: JSON.stringify({ notice: 'Test network' }) },
    'hang',
  ]
  for (const answer of answers) {
    next = answer
    assert.equal(await readNotice(url), null, JSON.stringify(answer))
  }
  assert.equal(await readNotice('http://127.0.0.1:1'), null)
})

test('the index at the commit in SERVICES, which sets none: no notice', async () => {
  const index = await startIndex([], [])
  try {
    assert.equal(await readNotice(index.url), null)
  } finally {
    await index.stop()
  }
})
