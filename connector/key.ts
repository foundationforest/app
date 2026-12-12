// The connector's own key: 32 random bytes in DATA_DIR/connector-key, made at its first start and
// readable by its own user only. It signs the requests and locks the codes and tokens it gives out
// (tokens.ts). It opens no row: only a token's secret does.

import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const KEY_FILE = 'connector-key'

/** The key kept in `dataDir`, made there first if there is none. */
export function connectorKey(dataDir: string): Uint8Array {
  const path = join(dataDir, KEY_FILE)
  try {
    writeFileSync(path, randomBytes(32), { flag: 'wx', mode: 0o600 })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
  }
  const key = new Uint8Array(readFileSync(path))
  if (key.length !== 32) throw new Error(`${path} is not a key: it holds ${key.length} bytes, not 32.`)
  return key
}
