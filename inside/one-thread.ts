// Proofs on one thread, in the app's own worker. snarkjs, which the standards' verifiers and indexes
// prove with, works on several threads by starting workers of its own from a blob: URL
// (ffjavascript's thread manager), as many as it is told there are cores (inside/threads.ts). One
// thread is the app's way where more could be more than the device holds (inside/proving.ts), and
// for checking a proof, which needs no more.
// Where a global has no Worker, snarkjs proves on the thread it is called on, its own code unchanged.
// So the worker that proves takes Worker away from its own global, once, before its first proof.
// Better than snarkjs's own singleThread option, which the standards' prove() does not pass in any
// case: with it, ffjavascript builds the curve, its WebAssembly, again for every proof, as it keeps
// only a curve built for threads (buildBn128). Here the curve is built once, for the worker's first
// proof, and every proof after it uses it.

/** Take Worker away from this global, so snarkjs proves on this thread. Only for a worker that proves: a page that calls it can start no worker after. */
export function oneThread(): void {
  Object.defineProperty(globalThis, 'Worker', { value: undefined, configurable: true, writable: true })
}
