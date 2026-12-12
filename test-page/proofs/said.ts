// What the proofs page and its worker share: what the worker tells the page, the setups it is
// handed, and how a time is written. Nothing here loads the proving code, so the page's own thread
// never does.

import type { SetupUrls } from '../../inside/setups.ts'

/** The four setups, by the proof that uses them. */
export type Setups = Record<'verification' | 'facts' | 'reports' | 'trust', SetupUrls>

/** What the worker tells the page: it is ready; a line of the run, said again when its step ends; the run's end; or what failed or was refused. */
export type Said = { ready: true } | { at: number; text: string } | { done: { ms: number; checked: boolean } } | { failed: string } | { refused: string }

/** A time: in ms below a second, in seconds above. */
export const time = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`)
