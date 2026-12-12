// Proofs on a few threads. In a browser snarkjs starts one thread for each core the browser tells
// (navigator.hardwareConcurrency), read when its curve is first built (ffjavascript's thread
// manager); the standards' prove() passes it no count. So the worker that proves tells snarkjs
// fewer cores, once, before its first proof: at most the count it is given, and never more than the
// device has. The threads are workers started from blob: URLs, which the app's one policy lets
// start (vercel.json). How many a run takes is the rule's (inside/proving.ts); one thread, without
// them, is oneThread (inside/one-thread.ts).

/** Have snarkjs prove on at most `most` threads, never more than the device's cores; the count it will start. Only for a worker that proves, before its first proof. */
export function threads(most: number): number {
  const count = Math.max(1, Math.min(most, navigator.hardwareConcurrency || 1))
  Object.defineProperty(navigator, 'hardwareConcurrency', { value: count, configurable: true })
  return count
}
