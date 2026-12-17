// What went wrong, in a sentence a person acts on. The inside's errors keep their names and codes;
// the screens never show a code, only these words. Anything with no words of its own says one
// quiet line, and the error goes to the console for whoever looks.

import {
  BackupNotFound,
  BackupRemoved,
  CannotReach,
  EmailsOn,
  FeedbackRefused,
  HostSaid,
  InAppBrowser,
  ListingRefused,
  MadeBeforeRebuild,
  MadeNotOpened,
  NoAnswer,
  NoKind,
  NoPrf,
  NotAsked,
  NotAnswered,
  NotTaken,
  NotifySaid,
  OldBrowser,
  SameManager,
  UnknownEmails,
  VerifierSaid,
} from '../inside/index.ts'

/** Words the screens wrote themselves, shown as they are. */
export class Said extends Error {}

export const SOMETHING = 'Something went wrong. Try again.'

/** A check's refusal, by the verifier's code, in words. */
export function refusalWords(code: string | undefined): string {
  if (code === 'bad_return_url') return 'Checks open only on app.forest.foundation. Open Forest there to get verified.'
  if (code === 'not_approved') return 'Your check is not finished yet. Finish it on its page, then come back.'
  if (code === 'expired') return 'That check ran out of time. Start a new one.'
  if (code === 'known_face' || code === 'known_person') return 'You are verified already with another passkey. Use that one.'
  if (code === 'nothing_to_delete') return "There's no face of yours to delete."
  return 'The check did not pass. Try again.'
}

export function sentence(err: unknown): string {
  if (err instanceof Said) return err.message
  if (err instanceof NoAnswer) return 'Nothing was picked. Try again.'
  if (err instanceof MadeBeforeRebuild) return 'This passkey is from the old app and no longer works. Pick another one, or make a new one.'
  if (err instanceof MadeNotOpened) return 'Your new passkey was made but did not open. Tap I already use Forest to open it.'
  if (err instanceof SameManager) return 'This password manager already keeps your Forest passkey. Tap I already use Forest to use it.'
  if (err instanceof NoPrf) return 'This browser or password manager cannot keep a Forest passkey. Try another password manager or device.'
  if (err instanceof NoKind) return 'This passkey is not one Forest can use. Pick another one.'
  if (err instanceof InAppBrowser) return 'This page is open inside another app, where passkeys cannot work. Open it in your browser.'
  if (err instanceof OldBrowser) return 'This browser cannot use a Forest passkey. Update it, or use another browser.'
  if (err instanceof BackupRemoved) return 'This backup was removed. Pick your main passkey or another backup.'
  if (err instanceof BackupNotFound) return 'No host holds this backup. Pick your main passkey.'
  // Every host said no: it was reached, and nothing changed.
  if (err instanceof NotTaken && err.known) return 'Forest could not do that. Try again later.'
  if (err instanceof CannotReach || err instanceof NotAnswered || err instanceof NotTaken) return 'Forest could not be reached. Check your connection and try again.'
  if (err instanceof VerifierSaid) return refusalWords(err.code)
  if (err instanceof NotAsked || err instanceof EmailsOn || err instanceof UnknownEmails) return err.message
  // A listing, a photo or a review refused before anything was sent: the inside's own words say why.
  if (err instanceof ListingRefused || err instanceof FeedbackRefused) return err.message
  if (err instanceof NotifySaid) return err.status >= 500 ? 'Forest could not be reached. Try again.' : 'Forest could not do that. Try again later.'
  if (err instanceof HostSaid) return err.status >= 500 ? 'Forest could not be reached. Try again.' : 'Forest could not do that. Try again later.'
  console.error(err)
  return SOMETHING
}
