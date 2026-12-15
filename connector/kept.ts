// What a connection keeps in its row beside the profiles it shares, as its tools change it: for each
// profile, where check_messages last listed its knocks at each host, the conversations with news not
// yet read, its pieces and buys under way at each host, and the conversations start_conversation began
// and has not finished; and the marks, where this connection has read up to in each conversation. It is locked in the row with the row's own key, as the app locked
// the profiles, so the table alone still opens nothing, and only a call carrying the token changes it.
//
// Calls of one connection take turns, whole (turns.ts), so no other call writes the row while one
// runs: a call opens it once, and its changes are applied one after another and each written at once.
//
// A row has room for MOST bytes. Where what it keeps outgrows them, the oldest marks go, and those
// conversations read as new once more; then the oldest conversations with news, from the profile with
// the most, and each comes back onto the list with its next message. So news never stops a call for
// lack of room. Pieces, buys, starts and cursors never go: a change that would not fit without marks and news
// is refused, TooLarge, before what it was for is sent.

import { normalizeOrigin } from '@foundationforest/hosts'

import { checkPending } from '../host/client.ts'
import type { Cursor } from '../inside/conversations.ts'
import type { AtHost } from '../inside/credits.ts'
import { LOCK_BYTES, ROW_PAGE, type Shared, lockRow, openRow } from '../inside/handoff.ts'
import type { CheckKind } from '../inside/members.ts'
import type { Shelf } from '../inside/stock.ts'
import type { Table } from './table.ts'

/** The most bytes a row holds once the connector keeps what its calls do: twice what the app may hand over (MAX_ROW_BYTES). */
export const MOST = 16 * ROW_PAGE

/** The other member of a conversation, as the AI is shown them: the label their folder states, null where it states none, and the kinds of check they hold. */
export type Other = { label: string | null; checks: CheckKind[] }

/**
 * What a conversation with news held when check_messages last opened it: its other member, whether
 * this connection never read it, how many of the other's messages it has not, and whether the profile
 * holds a handshake from the other member that holds (inside/handshakes.ts).
 */
export type Opened = { with: Other; new: boolean; unread: number; theirHandshake: boolean }

/** A conversation with news not yet read: the profile's knock id for it, and its host and key, so a later call opens it with no listing; and what it held when last opened, where it was. */
export type Waiting = { knock: string; host: string; key: string; seen?: Opened }

/**
 * A conversation start_conversation began and has not finished, kept before anything was sent: its
 * key, in base64url, its host, and the listing it names, by its folder, the other member's, and its id.
 */
export type Start = { key: string; host: string; folder: string; listing: string }

/** What a connection keeps beside the profiles it shares. */
export type Kept = {
  /** By folder id: each host's place in the profile's knocks, where check_messages last listed them. */
  cursors: { [folder: string]: Cursor }
  /** By folder id, then host: the profile's pieces and its buys under way there. */
  credits: { [folder: string]: { [host: string]: AtHost } }
  /** By folder id: the conversations with news not yet read, oldest first. */
  news: { [folder: string]: Waiting[] }
  /** Where this connection has read up to in each conversation, by the profile's knock id for it: the last message number given, the oldest first. */
  marks: Array<[string, number]>
  /** By folder id: the conversations it began to start and has not finished, oldest first. */
  starts: { [folder: string]: Start[] }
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
const KINDS: readonly unknown[] = ['face', 'id', 'strong'] satisfies CheckKind[]

/** Whether `v` is what a Waiting holds. */
function isWaiting(v: unknown): boolean {
  if (!isObject(v) || typeof v.knock !== 'string' || typeof v.host !== 'string' || !isHost(v.host) || typeof v.key !== 'string') return false
  if (Object.keys(v).some((k) => !['knock', 'host', 'key', 'seen'].includes(k))) return false
  if (v.seen === undefined) return true
  const seen = v.seen
  if (!isObject(seen) || typeof seen.new !== 'boolean' || !isPlace(seen.unread) || typeof seen.theirHandshake !== 'boolean' || !isObject(seen.with)) return false
  const other = seen.with
  return (other.label === null || typeof other.label === 'string') && Array.isArray(other.checks) && other.checks.every((c) => KINDS.includes(c))
}

/** Whether `v` is what a Start holds. */
const isStart = (v: unknown): boolean =>
  isObject(v) && Object.keys(v).length === 4 && typeof v.key === 'string' && typeof v.host === 'string' && isHost(v.host) && typeof v.folder === 'string' && typeof v.listing === 'string'

/** What a row keeps, read and checked: nothing kept yet where it holds none, and no starts in a row kept before there were any. Throws where it is not what the connector keeps. */
function keptOf(value: unknown): Kept {
  if (value === undefined) return { cursors: {}, credits: {}, news: {}, marks: [], starts: {} }
  const wrong = () => new Error('What this row keeps is not what the connector keeps.')
  if (!isObject(value) || !isObject(value.cursors) || !isObject(value.credits) || !isObject(value.news) || !Array.isArray(value.marks)) throw wrong()
  value.starts ??= {}
  if (!isObject(value.starts) || !Object.values(value.starts).every((list) => Array.isArray(list) && list.every(isStart))) throw wrong()
  // A conversation opened before the row kept whether a handshake is held is opened again at the next check.
  for (const list of Object.values(value.news)) if (Array.isArray(list)) for (const w of list) if (isObject(w) && isObject(w.seen) && w.seen.theirHandshake === undefined) delete w.seen
  if (!Object.values(value.news).every((list) => Array.isArray(list) && list.every(isWaiting))) throw wrong()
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
  for (const [folder, list] of Object.entries(kept.news)) if (!list.length) delete kept.news[folder]
  for (const [folder, list] of Object.entries(kept.starts)) if (!list.length) delete kept.starts[folder]
}

/** Bytes of `v` as JSON. */
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length

/** About the bytes a row takes once locked, as rowText writes it (inside/handoff.ts). */
const sizeOf = (id: string, shared: readonly Shared[], kept: Kept) => bytes({ row: id, shared, kept, pad: '' }) + LOCK_BYTES

/**
 * What `kept` holds cut until the row fits in MOST bytes, locked: the oldest marks first, then the
 * oldest conversations with news, from the profile with the most waiting. Each counts as its own
 * bytes, not the comma beside it, so too little is never cut. Where it does not fit with none of
 * either, lockRow says TooLarge.
 */
function fit(id: string, shared: readonly Shared[], kept: Kept): void {
  let size = sizeOf(id, shared, kept)
  let out = 0
  while (size > MOST && out < kept.marks.length) size -= bytes(kept.marks[out++])
  kept.marks.splice(0, out)
  while (size > MOST) {
    const longest = Object.entries(kept.news).reduce<[string, Waiting[]] | null>((most, e) => (!most || e[1].length > most[1].length ? e : most), null)
    if (!longest) return
    const [folder, list] = longest
    size -= bytes(list.shift())
    if (!list.length) delete kept.news[folder]
  }
}

/**
 * The profiles a row shares replaced with `shared`, the app's new list (/share), in the row's turn
 * (turns.ts), so no call writes the old list back: what it keeps for a folder no longer shared goes
 * (its places, its list of news, its pieces and buys under way, its starts); the marks stay, kept
 * by conversation and not by profile, the oldest going when room runs out (fit). Written at once.
 * False where the row is gone or waits for its token; TooLarge where what it keeps does not fit.
 */
export async function reshare(table: Table, id: string, secret: Uint8Array, shared: readonly Shared[]): Promise<boolean> {
  const row = table.get(id)
  if (!row || row.until !== null) return false
  const kept = keptOf((await openRow(id, secret, row.locked)).kept)
  const folders = new Set(shared.map((s) => s.folder))
  for (const byFolder of [kept.cursors, kept.credits, kept.news, kept.starts]) for (const folder of Object.keys(byFolder)) if (!folders.has(folder)) delete byFolder[folder]
  tidy(kept)
  fit(id, shared, kept)
  return table.rewrite(id, await lockRow(id, secret, shared, kept, MOST))
}

/** A connection's row, as one call reads and changes what it keeps: its id, its secret, from the token, and the profiles it shares, which change only between calls (reshare). */
export class RowKept {
  readonly id: string
  readonly #table: Table
  readonly #secret: Uint8Array
  readonly #shared: readonly Shared[]
  /** What the row keeps, opened once a call: no other call writes it meanwhile. */
  #kept: Promise<Kept> | undefined
  /** The last change queued, ended or not. */
  #changes: Promise<unknown> = Promise.resolve()

  constructor(table: Table, id: string, secret: Uint8Array, shared: readonly Shared[]) {
    this.#table = table
    this.id = id
    this.#secret = secret
    this.#shared = shared
  }

  /** What the row keeps, opened from the table the first time. RowGone where it is gone. */
  #opened(): Promise<Kept> {
    this.#kept ??= (async () => {
      const row = this.#table.get(this.id)
      if (!row || row.until !== null) throw new RowGone()
      return keptOf((await openRow(this.id, this.#secret, row.locked)).kept)
    })()
    return this.#kept
  }

  /** What the row keeps now: a copy. */
  async read(): Promise<Kept> {
    return structuredClone(await this.#opened())
  }

  /**
   * What the row keeps, changed by `apply`, in place, after every change before it, cut to fit (fit),
   * and written at once; or nothing changed where it throws or does not fit. Gives what is kept after.
   */
  change(apply: (kept: Kept) => void): Promise<Kept> {
    const turn = this.#changes.then(async () => {
      const kept = structuredClone(await this.#opened())
      apply(kept)
      tidy(kept)
      fit(this.id, this.#shared, kept)
      if (!this.#table.rewrite(this.id, await lockRow(this.id, this.#secret, this.#shared, kept, MOST))) throw new RowGone()
      this.#kept = Promise.resolve(kept)
      return structuredClone(kept)
    })
    this.#changes = turn.catch(() => undefined)
    return turn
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

/**
 * Conversations with news put at the end of the profile's list in `kept`, oldest first: one there
 * already is moved, to be opened again. Where the row has no room for them all, the oldest go (fit).
 */
export function addNews(kept: Kept, folder: string, waiting: readonly Waiting[]): void {
  const list = (kept.news[folder] ??= [])
  for (const w of waiting) {
    const at = list.findIndex((x) => x.knock === w.knock)
    if (at >= 0) list.splice(at, 1)
    list.push(w)
  }
}

/** The conversation the profile's knock id `knock` names taken off the profile's list of news in `kept`: read, or nothing in it is news. */
export function dropNews(kept: Kept, folder: string, knock: string): void {
  const list = kept.news[folder]
  if (list) kept.news[folder] = list.filter((w) => w.knock !== knock)
}
