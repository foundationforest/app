// A test person's proofs on the live index's lists, made by the app's own proveDue, in two passes:
// first People with its reports proof; then, once the index's trust list holds the person, each
// market profile's trust proof, one a call. A review adds to a rating only once its writer has both.
//
// Two passes because proveDue keeps, for its whole process, the trust list's signings it took in
// without finding the person (`missed`, inside/index-proofs.ts): with many people in one process,
// one taken in too early would hold back everyone after it until the index signs again. So every
// People proof comes first, the player waits for a trust list signed after them (run.ts), and only
// then are the trust proofs made. Whoever still waits on the index is tried again after the next.
//
// proveDue waits out the quiet after a buy, which keeps a real person's buy apart from their next
// write at the host. A test person has no privacy to keep: the cast ends that quiet in the person's
// own kept state, never by moving the clock.

import { PEOPLE, type ProvedDue, proveDue } from '../../inside/index.ts'
import { changeKept, hostOf } from '../../inside/credits.ts'
import type { Live } from './live.ts'

async function due(live: Live, id: string): Promise<ProvedDue> {
  const seed = await live.seedOf(id)
  const keeper = live.keeperOf(id)
  await changeKept(seed, keeper, (kept) => {
    const here = kept[hostOf(live.host)]
    if (here) here.after = 0
  })
  return proveDue(seed, keeper, { hosts: [live.host], index: live.index, setups: live.setups, mark: live.proving.mark })
}

/** Pass one: People with its reports proof, and any verification proofs owed before it. Whether People was proved now. */
export async function provePeople(live: Live, id: string): Promise<boolean> {
  for (let call = 0; call < 20; call++) {
    const did = await due(live, id)
    if (!did.wrote) return false
    if (did.wrote.label === PEOPLE) return true
  }
  throw new Error(`${id}: proveDue kept writing without reaching People`)
}

/** Pass two: each market profile's trust proof, one a call, till none is due. How many were made, and whether one still waits on the index. */
export async function proveMarkets(live: Live, id: string): Promise<{ made: number; waiting: boolean }> {
  let made = 0
  for (let call = 0; call < 40; call++) {
    const did = await due(live, id)
    if (!did.wrote) return { made, waiting: Object.values(did.states).some((s) => s.state !== 'fresh') }
    made++
  }
  throw new Error(`${id}: proveDue kept writing`)
}
