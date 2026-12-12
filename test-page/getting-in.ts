// Getting in, in words a person acts on, in the words the real Start will use: "I already use
// Forest" asks for the passkey this device used, or opens the browser's own window when it knows
// none; "I'm new here" makes one. One line under the two buttons always says where the person
// stands: no passkey in use yet and which button to tap, the passkey in use, or why the last try
// failed. A second line gives the inside's error name and code, for whoever reads the test.

import { BackupNotFound, BackupRemoved, CannotReach, InAppBrowser, type Known, MadeBeforeRebuild, MadeNotOpened, NoAnswer, NoKind, NoPrf, OldBrowser, SameManager } from '../inside/index.ts'
import { Plain, errorName } from './steps.ts'

export const USE = 'I already use Forest'
export const NEW = "I'm new here"

/** No passkey in use: which button to tap. */
export const NONE = `No passkey in use yet. Tap ${USE} if you have a Forest passkey, or ${NEW} to make one.`

/** A step pressed with no passkey in use: the same line, pointing at the two buttons. */
export class NoPasskeyYet extends Plain {
  constructor() {
    super(`${NONE} Both are at the top of this page.`)
    this.name = 'NoPasskeyYet'
  }
}

/** Where the person stands with `k` in use, or with none. */
export function standing(k: Known | null): string {
  if (!k) return NONE
  const id = `${k.id.slice(0, 8)}…`
  return k.kind === 'main' ? `Your main passkey is in use (${id}).` : `A backup passkey is in use (${id}).`
}

/** Why a try failed, as a sentence a person acts on; null where the page has none. */
function sentenceFor(err: unknown): string | null {
  if (err instanceof MadeBeforeRebuild) return `This passkey is from the old app and no longer works. Tap ${NEW} to make a new one.`
  if (err instanceof NoAnswer) return `Nothing happened: the window closed with no passkey. Try again, or tap ${NEW} if you have no Forest passkey yet.`
  if (err instanceof MadeNotOpened) return `Your new passkey was made, but it did not open. Tap ${USE} to open it.`
  if (err instanceof SameManager) return `This password manager already keeps your Forest passkey. Tap ${USE} to use it.`
  if (err instanceof NoPrf) return err.made ? `This password manager cannot keep a Forest passkey. Tap ${NEW} again and save it in another one.` : 'This password manager cannot open a Forest passkey. Try again from another password manager or device.'
  if (err instanceof NoKind) return `This passkey is not one Forest can use. Tap ${NEW} to make a new one.`
  if (err instanceof InAppBrowser) return 'This page is open inside another app, where passkeys cannot work. Open it in your browser.'
  if (err instanceof OldBrowser) return 'This browser cannot use a Forest passkey. Update it, or open this page in another browser.'
  if (err instanceof BackupRemoved) return `This backup was removed. Tap ${USE} and pick your main passkey or another backup.`
  if (err instanceof BackupNotFound) return `No host holds this backup. Tap ${USE} and pick your main passkey.`
  if (err instanceof CannotReach) return 'The hosts could not be reached to open this backup. Check your connection and try again.'
  return null
}

/** The two lines for a failed try: the sentence, and the inside's error name and code; for an error with no sentence, its message too. */
export function failed(err: unknown): { line: string; detail: string } {
  const line = sentenceFor(err)
  return line ? { line, detail: errorName(err) } : { line: 'That did not work. Try again; the line below says what stopped it.', detail: `${errorName(err)}: ${(err as Error).message}` }
}
