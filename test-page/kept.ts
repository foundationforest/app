// What the first run keeps on this device between its steps, in localStorage, since the person leaves
// for the check's page and comes back to a fresh page. As README.md says (The checks): the check under
// way, kept before its page opens; then what finishing gave back, the signature and the gift. Each is
// removed once it is no longer needed: the check once finished, the gift once redeemed, the
// signature once kept. Beside them, the passkey the run uses, its id and kind, which are not secret:
// the check was opened for that seed's number, so coming back asks for that passkey alone. It goes
// with the last of the others.

import type { FaceCheck, Known, Ticket, VerifierSignature } from '../inside/index.ts'

type Kept = { passkey: Known; check: FaceCheck; signature: VerifierSignature; gift: Ticket }
type What = keyof Kept

const AT: Record<What, string> = {
  passkey: 'forest-test/run/passkey',
  check: 'forest-test/run/check',
  signature: 'forest-test/run/signature',
  gift: 'forest-test/run/gift',
}

/** What is kept as `what`, or null. Something that does not read as JSON is none. */
export function kept<W extends What>(what: W): Kept[W] | null {
  try {
    return JSON.parse(localStorage.getItem(AT[what]) ?? 'null') as Kept[W] | null
  } catch {
    return null
  }
}

export function keep<W extends What>(what: W, value: Kept[W]): void {
  localStorage.setItem(AT[what], JSON.stringify(value))
}

/** `what` removed, and the run's passkey with it once nothing else is kept. */
export function drop(what: Exclude<What, 'passkey'>): void {
  localStorage.removeItem(AT[what])
  if (!kept('check') && !kept('signature') && !kept('gift')) localStorage.removeItem(AT.passkey)
}

/** The step to press next, from what is kept. */
export function next(): string {
  if (kept('check')) return '3, finish the check'
  if (kept('gift')) return '4, redeem the gift'
  if (kept('signature')) return '5, start the Profiles folder (if it is not started), then 6, keep the signature'
  return '1, read the verifier: nothing is kept from a run'
}
