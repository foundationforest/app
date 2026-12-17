// Whether a member of a conversation has a check: their folder holds a verification proof that
// checks, for that folder and the label its profile entry states, under a verifier key the reader
// trusts. Which verifiers it trusts is the reader's: their offers, each read with readVerifier as the
// app reads it, and, until the real launch, the test people's key (test-people.ts), a face check. The
// connector asks it here, so a message from a member with no check is never shown to an AI app.

import type { Offer } from './checks.ts'
import { NotStarted } from './folders.ts'
import { type Trusted, readVerificationProofs } from './proofs.ts'
import type { Reach } from './send.ts'
import { TEST_PEOPLE } from './test-people.ts'

/** The kinds of check a verifier signs, one key each: by face, by a government ID's photo, and by a government ID with the government's own step. */
export type CheckKind = 'face' | 'id' | 'strong'
const KINDS: readonly CheckKind[] = ['face', 'id', 'strong']

/** A check a member holds: the trusted verifier's name, and which of its keys. */
export type Check = { verifier: string; kind: CheckKind }

/** A key counted beside the offers' own, with its verifier's name and the kind of check it signs. */
export type AlsoTrusted = { key: string; name: string; kind: CheckKind }

/** Every key of the verifiers in `offers`, as readVerificationProofs takes them, each named by its verifier and its kind, then each of `also`. */
const trustedOf = (offers: readonly Offer[], also: readonly AlsoTrusted[]): Trusted[] => [
  ...offers.flatMap((o) => KINDS.map((kind) => ({ key: o[kind].key, name: `${o.name} ${kind}` }))),
  ...also.map((a) => ({ key: a.key, name: a.name })),
]

/**
 * The checks the member whose folder is `folder` holds, read at `hosts` and no other: one for each
 * verification proof there that checks, under a key of a verifier in `offers` or of `also`, the test
 * people's until the real launch; a key's proof of a version this app does not know is none. With
 * them, the label the folder's profile entry states, null where it states none, as a closed folder
 * does. A folder no host holds holds none, and states no label. NotAnswered where none of `hosts`
 * answered.
 */
export async function memberChecks(folder: string, hosts: readonly string[], offers: readonly Offer[], reach: Reach = {}, also: readonly AlsoTrusted[] = [TEST_PEOPLE]): Promise<{ label: string | null; checks: Check[] }> {
  let read
  try {
    read = await readVerificationProofs(folder, hosts, trustedOf(offers, also), reach)
  } catch (err) {
    if (err instanceof NotStarted) return { label: null, checks: [] }
    throw err
  }
  const counted = [...offers.flatMap((o) => KINDS.map((kind) => ({ key: o[kind].key, name: o.name, kind }))), ...also]
  const checks: Check[] = []
  for (const shown of read.proofs) {
    if (!shown.checks) continue
    for (const c of counted) if (c.key === shown.key && !checks.some((d) => d.verifier === c.name && d.kind === c.kind)) checks.push({ verifier: c.name, kind: c.kind })
  }
  return { label: read.label ?? null, checks }
}
