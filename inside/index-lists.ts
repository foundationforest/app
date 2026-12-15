// The index the app proves to (README.md, Trust): what its `GET /` says of the two lists it signs,
// the reports list and the trust list, and a list's bytes, `GET /v1/reports` or `GET /v1/trust`,
// each through the caller's reach. A signing is read alone, with no hashing: a list's first three
// blocks are its signing, which the standard's readSigning checks under the index key, as it does
// the signing a proof's entry carries. Taking a whole list in, its lines hashed up to the root, is the
// prover's (prover.ts, takeIn), off the page's thread, and only for a proof about to be made.

import { readBlocks } from '@foundationforest/hosts'
import { type Kind, readSigning } from '@foundationforest/indexes'
import { base64urlnopad as b64u, hex } from '@scure/base'

import type { Reach } from './send.ts'

/**
 * Where a folder keeps its proofs on an index's lists, each under the index key: the standard's
 * REPORTS_PATH and TRUST_PATH, written here so a page that only reads loads none of the proofs' code
 * (test/index-proofs.test.ts checks they are the same).
 */
export const REPORTS = 'proof/reports'
export const TRUST = 'proof/trust'

/** One list as an index's `GET /` tells of it: when it signed it, the days a proof on it counts, and its lines. */
export type Signed = { time: number; days: number; lines: number }

/** What an index says of itself: its key, in lowercase hex, and each list it signed, null before its first. */
export type IndexAt = { key: string; reports: Signed | null; trust: Signed | null }

/** A signing, read and checked: its list's kind, time, root as decimal text, labels and days, and its bytes as an entry carries them, base64url. */
export type SigningRead = { kind: Kind; time: number; root: string; labels: string[]; days: number; signing: string }

/** The index did not answer, or not as an index does: why. */
export class IndexNotAnswered extends Error {
  constructor(why: string) {
    super(`The index did not answer: ${why}.`)
    this.name = 'IndexNotAnswered'
  }
}

/** How long a request to the index may take. */
const TIMEOUT_MS = 20_000

const isWhole = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0

/** A request to the index at `path`, its answer when it is a 200. */
async function get(index: string, path: string, reach: Reach): Promise<Response> {
  let res: Response
  try {
    res = await (reach.fetch ?? fetch)(`${index}${path}`, { redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch (err) {
    throw new IndexNotAnswered((err as Error).message)
  }
  if (!res.ok) throw new IndexNotAnswered(`${path} gave ${res.status}`)
  return res
}

/** An index's `GET /`: its key and its two lists, as the index says. */
export async function indexAt(index: string, reach: Reach = {}): Promise<IndexAt> {
  const said: unknown = await (await get(index, '/', reach)).json().catch(() => null)
  const at = said as { indexKey?: unknown; signings?: { [kind: string]: unknown } } | null
  if (typeof at?.indexKey !== 'string' || !/^[0-9a-f]{64}$/.test(at.indexKey)) throw new IndexNotAnswered('no index key')
  const signed = (kind: Kind): Signed | null => {
    const s = at.signings?.[kind] as { time?: unknown; days?: unknown; lines?: unknown } | null | undefined
    if (s === null) return null
    if (!s || !isWhole(s.time) || !isWhole(s.days) || !isWhole(s.lines)) throw new IndexNotAnswered(`no ${kind} list`)
    return { time: s.time, days: s.days, lines: s.lines }
  }
  return { key: at.indexKey, reports: signed('reports'), trust: signed('trust') }
}

/** A list's bytes, as the index serves them, signing and lines. */
export async function listAt(index: string, kind: Kind, reach: Reach = {}): Promise<Uint8Array> {
  return new Uint8Array(await (await get(index, `/v1/${kind}`, reach)).arrayBuffer())
}

/** A signing's bytes, read and checked under `key`. Throws where it is none, or another key signed it. */
function read(bytes: Uint8Array, key: string): SigningRead {
  const s = readSigning(bytes, hex.decode(key))
  return { kind: s.kind, time: s.time, root: s.root.toString(), labels: s.labels, days: s.days, signing: b64u.encode(s.bytes) }
}

/** The signing of a list's bytes, its first three blocks, read and checked under `key`, its lines not hashed. Throws where the bytes are no list. */
export function signingOf(list: Uint8Array, key: string): SigningRead {
  const [text, middle, signature] = readBlocks(list, 4) as [Uint8Array, Uint8Array, Uint8Array]
  return read(list.subarray(0, 12 + text.length + middle.length + signature.length), key)
}

/** The signing a proof's entry carries, base64url, read and checked under `key`; null where it is none or another key signed it. */
export function carried(signing: unknown, key: string): SigningRead | null {
  try {
    return typeof signing === 'string' ? read(b64u.decode(signing), key) : null
  } catch {
    return null
  }
}
