// How many threads a proof is made on, and the switches that set them. snarkjs, which the standards'
// verifiers and indexes prove with, works on as many threads as it is told there are cores
// (navigator.hardwareConcurrency, read when its curve is first built, ffjavascript's thread
// manager), each a worker it starts from a blob: URL; the standards' prove() passes it no count.
//
// The rule: up to four, never more than the device's cores; one where the browser says the device
// has less than 4 GB of memory; and one from then on where a run on several threads did not finish
// on this device, or made no proof in its time (fallback.ts). The caller keeps the mark, one bit,
// where it outlives the page (README.md, Proofs): set while a run on several threads is under way,
// cleared when it ends or the page is hidden. Found set at the next start, it means the browser ended
// a run and the page with it, and it stays set, as a run on one thread never touches it. A run that
// stopped because WebAssembly could not get its memory (a RangeError) leaves it set too: on several
// threads again, it would stop again. So does a run whose first proof did not come in its time
// (NoProofInTime), which the call then makes again on one thread.
//
// In Node snarkjs takes its threads from the machine's cores (ffjavascript's own), so none of this
// holds the count there: the rule's number is only reported.

/** Where the caller keeps the mark: set or not. */
export type Mark = { isSet(): boolean; set(on: boolean): void }

/** What the rule reads of a device: its cores, and its memory in GB where the browser says it. */
export type Device = { cores: number; memory?: number }

/** The threads a run takes, and why: a run that did not finish, or not in its time; little memory; or the cores. */
export type Threads = { threads: number; why: 'unfinished' | 'memory' | 'cores' }

/**
 * This device, as the browser tells it: its cores (navigator.hardwareConcurrency), and its memory
 * where the browser says it (navigator.deviceMemory, Chromium's browsers alone, rounded to a power
 * of two and 8 at most).
 */
export function thisDevice(): Device {
  const nav = globalThis.navigator as (Navigator & { deviceMemory?: unknown }) | undefined
  const memory = nav?.deviceMemory
  return { cores: nav?.hardwareConcurrency || 1, ...(typeof memory === 'number' && { memory }) }
}

/** The threads a run takes on `device`, the mark set or not. */
export function provingThreads(marked: boolean, device: Device = thisDevice()): Threads {
  if (marked) return { threads: 1, why: 'unfinished' }
  if (device.memory !== undefined && device.memory < 4) return { threads: 1, why: 'memory' }
  return { threads: Math.max(1, Math.min(4, device.cores)), why: 'cores' }
}

/** A run on several threads whose first proof did not come in its time (fallback.ts): ended, the mark left set. */
export class NoProofInTime extends Error {
  constructor(ms: number) {
    super(`No proof came on several threads in ${ms / 1000} s.`)
    this.name = 'NoProofInTime'
  }
}

/**
 * `run` on `threads` threads, the mark set while it runs on several: cleared when it ends, or when
 * the page is hidden; left by a RangeError, and set by NoProofInTime even where the page was hidden.
 */
export async function underWay<T>(mark: Mark, threads: number, run: () => Promise<T>): Promise<T> {
  if (threads === 1) return run()
  const hidden = () => mark.set(false)
  mark.set(true)
  globalThis.addEventListener?.('pagehide', hidden)
  try {
    const value = await run()
    mark.set(false)
    return value
  } catch (err) {
    if (err instanceof NoProofInTime) mark.set(true)
    else if (!(err instanceof RangeError)) mark.set(false)
    throw err
  } finally {
    globalThis.removeEventListener?.('pagehide', hidden)
  }
}

/**
 * Proofs on one thread: Worker taken away from this global, once, before the first proof, so
 * snarkjs proves on the thread it is called on, its own code unchanged. Better than snarkjs's own
 * singleThread option, which the standards' prove() does not pass in any case: with it, ffjavascript
 * builds the curve, its WebAssembly, again for every proof, as it keeps only a curve built for
 * threads (buildBn128). Here it is built once, and every proof after uses it. Only for a worker that
 * proves: a page that calls it can start no worker after.
 */
export function oneThread(): void {
  Object.defineProperty(globalThis, 'Worker', { value: undefined, configurable: true, writable: true })
}

/** Have snarkjs prove on at most `most` threads, never more than the device's cores; the count it will start. Only for a worker that proves, before its first proof. */
export function threads(most: number): number {
  const count = Math.max(1, Math.min(most, navigator.hardwareConcurrency || 1))
  Object.defineProperty(navigator, 'hardwareConcurrency', { value: count, configurable: true })
  return count
}
