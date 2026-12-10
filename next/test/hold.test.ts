// The hold (inside/hold.ts), on a mock clock: the seed is held 15 minutes since the last action, each
// action restarting them as it starts and as it ends; then dropped and zeroed, unless an action is
// still using it, which finishes with it intact. What the page does by itself restarts nothing.

import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'

import { HOLD_MS, drop, hold, ifHeld, isHeld, isHeldFor, onHeld, withHeld } from '../inside/hold.ts'

const seedOf = (byte: number) => new Uint8Array(32).fill(byte)

beforeEach(() => {
  drop()
  mock.timers.reset()
  mock.timers.enable({ apis: ['setTimeout'] })
})

test('held for 15 minutes after an unlock, then dropped and zeroed', () => {
  const seed = seedOf(7)
  hold('a', seed)
  assert.ok(isHeldFor('a'))
  mock.timers.tick(HOLD_MS - 1)
  assert.ok(isHeld())
  mock.timers.tick(1)
  assert.ok(!isHeld())
  assert.ok(seed.every((b) => b === 0))
})

test('an action asks once, then uses the seed held; each action restarts the 15 minutes', async () => {
  let asked = 0
  const unlock = async () => {
    asked++
    return seedOf(1)
  }
  assert.equal(await withHeld('a', unlock, async (s) => s[0]), 1)
  mock.timers.tick(HOLD_MS - 1000)
  assert.equal(await withHeld('a', unlock, async (s) => s[0]), 1)
  mock.timers.tick(HOLD_MS - 1000)
  assert.ok(isHeld(), 'the second action restarted the 15 minutes')
  assert.equal(asked, 1)
  mock.timers.tick(1000)
  assert.ok(!isHeld())
  await withHeld('a', unlock, async () => undefined)
  assert.equal(asked, 2)
})

test('another id drops the seed held, and its own is asked for', async () => {
  const first = seedOf(1)
  hold('a', first)
  assert.equal(await withHeld('b', async () => seedOf(2), async (s) => s[0]), 2)
  assert.ok(isHeldFor('b'))
  assert.ok(first.every((b) => b === 0))
})

test('an action running when the seed is dropped finishes with it intact; then it is zeroed', async () => {
  const seed = seedOf(9)
  hold('a', seed)
  let release!: () => void
  const running = withHeld('a', async () => seedOf(0), async (s) => {
    await new Promise<void>((r) => (release = r))
    return s[0]
  })
  await Promise.resolve()
  drop()
  assert.ok(!isHeld())
  assert.equal(seed[0], 9, 'not zeroed under a running action')
  release()
  assert.equal(await running, 9)
  assert.equal(seed[0], 0, 'zeroed as the last action ended')
})

test('what the page does by itself runs only while held, and restarts nothing', async () => {
  assert.equal(await ifHeld('a', async () => 1), undefined)
  hold('a', seedOf(3))
  mock.timers.tick(HOLD_MS - 1)
  assert.equal(await ifHeld('a', async (s) => s[0]), 3)
  mock.timers.tick(1)
  assert.ok(!isHeld(), 'ifHeld did not keep it')
})

test('a listener is told when a seed is held and when it is dropped', () => {
  let told = 0
  const stop = onHeld(() => told++)
  hold('a', seedOf(1))
  drop()
  stop()
  hold('a', seedOf(1))
  assert.equal(told, 2)
})
