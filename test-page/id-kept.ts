// What the ID check keeps on this device between its steps, in localStorage, since the person leaves
// for Stripe's page and then the check's page, and comes back to a fresh page each time. As README.md
// says (What a device keeps): before Stripe's page opens, the payment, its gift's salt, the way and
// country picked and the tries the payment has left; once a check opens, its session; once it is
// finished, what it gave back, locked (inside/finished.ts); and the passkey it uses, its id and kind,
// not secret, as the first run keeps its own (kept.ts). Its keys are its own, so it and the first run
// never touch each other's. All of it stays until the signatures are kept in the Profiles folder, or
// the payment is cancelled, or is over with nothing more to get from it.

import type { IdCheck, Known } from '../inside/index.ts'

/** The check under way: the payment, its salt and, once a check opens, its session; the way and country picked before paying; the tries its payment has left. */
export type IdRun = { check: IdCheck; way: 'photo' | 'strong'; country: string; left: number }

type Kept = { passkey: Known; run: IdRun; finished: string }
type What = keyof Kept

const AT: Record<What, string> = {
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

/** Whether an ID check is kept: a payment, or a finished check. The passkey alone is none. */
export const keepsAnIdCheck = () => idKept('run') !== null || idKept('finished') !== null

/** Everything the ID check keeps removed. */
export function forgetIdCheck(): void {
  for (const at of Object.values(AT)) localStorage.removeItem(at)
}

const tries = (n: number) => `${n} ${n === 1 ? 'try' : 'tries'}`

/** The step to press next, from what is kept, and the tries the payment has left: one or two sentences. */
export function idNext(): string {
  if (idKept('finished')) return '5, redeem the gift (if one is left), then 6, keep the signatures.'
  const run = idKept('run')
  if (!run) return '1, read the verifier, pick a country and a way, then 2, pay. Nothing is kept from an ID check.'
  if (run.check.sessionId) return `4, finish the check. This payment has ${tries(run.left)} left after this one.`
  if (run.left > 0) return `3, open the check and go to its page. This payment has ${tries(run.left)} left.`
  return 'Cancel this ID check: its payment has no try left. Then 2, pay for a new one.'
}
