// The connector's one table: a row for each connection, in one SQLite file under DATA_DIR, as the
// host and the verifier keep theirs. A row holds its id, when it came, whether a token was given for
// it, the proof that ends it, and what the app locked: the profiles it shares, which only the row's
// secret opens, and that secret is only in the AI app's token. So the file alone opens nothing.
//
// A row no token was given for goes after 10 minutes. Deleted bytes are overwritten (secure_delete),
// so a row that went leaves nothing in the file. The file is its own user's alone, as the key is.

import { chmodSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

/** How long a row waits for its token before it goes. */
export const UNCLAIMED_MS = 10 * 60_000

/** A row as the table holds it. */
export type Row = { id: string; made: number; claimed: boolean; proof: Uint8Array; locked: Uint8Array }

export class Table {
  readonly #db: DatabaseSync

  constructor(path: string) {
    this.#db = new DatabaseSync(path)
    chmodSync(path, 0o600)
    this.#db.exec('PRAGMA secure_delete = ON')
    this.#db.exec('CREATE TABLE IF NOT EXISTS rows (id TEXT PRIMARY KEY, made INTEGER NOT NULL, claimed INTEGER NOT NULL, proof BLOB NOT NULL, locked BLOB NOT NULL) STRICT')
    this.#db.exec('CREATE INDEX IF NOT EXISTS waiting ON rows (claimed, made)')
  }

  /** A new row, waiting for its token; false where one of that id is here already. */
  put(id: string, made: number, proof: Uint8Array, locked: Uint8Array): boolean {
    return this.#db.prepare('INSERT OR IGNORE INTO rows (id, made, claimed, proof, locked) VALUES (?, ?, 0, ?, ?)').run(id, made, proof, locked).changes === 1
  }

  get(id: string): Row | undefined {
    const r = this.#db.prepare('SELECT id, made, claimed, proof, locked FROM rows WHERE id = ?').get(id) as { id: string; made: number; claimed: number; proof: Uint8Array; locked: Uint8Array } | undefined
    return r && { id: r.id, made: r.made, claimed: r.claimed === 1, proof: new Uint8Array(r.proof), locked: new Uint8Array(r.locked) }
  }

  /** A row marked as given its token: false where it is gone, or was given one already. */
  claim(id: string): boolean {
    return this.#db.prepare('UPDATE rows SET claimed = 1 WHERE id = ? AND claimed = 0').run(id).changes === 1
  }

  /** A row deleted: false where there was none. */
  remove(id: string): boolean {
    return this.#db.prepare('DELETE FROM rows WHERE id = ?').run(id).changes === 1
  }

  /** Every row no token was given for within UNCLAIMED_MS of `now`, deleted. */
  sweep(now: number): void {
    this.#db.prepare('DELETE FROM rows WHERE claimed = 0 AND made <= ?').run(now - UNCLAIMED_MS)
  }

  close(): void {
    this.#db.close()
  }
}
