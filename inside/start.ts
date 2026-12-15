// A market profile's start, and People's, with its verification proofs inside it (README.md, Proofs
// and Credits). The proofs are made on this device first, from the signatures the person holds,
// before anything is sent: a proof needs only the seed, the label and a signature, as it is made for
// the folder its seed and label give. Then they go in the start's own request, after the profile
// entry, written with the app's key at the entry's time, so the folder shows them from its first
// moment and a host that asks is funded once, for all of it (funding.ts, startPaid). A slow run is
// waited for, as every run is (fallback.ts). Where proving fails, the folder starts all the same and
// the call says its proofs are owed: the next write of a proof on the index's lists brings them
// (index-proofs.ts). A person with no signature starts with no proof, and nothing heavy starts.

import type { Body } from '@foundationforest/hosts'

import type { Keeper } from './credits.ts'
import { type MarketStarted, marketHosts, startPaid } from './funding.ts'
import { type Proving, VERIFICATION, makeVerificationProofs, proveKeys, signaturesByKey } from './proofs.ts'
import { inTurn } from './proving.ts'
import type { Reach } from './send.ts'

/** A market profile started, and its verification proofs: the verifier keys whose proofs its folder holds, and why the rest are owed, null where none is. */
export type ProfileStarted = MarketStarted & { proofs: string[]; owed: string | null }

const keyOf = (path: string) => path.slice(VERIFICATION.length + 1)
const said = (err: unknown) => (err instanceof Error ? err.message : String(err))

/**
 * The folder of `label` started at `hosts`, paid as startPaid pays it, with a verification proof for
 * each verifier key the person holds a signature of at `proving.profiles`, made first and sent in the
 * start's own request. Where reading the signatures or proving fails, the folder is started with none,
 * and `owed` says why. A folder some host holds started already is given back as it is, with the
 * proofs it lacks made and kept (makeVerificationProofs): none where it holds them, as it does when
 * an earlier try of this call reached a host.
 */
export function startMarketProfile(seed: Uint8Array, keeper: Keeper, label: string, hosts: readonly string[], proving: Proving, reach: Reach = {}): Promise<ProfileStarted> {
  const at = marketHosts(label, hosts)
  return (async () => {
    let made: { path: string; body: Body }[] = []
    let owed: string | null = null
    try {
      const signatures = await signaturesByKey(seed, proving.profiles, reach)
      if (signatures.size) made = (await inTurn(() => proveKeys(seed, label, signatures, [...signatures.keys()], proving, reach))).made
    } catch (err) {
      owed = said(err)
    }
    const { before, ...started } = await startPaid(seed, keeper, label, at, made, reach)
    if (!before || !made.length) return { ...started, proofs: before ? [] : made.map((m) => keyOf(m.path)), owed }
    try {
      const kept = await makeVerificationProofs(seed, keeper, label, at, proving, reach)
      return { ...started, funded: kept.funded, proofs: [...kept.made, ...kept.left], owed: null }
    } catch (err) {
      return { ...started, proofs: [], owed: said(err) }
    }
  })()
}
