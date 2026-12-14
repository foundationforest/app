// A listing's write that waits for the stock instead of failing. Before anything is sent, what funding
// would take at each host is worked out from the host's rates (fundingNeed). Where the stock holds
// fewer pieces and the folder's own balance does not pay for the write, nothing is sent: the listing
// is kept, locked, through the caller's second keeper, and the answer is that it waits, and until
// when. The stock is made due within the next half hour, and that refill buys what the listing needs
// on top of its size (stock.ts). The listing goes by itself (sendWaiting) at a random time within the
// half hour after that refill, so the buy never sits beside the spend. Nothing runs on its own: the
// caller calls sendWaiting at each opening and at the time it gives. See README.md, Credits.

import { type Body, type FileName, canonical, fileOf, folderIdOf } from '@foundationforest/hosts'
import { SIGNATURE_LENGTH, mainKey } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import { priceOf } from '../host/client.ts'
import { balanceOf } from './balance.ts'
import { type Keeper, atHost, changeKept, hostOf, readKept, refillAt } from './credits.ts'
import { lockOnDevice, openOnDevice } from './device.ts'
import { type Change, FileNotTaken } from './folders.ts'
import { type Listing, type ListingWritten, listingChange, writeListing } from './listings.ts'
import { directoryAt } from './packs.ts'
import { NeedsPieces } from './pieces.ts'
import { type Reach, nowOf, oneAtATime } from './send.ts'
import { quietDelay } from './stock.ts'

/**
 * The text the key is made with, from the seed. Its bytes never change, whatever its words become:
 * a text locked with the key it gives must open again on any device, after any update.
 */
const TEXT = 'forest-app/waiting'

/** The most a waiting listing waits after its refill: half an hour (quietDelay). */
const HALF_HOUR = 1_800_000

/** A listing's write that waits: its id, and the time it goes by, while the app is open then. */
export type Waiting = { waiting: { id: string; by: number } }

/** A listing kept while it waits, as the waits keeper holds it, its files' bytes in base64url. */
type Kept = {
  id: string
  label: string
  hosts: string[]
  body: Body
  kept: FileName[]
  files: { bytes: string; type: string }[]
  /** When it began to wait, or last found the stock short after a refill: it goes only after a refill later than this. */
  since: number
  by: number
  /** The pieces it needs at each host where the stock was short. */
  owed: { [host: string]: number }
  /** Whether its last try found the stock short still, after a refill: the Profiles folder held too little. */
  short?: boolean
  /** Why its last try failed, other than the stock: it is tried again at the next call. */
  error?: string
}

/** A waiting listing as a screen shows it: its id and label, the time it goes by, whether the last refill could not buy enough for it, and why its last try failed, where one did. */
export type WaitingListing = { id: string; label: string; by: number; short: boolean; error?: string }

const isText = (v: unknown): v is string => typeof v === 'string' && v !== ''
const isTime = (v: unknown): v is number => Number.isSafeInteger(v)

/** What opened, checked to be the waiting listings. */
function checked(value: unknown): Kept[] {
  const wrong = () => new Error('What this device keeps of waiting listings is not what the waiting part keeps.')
  const list = (value as { listings?: unknown } | null)?.listings
  if (!Array.isArray(list)) throw wrong()
  for (const k of list as Kept[]) {
    if (!isText(k.id) || !isText(k.label) || !Array.isArray(k.hosts) || !k.hosts.every(isText) || k.body === null || typeof k.body !== 'object') throw wrong()
    if (!Array.isArray(k.kept) || !Array.isArray(k.files) || !k.files.every((f) => isText(f.bytes) && isText(f.type))) throw wrong()
    if (!isTime(k.since) || !isTime(k.by) || k.owed === null || typeof k.owed !== 'object' || !Object.values(k.owed).every(isTime)) throw wrong()
    if ((k.short !== undefined && k.short !== true) || (k.error !== undefined && typeof k.error !== 'string')) throw wrong()
  }
  return list as Kept[]
}

const opened = async (seed: Uint8Array, text: string | null): Promise<Kept[]> => (text === null ? [] : checked(await openOnDevice(seed, TEXT, text, 'waiting listings')))

/** The waiting listings, changed in the keeper's turn by `apply`; null from it leaves them as they were. */
async function changeWaits<T>(seed: Uint8Array, waits: Keeper, apply: (list: Kept[]) => T): Promise<T> {
  let out!: T
  await waits.update(async (text) => {
    const list = await opened(seed, text)
    out = apply(list)
    return lockOnDevice(seed, TEXT, { listings: list })
  })
  return out
}

/** The waiting listings, read in the keeper's turn. */
async function readWaits(seed: Uint8Array, waits: Keeper): Promise<Kept[]> {
  let list: Kept[] = []
  await waits.update(async (text) => {
    list = await opened(seed, text)
    return null
  })
  return list
}

/** The bytes an entry takes on the wire, as a host prices it: its three blocks, each with its length in front: the text, no locked bytes, and the signature. */
function entrySize(folder: string, change: Change, names: readonly FileName[], time: number): number {
  const fields = { v: 1, folder, path: change.path, time, key: '0'.repeat(32), ...(change.body !== null && { body: change.body }), ...(names.length && { files: names }) }
  return 12 + new TextEncoder().encode(canonical(fields)).length + SIGNATURE_LENGTH
}

/**
 * Where the stock is short for writing `change` to the folder of `label`: at each host, the pieces
 * funding it would take, as writePaid funds (funding.ts): its entry, unless the folder's own balance
 * pays for it, and every file it uploads, each at the host's rates, rounded up apart. A host is left
 * out where the stock holds as many, or where the folder's balance there pays for the whole write,
 * read with its key only where the stock is short. Empty: the write can go now.
 */
async function fundingNeed(seed: Uint8Array, keeper: Keeper, label: string, change: Change, names: readonly FileName[], hosts: readonly string[], reach: Reach): Promise<{ [host: string]: number }> {
  const kept = await readKept(seed, keeper)
  const main = await mainKey(seed, label)
  const folder = folderIdOf(main.publicKey)
  const uploads = (change.files ?? []).map((f) => fileOf(f.bytes, f.type))
  const need: { [host: string]: number } = {}
  for (const host of [...new Set(hosts.map(hostOf))]) {
    const service = await directoryAt(host, reach)
    if (!service) continue
    const entry = priceOf(entrySize(folder, change, names, nowOf(reach)), service.rates.entry)
    const files = uploads.reduce((sum, f) => sum + priceOf(f.size, service.rates.file), 0)
    const stock = kept[host]?.pieces.length ?? 0
    if (stock >= Math.ceil(entry / service.piece) + Math.ceil(files / service.piece)) continue
    const balance = await balanceOf(main, host, reach)
    if (balance >= entry + files) continue
    // Where the balance pays the entry, the host takes it and refuses the files: only they are funded.
    const pieces = (balance >= entry ? 0 : Math.ceil(entry / service.piece)) + Math.ceil(files / service.piece)
    if (stock >= pieces) continue
    need[host] = pieces
  }
  return need
}

/** Whether `err` says the stock was short: NeedsPieces, or a photo not taken because funding it was. */
const short = (err: unknown): boolean => err instanceof NeedsPieces || (err instanceof FileNotTaken && err.cause instanceof NeedsPieces)

/** The listing a kept one writes. */
const listingOf = (k: Kept): Listing => ({ body: k.body, kept: k.kept, files: k.files.map((f) => ({ bytes: base64urlnopad.decode(f.bytes), type: f.type })) })

/**
 * `id` kept waiting at the hosts of `owed`, replacing one kept by that id: in the waits keeper, the
 * listing; in the credits part, what it needs at each host, and the stock due within the next half
 * hour where it was due later. Gives the time it goes by: half an hour after the latest refill due.
 */
async function keepWaiting(seed: Uint8Array, keeper: Keeper, waits: Keeper, label: string, id: string, listing: Listing, hosts: readonly string[], owed: { [host: string]: number }, reach: Reach): Promise<Waiting> {
  const now = nowOf(reach)
  let due = now
  await changeKept(seed, keeper, (k) => {
    for (const [host, pieces] of Object.entries(owed)) {
      const at = atHost(k, host)
      at.owed = { ...at.owed, [id]: pieces }
      at.due = Math.min(at.due ?? Infinity, now + quietDelay())
      due = Math.max(due, refillAt(at) ?? now)
    }
  })
  const by = Math.max(due, now) + HALF_HOUR
  const files = (listing.files ?? []).map((f) => ({ bytes: base64urlnopad.encode(f.bytes), type: f.type }))
  await changeWaits(seed, waits, (list) => {
    const kept: Kept = { id, label, hosts: [...hosts], body: listing.body, kept: [...(listing.kept ?? [])], files, since: now, by, owed }
    const at = list.findIndex((w) => w.id === id)
    if (at >= 0) list[at] = kept
    else list.push(kept)
  })
  return { waiting: { id, by } }
}

/**
 * The listing `id` written in the market profile `label`, as writeListing writes it, or kept to go
 * by itself within the hour. Its copy is checked first (ListingRefused, with nothing sent). Where
 * funding it would take more pieces than the stock holds at a host, and the folder's own balance
 * does not pay for it there, nothing is sent: it is kept through `waits`, and the answer is Waiting,
 * neither a refusal nor a failure. Where the stock turns out short once it is under way, before
 * anything was taken, or with only a photo left, it is kept the same way. A listing waiting under
 * the same id is replaced.
 */
export function writeListingOrWait(
  seed: Uint8Array,
  keeper: Keeper,
  waits: Keeper,
  label: string,
  id: string,
  listing: Listing,
  hosts: readonly string[],
  reach: Reach = {},
): Promise<ListingWritten | Waiting> {
  const { change, names } = listingChange(label, id, listing)
  const copy: Listing = { body: change.body as Body, ...(change.kept && { kept: change.kept }), ...(change.files && { files: change.files }) }
  return oneAtATime(reach, async (reach) => {
    const need = await fundingNeed(seed, keeper, label, change, names, hosts, reach)
    if (Object.keys(need).length) return keepWaiting(seed, keeper, waits, label, id, copy, hosts, need, reach)
    try {
      const written = await writeListing(seed, keeper, label, id, copy, hosts, reach)
      await drop(seed, keeper, waits, id)
      return written
    } catch (err) {
      if (!short(err)) throw err
      const more = (err instanceof FileNotTaken ? err.cause : err) as NeedsPieces
      return keepWaiting(seed, keeper, waits, label, id, copy, hosts, more.missing, reach)
    }
  })
}

/** The listing `id` no longer waiting: out of the waits keeper, and what it needed out of the credits part. */
async function drop(seed: Uint8Array, keeper: Keeper, waits: Keeper, id: string): Promise<void> {
  const was = await changeWaits(seed, waits, (list) => {
    const at = list.findIndex((w) => w.id === id)
    return at < 0 ? null : list.splice(at, 1)[0]!
  })
  const kept = await readKept(seed, keeper)
  if (!was && !Object.values(kept).some((at) => at.owed?.[id] !== undefined)) return
  await changeKept(seed, keeper, (k) => {
    for (const at of Object.values(k)) if (at.owed) delete at.owed[id]
  })
}

/** The listing `id` dropped from waiting, unwritten: the person no longer wants it posted. */
export function dropWaiting(seed: Uint8Array, keeper: Keeper, waits: Keeper, id: string, reach: Reach = {}): Promise<void> {
  return oneAtATime(reach, () => drop(seed, keeper, waits, id))
}

/** What sendWaiting did: the listings written, those still waiting, and the next time it, or a refill before it, has work: null when none waits. */
export type WaitingSent = { sent: Array<{ id: string; label: string; written: ListingWritten }>; waiting: WaitingListing[]; next: number | null }

/**
 * Each waiting listing whose time came, written (writeListing): once, at each host it waited at, a
 * refill bought since it began to wait, and the time the app's own spends wait for after that buy
 * passed (stock.ts). One written leaves the waits keeper. One the stock is still short for (the
 * Profiles folder held too little for the refill) stays, `short`, until a refill buys after credits
 * come in. One that fails another way stays, with why, and is tried again at the next call. Pieces a
 * listing no longer waiting still had kept for it, as after a page closed between the two, are let go.
 */
export function sendWaiting(seed: Uint8Array, keeper: Keeper, waits: Keeper, reach: Reach = {}): Promise<WaitingSent> {
  return oneAtATime(reach, async (reach) => {
    const sent: WaitingSent['sent'] = []
    for (const k of await readWaits(seed, waits)) {
      const now = nowOf(reach)
      const kept = await readKept(seed, keeper)
      const ready = Object.keys(k.owed).every((host) => (kept[host]?.bought ?? -Infinity) > k.since && (kept[host]?.after ?? Infinity) <= now)
      if (!ready) continue
      try {
        const written = await writeListing(seed, keeper, k.label, k.id, listingOf(k), k.hosts, reach)
        await drop(seed, keeper, waits, k.id)
        sent.push({ id: k.id, label: k.label, written })
      } catch (err) {
        await changeWaits(seed, waits, (list) => {
          const w = list.find((x) => x.id === k.id)
          if (!w) return
          if (short(err)) {
            // Short still: it waits for a refill after this one.
            w.since = now
            w.short = true
            delete w.error
          } else w.error = err instanceof Error ? err.message : String(err)
        })
      }
    }
    const list = await readWaits(seed, waits)
    const ids = new Set(list.map((w) => w.id))
    const kept = await readKept(seed, keeper)
    if (Object.values(kept).some((at) => Object.keys(at.owed ?? {}).some((id) => !ids.has(id)))) {
      await changeKept(seed, keeper, (k) => {
        for (const at of Object.values(k)) for (const id of Object.keys(at.owed ?? {})) if (!ids.has(id)) delete at.owed![id]
      })
    }
    let next: number | null = null
    const waiting: WaitingListing[] = []
    for (const w of list) {
      // Its next step at each host: the refill, while none bought since it began to wait; then the end of the quiet after that buy.
      for (const host of Object.keys(w.owed)) {
        const at = kept[host]
        const when = (at?.bought ?? -Infinity) > w.since ? (at?.after ?? null) : refillAt(at)
        if (when !== null && w.error === undefined) next = next === null ? when : Math.min(next, when)
      }
      waiting.push({ id: w.id, label: w.label, by: w.by, short: w.short === true, ...(w.error !== undefined && { error: w.error }) })
    }
    return { sent, waiting, next }
  })
}
