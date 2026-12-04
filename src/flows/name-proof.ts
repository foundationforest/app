// A name proof: the standard's facts proof (proofs/README.md, The facts proof), made on the device
// from People, for one reader, a People profile the person connects with, showing the name on the
// person's ID and nothing else of it. Made from an ID stamp of this app's verifier (its current ID
// key) whose list of facts holds a name: `full_name`, else `first_name` and `last_name`, Didit's names
// for what it read on the document. Made in the proofs' worker, which fetches the facts circuit's two
// files the first time (about 18 MB), then keeps them.
//
// Checking one, by the standard's checkFacts, fetches nothing: the standard carries its checking key.
// It counts when its verifier is this app's, by its current ID key and name; it is from the sender's
// People profile, for the receiver; and it was made at most a day before the connect message that
// carries it, both dates the sender's own word, so a request read days later still counts. A name
// proof names its reader, who can show it to anyone (README.md, Limits).

import type { FactsProofJson, ShownFact } from '@foundationforest/proofs'

import type { Services } from '../config.ts'
import { PEOPLE } from '../markets.ts'
import { about, checkOfStamp } from '../services/verifier.ts'
import { factOf } from './verify.ts'

/** How long before the connect message carrying it a name proof may be made: one day. */
export const NAME_PROOF_DAYS = 1
const DAY_MS = 86_400_000

/** The facts a name proof shows, Didit's names for them: the whole name, else the first and the last. */
export const NAME_FACTS = ['full_name', 'first_name', 'last_name'] as const

/** What a name proof's reader expects of it: the verifier's ID key and name, People's label, the sender's People profile, the reader's own, and the oldest time it takes. */
export type NameExpected = { verifier: string; verifierName: string; label: string; profile: string; to: string; oldest: number }

/** A name proof made from `stamp` with `seed`, from `label`'s profile, showing `show`, for `to`, dated `time`: in the proofs' worker, or on Node's thread in a test. */
export type ProveName = (seed: Uint8Array, stamp: string, label: string, show: ShownFact[], to: string, time: number) => Promise<FactsProofJson>

/** Whether `proof` holds for what its reader expects (checkFacts). */
export type CheckName = (proof: FactsProofJson, expected: NameExpected) => Promise<boolean>

/** The name a proof's facts show: the whole name, else the first and the last; none without either. */
export function nameShownIn(shown: ShownFact[]): string | undefined {
  const of = (name: string) => shown.find((f) => f.name === name)?.value.trim()
  return of('full_name') || [of('first_name'), of('last_name')].filter(Boolean).join(' ') || undefined
}

/** The facts of `stamp` a name proof shows: its whole name alone, else its first and last; none when its list holds neither. */
export function nameFactsOf(stamp: string): ShownFact[] {
  const full = factOf(stamp, 'full_name')
  if (full) return [{ name: 'full_name', value: full }]
  return (['first_name', 'last_name'] as const).flatMap((name) => {
    const value = factOf(stamp, name)
    return value ? [{ name, value }] : []
  })
}

/** Of the stamps the Profiles folder holds, one this app's verifier signed with its current ID key whose list holds a name, with the facts that show it; null with none. */
export async function nameStamp(s: Pick<Services, 'verifier'>, stamps: string[]): Promise<{ stamp: string; show: ShownFact[] } | null> {
  for (const stamp of stamps) {
    if ((await checkOfStamp(s.verifier, stamp)) !== 'id') continue
    const show = nameFactsOf(stamp)
    if (show.length) return { stamp, show }
  }
  return null
}

/** A name proof from People, for the People profile at `to`, dated `time`, from the first stamp with a name; null when none holds one. */
export async function makeNameProof(s: Pick<Services, 'verifier'>, seed: Uint8Array, stamps: string[], to: string, time: number, prove: ProveName): Promise<FactsProofJson | null> {
  const found = await nameStamp(s, stamps)
  return found ? prove(seed, found.stamp, PEOPLE, found.show, to, time) : null
}

/**
 * The name a connect message's proof shows, checked: from `from`'s People profile, for `to`, by this
 * app's verifier's current ID key, made at most a day before `time`, the message's own. Null when it
 * does not check; undefined when it checks and shows no name.
 */
export async function checkedName(s: Pick<Services, 'verifier'>, proof: unknown, message: { from: string; to: string; time: number }, check: CheckName): Promise<string | undefined | null> {
  const a = await about(s.verifier)
  const p = proof as FactsProofJson
  const expected: NameExpected = { verifier: a.id.key, verifierName: a.name, label: PEOPLE, profile: message.from, to: message.to, oldest: message.time - NAME_PROOF_DAYS * DAY_MS }
  if (!(await check(p, expected).catch(() => false))) return null
  return Array.isArray(p.shown) ? nameShownIn(p.shown) : undefined
}
