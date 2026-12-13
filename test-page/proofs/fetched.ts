// A proof's setup files as the proofs page fetches them: through the inside (inside/setups.ts),
// timed from the first request to the last byte, each file's size, and whether the browser's cache
// served it. The app needs only the bytes; the times and the cache are this page's to show.

import { type SetupUrls, fetchSetup } from '../../inside/setups.ts'

/** A file as it came: its size, and whether the browser served it from its cache (undefined where it does not say). */
export type FetchedFile = { bytes: number; fromCache: boolean | undefined }

/** A proof's setup files, fetched: the bytes, how long both took, and each file as it came. */
export type Setup = { artifacts: { wasm: Uint8Array; zkey: Uint8Array }; ms: number; wasm: FetchedFile; zkey: FetchedFile }

/** A proof's two setup files, fetched at once, timed. */
export async function fetchTimed(urls: SetupUrls): Promise<Setup> {
  const began = performance.now()
  const artifacts = await fetchSetup(urls)
  const ms = performance.now() - began
  const file = (url: string, data: Uint8Array): FetchedFile => ({ bytes: data.length, fromCache: fromCache(new URL(url, globalThis.location?.href).href) })
  return { artifacts, ms, wasm: file(urls.wasm, artifacts.wasm), zkey: file(urls.zkey, artifacts.zkey) }
}

/**
 * Did the browser serve this URL from its cache? Its resource timing says so: nothing transferred
 * for a body that is not empty. A browser that keeps no such entry, or no transfer size, does not
 * say.
 */
function fromCache(url: string): boolean | undefined {
  const entry = performance.getEntriesByName(url, 'resource').at(-1) as PerformanceResourceTiming | undefined
  if (!entry || typeof entry.transferSize !== 'number' || !entry.decodedBodySize) return undefined
  return entry.transferSize === 0
}
