// The proofs the app makes on the device, as the proofs' worker makes them (worker.ts) and the
// tests make them on Node's thread: each with the standard's own function, from the proving files
// it is given.
// - one slice of a reports proof (`proveReports`, four labels at most), on the index's reports list,
//   shown on the profile of `profileLabel`;
// - a trust proof (`proveTrust`), copying the numbers of the profile of `label` from the index's
//   trust list onto the profile of `profileLabel`.
// A list is built here again from the leaves the index served (`buildList`), its root checked against
// the one served and the index's signature over it and its time, so the app proves only on a list the
// index signed; and each proof made on one is checked as a reader checks it (`checkReports`,
// `checkTrust`) before it goes back.

import { b64u, hex } from '@foundationforest/folders'
import { checkBytes, pointOf, unpackSignature } from '@foundationforest/keys'
import { REPORTS_WIDTH, TRUST_WIDTH, buildList, checkReports, checkTrust, proofBytes, proveReports, proveTrust, signedBytes, toBytes32 } from '@foundationforest/proofs'

import type { Copied, Slice } from '../flows/trust.ts'
import type { ReportsList, Signed, TrustList } from '../services/index.ts'

/** A circuit's two proving files: its witness generator and its proving key, as bytes or as paths. */
export type Artifacts = { wasm: Uint8Array | string; zkey: Uint8Array | string }

/** The list the index served, built again: its root must be the one served, signed by the index with its time. */
function built(served: Signed & { leaves: Array<{ profile: string; numbers: number[] }> }, width: number) {
  const list = buildList(
    served.leaves.map((l) => ({ profile: pointOf(l.profile), numbers: l.numbers.map(BigInt) })),
    width,
  )
  if (hex.encode(toBytes32(list.root)) !== served.root) throw new Error("The index's list does not make the root it served.")
  const signature = unpackSignature(b64u.decode(served.signature))
  if (!signature || !checkBytes(served.index, signedBytes(list.root, served.time), signature)) throw new Error("The index's list is not signed by it.")
  return list
}

/** One slice of a reports proof, on `served`, shown on the profile of `profileLabel`; checked. */
export async function sliceOn(seed: Uint8Array, labels: string[], served: ReportsList, profileLabel: string, artifacts: Artifacts): Promise<Slice> {
  const list = built({ ...served, leaves: served.leaves.map((l) => ({ profile: l.profile, numbers: [l.reports] })) }, REPORTS_WIDTH)
  const r = await proveReports({ seed, labels, list, profileLabel, artifacts })
  const [made] = r.slices
  if (r.slices.length !== 1 || !made) throw new Error('One slice is at most four labels.')
  const ok = await checkReports({ slices: [made], total: r.total, root: list.root, profile: r.address, index: served.index, time: served.time, signature: b64u.decode(served.signature), labels })
  if (!ok) throw new Error('The reports proof does not check.')
  return { labels: made.labels, total: Number(made.total), proof: b64u.encode(proofBytes(made.proof)) }
}

/** A trust proof on `served`, copying the numbers of the profile of `label` onto the profile of `profileLabel`; checked. */
export async function trustOn(seed: Uint8Array, label: string, served: TrustList, profileLabel: string, artifacts: Artifacts): Promise<Copied> {
  const list = built({ ...served, leaves: served.leaves.map((l) => ({ profile: l.profile, numbers: [l.trust, l.voice, l.new] })) }, TRUST_WIDTH)
  const t = await proveTrust({ seed, label, list, profileLabel, artifacts })
  const ok = await checkTrust({ proof: t.proof, label, numbers: t.numbers, root: list.root, profile: t.address, index: served.index, time: served.time, signature: b64u.decode(served.signature) })
  if (!ok) throw new Error('The trust proof does not check.')
  return { numbers: t.numbers.map(Number), proof: b64u.encode(proofBytes(t.proof)) }
}
