// A check's result, waited for once the person is back from its page: Didit's answer can take a
// few seconds to reach the verifier, which says `not_approved` till then, the same word it says for a
// check the person never finished, so the two cannot be told apart. The app asks again every
// ASK_EVERY_MS for up to SETTLE_FOR_MS, showing "Checking your result…" meanwhile; only after that
// does it offer Continue your check. It imports nothing that runs, so the tests call it as it is.

import type { ChecksState } from '../../inside/index.ts'
import type { Check, IdStep } from '../session.ts'

/** How long a check back from its page waits for the verifier's answer, and how often it asks. */
export const SETTLE_FOR_MS = 60_000
export const ASK_EVERY_MS = 2_000

/** What waiting takes: one ask of the verifier, and the clock; both given by the tests. */
export type Asking = { ask: () => Promise<ChecksState>; wait?: (ms: number) => Promise<void>; now?: () => number }

/** `which` asked about till it is no longer under way, every ASK_EVERY_MS for up to SETTLE_FOR_MS: then the state, under way still if no answer came. */
export async function settleWith(which: Check, { ask, wait = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now }: Asking): Promise<ChecksState> {
  const until = now() + SETTLE_FOR_MS
  let s = await ask()
  while (s[which].at === 'under_way' && now() < until) {
    await wait(ASK_EVERY_MS)
    s = await ask()
  }
  return s
}

/** The check the device remembers under way with its page, the one a page load back from that page waits for: the face first; none where nothing is. */
export function awaitedOnReturn(stands: { face: boolean; id: IdStep }): Check | null {
  if (stands.face) return 'face'
  if (stands.id === 'finish' || stands.id === 'keep') return 'id'
  return null
}
