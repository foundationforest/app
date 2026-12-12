// A proof's setup files: its witness generator (.wasm) and its proving key (.zkey), committed in the
// standards (verifiers/ and indexes/, proof/<name>/setup/) and served by the app from its own
// address. The inside names no address: the caller passes each file's URL. Both are fetched at once,
// through the browser's own cache, and handed to the proof as bytes, as the standards' `Artifacts`
// take them in a browser.

/** Where a proof's two setup files are. */
export type SetupUrls = { wasm: string; zkey: string }

/** A file as it came: its size, and whether the browser served it from its cache (undefined where it does not say). */
export type FetchedFile = { bytes: number; fromCache: boolean | undefined }

/** A proof's setup files, fetched: the bytes, how long both took, and each file as it came. */
export type Setup = { artifacts: { wasm: Uint8Array; zkey: Uint8Array }; ms: number; wasm: FetchedFile; zkey: FetchedFile }

/** The server did not give a setup file: its URL and status. */
export class SetupNotFetched extends Error {
  readonly url: string
  readonly status: number
  constructor(url: string, status: number) {
    super(`The setup file ${url} answered ${status}.`)
    this.name = 'SetupNotFetched'
    this.url = url
    this.status = status
  }
}

/** Fetch a proof's two setup files at once, timed from the first request to the last byte. */
export async function fetchSetup(urls: SetupUrls): Promise<Setup> {
  const began = performance.now()
  const [wasm, zkey] = await Promise.all([fetchFile(urls.wasm), fetchFile(urls.zkey)])
  const ms = performance.now() - began
  return { artifacts: { wasm: wasm.data, zkey: zkey.data }, ms, wasm: wasm.file, zkey: zkey.file }
}

async function fetchFile(url: string): Promise<{ data: Uint8Array; file: FetchedFile }> {
  const absolute = new URL(url, globalThis.location?.href).href
  const res = await fetch(absolute)
  if (!res.ok) throw new SetupNotFetched(url, res.status)
  const data = new Uint8Array(await res.arrayBuffer())
  return { data, file: { bytes: data.length, fromCache: fromCache(absolute) } }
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
