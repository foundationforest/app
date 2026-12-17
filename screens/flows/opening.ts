// What the app does by itself once it is open and the seed is held (inside/README.md, Credits): packs paid
// for redeemed and the stock refilled when it is due (settle), listings waiting for the stock sent
// once their time came, one profile shared with an AI app topped up where it is low, and then the
// proofs on the index's lists that are due (trust.ts; inside/README.md, Trust). Once a page load, when the
// seed is first held; then the refill and the waiting listings again at the time they next have
// work, and the proofs at theirs, while the page is open and the seed still held. None of it asks the
// passkey: a seed dropped leaves it to the next opening. A host that fails leaves it all for next time.

import { sendWaiting, topUpShared } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { ifHeld, onHeld } from '../session.ts'
import { settle } from './credits.ts'
import { keeper } from './profiles.ts'
import { proveWhenDue } from './trust.ts'
import { waitsKeeper } from './waits.ts'

/** The least time between two runs of the waiting listings: a refill that keeps failing is not tried on and on. */
const MINUTE = 60_000

let opened = false
/** A run of the waiting listings came while the seed was not held: the next hold makes it. */
let missed = false
let timer: ReturnType<typeof setTimeout> | undefined

/** The refill and the waiting listings, then the next time they have work, null when none waits. */
async function waiting(seed: Uint8Array): Promise<number | null> {
  await settle(seed)
  return (await sendWaiting(seed, await keeper(seed), await waitsKeeper(seed)).catch(() => null))?.next ?? null
}

/** The next run of `waiting` at `at`, a minute from now at the soonest, in place of any other: made if the seed is held then, else at the next hold. */
function later(at: number | null): void {
  clearTimeout(timer)
  if (at === null) return
  const run = () =>
    void ifHeld(waiting).then(
      (next) => (next === undefined ? void (missed = true) : later(next)),
      () => undefined,
    )
  timer = setTimeout(run, Math.max(MINUTE, at - Date.now()))
}

/** Everything the first time a page load holds the seed: what waits, then a top-up, then the proofs; after that, only a run of either that was missed. */
async function open(seed: Uint8Array): Promise<void> {
  if (opened) {
    proveWhenDue(false)
    if (!missed) return
    missed = false
    return later(await waiting(seed))
  }
  opened = true
  const next = await waiting(seed)
  await topUpShared(seed, await keeper(seed), HOSTS).catch(() => undefined)
  proveWhenDue(true)
  later(next)
}

/** The opening, now if the seed is held, or when it first is. Gives back how to stop waiting for it. */
export function openWhenHeld(): () => void {
  const now = () => void ifHeld(open).catch(() => undefined)
  now()
  return onHeld(now)
}
