// What a device keeps of the person's, locked: one text for each use, as JSON locked with the
// standard's lockWith under a key HKDF makes from the seed alone and the use's own text. Any device
// holding the seed opens it; nothing else does. A finished check (finished.ts) and the credits part
// (credits.ts) each lock with their own text. See README.md, What a device keeps.

import { KEY_LENGTH, hkdf, lockWith, openWith } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

/** A locked text that does not open with this seed and this use's text: another passkey's seed locked it, or it changed. */
export class NotOpened extends Error {
  constructor(what: string) {
    super(`What this device keeps of ${what} does not open with this passkey's seed: another passkey's locked it, or it changed.`)
    this.name = 'NotOpened'
  }
}

/**
 * The key for one use, from the seed alone. `text` is the use's own, and its bytes never change,
 * whatever its words become: a text locked with the key it gives must open again on any device,
 * after any update.
 */
const keyOf = (seed: Uint8Array, text: string) => hkdf(seed, text, KEY_LENGTH)

/** `value` as one locked text for the device to keep: its JSON, locked with the seed's key for `text`, in base64url. */
export async function lockOnDevice(seed: Uint8Array, text: string, value: unknown): Promise<string> {
  return base64urlnopad.encode(await lockWith(await keyOf(seed, text), new TextEncoder().encode(JSON.stringify(value))))
}

/** A locked text opened again with the seed and the use's text that locked it; NotOpened, naming `what`, with any other, or once changed. */
export async function openOnDevice(seed: Uint8Array, text: string, locked: string, what: string): Promise<unknown> {
  let bytes: Uint8Array
  try {
    bytes = await openWith(await keyOf(seed, text), base64urlnopad.decode(locked))
  } catch {
    throw new NotOpened(what)
  }
  return JSON.parse(new TextDecoder().decode(bytes))
}
