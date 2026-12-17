// A folder funded with pieces from the stock, and a write paid that way: tried first, and funded only
// where a host refuses it for lack of credits, with the pieces its price there needs, from the host's
// own rates; then sent again. A market profile's start is paid so (startPaid, with its verification
// proofs in it: start.ts), a backup's folder's start (backup.ts, by its folder id: its main key is the
// backup passkey's, not one of the person's labels), and a write with the app's key (writePaid): a
// listing's (listings.ts), a connection's (people.ts), a review's or a report's (feedback.ts) and a
// profile's verification proofs (proofs.ts). Only the Profiles folder's credits buy pieces. See
// README.md, Credits.

import { type Body, type Entry, type FileName, MAX_HOSTS, type Writer, entry, folderIdOf, isDelete, splitEntries } from '@foundationforest/hosts'
import { type MainKey, mainKey } from '@foundationforest/keys'

import { HostSaid, priceOf, spendInto } from '../host/client.ts'
import { badAnswer } from './answers.ts'
import { type Keeper, hostOf } from './credits.ts'
import { AlreadyStarted, type Change, FileNotTaken, NotTaken, appWriter, isClosed, startFolder, writeEntries } from './folders.ts'
import { directoryAt } from './packs.ts'
import { enough, withPiece } from './pieces.ts'
import { type Failed, NotAnswered, readFolderAt } from './read.ts'
import { type Reach, type Sent, nowOf, oneAtATime, withFetch } from './send.ts'
import { withStock } from './stock.ts'

/**
 * The folder of `label` funded with `counts` pieces at each host, one piece a request, from the
 * stock: the millionths each host added. NeedsPieces before anything is spent when the stock is short
 * at a host. A piece a host refuses as a piece (spent before, or not one it sold) leaves the stock,
 * and the next one goes. The Profiles folder is not funded: credits come in there.
 */
export function fundFolder(seed: Uint8Array, keeper: Keeper, label: string, counts: { readonly [host: string]: number }, reach: Reach = {}): Promise<{ [host: string]: number }> {
  if (label === '') throw new Error('The Profiles folder is not funded with pieces: credits come in to it.')
  return piecesInto(seed, keeper, async () => folderIdOf((await mainKey(seed, label)).publicKey), counts, reach)
}

/**
 * The folder `folder` funded as fundFolder funds one, by its folder id: a folder whose main key is
 * none of the person's labels, a backup's (backup.ts). Never the person's own Profiles folder.
 */
export async function fundFolderId(seed: Uint8Array, keeper: Keeper, folder: string, counts: { readonly [host: string]: number }, reach: Reach = {}): Promise<{ [host: string]: number }> {
  if (folder === folderIdOf((await mainKey(seed, '')).publicKey)) throw new Error('The Profiles folder is not funded with pieces: credits come in to it.')
  return piecesInto(seed, keeper, async () => folder, counts, reach)
}

/** `counts` pieces at each host spent from the stock into the folder `folderOf` gives, one a request: the millionths each host added. */
function piecesInto(seed: Uint8Array, keeper: Keeper, folderOf: () => Promise<string>, counts: { readonly [host: string]: number }, reach: Reach): Promise<{ [host: string]: number }> {
  const each = new Map<string, number>()
  for (const [host, count] of Object.entries(counts)) {
    if (!Number.isSafeInteger(count) || count < 1) throw new Error('A folder is funded with one piece or more at each host.')
    each.set(hostOf(host), (each.get(hostOf(host)) ?? 0) + count)
  }
  return withStock(
    seed,
    keeper,
    async (pieces) => {
      enough(pieces, [...each].flatMap(([host, count]) => Array<string>(count).fill(host)))
      const folder = await folderOf()
      const added: { [host: string]: number } = {}
      for (const [host, count] of each) {
        for (let i = 0; i < count; i++) {
          const got = await withPiece(pieces, host, async (piece) => {
            try {
              return { piece: 'taken' as const, value: (await spendInto(host, { folder }, [piece], reach.fetch ?? fetch)) as unknown }
            } catch (err) {
              if (err instanceof HostSaid && (err.code === 'spent' || err.code === 'piece')) return { piece: 'refused' as const, value: 0 as unknown }
              throw err
            }
          })
          // The host took the piece: it is out of the stock, whatever it said it added.
          if (typeof got !== 'number' || !Number.isSafeInteger(got) || got < 0) throw badAnswer(host, 'took a piece and said no whole number of millionths from zero up')
          added[host] = (added[host] ?? 0) + got
        }
      }
      return added
    },
    reach,
  )
}

/** A market profile started: its profile entry, the app's key as a writer, and the millionths the funding added at each host, none where it was not funded. */
export type MarketStarted = { profile: Entry; app: Writer; funded: { [host: string]: number } }

/** `label` and `hosts` checked as a market profile's start takes them: the hosts, each once. */
export function marketHosts(label: string, hosts: readonly string[]): string[] {
  if (typeof label !== 'string' || label === '' || !label.isWellFormed()) throw new Error('A market profile has a label: text, not empty and well formed. The Profiles folder is no market profile.')
  const at = [...new Set(hosts.map(hostOf))]
  if (at.length < 1 || at.length > MAX_HOSTS) throw new Error(`A folder lives at 1 to ${MAX_HOSTS} hosts.`)
  return at
}

/**
 * The folder of `label` started at `hosts`, `carried` sent in the same request, after its profile
 * entry, each a plain entry written with the app's key at the profile entry's time. Its label and
 * hosts are checked first, then the start is tried: a host that takes it free, or from what the
 * folder's balance holds, funds nothing. Only where a host refuses it for lack of credits is the
 * folder funded there, from the stock, with the pieces the whole request costs at the host's rates,
 * and started again, with the same start. A second try finishes what the first left, and funds
 * nothing twice: a folder some host holds started is given back as it is, `before`, with nothing
 * carried; one not yet started is started from what the first try funded. A closed folder is
 * AlreadyStarted: it is started again, not started. The screens start a market profile with its
 * proofs in it (start.ts).
 */
export function startPaid(seed: Uint8Array, keeper: Keeper, label: string, hosts: readonly string[], carried: readonly { path: string; body: Body }[], reach: Reach = {}): Promise<MarketStarted & { before: boolean }> {
  const at = marketHosts(label, hosts)
  const carry = async (app: Writer, _lock: unknown, time: number) => carried.map((c) => entry(app, c.path, c.body, time))
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, label)
    const start = nowOf(reach)
    const priced = pricing(reach)
    try {
      const { profile, app } = await startFolder(main, label, { hosts: at, start, with: carry }, priced.reach)
      return { profile, app, funded: {}, before: false }
    } catch (err) {
      if (err instanceof AlreadyStarted) return { ...(await startedBefore(main, at, reach)), before: true }
      const funded = await fundRefused(seed, keeper, label, err, priced, reach)
      if (!funded) throw err
      const { profile, app } = await startFolder(main, label, { hosts: at, start, with: carry }, reach)
      return { profile, app, funded, before: false }
    }
  })
}

/** A folder some host holds started: given back, live; AlreadyStarted when it is closed or deleted. */
async function startedBefore(main: MainKey, hosts: readonly string[], reach: Reach): Promise<MarketStarted> {
  const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [])
  if (read.failed.length) throw new NotAnswered(read.failed)
  if (!read.profile || isDelete(read.profile) || isClosed(read.profile.fields.body)) throw new AlreadyStarted()
  return { profile: read.profile, app: await appWriter(main, read), funded: {} }
}

/** Whether a host refused an entry or a file for lack of credits: it says so only in words, as for an item (conversations.ts). */
const short = (r: Sent['refused'][number]): boolean => r.error === 'refused' && /^costs /.test(r.message ?? '')

/** Whether `err` is a write no host took, and a host refused it for lack of credits in the folder's balance. */
export const refusedForCredits = (err: unknown): boolean => err instanceof NotTaken && err.sent.refused.some(short)

/**
 * What a write refused for lack of credits costs, by the hosts' own word: the largest price a host
 * gave in its refusal's `payment` field, as decimal credits, or null where none gave one. Only text
 * that reads as credits is taken.
 */
export function priceRefused(err: unknown): string | null {
  if (!(err instanceof NotTaken)) return null
  const prices = err.sent.refused.filter(short).flatMap((r) => (r.payment !== undefined && /^\d{1,12}(\.\d{1,6})?$/.test(r.payment) ? [r.payment] : []))
  return prices.sort((a, b) => Number(b) - Number(a))[0] ?? null
}

/** What a write sent a host last, as the host prices it: a request's entries, by their sizes, or one file, by its hash. */
type Last = { entries: number[] } | { file: string }

/**
 * A write priced as it goes: `reach`, to send it with, notes what it sends each host last (`last`), and
 * `files` are the files it uploads after its entries, in order. Made within the step that writes.
 */
export type Pricing = { reach: Reach; last: Map<string, Last>; files: readonly FileName[] }

/** `reach`, noting what each write it sends carries last, by host, for the files `files` names. */
export function pricing(reach: Reach, files: readonly FileName[] = []): Pricing {
  const last = new Map<string, Last>()
  const through = reach.fetch ?? fetch
  const noting = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const file = /^\/v1\/files\/([0-9a-f]{64})$/.exec(url.pathname)
    if (init?.method === 'POST' && url.pathname === '/v1/entries' && init.body instanceof Blob) {
      last.set(url.origin, { entries: splitEntries(new Uint8Array(await init.body.arrayBuffer())).map((e) => e.length) })
    } else if (init?.method === 'PUT' && file) last.set(url.origin, { file: file[1]! })
    return through(input, init)
  }) as typeof fetch
  return { reach: withFetch(reach, noting), last, files }
}

/**
 * The pieces a write sent with `priced.reach` costs at each host that refused it for lack of credits,
 * by `err`: what the host refused, at its rates, rounded up. What it refused is its last request: its
 * entries alone, each at its whole size at the rate for entries; or one file, and the files after it,
 * at the rate for files. A file is funded only once a host refuses it, so a change that names a file
 * the host holds already funds its entry alone. Null where none refused so, or a host gives no rates,
 * or rates that make it free: funding would not change its answer, and `err` stands.
 */
export async function piecesRefused(err: unknown, priced: Pricing, reach: Reach): Promise<{ [host: string]: number } | null> {
  if (!(err instanceof NotTaken)) return null
  const refused = err.sent.refused.filter(short)
  if (!refused.length) return null
  const counts: { [host: string]: number } = {}
  for (const { host } of refused) {
    const last = priced.last.get(host)
    const service = last === undefined ? null : await directoryAt(host, reach)
    if (!service || !last) return null
    const entries = 'entries' in last ? last.entries.reduce((sum, size) => sum + priceOf(size, service.rates.entry), 0) : 0
    const files = 'file' in last ? priced.files.slice(Math.max(0, priced.files.findIndex((f) => f.sha256 === last.file))).reduce((sum, f) => sum + priceOf(f.size, service.rates.file), 0) : 0
    const count = Math.ceil((entries + files) / service.piece)
    if (count < 1) return null
    counts[host] = count
  }
  return counts
}

/**
 * Where `err` says hosts refused a write sent with `priced.reach` for lack of credits, the folder of
 * `label` funded at each, from the stock, with the pieces that write costs there (piecesRefused,
 * fundFolder): the millionths each host added. Null where funding would not change the answer.
 */
export async function fundRefused(seed: Uint8Array, keeper: Keeper, label: string, err: unknown, priced: Pricing, reach: Reach): Promise<{ [host: string]: number } | null> {
  const counts = await piecesRefused(err, priced, reach)
  return counts && fundFolder(seed, keeper, label, counts, reach)
}

/** A write paid: the entries sent (none when every host held them already), what the hosts made of them, the hosts not read, and the millionths funded at each host. */
export type PaidWrite = { entries: Entry[]; sent: Sent; unread: Failed[]; funded: { [host: string]: number } }

/** Funded tries in one write, at most: one for its entries, one for its files. */
const FUNDED_TRIES = 2

/**
 * Changes to the folder of `label`, in one write with the app's key (writeEntries), `names` the files
 * they name: tried first. Where a host refuses it for lack of credits, the folder is funded there with
 * what it refused (fundRefused: its entries, or a file and those after it), then sent again, at most
 * FUNDED_TRIES times; the millionths funded at each host are summed. A change every host holds
 * already, as it is, is not sent again, so a write tried again after its answer was lost pays once.
 * A delete is sent only where some host read holds an entry at its path that is no delete: removing
 * what is not there sends nothing and pays nothing, so no public delete names a path never written.
 * Once a file was not taken, its entry being written, whatever fails after it, funding included, is
 * that FileNotTaken with what failed as its cause, so the error never hides that the entry is written.
 */
export function writePaid(seed: Uint8Array, keeper: Keeper, label: string, changes: readonly Change[], names: readonly FileName[], hosts: readonly string[], reach: Reach = {}): Promise<PaidWrite> {
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, label)
    let sending = changes
    const deletes = changes.filter((c) => c.body === null).map((c) => c.path)
    if (deletes.length) {
      const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, deletes)
      if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
      const there = (path: string) =>
        [...read.copies.values()].some((view) => {
          const held = view.current.get(path)
          return held !== undefined && !isDelete(held)
        })
      if (read.profile && !isDelete(read.profile)) sending = changes.filter((c) => c.body !== null || there(c.path))
      if (!sending.length) return { entries: [], sent: { took: [...read.hosts], refused: [], outcomes: [] }, unread: read.failed, funded: {} }
    }
    const funded: { [host: string]: number } = {}
    let written: FileNotTaken | null = null
    for (let tries = 0; ; tries++) {
      const priced = pricing(reach, names)
      try {
        return { ...(await writeEntries(main, sending, hosts, priced.reach)), funded }
      } catch (err) {
        if (err instanceof FileNotTaken) written = err
        else if (written) throw written.after(err)
        let more: { [host: string]: number } | null
        try {
          more = tries < FUNDED_TRIES ? await fundRefused(seed, keeper, label, err, priced, reach) : null
        } catch (failed) {
          throw written ? written.after(failed) : failed
        }
        if (!more) throw err
        for (const [host, millionths] of Object.entries(more)) funded[host] = (funded[host] ?? 0) + millionths
      }
    }
  })
}
