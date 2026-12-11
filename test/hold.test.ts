// The hold (inside/hold.ts), on a mock clock: the seed is held 15 minutes since the last action, each
// action restarting them as it starts and as it ends; then dropped and zeroed, unless an action is
// still using it, which finishes with it intact. The minutes are the clock's, time asleep included.
// Calls that overlap share one unlock, and a seed dropped during the unlock is not held. What the
// page does by itself restarts nothing.

import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'

import { Dropped, HOLD_MS, createHold } from '../inside/hold.ts'

const seedOf = (byte: number) => new Uint8Array(32).fill(byte)
const zeroed = (seed: Uint8Array) => seed.every((b) => b === 0)
/** A promise and the function that settles it. */
const later = <T>() => {
  let settle!: (value: T) => void
  return { promise: new Promise<T>((r) => (settle = r)), settle }
}

beforeEach(() => {
  mock.timers.reset()
  mock.timers.enable({ apis: ['setTimeout'] })
})

test('held for 15 minutes after an unlock, then dropped and zeroed', () => {
  const hold = createHold()
  const seed = seedOf(7)
  hold.hold('a', seed)
  assert.ok(hold.isHeldFor('a'))
  mock.timers.tick(HOLD_MS - 1)
  assert.ok(hold.isHeld())
  mock.timers.tick(1)
  assert.ok(!hold.isHeld())
  assert.ok(zeroed(seed))
})

test('an action asks once, then uses the seed held; each action restarts the 15 minutes', async () => {
  const hold = createHold()
  let asked = 0
  const unlock = async () => {
    asked++
    return seedOf(1)
  }
  assert.equal(await hold.withHeld('a', unlock, async (s) => s[0]), 1)
  mock.timers.tick(HOLD_MS - 1000)
  assert.equal(await hold.withHeld('a', unlock, async (s) => s[0]), 1)
  mock.timers.tick(HOLD_MS - 1000)
  assert.ok(hold.isHeld(), 'the second action restarted the 15 minutes')
  assert.equal(asked, 1)
  mock.timers.tick(1000)
  assert.ok(!hold.isHeld())
  await hold.withHeld('a', unlock, async () => undefined)
  assert.equal(asked, 2)
})

test('a slow action restarts the 15 minutes as it ends', async () => {
  const hold = createHold()
  hold.hold('a', seedOf(1))
  const slow = later<void>()
  const running = hold.withHeld('a', async () => seedOf(0), () => slow.promise)
  mock.timers.tick(HOLD_MS - 1000)
  slow.settle()
  await running
  mock.timers.tick(HOLD_MS - 1)
  assert.ok(hold.isHeld(), '15 minutes from the end, not the start')
  mock.timers.tick(1)
  assert.ok(!hold.isHeld())
})

test('the 15 minutes are the clock’s: a device asleep fires no timer, and the seed is still dropped when next looked at', async () => {
  mock.timers.reset()
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1765400000000 })
  const hold = createHold()
  const seed = seedOf(7)
  hold.hold('a', seed)
  // Asleep an hour: the clock moves on, and the timer, which counts only time awake, has not fired.
  mock.timers.setTime(Date.now() + 4 * HOLD_MS)
  assert.equal(await hold.ifHeld('a', async (s) => s[0]), undefined, 'what the page does by itself finds nothing held')
  assert.ok(!hold.isHeld())
  assert.ok(zeroed(seed))
  let asked = 0
  const unlock = async () => {
    asked++
    return seedOf(2)
  }
  assert.equal(await hold.withHeld('a', unlock, async (s) => s[0]), 2)
  assert.equal(asked, 1, 'the passkey asked again')
})

test('two actions that overlap share one unlock', async () => {
  const hold = createHold()
  const unlocked = later<Uint8Array>()
  let asked = 0
  const unlock = () => {
    asked++
    return unlocked.promise
  }
  const first = hold.withHeld('a', unlock, async (s) => s[0])
  const second = hold.withHeld('a', unlock, async (s) => s[0])
  unlocked.settle(seedOf(4))
  assert.deepEqual(await Promise.all([first, second]), [4, 4])
  assert.equal(asked, 1)
  assert.ok(hold.isHeldFor('a'))
})

test('an unlock that throws at once, before giving a promise, ends there: the next action asks again', async () => {
  const hold = createHold()
  const refused = (() => {
    throw new Error('refused at once')
  }) as unknown as () => Promise<Uint8Array>
  await assert.rejects(hold.withHeld('a', refused, async () => 1), /refused at once/)
  let asked = 0
  const unlock = async () => {
    asked++
    return seedOf(2)
  }
  assert.equal(await hold.withHeld('a', unlock, async (s) => s[0]), 2)
  assert.equal(asked, 1, 'asked, not handed the old failure')
})

test('a page closed during the unlock ends up holding nothing, and the seed that came is zeroed', async () => {
  const page = new EventTarget()
  const hold = createHold({ page })
  const unlocked = later<Uint8Array>()
  let ran = false
  const running = hold.withHeld('a', () => unlocked.promise, async () => void (ran = true))
  page.dispatchEvent(new Event('pagehide'))
  const seed = seedOf(5)
  unlocked.settle(seed)
  await assert.rejects(running, Dropped)
  assert.ok(!hold.isHeld())
  assert.ok(!ran, 'the action did not run')
  assert.ok(zeroed(seed))
})

test('the seed is dropped and zeroed on pagehide', () => {
  const page = new EventTarget()
  const hold = createHold({ page })
  const seed = seedOf(6)
  hold.hold('a', seed)
  page.dispatchEvent(new Event('pagehide'))
  assert.ok(!hold.isHeld())
  assert.ok(zeroed(seed))
})

test('a seed that is not 32 bytes is refused, held or unlocked', async () => {
  const hold = createHold()
  assert.throws(() => hold.hold('a', new Uint8Array(16)))
  assert.throws(() => hold.hold('a', new Uint8Array(33)))
  await assert.rejects(hold.withHeld('a', async () => new Uint8Array(31), async () => 1))
  assert.ok(!hold.isHeld())
})

test('holding the same bytes again restarts the 15 minutes and keeps one copy', () => {
  const hold = createHold()
  const seed = seedOf(3)
  hold.hold('a', seed)
  mock.timers.tick(HOLD_MS - 1000)
  const copy = seedOf(3)
  hold.hold('a', copy)
  assert.ok(zeroed(copy), 'the copy is zeroed: the hold keeps the bytes it had')
  mock.timers.tick(HOLD_MS - 1)
  assert.ok(hold.isHeld())
  assert.equal(seed[0], 3)
})

test('a listener that drops the seed as it is held does not crash the action, which finishes with it intact', async () => {
  const hold = createHold()
  hold.onHeld(() => {
    if (hold.isHeld()) hold.drop()
  })
  const seed = seedOf(8)
  assert.equal(await hold.withHeld('a', async () => seed, async (s) => s[0]), 8)
  assert.ok(!hold.isHeld())
  assert.ok(zeroed(seed), 'zeroed once the action ended')
})

test('a listener that throws does not stop the hold', async () => {
  const hold = createHold()
  mock.method(console, 'error', () => undefined)
  hold.onHeld(() => {
    throw new Error('a listener broke')
  })
  assert.equal(await hold.withHeld('a', async () => seedOf(2), async (s) => s[0]), 2)
  assert.ok(hold.isHeldFor('a'))
  mock.restoreAll()
})

test('another id drops the seed held, and its own is asked for', async () => {
  const hold = createHold()
  const first = seedOf(1)
  hold.hold('a', first)
  assert.equal(await hold.withHeld('b', async () => seedOf(2), async (s) => s[0]), 2)
  assert.ok(hold.isHeldFor('b'))
  assert.ok(zeroed(first))
})

test('an action running when the seed is dropped finishes with it intact; then it is zeroed', async () => {
  const hold = createHold()
  const seed = seedOf(9)
  hold.hold('a', seed)
  const go = later<void>()
  const running = hold.withHeld('a', async () => seedOf(0), async (s) => {
    await go.promise
    return s[0]
  })
  hold.drop()
  assert.ok(!hold.isHeld())
  assert.equal(seed[0], 9, 'not zeroed under a running action')
  go.settle()
  assert.equal(await running, 9)
  assert.ok(zeroed(seed), 'zeroed as the last action ended')
})

test('what the page does by itself runs only while held, and restarts nothing', async () => {
  const hold = createHold()
  assert.equal(await hold.ifHeld('a', async () => 1), undefined)
  hold.hold('a', seedOf(3))
  mock.timers.tick(HOLD_MS - 1)
  assert.equal(await hold.ifHeld('a', async (s) => s[0]), 3)
  mock.timers.tick(1)
  assert.ok(!hold.isHeld(), 'ifHeld did not keep it')
})

test('a listener is told when a seed is held and when it is dropped; holds are apart', () => {
  const hold = createHold()
  const other = createHold()
  let told = 0
  const stop = hold.onHeld(() => told++)
  hold.hold('a', seedOf(1))
  other.hold('a', seedOf(1))
  hold.drop()
  stop()
  hold.hold('a', seedOf(1))
  assert.equal(told, 2)
  assert.ok(other.isHeldFor('a'))
})
