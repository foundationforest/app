// How many threads a proving run takes on this device, and the mark the caller keeps while one runs.
// snarkjs proves on as many threads as it is told there are cores (threads.ts). The app proves on up
// to four, never more than the device's cores, and on one where four could be more than the device
// holds: where the browser says it has 4 GB of memory or less, and, from then on, where a proving
// run did not finish on it. No browser tells a page how close a proof comes to its memory (README.md,
// Limits): a run the browser ended, taking the page with it, is the one sign there is.
//
// The caller keeps the mark, as text: the main way, the browser's local storage. `under way` while a
// run runs, removed when it ends; `one thread` once a run did not finish, for good. A run that ended
// because WebAssembly could not get its memory (a RangeError), or whose worker stopped without
// answering (ProverStopped, prover.ts), did not finish either.

/** Where the caller keeps the mark: its text, or null for none. */
export type Mark = { kept(): string | null; keep(text: string | null): void }

/** What the rule reads of a device: its cores, and its memory in GB where the browser says it. */
export type Device = { cores: number; memory?: number }

/** The mark while a run is under way. */
export const UNDER_WAY = 'under way'
/** The mark once a run on this device did not finish: one thread from then on. */
export const ONE_THREAD = 'one thread'
/** The most threads the app proves on. */
export const MOST_THREADS = 4
/** At or below this memory, in GB as the browser says it, the device proves on one thread. */
export const LITTLE_MEMORY = 4

/**
 * This device, as the browser tells it: its cores (navigator.hardwareConcurrency), and its memory
 * where the browser says it (navigator.deviceMemory, Chromium's browsers alone, rounded to a power of
 * two and 8 at most).
 */
export function thisDevice(): Device {
  const nav = globalThis.navigator as (Navigator & { deviceMemory?: unknown }) | undefined
  const memory = nav?.deviceMemory
  return { cores: nav?.hardwareConcurrency || 1, ...(typeof memory === 'number' && { memory }) }
}

/**
 * The threads a proving run takes: one where any mark is kept, since a run leaves one only when it
 * did not finish, or where the device says it has 4 GB of memory or less; else up to four, never
 * more than its cores.
 */
export function provingThreads(mark: string | null, device: Device = thisDevice()): number {
  if (mark !== null) return 1
  if (device.memory !== undefined && device.memory <= LITTLE_MEMORY) return 1
  return Math.max(1, Math.min(MOST_THREADS, device.cores))
}

/** A run starts: `under way` kept, or `one thread` where a mark was left already. */
export function runStarts(mark: Mark): void {
  mark.keep(mark.kept() === null ? UNDER_WAY : ONE_THREAD)
}

/** Whether a run stopped for want of memory: WebAssembly got none (RangeError), or its worker stopped without answering. */
const forMemory = (err: unknown): boolean => err instanceof RangeError || (err as Error | undefined)?.name === 'ProverStopped'

/** A run ended, on `err` if it failed: the mark removed, unless it says one thread already or the run stopped for want of memory. */
export function runEnds(mark: Mark, err?: unknown): void {
  if (mark.kept() === ONE_THREAD) return
  mark.keep(forMemory(err) ? ONE_THREAD : null)
}
