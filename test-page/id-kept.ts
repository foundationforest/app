// What the ID check keeps on this device between its steps, in localStorage, since the person leaves
// for Stripe's page and then the check's page, and comes back to a fresh page each time. As inside/README.md
// says (What a device keeps): the step to take next, in the clear, and the passkey that opens the
// rest, its id and kind, not secret, as the first run keeps its own (kept.ts); everything else
// locked with the seed (inside/finished.ts): the check under way, from before Stripe's page opens
// till its finish is kept, and what the finish gave back, till its signatures are kept in the
// Profiles folder and its gift redeemed. Its keys are its own, so it and the first run never touch
// each other's.

import type { IdCheck, Known } from '../inside/index.ts'

/**
 * The check under way, kept locked: the payment, its gift's salt and, once a check opens, its
 * session and its page; the way and country it was last opened on, or picked before paying; and the
 * tries the payment has left, as the verifier said when a check last opened, or before the first as many as it sells, and
 * the strong ones it used, by country.
 */
export type IdRun = { check: IdCheck; url?: string; way: 'photo' | 'strong'; country: string; left: number; strong: Record<string, number> }

/** The step to take next: open a check, finish it, redeem the gift and keep the signatures, keep them, redeem the gift alone, or none, the payment spent. */
export type IdNext = 'open' | 'finish' | 'redeem' | 'keep' | 'gift' | 'spent'

type Kept = { next: IdNext; passkey: Known; run: string; finished: string }
type What = keyof Kept

const AT: Record<What, string> = {
  next: 'forest-test/id/next',
  passkey: 'forest-test/id/passkey',
  run: 'forest-test/id/run',
  finished: 'forest-test/id/finished',
}

/** What is kept as `what`, or null. Something that does not read as JSON is none. */
export function idKept<W extends What>(what: W): Kept[W] | null {
  try {
    return JSON.parse(localStorage.getItem(AT[what]) ?? 'null') as Kept[W] | null
  } catch {
    return null
  }
}

export function idKeep<W extends What>(what: W, value: Kept[W]): void {
  localStorage.setItem(AT[what], JSON.stringify(value))
}

export function idDrop(what: What): void {
  localStorage.removeItem(AT[what])
}

/** Everything the ID check keeps removed. */
export function forgetIdCheck(): void {
  for (const at of Object.values(AT)) localStorage.removeItem(at)
}

export const tries = (n: number) => `${n} ${n === 1 ? 'try' : 'tries'}`

/** The step to press next, from what is kept, with `known`, a sentence on the tries left, once a step on this page has opened them. */
export function idNext(known = ''): string {
  const and = known ? ` ${known}` : ''
  switch (idKept('next')) {
    case null:
      return '1, read the verifier, pick a country and a way, then 2, pay. Nothing is kept from an ID check.'
    case 'open':
      return `3, open the check and go to its page.${and}`
    case 'finish':
      return `4, finish the check once it is done on its page.${and}`
    case 'redeem':
      return '5, redeem the gift, and 6, keep the signatures.'
    case 'keep':
      return '6, keep the signatures.'
    case 'gift':
      return '5, redeem the gift: the signatures are kept.'
    case 'spent':
      return 'Cancel this ID check: its payment opens no check any more. Then 2, pay for a new one.'
  }
}
