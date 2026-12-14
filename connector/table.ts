// The connector's one file: a row for each connection, and each request a row was made for, in one
// SQLite file under DATA_DIR, as the host and the verifier keep theirs.
//
// A row holds its id, the proof that ends it, and what the app locked: the profiles it shares, which
// only the row's secret opens, and that secret is only in the AI app's token. So the file alone
// opens nothing. Beside them, a row keeps one time: until its code's minute ends while it waits for
// its token, and once the token is given, only the day a call last used it. It keeps no time of
// making and no order: the rows are kept by their random ids (WITHOUT ROWID).
//
// - A request makes one row: a second row for the same request is refused, as long as the request
//   is good. The request is kept by its SHA-256 until then.
// - Rows are capped: those waiting for their token within their minute, and all of them. Past either
//   cap a new row is refused and nothing is written, the request included. A row whose minute ended
//   frees its place then, before any sweep.
// - A row no token was given for goes when its code's minute ends.
// - A row no call has used for 90 days goes.
// These go on a timer (server.ts), not on requests.
//
// Deleted bytes are overwritten (secure_delete), so a row that went leaves nothing in the file. The
// rollback journal with full sync, as the host's store has it, so a copy taken mid-write opens. The
// file is made its own user's alone before it is opened, and its journal takes the same mode.

import { chmodSync, closeSync, openSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

/** Rows waiting for their token, within their code's minute, at most, unless MAX_WAITING says another number. */
export const MAX_WAITING = 1_000
/** Rows in all, waiting or given their token, at most, unless MAX_ROWS says another number. */
export const MAX_ROWS = 100_000
/** The caps a table keeps to. */
export type Caps = { waiting: number; rows: number }

/** How many days a row no call uses stays. */
export const IDLE_DAYS = 90
/** A day, in ms: the table counts in whole days since 1970, UTC. */
const DAY_MS = 86_400_000
export const dayOf = (ms: number): number => Math.floor(ms / DAY_MS)

/** A row as the table holds it: until when it waits for its token (null once given), and the day a call last used it (null until then). */
export type Row = { id: string; until: number | null; day: number | null; proof: Uint8Array; locked: Uint8Array }

/** Whether no call used `row` for IDLE_DAYS, at `now`: what the sweep deletes, and what no call opens before it does. */
export const isIdle = (row: Row, now: number): boolean => row.day !== null && row.day <= dayOf(now) - IDLE_DAYS

/** What putting a row came to: put, or refused because its request made a row already, its id is taken, or the table is at a cap. */
export type Put = 'put' | 'used' | 'taken' | 'full'

export class Table {
  readonly #db: DatabaseSync
  readonly #caps: Caps

  constructor(path: string, caps: Caps = { waiting: MAX_WAITING, rows: MAX_ROWS }) {
    this.#caps = caps
    closeSync(openSync(path, 'a', 0o600))
    chmodSync(path, 0o600)
    this.#db = new DatabaseSync(path)
    this.#db.exec('PRAGMA journal_mode = DELETE; PRAGMA synchronous = FULL; PRAGMA secure_delete = ON;')
    this.#db.exec(`
      CREATE TABLE IF NOT EXISTS rows (id TEXT PRIMARY KEY, until INTEGER, day INTEGER, proof BLOB NOT NULL, locked BLOB NOT NULL) STRICT, WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS waiting ON rows (until) WHERE until IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idle ON rows (day) WHERE day IS NOT NULL;
      CREATE TABLE IF NOT EXISTS requests (id BLOB PRIMARY KEY, until INTEGER NOT NULL) STRICT, WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS spent ON requests (until);
    `)
  }

  /** A new row for a request, waiting for its token until `until`; the request kept as used until `requestUntil`. Nothing is written past a cap, at `now`. */
  put(request: Uint8Array, requestUntil: number, id: string, now: number, until: number, proof: Uint8Array, locked: Uint8Array): Put {
    this.#db.exec('BEGIN IMMEDIATE')
    try {
      if (this.#db.prepare('INSERT OR IGNORE INTO requests (id, until) VALUES (?, ?)').run(request, requestUntil).changes !== 1) {
        this.#db.exec('ROLLBACK')
        return 'used'
      }
      // Each count reads one of the two small indexes, never the rows: a row waits (until) or was given its token (day), never both.
      const waiting = (this.#db.prepare('SELECT count(*) AS n FROM rows WHERE until > ?').get(now) as { n: number }).n
      const given = (this.#db.prepare('SELECT count(*) AS n FROM rows WHERE day IS NOT NULL').get() as { n: number }).n
      if (waiting >= this.#caps.waiting || waiting + given >= this.#caps.rows) {
        this.#db.exec('ROLLBACK')
        return 'full'
      }
      if (this.#db.prepare('INSERT OR IGNORE INTO rows (id, until, day, proof, locked) VALUES (?, ?, NULL, ?, ?)').run(id, until, proof, locked).changes !== 1) {
        this.#db.exec('ROLLBACK')
        return 'taken'
      }
      this.#db.exec('COMMIT')
      return 'put'
    } catch (err) {
      if (this.#db.isTransaction) this.#db.exec('ROLLBACK')
      throw err
    }
  }

  /** Whether a row was made for this request already. */
  isUsed(request: Uint8Array): boolean {
    return this.#db.prepare('SELECT 1 FROM requests WHERE id = ?').get(request) !== undefined
  }

  get(id: string): Row | undefined {
    const r = this.#db.prepare('SELECT id, until, day, proof, locked FROM rows WHERE id = ?').get(id) as
      | { id: string; until: number | null; day: number | null; proof: Uint8Array; locked: Uint8Array }
      | undefined
    return r && { id: r.id, until: r.until, day: r.day, proof: new Uint8Array(r.proof), locked: new Uint8Array(r.locked) }
  }

  /** A row marked as given its token, before its code's minute ends: its wait forgotten, today kept as its last use. False where it is gone, past its minute, or given one already. */
  claim(id: string, now: number): boolean {
    return this.#db.prepare('UPDATE rows SET until = NULL, day = ? WHERE id = ? AND until > ?').run(dayOf(now), id, now).changes === 1
  }

  /** A row a call used today: its day moved, written only when the day changed. */
  used(id: string, now: number): void {
    this.#db.prepare('UPDATE rows SET day = ? WHERE id = ? AND until IS NULL AND day < ?').run(dayOf(now), id, dayOf(now))
  }

  /** A row given its token, locked anew by the one call of its connection running (kept.ts): false where it is gone. */
  rewrite(id: string, locked: Uint8Array): boolean {
    return this.#db.prepare('UPDATE rows SET locked = ? WHERE id = ? AND until IS NULL').run(locked, id).changes === 1
  }

  /** A row deleted: false where there was none. */
  remove(id: string): boolean {
    return this.#db.prepare('DELETE FROM rows WHERE id = ?').run(id).changes === 1
  }

  /** Every row past its code's minute with no token, every row no call used for IDLE_DAYS, and every request past its time, deleted. */
  sweep(now: number): void {
    this.#db.prepare('DELETE FROM rows WHERE until <= ?').run(now)
    this.#db.prepare('DELETE FROM rows WHERE day <= ?').run(dayOf(now) - IDLE_DAYS)
    this.#db.prepare('DELETE FROM requests WHERE until <= ?').run(now)
  }

  /** How many rows there are, for the tests. */
  count(): number {
    return (this.#db.prepare('SELECT count(*) AS n FROM rows').get() as { n: number }).n
  }

  close(): void {
    this.#db.close()
  }
}
