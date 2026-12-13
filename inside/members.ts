// Whether a member of a conversation has a check: their folder holds a verification proof that
// checks, for that folder and the label its profile entry states, under a verifier key the reader
// trusts. Which verifiers it trusts is the reader's: their offers, each read with readVerifier as the
// app reads it. The screens and the connector ask it here, so a member shown by one is shown by the
// other, and a message from a member with no check is shown by neither.

import type { Offer } from './checks.ts'
import { NotStarted } from './folders.ts'
import { type Trusted, readVerificationProofs } from './proofs.ts'
import type { Reach } from './send.ts'

/** The kinds of check a verifier signs, one key each: by face, by a government ID's photo, and by a government ID with the government's own step. */
export type CheckKind = 'face' | 'id' | 'strong'
const KINDS: readonly CheckKind[] = ['face', 'id', 'strong']

/** A check a member holds: the trusted verifier's name, and which of its keys. */
export type Check = { verifier: string; kind: CheckKind }

/** Every key of the verifiers in `offers`, as readVerificationProofs takes them, each named by its verifier and its kind. */
const trustedOf = (offers: readonly Offer[]): Trusted[] => offers.flatMap((o) => KINDS.map((kind) => ({ key: o[kind].key, name: `${o.name} ${kind}` })))

/**
 * The checks the member whose folder is `folder` holds, read at `hosts` and no other: one for each
 * verification proof there that checks, under a key of a verifier in `offers`; a key's proof of a
 * version this app does not know is none. With them, the label the folder's profile entry states,
 * null where it states none, as a closed folder does. A folder no host holds holds none, and states
 * no label. NotAnswered where none of `hosts` answered.
 */
export async function memberChecks(folder: string, hosts: readonly string[], offers: readonly Offer[], reach: Reach = {}): Promise<{ label: string | null; checks: Check[] }> {
  let read
  try {
    read = await readVerificationProofs(folder, hosts, trustedOf(offers), reach)
  } catch (err) {
    if (err instanceof NotStarted) return { label: null, checks: [] }
    throw err
  }
  const checks: Check[] = []
  for (const shown of read.proofs) {
    if (!shown.checks) continue
    for (const o of offers) for (const kind of KINDS) if (o[kind].key === shown.key && !checks.some((c) => c.verifier === o.name && c.kind === kind)) checks.push({ verifier: o.name, kind })
  }
  return { label: read.label ?? null, checks }
}
