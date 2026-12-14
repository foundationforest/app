// Every code a check's refusal can carry, in one list for the screens: the verifier's own, from its
// list (verifier/codes.ts, which ./standard.sh copies from services at the commit in SERVICES); the
// two the verifier adds for age, which the one at SERVICES does not answer yet; and the inside's own
// `bad_answer`. A screen says each code in its own words and never shows it. A code the verifier
// answers that is not in the list still reaches the screens, as itself, marked unknown. See
// README.md, The checks.

import { CODES } from '../verifier/codes.ts'

/** The inside's own code, beside the verifier's and the host's: an answer it cannot use. Neither service answers it. */
export const BAD_ANSWER = 'bad_answer'

/** The codes the verifier adds for a person's age, which the one at SERVICES does not answer yet. */
const AGE = ['under_18', 'face_young'] as const

/** Every code a refusal can carry that the app knows. */
export const CHECK_CODES = [...CODES, ...AGE, BAD_ANSWER] as const

/** A code the app knows. */
export type CheckCode = (typeof CHECK_CODES)[number]

const known: ReadonlySet<string> = new Set(CHECK_CODES)

/** Whether the app knows `code`. */
export const isCheckCode = (code: string): code is CheckCode => known.has(code)

/** A refusal as the screens get it: a code from CHECK_CODES, or one the app does not know, as itself, marked unknown. */
export type Refusal = { code: CheckCode; unknown?: never } | { code: string; unknown: true }

/** `code` as a refusal. */
export const refusalOf = (code: string): Refusal => (isCheckCode(code) ? { code } : { code, unknown: true })
