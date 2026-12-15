// The waitlist for free face checks (joinWaitlist, inside/notify.ts) against the notify service on
// loopback, with its own stand-in for Resend (test/notify.ts), and the one fact a device keeps of it
// (inside/waitlist.ts).

import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { NotAnswered, NotifySaid, joinWaitlist } from '../inside/index.ts'
import type { Shelf } from '../inside/appearance.ts'
import { WAITLIST_AT, askedToJoin, keepAskedToJoin } from '../inside/waitlist.ts'
import { type NotifyRun, startNotify } from './notify.ts'

let open: NotifyRun
let closed: NotifyRun

before(async () => {
  open = await startNotify({ waitlist: true })
  closed = await startNotify()
})
after(async () => {
  await open.stop()
  await closed.stop()
})

test('an email asked onto the waitlist: asked, and it reaches the waitlist at Resend, the address alone', async () => {
  assert.equal(await joinWaitlist(open.url, 'Ana@Example.com'), true)
  await open.idle()
  assert.deepEqual(open.resend.contacts.get('ana@example.com'), { email: 'ana@example.com', segments: [{ id: 'seg_waitlist' }] })
})

test('asked twice, the same answer: the service says nothing of what it holds', async () => {
  assert.equal(await joinWaitlist(open.url, 'bo@example.com'), true)
  assert.equal(await joinWaitlist(open.url, 'bo@example.com'), true)
})

test('a service with no waitlist answers false, and nothing goes to Resend', async () => {
  assert.equal(await joinWaitlist(closed.url, 'cy@example.com'), false)
  await closed.idle()
  assert.equal(closed.resend.contacts.size, 0)
})

test('what is no email is refused with the service’s own code', async () => {
  await assert.rejects(joinWaitlist(open.url, 'not an email'), (err: unknown) => err instanceof NotifySaid && err.status === 400 && err.code === 'bad_request')
})

test('a service that does not answer is NotAnswered', async () => {
  const reach = { fetch: (async () => Promise.reject(new TypeError('fetch failed'))) as typeof fetch }
  await assert.rejects(joinWaitlist(open.url, 'dee@example.com', reach), NotAnswered)
})

test('the device keeps that it asked, never the email', () => {
  const kept = new Map<string, string>()
  const shelf: Shelf = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) }
  assert.equal(askedToJoin(shelf), false)
  keepAskedToJoin(shelf)
  assert.equal(askedToJoin(shelf), true)
  assert.deepEqual([...kept], [[WAITLIST_AT, 'asked']])
  const throwing: Shelf = { getItem: () => { throw new Error('blocked') }, setItem: () => {}, removeItem: () => {} }
  assert.equal(askedToJoin(throwing), false)
  assert.equal(askedToJoin(undefined), false)
  assert.throws(() => keepAskedToJoin(undefined))
})
