// What a connection keeps in its row beside the profiles it shares, as its tools change it: for each
// profile, where check_messages last listed its knocks at each host, and its pieces and buys under
// way at each host; and the marks, where this connection has read up to in each conversation. It is
// locked in the row with the row's own key, as the app locked the profiles, so the table alone still
// opens nothing, and only a call carrying the token changes it.
//
// One write at a time per connection: a change reads the row as it is then, applies what the call
// added and took out, and writes the row back only while it still holds what was read (Table.swap).
// Where another call wrote in between, it reads again and applies again, so two calls at once each
// keep what the other did.
//
// A row has room for MOST bytes. Where what it keeps outgrows them, the oldest marks go, and those
// conversations read as new once more. Pieces, buys and cursors never go: a change that would not fit
// without them is refused, TooLarge, before what it was for is sent.

import { normalizeOrigin } from '@foundationforest/hosts'

import { checkPending } from '../host/client.ts'
import type { Cursor } from '../inside/conversations.ts'
import type { AtHost } from '../inside/credits.ts'
import { LOCK_BYTES, ROW_PAGE, type Shared, TooLarge, lockRow, openRow } from '../inside/handoff.ts'
import type { Shelf } from '../inside/stock.ts'
import type { Table } from './table.ts'

/** The most bytes a row holds once the connector keeps what its calls do: four times what the app may hand over. */
export const MOST = 16 * ROW_PAGE

/** What a connection keeps beside the profiles it shares. */
export type Kept = {
  /** By folder id: each host's place in the profile's knocks, where check_messages last listed them. */
  cursors: { [folder: string]: Cursor }
  /** By folder id, then host: the profile's pieces and its buys under way there. */
  credits: { [folder: string]: { [host: string]: AtHost } }
  /** Where this connection has read up to in each conversation, by the profile's knock id for it: the last message number given, the oldest first. */
  marks: Array<[string, number]>
}

/** The row is gone, or no longer holds its token: the person ended the connection while a call ran. */
export class RowGone extends Error {
  constructor() {
    super('This connection was ended in the Forest app.')
    this.name = 'RowGone'
  }
}

const isObject = (v: unknown): v is { [k: string]: unknown } => v !== null && typeof v === 'object' && !Array.isArray(v)
const isPlace = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0
const isHost = (h: string) => normalizeOrigin(h) === h

/** What a row keeps, read and checked: nothing kept yet where it holds none. Throws where it is not what the connector keeps. */
function keptOf(value: unknown): Kept {
  if (value === undefined) return { cursors: {}, credits: {}, marks: [] }
  const wrong = () => new Error('What this row keeps is not what the connector keeps.')
  if (!isObject(value) || !isObject(value.cursors) || !isObject(value.credits) || !Array.isArray(value.marks)) throw wrong()
  for (const cursor of Object.values(value.cursors)) {
    if (!isObject(cursor) || !Object.entries(cursor).every(([h, at]) => isHost(h) && isPlace(at))) throw wrong()
  }
  for (const byHost of Object.values(value.credits)) {
    if (!isObject(byHost)) throw wrong()
    for (const [h, at] of Object.entries(byHost)) {
      if (!isHost(h) || !isObject(at) || !Array.isArray(at.pieces) || !at.pieces.every((p) => typeof p === 'string')) throw wrong()
      if (Object.keys(at).some((k) => k !== 'pieces' && k !== 'buying')) throw wrong()
      if (at.buying !== undefined) {
        if (!Array.isArray(at.buying)) throw wrong()
        for (const pending of at.buying) checkPending(pending)
      }
    }
  }
  if (!value.marks.every((m) => Array.isArray(m) && m.length === 2 && typeof m[0] === 'string' && isPlace(m[1]))) throw wrong()
  return value as Kept
}

/** Empty lists, and what holds nothing but them, gone. */
function tidy(kept: Kept): void {
  for (const [folder, byHost] of Object.entries(kept.credits)) {
    for (const [host, at] of Object.entries(byHost)) {
      if (at.buying?.length === 0) delete at.buying
      if (!at.pieces.length && !at.buying) delete byHost[host]
    }
    if (!Object.keys(byHost).length) delete kept.credits[folder]
  }
}

/** The oldest marks taken out of `kept` until the row fits in MOST bytes, locked; where it does not fit with none, lockRow says TooLarge. */
function fit(id: string, shared: readonly Shared[], kept: Kept): void {
  const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length
  let size = bytes({ row: id, shared, kept, pad: '' }) + LOCK_BYTES
  let out = 0
  // Each mark is its JSON and the comma beside it.
  while (size > MOST && out < kept.marks.length) size -= bytes(kept.marks[out++]) + 1
  kept.marks.splice(0, out)
}

/** A connection's row, as one call reads and changes what it keeps: its id, its secret, from the token, and the profiles it shares, which never change. */
export class RowKept {
  readonly #table: Table
  readonly #id: string
  readonly #secret: Uint8Array
  readonly #shared: readonly Shared[]

  constructor(table: Table, id: string, secret: Uint8Array, shared: readonly Shared[]) {
    this.#table = table
    this.#id = id
    this.#secret = secret
    this.#shared = shared
  }

  /** The row as the table holds it now, and what it keeps, opened. RowGone where it is gone. */
  async #now(): Promise<{ locked: Uint8Array; kept: Kept }> {
    const row = this.#table.get(this.#id)
    if (!row || row.until !== null) throw new RowGone()
    return { locked: row.locked, kept: keptOf((await openRow(this.#id, this.#secret, row.locked)).kept) }
  }

  /** What the row keeps now. */
  async read(): Promise<Kept> {
    return (await this.#now()).kept
  }

  /**
   * What the row keeps, changed: `apply` gets it as it is now and changes it in place by what the
   * call added and took out, never by what it read before. Written only over what was read; where
   * another call wrote first, read again and applied again. Gives what is kept after.
   */
  async change(apply: (kept: Kept) => void): Promise<Kept> {
    for (;;) {
      const { locked, kept } = await this.#now()
      apply(kept)
      tidy(kept)
      fit(this.#id, this.#shared, kept)
      if (this.#table.swap(this.#id, locked, await lockRow(this.#id, this.#secret, this.#shared, kept, MOST))) return kept
    }
  }
}

/** A profile's shelf at a host, in the row: its pieces and buys under way there (inside/stock.ts). */
export const shelfOf = (row: RowKept, folder: string, host: string): Shelf => ({
  read: async () => (await row.read()).credits[folder]?.[host],
  change: (apply) => row.change((k) => apply(((k.credits[folder] ??= {})[host] ??= { pieces: [] }))),
})

/** Where this connection has read up to in the conversation the profile's knock id `knock` names: the last message number given, null where none is kept. */
export const markOf = (kept: Kept, knock: string): number | null => kept.marks.find(([k]) => k === knock)?.[1] ?? null

/** The mark of `knock` moved up to `number`, never back, and made the newest. */
export function mark(kept: Kept, knock: string, number: number): void {
  const at = kept.marks.findIndex(([k]) => k === knock)
  const before = at < 0 ? 0 : kept.marks.splice(at, 1)[0]![1]
  kept.marks.push([knock, Math.max(before, number)])
}

export { TooLarge }
