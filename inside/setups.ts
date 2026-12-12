// A proof's setup files: its witness generator (.wasm) and its proving key (.zkey), committed in the
// standards (verifiers/ and indexes/, proof/<name>/setup/) and served by the app from its own
// address. The inside names no address: the caller passes each file's URL. Both are fetched at once,
// through the reach given, and handed to the proof as bytes, as the standards' `Artifacts` take them
// in a browser. How long they took, and whether a cache served them, are the proofs page's own
// (test-page/proofs/fetched.ts).

import type { Reach } from './send.ts'

/** Where a proof's two setup files are. */
export type SetupUrls = { wasm: string; zkey: string }

/** A proof's two setup files, their bytes. */
export type SetupBytes = { wasm: Uint8Array; zkey: Uint8Array }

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

/** A proof's two setup files, fetched at once through `reach`. */
export async function fetchSetup(urls: SetupUrls, reach: Reach = {}): Promise<SetupBytes> {
  const [wasm, zkey] = await Promise.all([fetchFile(urls.wasm, reach), fetchFile(urls.zkey, reach)])
  return { wasm, zkey }
}

async function fetchFile(url: string, reach: Reach): Promise<Uint8Array> {
  const res = await (reach.fetch ?? fetch)(new URL(url, globalThis.location?.href).href)
  if (!res.ok) throw new SetupNotFetched(url, res.status)
  return new Uint8Array(await res.arrayBuffer())
}
