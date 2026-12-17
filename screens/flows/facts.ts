// Facts from the person's ID check, shown in a conversation as a proof made for the other member
// alone (inside/reader-proofs.ts): only their first name, full name and nationality, and only the
// ones the check signed; never a document number, a personal number, an address or a birth date. And
// a proof the other member sent, checked by itself when the conversation opens: a fact shows only
// once its check says it holds.

import { type Message, type Opened, type Speaker, checkMessageProofs, keptSignatures, makeFactsProofFor, trustedOf } from '../../inside/index.ts'
import { countries } from '../../test-page/countries.ts'
import { mark } from '../../test-page/mark.ts'
import { SETUPS } from '../../test-page/setups.ts'
import { HOSTS } from '../config.ts'
import { theOffer } from './checks.ts'
import { otherOf } from './names.ts'
import { say } from './talk.ts'

/** A fact from the ID check, by the verifier's name for it and its value (the inside does not name the type). */
export type ShownFact = Parameters<typeof makeFactsProofFor>[3][number]

/** The facts a person may show, by the verifier's names for them, in the order the sheet lists them. */
const OFFERED = ['first_name', 'full_name', 'nationality'] as const

const LABELS: { readonly [name: string]: string } = { first_name: 'First name', full_name: 'Full name', nationality: 'Nationality' }

/** A fact's label: the app's words for the three it offers, else the verifier's name in words. */
export const factLabel = (name: string): string => LABELS[name] ?? name.charAt(0).toUpperCase() + name.slice(1).replaceAll('_', ' ')

/** A fact's value as a person reads it: a nationality by its country's name, the rest as signed. */
export function factValue(f: ShownFact): string {
  if (f.name !== 'nationality') return f.value
  const code = f.value.toUpperCase()
  if (code.length === 2) return new Intl.DisplayNames(['en'], { type: 'region', fallback: 'code' }).of(code) ?? f.value
  return countries().find((c) => c.code === code)?.name ?? f.value
}

/** The facts the person's ID check signed that they may show, with the key that signed them; null with no ID check kept. */
export async function factsToShow(seed: Uint8Array): Promise<{ key: string; facts: ShownFact[] } | null> {
  const offer = await theOffer()
  const kept = await keptSignatures(seed, HOSTS)
  for (const key of [offer.strong.key, offer.id.key]) {
    for (const { signature } of kept.filter((k) => k.signature.key === key && k.signature.factList)) {
      const facts = OFFERED.flatMap((name) =>
        signature
          .factList!.filter((f) => f.name === name)
          .slice(0, 1)
          .map(({ name, value }) => ({ name, value })),
      )
      if (facts.length) return { key, facts }
    }
  }
  return null
}

/** A proof of `show`, under `key`, made for the other member of `c` alone, sent as a message. */
export async function sendFacts(seed: Uint8Array, label: string, me: Speaker, c: Opened, key: string, show: readonly ShownFact[]): Promise<void> {
  const proof = await makeFactsProofFor(seed, label, { key, to: otherOf(c, me.folder) }, show, { setup: SETUPS.facts, mark, profiles: HOSTS })
  await say(seed, label, me, c, proof)
}

/**
 * The line under a proof in the person's own message, saying what it showed: "You showed your first
 * name and nationality". Their own message, written with their own keys, so its facts are read as
 * sent, with nothing to check. One that names no facts (a verification proof) was a proof sent.
 */
export function ownProofLine(m: Message): string {
  const shown = m.unchecked.factsProof?.['shown']
  if (!Array.isArray(shown)) return 'You sent a proof'
  const names = shown.flatMap((f: unknown) => {
    const name = typeof f === 'object' && f !== null ? (f as { name?: unknown }).name : undefined
    return typeof name === 'string' ? [factLabel(name).toLowerCase()] : []
  })
  if (!names.length) return 'You sent a proof'
  return `You showed your ${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`}`
}

/** Whether a message carries a proof to check. */
export const hasProof = (m: Message): boolean => m.unchecked.factsProof !== undefined || m.unchecked.verificationProof !== undefined

/** A received proof as the thread shows it: being checked, holding with its check's kind and the facts it shows, or not, with why. */
export type ProofSeen = { state: 'checking' } | { state: 'holds'; check: 'face' | 'ID'; facts: ShownFact[] } | { state: 'not'; why: string }

/** Why a proof does not hold, in words. */
const WHY: { readonly [why: string]: string } = {
  'does not hold': 'It does not check.',
  'another reader': 'It was made for someone else.',
  'too old': 'It was made long before its message.',
  'too late': 'It was made after its message.',
  untrusted: 'It is signed with a key Forest does not know.',
  'unknown version': 'It is from a newer app. Update Forest to check it.',
}

/** The proof in `m`, the other member's message in `c`, checked now for the profile `me`. */
export async function checkProof(c: Opened, me: string, m: Message): Promise<ProofSeen> {
  const offer = await theOffer()
  const proofs = await checkMessageProofs({ folder: me }, c, m, trustedOf(offer))
  const p = proofs.find((x) => x.field === 'factsProof') ?? proofs[0]
  if (!p) return { state: 'not', why: WHY['does not hold']! }
  if (!p.holds) return { state: 'not', why: WHY[p.why] ?? 'It cannot be checked in this conversation.' }
  // Our ID and strong keys are an ID check; our face key and the test people's (test-people.ts) a face check.
  return { state: 'holds', check: p.key === offer.id.key || p.key === offer.strong.key ? 'ID' : 'face', facts: p.shown }
}
