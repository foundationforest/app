// The browser test's harness: the inside's key functions and the standards' entries, run in
// Chromium through shared.ts, the same code the Node side runs, so the two can be compared.

import { entriesChecked, entriesMade, summary } from './shared.ts'

const shared = { summary, entriesMade, entriesChecked }
export type Shared = typeof shared
;(globalThis as unknown as { shared: Shared }).shared = shared
document.title = 'ready'
