// The proofs on the index's lists (inside/README.md, Trust), made by the app by itself once it is open and
// the seed is held: checked at the opening, after the top-up, then again at the time the last run
// gave, and a minute after a profile is started, whose first proofs are due at once, while the page
// is open and the seed still held; a run that came while the seed was not held is made at the next
// hold. Each run is an action of its own with the seed (session.ts, ifHeld), so
// a long proof keeps the seed it uses. What each profile's proof is now is kept here for the screens
// (trustStates). None of it asks the passkey; a run that fails is left for the next.

import { type TrustState, proveDue } from '../../inside/index.ts'
import { mark } from '../../test-page/mark.ts'
import { SETUPS } from '../../test-page/setups.ts'
import { HOSTS, INDEX } from '../config.ts'
import { ifHeld } from '../session.ts'
import { keeper } from './profiles.ts'

const MINUTE = 60_000
/** The longest a run waits for the next: a browser runs a timer set further ahead than about 24.8 days at once. */
const LONGEST = 24 * 60 * MINUTE

let states: { readonly [label: string]: TrustState } = {}
/** A run came while the seed was not held: the next hold makes it. */
let missed = false
let timer: ReturnType<typeof setTimeout> | undefined

/** Each profile's proof on the index's list, by its label, as the last run found it; a profile it did not tell of has none. */
export const trustStates = (): { readonly [label: string]: TrustState } => states

/** One run with the seed, then the next at the time it gives. */
async function run(seed: Uint8Array): Promise<true> {
  const proved = await proveDue(seed, await keeper(seed), { hosts: HOSTS, index: INDEX, setups: SETUPS, mark }).catch(() => null)
  if (proved) states = proved.states
  later(proved?.next ?? null)
  return true
}

/** A run now if the seed is held; else at the next hold. */
const now = () =>
  void ifHeld(run).then(
    (ran) => void (ran || (missed = true)),
    () => undefined,
  )

/** The next run at `at`, a minute from now at the soonest and a day at the latest, in place of any other. */
function later(at: number | null): void {
  clearTimeout(timer)
  if (at !== null) timer = setTimeout(now, Math.min(LONGEST, Math.max(MINUTE, at - Date.now())))
}

/** A run a minute on, in place of the one set: a profile just started has its first proofs due (inside/README.md, Trust). */
export const proveSoon = (): void => later(Date.now())

/** The proofs checked now, at the opening (`first`), or at a later hold after a run the seed was not held for. */
export function proveWhenDue(first: boolean): void {
  if (!first && !missed) return
  missed = false
  now()
}
