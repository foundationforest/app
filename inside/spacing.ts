// The app's own writes made with no one asking, spaced: a shared profile's top-up (topups.ts) and a
// proof on an index's list (index-proofs.ts). One a call, each to one profile, and none at a host
// within an hour of the last of either there, so two of a person's profiles are never written side by
// side; and none in the quiet after a buy (stock.ts), so no buy sits beside one. The times are the
// credits part's, at each host (credits.ts): `topped`, by label, and `proved`.

import type { CreditsKept } from './credits.ts'

export const HOUR = 3_600_000

/** When a write made with no one asking may next go to `host`: an hour after the last top-up or proof's write there, and not before the quiet after a buy ends. */
export function openAt(kept: CreditsKept, host: string): number {
  const at = kept[host]
  const last = Math.max(-Infinity, at?.proved ?? -Infinity, ...Object.values(at?.topped ?? {}))
  return Math.max(at?.after ?? -Infinity, last + HOUR)
}
