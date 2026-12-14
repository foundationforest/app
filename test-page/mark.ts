// The inside's mark, as the test page keeps it: one bit, set while a run on several threads is under
// way (inside/threads.ts), in localStorage, so a run the browser ended proves on one thread from
// then on. The verified profile's proofs (verified.ts) and a name shown with an ask in People
// (people.ts) both prove with it.

import type { Mark } from '../inside/index.ts'

/** Where the mark is kept: there or not. */
const MARK_AT = 'forest-test/proving'

/** The inside's mark, in this browser's local storage. */
export const mark: Mark = {
  isSet: () => localStorage.getItem(MARK_AT) !== null,
  set: (on) => (on ? localStorage.setItem(MARK_AT, 'set') : localStorage.removeItem(MARK_AT)),
}
