// The proofs' worker: one request, one answer, off the page's thread. To prove, it fetches the
// proving files (the service worker keeps them after the first time), checks each against the
// SHA-256 setup.json names, makes the proof with the standard's own function, and zeroes the seed
// it was handed, which no one else holds: a verification (`proveVerification`), from a stamp, for one
// label; one slice of a reports proof; a trust proof (make.ts, each built on the index's list and
// checked). To check, it runs the standard's own `checkVerification` on each verification it is
// given, and answers whether one checks.

import { type VerificationCheck, b64u } from '@foundationforest/folders'
import { checkVerification, proofBytes, proveVerification, stampFromJson } from '@foundationforest/proofs'

import type { Copied, Slice } from '../flows/trust.ts'
import type { ReportsList, TrustList } from '../services/index.ts'
import { type Circuit, FILES, type ProofFile } from './files.ts'
import { sliceOn, trustOn } from './make.ts'

export type Request =
  | { kind: 'prove'; seed: Uint8Array; stamp: string; label: string }
  | { kind: 'check'; checks: VerificationCheck[] }
  | { kind: 'reports'; seed: Uint8Array; labels: string[]; list: ReportsList; profileLabel: string }
  | { kind: 'trust'; seed: Uint8Array; label: string; list: TrustList; profileLabel: string }
export type Made = { verifier: string; verifierName: string; label: string; proof: string }
export type Reply = { ok: true; made?: Made; checked?: boolean; slice?: Slice; copied?: Copied } | { ok: false; error: string }

// snarkjs's field library starts a worker of its own per core, from a blob: URL, which the app's CSP
// refuses (worker-src 'self', vercel.json). With no Worker here it works on this one thread: a few
// seconds a proof on a phone, a slice of a reports proof among them, and a fraction of one a check.
;(globalThis as { Worker?: unknown }).Worker = undefined

const scope = self as unknown as { onmessage: ((e: MessageEvent<Request>) => void) | null; postMessage(message: Reply): void }

async function fetchChecked(file: ProofFile): Promise<Uint8Array> {
  const res = await fetch(file.path)
  if (!res.ok) throw new Error(`The proving files could not be loaded (${res.status}).`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('')
  if (hash !== file.sha256) throw new Error('The proving files are not the ones the standard names.')
  return bytes
}

const artifacts = async (circuit: Circuit) => {
  const [wasm, zkey] = await Promise.all([fetchChecked(FILES[circuit].wasm), fetchChecked(FILES[circuit].zkey)])
  return { wasm, zkey }
}

async function prove(seed: Uint8Array, stamp: string, label: string): Promise<Made> {
  const r = await proveVerification({ seed, stamp: stampFromJson(JSON.parse(stamp)), label, artifacts: await artifacts('verification') })
  return { verifier: r.verifier, verifierName: r.verifierName, label, proof: b64u.encode(proofBytes(r.proof)) }
}

async function check(checks: VerificationCheck[]): Promise<boolean> {
  for (const c of checks) if (await checkVerification(c)) return true
  return false
}

async function answer(r: Request): Promise<Reply> {
  if (r.kind === 'check') return { ok: true, checked: await check(r.checks) }
  try {
    if (r.kind === 'prove') return { ok: true, made: await prove(r.seed, r.stamp, r.label) }
    if (r.kind === 'reports') return { ok: true, slice: await sliceOn(r.seed, r.labels, r.list, r.profileLabel, await artifacts('reports')) }
    return { ok: true, copied: await trustOn(r.seed, r.label, r.list, r.profileLabel, await artifacts('trust')) }
  } finally {
    r.seed.fill(0)
  }
}

scope.onmessage = async (e) => {
  try {
    scope.postMessage(await answer(e.data))
  } catch (err) {
    scope.postMessage({ ok: false, error: err instanceof Error ? err.message : String(err) })
  }
}
