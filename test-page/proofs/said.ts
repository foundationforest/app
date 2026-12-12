// What the proofs page and its worker share: what each tells the other, the setups the worker is
// handed, and how a time is written. Nothing here loads the proving code, so the page's own thread
// never does.

import type { SetupUrls } from '../../inside/setups.ts'

/** The four setups, by the proof that uses them. */
export type Setups = Record<'verification' | 'facts' | 'reports' | 'trust', SetupUrls>

/**
 * What the page tells the worker: make the proofs, on this many threads (one is the app's way, on
 * the worker's own thread; more are snarkjs's own); or write and take in two lists of this many lines.
 */
export type Told = { setups: Setups; threads: number } | { lines: number }

/**
 * What the worker tells the page: it is ready; a row of the run, its name and what it shows, said
 * as its step starts and again when it ends; the run's end; or what failed or was refused.
 */
export type Said = { ready: true } | { at: number; name: string; shows: string } | { done: { checked: boolean } } | { failed: string } | { refused: string }

/** A time: in ms below a second, in seconds above. */
export const time = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`)

/** A count of lines, as people read it: 10,000. */
export const count = (n: number) => n.toLocaleString('en-US')
