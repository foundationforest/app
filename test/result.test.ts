// A check's result waited for once the person is back from its page (screens/flows/result.ts): the
// verifier asked every 2 seconds for up to 60, stopping at its answer; still under way after that,
// the state as it is, so Continue your check shows. And which check a page load back from its page
// waits for.

import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { ChecksState } from '../inside/index.ts'
import { ASK_EVERY_MS, SETTLE_FOR_MS, awaitedOnReturn, settleWith } from '../screens/flows/result.ts'

const underWay: ChecksState = { face: { at: 'under_way', triesLeft: 0 }, id: { at: 'none' } }
const kept: ChecksState = { face: { at: 'kept', triesLeft: 0 }, id: { at: 'none' } }

/** A clock that moves only when waited on, and the waits it saw. */
function clock() {
  let t = 0
  const waits: number[] = []
  return { now: () => t, wait: async (ms: number) => void (waits.push(ms), (t += ms)), waits }
}

test('every 2 seconds for up to 60: Didit\'s answer reaching the verifier after 20 seconds shows Verified by itself', async () => {
  assert.equal(ASK_EVERY_MS, 2_000)
  assert.equal(SETTLE_FOR_MS, 60_000)
  const c = clock()
  let asks = 0
  const s = await settleWith('face', { ask: async () => (++asks, c.now() >= 20_000 ? kept : underWay), wait: c.wait, now: c.now })
  assert.equal(s.face.at, 'kept')
  assert.equal(asks, 11)
  assert.ok(c.waits.every((ms) => ms === 2_000))
})

test('no answer within 60 seconds: the state under way, so the card offers Continue your check', async () => {
  const c = clock()
  let asks = 0
  const s = await settleWith('face', { ask: async () => (++asks, underWay), wait: c.wait, now: c.now })
  assert.equal(s.face.at, 'under_way')
  assert.equal(c.now(), 60_000)
  assert.equal(asks, 31)
})

test('an answer at the first ask waits for nothing', async () => {
  const c = clock()
  const s = await settleWith('face', { ask: async () => kept, wait: c.wait, now: c.now })
  assert.equal(s.face.at, 'kept')
  assert.deepEqual(c.waits, [])
})

test('back from a check\'s own page, the check waited for is the one the device remembers under way with its page', () => {
  assert.equal(awaitedOnReturn({ face: true, id: 'none' }), 'face')
  assert.equal(awaitedOnReturn({ face: false, id: 'finish' }), 'id')
  assert.equal(awaitedOnReturn({ face: false, id: 'keep' }), 'id')
  // Paid only, or nothing: back from the payment's page, nothing to wait for.
  assert.equal(awaitedOnReturn({ face: false, id: 'open' }), null)
  assert.equal(awaitedOnReturn({ face: false, id: 'none' }), null)
})
