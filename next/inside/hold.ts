// The seed, held in the page's memory after an unlock, so the actions that follow ask nothing: for 15
// minutes since the last action, each action restarting them as it starts and as it ends, or until
// the page closes; it is never stored. Hidden is not closed: a page another window covers, or one in
// another tab, keeps it, as a locked phone does, until the 15 minutes run out. They are the clock's
// minutes, time asleep included: a timer may count only the time the device is awake, so a seed
// is also dropped when it is next looked at after they end. One seed is held at a time, under the id
// of what gave it: a passkey's id, or any name the caller gives the 24 words.
//
// The hold owns the bytes it is given and zeroes them when it drops them. An action must never
// change the seed's bytes: every later action reads the same ones. An action already running when the
// seed is dropped finishes with it: its bytes are zeroed as the last action using them ends, never
// under one, which would make it make the wrong keys.

/** How long the seed is held after an unlock, or after the last action that used it. */
export const HOLD_MS = 15 * 60_000

/** Bytes in a seed. */
export const SEED_BYTES = 32

/** The seed was dropped (the page closed, or another seed was held) while the passkey was being asked: nothing is held. */
export class Dropped extends Error {
  constructor() {
    super('The seed was dropped while it was being asked for.')
    this.name = 'Dropped'
  }
}

export type Hold = {
  /** Whether a seed is held: an action now asks nothing. */
  isHeld(): boolean
  /** Whether the seed `id` gave is held. */
  isHeldFor(id: string): boolean
  /** The seed `id` just gave, held from now, in place of any other. The same bytes again only restart the 15 minutes. */
  hold(id: string, seed: Uint8Array): void
  /** The seed dropped: held no more, and zeroed unless an action is still using it. */
  drop(): void
  /**
   * `action` with the seed `id` gives: the one held, or, with none held, the one `unlock` gives, held
   * from now. Calls that overlap share one unlock. Each action restarts the 15 minutes as it starts
   * and as it ends.
   */
  withHeld<T>(id: string, unlock: () => Promise<Uint8Array>, action: (seed: Uint8Array) => Promise<T>): Promise<T>
  /**
   * `action` with the seed `id` gave if it is held, else nothing: what the page does by itself while a
   * seed is held, never the person's own action, so it asks nothing and restarts nothing, and a screen
   * left open never keeps the seed past its 15 minutes.
   */
  ifHeld<T>(id: string, action: (seed: Uint8Array) => Promise<T>): Promise<T | undefined>
  /** A listener told whenever a seed is held or dropped. Gives back how to stop telling it. */
  onHeld(listener: () => void): () => void
}

type Held = { id: string; seed: Uint8Array; using: number }
type Unlocking = { id: string; waiters: number; done: Promise<Held> }

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])

/** A listener's error, shown without stopping what told it. */
const report = (err: unknown) => ((globalThis as { reportError?: (e: unknown) => void }).reportError ?? console.error)(err)

/** A hold, dropping its seed when `page` (the window, by default) fires pagehide. */
export function createHold({ ms = HOLD_MS, page = globalThis as { addEventListener?: EventTarget['addEventListener'] } }: { ms?: number; page?: { addEventListener?: EventTarget['addEventListener'] } } = {}): Hold {
  let held: Held | null = null
  let unlocking: Unlocking | null = null
  // Moves with every hold and drop: an unlock that began before one of them holds nothing.
  let epoch = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  /** When the 15 minutes end, by the clock: a device asleep fires no timer, but its clock moves on. */
  let until = 0
  const listeners = new Set<() => void>()

  function tell(): void {
    for (const listener of listeners) {
      try {
        listener()
      } catch (err) {
        report(err)
      }
    }
  }

  /** The 15 minutes started again. In Node the timer keeps no process alive. */
  function restart(): void {
    clearTimeout(timer)
    until = Date.now() + ms
    timer = setTimeout(drop, ms)
    if (typeof timer === 'object') timer.unref?.()
  }

  /** The seed dropped if its 15 minutes ended while its timer could not fire, the device asleep. */
  function expire(): void {
    if (held && Date.now() >= until) drop()
  }

  function drop(): void {
    epoch++
    unlocking = null
    clearTimeout(timer)
    const was = held
    if (!was) return
    held = null
    if (was.using === 0) was.seed.fill(0)
    tell()
  }

  /** `seed` held under `id` from now, `using` of its actions already counted, so a listener that drops it can't zero it under them. */
  function take(id: string, seed: Uint8Array, using: number): Held {
    if (!(seed instanceof Uint8Array) || seed.length !== SEED_BYTES) {
      if (seed instanceof Uint8Array) seed.fill(0)
      throw new Error(`a seed is ${SEED_BYTES} bytes`)
    }
    if (held?.id === id && (held.seed === seed || same(held.seed, seed))) {
      if (held.seed !== seed) seed.fill(0)
      held.using += using
      restart()
      return held
    }
    drop()
    const h: Held = { id, seed, using }
    held = h
    epoch++
    restart()
    tell()
    return h
  }

  /** One unlock for `id`, under way from now and shared by every call waiting on it. */
  function unlockFor(id: string, unlock: () => Promise<Uint8Array>): Unlocking {
    const began = epoch
    const u: Unlocking = { id, waiters: 0, done: Promise.resolve(null as unknown as Held) }
    // Under way before `unlock` is called: one that throws at once, before giving a promise, ends it
    // there and then, and the next action asks again instead of finding this failure still under way.
    unlocking = u
    u.done = (async () => {
      let seed: Uint8Array
      try {
        seed = await unlock()
      } finally {
        if (unlocking === u) unlocking = null
      }
      // Dropped while the passkey was asked, say the page closed: nothing is held.
      if (epoch !== began) {
        if (seed instanceof Uint8Array) seed.fill(0)
        throw new Dropped()
      }
      return take(id, seed, u.waiters)
    })()
    return u
  }

  /** `action` with `h`, already counted in its `using`; the 15 minutes restarted as it ends, unless `quiet`. */
  async function run<T>(h: Held, action: (seed: Uint8Array) => Promise<T>, quiet: boolean): Promise<T> {
    try {
      return await action(h.seed)
    } finally {
      h.using--
      if (held === h) expire()
      if (held !== h) {
        if (h.using === 0) h.seed.fill(0)
      } else if (!quiet) restart()
    }
  }

  async function withHeld<T>(id: string, unlock: () => Promise<Uint8Array>, action: (seed: Uint8Array) => Promise<T>): Promise<T> {
    expire()
    let h: Held
    if (held?.id === id) {
      h = held
      h.using++
      restart()
    } else {
      if (held || (unlocking && unlocking.id !== id)) drop()
      const u = unlocking ?? unlockFor(id, unlock)
      u.waiters++
      h = await u.done
    }
    return run(h, action, false)
  }

  async function ifHeld<T>(id: string, action: (seed: Uint8Array) => Promise<T>): Promise<T | undefined> {
    expire()
    if (held?.id !== id) return undefined
    held.using++
    return run(held, action, true)
  }

  // Closed: dropped at once.
  page.addEventListener?.('pagehide', drop)

  return {
    isHeld: () => {
      expire()
      return held !== null
    },
    isHeldFor: (id) => {
      expire()
      return held?.id === id
    },
    hold: (id, seed) => void take(id, seed, 0),
    drop,
    withHeld,
    ifHeld,
    onHeld(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
