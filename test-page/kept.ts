// What the first run keeps on this device between its steps, in localStorage, since the person leaves
// for the check's page and comes back to a fresh page. As inside/README.md says (What a device keeps): the
// check under way, its session and its gift's salt, kept before its page opens; once it is finished,
// what it gave back, locked (inside/finished.ts), since its facts list holds the face's numbers and
// its signature the person's number at the verifier; and the passkey the run uses, its id and kind,
// which are not secret: the check was opened for that seed's number, so coming back asks for that
// passkey alone. All of it stays until the run ends, when the signature is kept in the Profiles
// folder, or until the person forgets the run: the check too, since the verifier gives the same
// signature and the same ticket again within the hour after it first signed.

import type { FaceCheck, Known } from '../inside/index.ts'

type Kept = { passkey: Known; check: FaceCheck; finished: string }
type What = keyof Kept

const AT: Record<What, string> = {
  passkey: 'forest-test/run/passkey',
  check: 'forest-test/run/check',
  finished: 'forest-test/run/finished',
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

/** Whether a run is kept: a check under way, or a finished one. The passkey alone is none. */
export const keepsARun = () => kept('check') !== null || kept('finished') !== null

/** Everything the run keeps removed: at its end, or when the person forgets it. */
export function forgetRun(): void {
  for (const at of Object.values(AT)) localStorage.removeItem(at)
}

/** The step to press next, from what is kept. A finished check is locked, so whether its gift is redeemed shows only once it is opened. */
export function next(): string {
  if (kept('finished')) return '4, redeem the gift (if one is left), 5, start the Profiles folder (if it is not started), then 6, keep the signature'
  if (kept('check')) return '3, finish the check'
  return '1, read the verifier: nothing is kept from a run'
}
