// The app's own writes made with no one asking, spaced: a shared profile's top-up (topups.ts) and a
// proof on an index's list (index-proofs.ts). One a call, each to one profile. What repeats, a top-up
// or a proof's renewal, goes to no host within an hour of the last top-up or proof's write there, so
// two of a person's profiles are never written side by side by what the app does again and again; a
// folder's first proof on a list, and verification proofs its start owed, wait for no hour: at that
// moment the hour hides little, as the folder's start is a public write minutes away. Every one of
// them waits out the quiet after a buy (stock.ts), so no buy sits beside one. The times are the
// credits part's, at each host (credits.ts): `topped`, by label, `proved`, and `after`.

import type { CreditsKept } from './credits.ts'

export const HOUR = 3_600_000

/** When a write made with no one asking may next go to `host` once the quiet after a buy ends: a folder's first proof, or proofs its start owed. */
export function quietAt(kept: CreditsKept, host: string): number {
  return kept[host]?.after ?? -Infinity
}

/** When a write that repeats may next go to `host`: an hour after the last top-up or proof's write there, and not before the quiet after a buy ends. */
export function openAt(kept: CreditsKept, host: string): number {
  const at = kept[host]
  const last = Math.max(-Infinity, at?.proved ?? -Infinity, ...Object.values(at?.topped ?? {}))
  return Math.max(quietAt(kept, host), last + HOUR)
}
