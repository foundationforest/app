// Proofs on one thread, in the app's own worker. snarkjs, which the standards' verifiers and indexes
// prove with, works on every core by starting workers of its own from a blob: URL (ffjavascript's
// thread manager), and the app's CSP refuses those: worker-src takes the app's own files alone. Only
// /test/proofs lets them start, to time every core beside one thread (vercel.json).
// Where a global has no Worker, snarkjs proves on the thread it is called on, its own code unchanged.
// So the worker that proves takes Worker away from its own global, once, before its first proof.

/** Take Worker away from this global, so snarkjs proves on this thread. Only for a worker that proves: a page that calls it can start no worker after. */
export function oneThread(): void {
  Object.defineProperty(globalThis, 'Worker', { value: undefined, configurable: true, writable: true })
}
