// What the proofs page and its worker share: what each tells the other, the setups the worker is
// handed, and how a time is written. Nothing here loads the proving code, so the page's own thread
// never does.

import type { SetupUrls } from '../../inside/setups.ts'

/** The four setups, by the proof that uses them. */
export type Setups = Record<'verification' | 'facts' | 'reports' | 'trust', SetupUrls>

/** How a run proves: on one thread, as the app does, or on every core, with snarkjs's own threads. */
export type Cores = 'one' | 'all'

/** What the page tells the worker: make the proofs, this way; or the memory is read, go on. */
export type Told = { setups: Setups; cores: Cores } | { measured: true }

/**
 * What the worker tells the page: it is ready; a row of the run, its name and what it shows, said
 * again when its step ends; read the memory now, into that row, and say when; the run's end; or
 * what failed or was refused.
 */
export type Said = { ready: true } | { at: number; name: string; shows: string } | { measure: number } | { done: { checked: boolean } } | { failed: string } | { refused: string }

/** A time: in ms below a second, in seconds above. */
export const time = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`)
