// How many threads a proof is made on, and the switches that set them. snarkjs, which the standards'
// verifiers and indexes prove with, works on as many threads as it is told there are cores
// (navigator.hardwareConcurrency, read when its curve is first built, ffjavascript's thread
// manager), each a worker it starts from a blob: URL; the standards' prove() passes it no count.
//
// The rule: up to four, never more than the device's cores; one in WebKit, Safari and every browser
// on an iPhone or iPad, where a run on two threads was seen never to finish its first proof while one
// thread made all five in 35 s; one where the browser says the device has less than 4 GB of memory;
// and one from then on where a run on several threads did not finish
// on this device. The caller keeps the mark, one bit, where it outlives the page (README.md, Proofs):
// set while a run on several threads is under way, cleared when it ends or the page is hidden. Found
// set at the next start, it means the browser ended a run and the page with it, and it stays set, as
// a run on one thread never touches it. A run that stopped because WebAssembly could not get its
// memory (a RangeError) leaves it set too: on several threads again, it would stop again.
//
// In Node snarkjs takes its threads from the machine's cores (ffjavascript's own), so none of this
// holds the count there: the rule's number is only reported.

/** Where the caller keeps the mark: set or not. */
export type Mark = { isSet(): boolean; set(on: boolean): void }

/** What the rule reads of a device: its cores, its memory in GB where the browser says it, and whether the browser is WebKit. */
export type Device = { cores: number; memory?: number; webkit?: boolean }

/** The threads a run takes, and why: a run that did not finish, WebKit, little memory, or the cores. */
export type Threads = { threads: number; why: 'unfinished' | 'webkit' | 'memory' | 'cores' }

/**
 * Whether a user agent is WebKit's: Safari, and every browser on an iPhone or iPad, which Apple has
 * run on WebKit (Chrome there says CriOS, Firefox FxiOS, Edge EdgiOS). Chromium's browsers say
 * AppleWebKit too, for old sites, but also Chrome/ or Chromium/, which WebKit's never do.
 */
export function isWebKit(userAgent: string): boolean {
  return /AppleWebKit\//.test(userAgent) && !/\b(Chrome|Chromium|HeadlessChrome)\//.test(userAgent)
}

/**
 * This device, as the browser tells it: its cores (navigator.hardwareConcurrency), its memory where
 * the browser says it (navigator.deviceMemory, Chromium's browsers alone, rounded to a power of two
 * and 8 at most), and whether it is WebKit, by its user agent.
 */
export function thisDevice(): Device {
  const nav = globalThis.navigator as (Navigator & { deviceMemory?: unknown }) | undefined
  const memory = nav?.deviceMemory
  const webkit = typeof nav?.userAgent === 'string' && isWebKit(nav.userAgent)
  return { cores: nav?.hardwareConcurrency || 1, ...(typeof memory === 'number' && { memory }), ...(webkit && { webkit }) }
}

/** The threads a run takes on `device`, the mark set or not. */
export function provingThreads(marked: boolean, device: Device = thisDevice()): Threads {
  if (marked) return { threads: 1, why: 'unfinished' }
  if (device.webkit) return { threads: 1, why: 'webkit' }
  if (device.memory !== undefined && device.memory < 4) return { threads: 1, why: 'memory' }
  return { threads: Math.max(1, Math.min(4, device.cores)), why: 'cores' }
}

/** `run` on `threads` threads, the mark set while it runs on several: cleared when it ends, or when the page is hidden, but left by a RangeError. */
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
    if (!(err instanceof RangeError)) mark.set(false)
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
