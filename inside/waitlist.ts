// That this device asked to join the waitlist for free face checks (notify.ts, joinWaitlist), so a
// screen can say so afterwards. The one fact, never the email: the service keeps nothing of it either.
// See README.md, What a device keeps.

import type { Shelf } from './appearance.ts'

/** Where the fact is kept, a name of the app's own in the device's storage. */
export const WAITLIST_AT = 'forest-app/waitlist'

/** Whether this device asked to join; false where storage can't be read. */
export function askedToJoin(shelf: Shelf | undefined = globalThis.localStorage): boolean {
  try {
    return shelf?.getItem(WAITLIST_AT) === 'asked'
  } catch {
    return false
  }
}

/** That this device asked, kept. Throws where storage refuses. */
export function keepAskedToJoin(shelf: Shelf | undefined = globalThis.localStorage): void {
  if (!shelf) throw new Error('This browser keeps nothing on the device.')
  shelf.setItem(WAITLIST_AT, 'asked')
}
