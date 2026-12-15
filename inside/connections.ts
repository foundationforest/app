// Connecting an AI app to some of a person's profiles, through a connector, and ending it. The AI
// app gets one access key of each profile the person picks: the profile's spare, already listed, so
// connecting writes nothing at that profile's hosts. Where its spare is handed out already, the next
// one is listed first, one profile at a time (listSpare), then handed.
//
// A request comes in the connect page's address, and anyone can make one naming any server. So the
// app reads from it only the connector it names, goes on only for a connector the caller trusts,
// and asks that connector what the request holds (askConnector): what the person sees and what the
// app acts on is that answer, and a request the connector did not sign shows nothing and writes
// nothing. connect asks again before it writes anything.
//
// Before any key leaves the device, the connection is written into the person's Profiles folder,
// locked, at `connection/<id>`: the connector's origin, the AI app's name, the row's id and secret,
// each profile's label, hosts and the id of the key it handed, and when. So any of the person's
// devices lists it and ends it, and knows which handed keys are taken: a handed key that no
// connection names, and that has not ended, is a spare. Then the row goes to the connector, locked
// with its secret (handoff.ts), and the browser goes back to the AI app.
//
// Changing which profiles a connection shares (shareProfiles) sets the whole list: the same key for
// a profile kept, read again from its newest profile entry, since the record keeps only its id; a
// key handed as connecting hands one for a profile added. The record is written first, marked as
// changing and naming the keys taken off (`ending`), so no key leaves the device, nor stays handed,
// that no record names. Then the whole list goes to the connector, locked as the row is, and each key
// taken off is ended, whatever the connector answered; then the record is written plain. A change cut
// midway stays marked, and the same call finishes it, with the same keys. No profile left ends the
// connection.
//
// Ending marks the record as ended, tells the connector to delete the row, showing it the row's
// secret, then ends each key, one profile at a time (endHandedKey, which lists the next spare), at
// the hosts the record holds. The record is removed only once the connector said the row is gone
// and every key is ended: until then it stays, marked, and ending is finished later. A connector
// that does not answer stops no key from ending, and it heals itself too: a call that finds no key
// in its row counting any more deletes the row (connector/server.ts).
//
// The record's body is padded, as the list of started folders is (started.ts): a locked entry shows
// its size, and it would say how many profiles the connection shares.

import { type Body, type Entry, MAX_HOSTS, canonical, folderIdOf, hostsOf, isDelete, keysOf, normalizeOrigin, startOf } from '@foundationforest/hosts'
import { type MainKey, mainKey } from '@foundationforest/keys'
import { base64urlnopad as b64u, hex } from '@scure/base'

import { mustHaveAnswered, newest } from './copies.ts'
import { EMAILS_PATH, type Emails, emailsIn, pushedFor } from './emails.ts'
import { Closed, NotHanded, NotStarted, endHandedKey, isClosed, listSpare, openLocked, writeEntries } from './folders.ts'
import { MAX_SHARED, ROW_ID_BYTES, SECRET_BYTES, type Shared, bytesOf, cleanName, connectorOf, isAddress, isRowId, lockRow, rowText } from './handoff.ts'
import { keyOf, whose } from './keys.ts'
import { type Failed, NotAnswered, readFolderAt, whyNot } from './read.ts'
import { type Reach, nowOf, oneAtATime } from './send.ts'
import type { Listed } from './started.ts'
import { NoHosts } from './unlock.ts'

/** Where a connection's record lives in the Profiles folder: `connection/<id>`. */
export const CONNECTION_PATH = 'connection'
/** The size a record's canonical text is padded to, or to a multiple of. */
export const RECORD_BYTES = 4_096

/** A profile in a connection's record: its label, its hosts and the id of the key handed out. */
export type InRecord = { label: string; key: string; hosts: string[] }

/**
 * A connection, as its record says: its id, the last segment of its record's path, 16 random bytes
 * in lower-case hex; the connector's origin; the AI app's name; the row's id at the connector and
 * its secret, in base64url; each profile shared; when it was made, in ms since 1970; whether ending
 * it has begun; whether a change to its profiles is not finished (shareProfiles), the connector not
 * having taken the list; and the profiles taken off whose keys are not ended yet.
 */
export type Connection = {
  id: string
  connector: string
  name: string
  row: string
  secret: string
  profiles: InRecord[]
  made: number
  ended: boolean
  changing: boolean
  ending: InRecord[]
}

/** What a connector answers for a request, as the person is shown it: the connector, the AI app's name, where the browser goes back to, and until when, in ms since 1970. */
export type Asked = { connector: string; name: string; redirect: string; until: number }

/** The request names a connector the caller does not trust: nothing is asked of it, and nothing is read or written. */
export class UntrustedConnector extends Error {
  readonly connector: string
  constructor(connector: string) {
    super(`This sign-in goes through ${connector}, which this app does not hand keys to.`)
    this.name = 'UntrustedConnector'
    this.connector = connector
  }
}

/** The connector does not answer for this request: it did not sign it, or it made its connection already. */
export class RequestRefused extends Error {
  readonly code: string
  constructor(code: string) {
    super(`The connector does not answer for this sign-in (${code}). Start it again from the AI app.`)
    this.name = 'RequestRefused'
    this.code = code
  }
}

/** The request is past its time: the AI app asks again. */
export class RequestExpired extends Error {
  constructor() {
    super('This sign-in is too old. Start it again from the AI app.')
    this.name = 'RequestExpired'
  }
}

/** The connector did not take the row, or did not answer. The keys count as handed, and the connection is listed: end it. */
export class NotConnected extends Error {
  /** The connection's id, to end it. */
  readonly id: string
  constructor(id: string, why: string) {
    super(`The connector did not take the connection (${why}). Its keys count as handed out: end it.`)
    this.name = 'NotConnected'
    this.id = id
  }
}

/** Ending this connection has begun: End finishes it, and nothing else changes it. */
export class BeingEnded extends Error {
  constructor() {
    super('This connection is being ended: end it again to finish.')
    this.name = 'BeingEnded'
  }
}

/** No record of this connection in the Profiles folder, every host it names having answered. */
export class NoSuchConnection extends Error {
  constructor() {
    super('No such connection.')
    this.name = 'NoSuchConnection'
  }
}

const isText = (v: unknown): v is string => typeof v === 'string'
const randomHex = (bytes: number) => hex.encode(crypto.getRandomValues(new Uint8Array(bytes)))
const isHosts = (v: unknown): v is string[] => Array.isArray(v) && v.length >= 1 && v.length <= MAX_HOSTS && v.every((h) => isText(h) && normalizeOrigin(h) === h)

/** A profile as a record holds it: its fields, in their order. */
const inRecord = ({ label, key, hosts }: InRecord): InRecord => ({ label, key, hosts })

/** A record's body: the connection, its canonical text padded with spaces to a multiple of RECORD_BYTES. */
function recordBody(c: Connection): Body {
  const body = {
    connector: c.connector,
    name: c.name,
    row: c.row,
    secret: c.secret,
    profiles: c.profiles.map(inRecord),
    made: c.made,
    ...(c.ended && { ended: true }),
    ...(c.changing && { changing: true }),
    ...(c.ending.length && { ending: c.ending.map(inRecord) }),
  }
  const size = new TextEncoder().encode(canonical({ ...body, pad: '' })).length
  return { ...body, pad: ' '.repeat(Math.ceil(size / RECORD_BYTES) * RECORD_BYTES - size) }
}

/** The connection a record's body holds, or null where it is not one. */
function connectionOf(id: string, body: Body): Connection | null {
  const { connector, name, row, secret, profiles, made, ended, changing, ending = [] } = body
  if (!isText(connector) || !isText(name) || !isRowId(row) || !bytesOf(secret, SECRET_BYTES) || !Number.isSafeInteger(made)) return null
  if ((ended !== undefined && ended !== true) || (changing !== undefined && changing !== true)) return null
  const list = (v: unknown): InRecord[] | null =>
    Array.isArray(v) && v.every((p) => typeof p === 'object' && p !== null && isText((p as Body).label) && isText((p as Body).key) && isHosts((p as Body).hosts))
      ? (v as Body[]).map((p) => ({ label: p.label as string, key: p.key as string, hosts: [...(p.hosts as string[])] }))
      : null
  const shared = list(profiles)
  const going = list(ending)
  if (!shared || !going) return null
  return { id, connector, name, row, secret: secret as string, profiles: shared, made: made as number, ended: ended === true, changing: changing === true, ending: going }
}

/** The keys the connections name: those they share and those taken off and not ended yet. None of them is handed again. */
const takenBy = (connections: readonly Connection[]) => new Set(connections.flatMap((c) => [...c.profiles, ...c.ending].map((p) => p.key)))

/** The connection a record entry holds; null for a delete, a plain entry, one that does not open, or one that is no record. */
async function recordOf(main: MainKey, id: string, e: Entry): Promise<Connection | null> {
  if (isDelete(e) || e.fields.locked === undefined) return null
  try {
    return connectionOf(id, await openLocked(main, e))
  } catch {
    return null
  }
}

/**
 * The connections `main`'s Profiles folder records, oldest first; the hosts that did not answer; and
 * the hosts the folder names. NoHosts when none is given, NotStarted when no host holds it,
 * NotAnswered when none that may hold it answered.
 */
async function readConnections(main: MainKey, hosts: readonly string[], reach: Reach): Promise<{ connections: Connection[]; failed: Failed[]; named: string[]; emails: Emails | null }> {
  if (!hosts.length) throw new NoHosts()
  const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [CONNECTION_PATH, EMAILS_PATH])
  if (!read.profile || isDelete(read.profile)) throw read.failed.length ? new NotAnswered(read.failed) : new NotStarted()
  const connections: Connection[] = []
  for (const [path, e] of read.current) {
    if (!path.startsWith(`${CONNECTION_PATH}/`)) continue
    const c = await recordOf(main, path.slice(CONNECTION_PATH.length + 1), e)
    if (c) connections.push(c)
  }
  // Morning emails in a form this app does not read are left out of the row, never a reason not to connect.
  const emails = await emailsIn(main, read).catch(() => null)
  return { connections: connections.sort((a, b) => a.made - b.made), failed: read.failed, named: read.hosts, emails }
}

/**
 * The connections the person's Profiles folder records, oldest first, and the hosts that did not
 * answer, as readStarted gives them: one of them could hold a record the others lack. Any device
 * holding the seed lists them. A plain entry there, or one that does not open as a record, is
 * skipped. NotAnswered when no host that holds the folder answered.
 */
export async function listConnections(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<{ connections: Connection[]; unread: Failed[] }> {
  const read = await readConnections(await mainKey(seed, ''), hosts, reach)
  return { connections: read.connections, unread: read.failed }
}

/**
 * What the connector a request names answers for it: asked only of a connector in `trusted`, and
 * read as the person is shown it, its name cleaned again (handoff.ts) and where it goes back to
 * checked. UntrustedConnector before anything is asked; RequestExpired or RequestRefused where the
 * connector says so; NotAnswered where it does not answer.
 */
export async function askConnector(request: string, trusted: readonly string[], reach: Reach = {}): Promise<Asked> {
  const connector = connectorOf(request)
  if (!trusted.includes(connector)) throw new UntrustedConnector(connector)
  let res: Response
  try {
    res = await (reach.fetch ?? fetch)(`${connector}/request?request=${encodeURIComponent(request)}`, { referrerPolicy: 'no-referrer' })
  } catch (err) {
    throw new NotAnswered([{ host: connector, error: (err as Error).message }])
  }
  const answer = (await res.json().catch(() => null)) as { error?: unknown; name?: unknown; redirect?: unknown; until?: unknown } | null
  if (!res.ok) throw answer?.error === 'expired' ? new RequestExpired() : new RequestRefused(isText(answer?.error) ? answer.error : String(res.status))
  const name = cleanName(answer?.name)
  if (!name || !isAddress(answer?.redirect) || !Number.isSafeInteger(answer?.until)) throw new RequestRefused('its answer is not one')
  return { connector, name, redirect: answer.redirect, until: answer.until as number }
}

/** What to connect: the connector's request, as it came in the address; the connectors the caller trusts, by origin; the profiles the person picked (label and hosts, from the list of started folders); and the Profiles folder's hosts. */
export type ConnectHow = { request: string; trusted: readonly string[]; folders: readonly Listed[]; hosts: readonly string[] }

/**
 * The key `folder`'s profile hands out now, from its newest profile entry, every host it names
 * having answered, as a step that writes one reads it (copies.ts): `kept`, the key a connection
 * shares already, where it is a handed key of the present life that has not ended; else its first
 * handed key of that life that has not ended and that no connection names, or, where there is none,
 * the next one, listed first. A host that did not answer stops it, so an ended key, or a closed
 * folder's, is never handed out. The folder must be started and not closed.
 */
async function keyToHand(main: MainKey, folder: Listed, taken: ReadonlySet<string>, reach: Reach, kept?: string): Promise<{ hosts: string[]; id: string; secret: Uint8Array }> {
  const n = await newest(main, folder.hosts, reach)
  mustHaveAnswered(n)
  if (!n.body) throw new NotStarted()
  if (isClosed(n.body)) throw new Closed()
  const start = startOf(n.body)
  const ours = await whose(main.secret, start, keysOf(n.body))
  const live = new Set(keysOf(n.body).filter((k) => k.end === undefined).map((k) => k.id))
  const same = kept === undefined ? undefined : ours.get(kept)
  const free = [...ours].filter(([id, w]) => w.family === 'handed' && live.has(id) && !taken.has(id)).sort((a, b) => a[1].count - b[1].count)
  const count = same?.family === 'handed' && live.has(kept!) ? same.count : free[0]?.[1].count
  if (count !== undefined) {
    const key = await keyOf(main.secret, 'handed', start, count)
    return { hosts: n.hosts, id: key.id, secret: key.key.secret }
  }
  const { spare, profile } = await listSpare(main, folder.hosts, reach)
  return { hosts: hostsOf(profile.fields.body), id: spare.id, secret: spare.key.secret }
}

/** Whether `back`, where the connector sends the browser, is the address the request goes back to, but for what it adds. */
function sameTarget(back: string, meant: string): boolean {
  const b = new URL(back)
  const m = new URL(meant)
  return b.origin === m.origin && b.pathname === m.pathname
}

/** A stand-in for each profile's folder id and key, at their longest, to see before reading whether the profiles fit in one row. */
const STAND_IN = { folder: '1'.repeat(44), id: '0'.repeat(32), key: 'A'.repeat(43), notify: `https://${'n'.repeat(60)}`, address: 'A'.repeat(43) }

/**
 * An AI app connected to the profiles picked: the connector asked what the request holds, a key of
 * each profile handed out (keyToHand), the row locked, the record written into the Profiles folder,
 * then the row given to the connector. Gives where the browser goes now, back to the AI app, and
 * the connection. Refused before anything is read or written: no profile, more than MAX_SHARED, a
 * label twice, profiles that do not fit in one row (TooLarge), a connector `trusted` does not list
 * (UntrustedConnector), a request its connector does not answer for (RequestRefused) or that is past
 * its time (RequestExpired). Every host the Profiles folder names must answer, since one that did
 * not could record a key handed out already; a host given that it no longer names need not.
 * NotConnected, with the connection's id, once the record is written but the connector did not
 * take the row.
 */
export async function connect(seed: Uint8Array, how: ConnectHow, reach: Reach = {}): Promise<{ redirect: string; connection: Connection }> {
  if (!how.folders.length) throw new Error('Pick at least one profile.')
  if (how.folders.length > MAX_SHARED) throw new Error(`One connection shares at most ${MAX_SHARED} profiles: connect fewer at a time.`)
  const labels = how.folders.map((f) => f.label)
  if (labels.includes('') || new Set(labels).size !== labels.length) throw new Error('Each profile is picked once, and the Profiles folder never.')
  rowText('0'.repeat(ROW_ID_BYTES * 2), how.folders.map((f) => ({ label: f.label, hosts: [...f.hosts], ...STAND_IN })))
  const asked = await askConnector(how.request, how.trusted, reach)
  return oneAtATime(reach, async (reach) => {
    if (nowOf(reach) >= asked.until) throw new RequestExpired()
    const profiles = await mainKey(seed, '')
    const read = await readConnections(profiles, how.hosts, reach)
    const unread = read.failed.filter((f) => read.named.includes(f.host))
    if (unread.length) throw new NotAnswered(unread)
    const taken = takenBy(read.connections)
    const shared: Shared[] = []
    for (const folder of how.folders) {
      const main = await mainKey(seed, folder.label)
      const key = await keyToHand(main, folder, taken, reach)
      shared.push({ label: folder.label, folder: folderIdOf(main.publicKey), hosts: key.hosts, id: key.id, key: b64u.encode(key.secret), ...pushedFor(read.emails, folder.label) })
    }
    const secret = crypto.getRandomValues(new Uint8Array(SECRET_BYTES))
    const row = randomHex(ROW_ID_BYTES)
    const locked = await lockRow(row, secret, shared)
    const connection: Connection = {
      id: randomHex(16),
      connector: asked.connector,
      name: asked.name,
      row,
      secret: b64u.encode(secret),
      profiles: shared.map((s) => ({ label: s.label, key: s.id, hosts: s.hosts })),
      made: nowOf(reach),
      ended: false,
      changing: false,
      ending: [],
    }
    await writeEntries(profiles, [{ path: `${CONNECTION_PATH}/${connection.id}`, body: recordBody(connection), locked: true }], how.hosts, reach)
    let res: Response
    try {
      res = await (reach.fetch ?? fetch)(`${asked.connector}/connect`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ request: how.request, row: connection.row, secret: connection.secret, locked: b64u.encode(locked) }),
        referrerPolicy: 'no-referrer',
      })
    } catch (err) {
      throw new NotConnected(connection.id, `it did not answer: ${(err as Error).message}`)
    }
    const answer = (await res.json().catch(() => null)) as { redirect?: unknown; error?: unknown } | null
    const redirect = res.ok && isAddress(answer?.redirect) && sameTarget(answer.redirect, asked.redirect) ? answer.redirect : null
    if (!redirect) throw new NotConnected(connection.id, res.ok ? 'its answer names no address to go back to' : `${res.status} ${isText(answer?.error) ? answer.error : ''}`.trim())
    return { redirect, connection }
  })
}

/** How a connection ended: what the connector said of its row, each profile's key, whether the record was removed, and the hosts of the Profiles folder that did not answer. */
export type Ended = {
  /** `ended`: it deleted the row; `gone`: it held none by that id; `unanswered`: it did not answer, or refused. */
  connector: 'ended' | 'gone' | 'unanswered'
  /** Each profile shared: its key ended now, ended before, or not, with why. */
  profiles: Array<{ label: string; key: 'ended' | 'was ended' } | { label: string; key: 'not ended'; error: string }>
  /** Whether the record was removed: only once the row is gone and every key is ended. Until then it stays, marked as ended. */
  removed: boolean
  /** Why the record was not removed, where the row is gone and every key ended: ending again removes it. Where a host did not answer, it may be removed there already. */
  notRemoved?: string
  unread: Failed[]
}

/** A POST about the row to its connector, at `path`: shown its secret, in the body, never in the address, with `more`. Whether it answered yes, held no row by that id, or did not answer or refused. */
async function toRow(c: Connection, path: '/end' | '/share', more: object, reach: Reach): Promise<'yes' | 'gone' | 'unanswered'> {
  try {
    const res = await (reach.fetch ?? fetch)(`${c.connector}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ row: c.row, secret: c.secret, ...more }),
      referrerPolicy: 'no-referrer',
    })
    await res.body?.cancel()
    return res.ok ? 'yes' : res.status === 404 ? 'gone' : 'unanswered'
  } catch {
    return 'unanswered'
  }
}

/** Each key of `profiles` ended, one profile at a time, with endHandedKey, at the hosts the record holds: ended now, ended before, or not, with why. */
async function endKeys(seed: Uint8Array, profiles: readonly InRecord[], reach: Reach): Promise<Ended['profiles']> {
  const ended: Ended['profiles'] = []
  for (const p of profiles) {
    try {
      await endHandedKey(await mainKey(seed, p.label), p.key, p.hosts, reach)
      ended.push({ label: p.label, key: 'ended' })
    } catch (err) {
      // NotHanded: ended already, or of an earlier life of a folder closed since, which ended it.
      if (err instanceof NotHanded) ended.push({ label: p.label, key: 'was ended' })
      else ended.push({ label: p.label, key: 'not ended', error: whyNot(err) })
    }
  }
  return ended
}

/**
 * A connection ended, or its ending finished: its record marked as ended, the connector told to
 * delete its row, then each key it handed ended, those taken off by a change not finished
 * included, one profile at a time, with endHandedKey, at the hosts the record holds, then its record
 * removed, once the connector said the row is gone and
 * every key is ended. What did not happen keeps the record, marked, to try again: once the record is
 * marked, nothing is thrown, and each step that failed is given back with why. NoSuchConnection
 * where no record has this id and every host the folder names answered; NotAnswered where one did
 * not, and could hold it: both before anything is written.
 */
export function endConnection(seed: Uint8Array, id: string, hosts: readonly string[], reach: Reach = {}): Promise<Ended> {
  return oneAtATime(reach, async (reach) => {
    const profiles = await mainKey(seed, '')
    const read = await readConnections(profiles, hosts, reach)
    const c = read.connections.find((c) => c.id === id)
    if (!c) {
      const unread = read.failed.filter((f) => read.named.includes(f.host))
      throw unread.length ? new NotAnswered(unread) : new NoSuchConnection()
    }
    const path = `${CONNECTION_PATH}/${c.id}`
    if (!c.ended) await writeEntries(profiles, [{ path, body: recordBody({ ...c, ended: true }), locked: true }], hosts, reach)
    const deleted = await toRow(c, '/end', {}, reach)
    const connector = deleted === 'yes' ? 'ended' : deleted
    // The keys of a change not finished, taken off and not ended yet, end with the rest.
    const ended = await endKeys(seed, [...c.profiles, ...c.ending], reach)
    if (connector === 'unanswered' || ended.some((p) => p.key === 'not ended')) return { connector, profiles: ended, removed: false, unread: read.failed }
    // By now the record is marked, the row gone and every key ended: a removal that fails is given
    // back, never thrown as if nothing had been written.
    const notRemoved = await writeEntries(profiles, [{ path, body: null }], hosts, reach).then(() => null, whyNot)
    return { connector, profiles: ended, removed: notRemoved === null, ...(notRemoved !== null && { notRemoved }), unread: read.failed }
  })
}

/** What changing a connection's profiles came to (shareProfiles). */
export type Reshared = {
  /** `shared`: it took the list; `gone`: it held no row by that id; `unanswered`: it did not answer, or refused; `unchanged`: the same profiles with the same keys, nothing under way, so nothing was written and it was not asked. */
  connector: 'shared' | 'gone' | 'unanswered' | 'unchanged'
  /** Each profile taken off, by this change or one before it not finished: its key ended now, ended before, or not, with why. */
  takenOff: Ended['profiles']
  /** Whether the change is finished: the connector took the list, or holds no row, and every key taken off is ended. Until then the same call finishes it. */
  finished: boolean
  /** Why the record could not be written plain, where all else is done: calling again writes it. */
  notFinished?: string
  /** The connection, as its record says now. */
  connection: Connection
  unread: Failed[]
}

/**
 * The profiles a connection shares set to `folders`, picked from the list of started folders, as a
 * whole list: each profile it shares already keeps its key, read again from its newest profile entry;
 * each one added gets one as `connect` hands one, its push address with it where morning emails are
 * on, and so does one whose key ended since. Every key is had first, every host each folder names
 * having answered, before anything is written. Then the record is written, marked as changing and
 * naming the keys taken off; then the whole list goes to the connector, locked as the row is; then
 * each key taken off is ended, whatever the connector answered; then the record is written plain. A
 * change cut midway stays marked, and calling again with the same profiles finishes it, with the same
 * keys. With no profile, the connection is ended (endConnection). Refused before anything is read or
 * written: more than MAX_SHARED, a label twice or the Profiles folder's, profiles that do not fit in
 * one row (TooLarge). NoSuchConnection, NotAnswered and BeingEnded before anything is written; once
 * the record is written, nothing is thrown, and what was done is given back.
 */
export function shareProfiles(seed: Uint8Array, id: string, folders: readonly Listed[], hosts: readonly string[], reach: Reach = {}): Promise<{ ended: Ended } | { changed: Reshared }> {
  if (folders.length > MAX_SHARED) throw new Error(`One connection shares at most ${MAX_SHARED} profiles.`)
  const labels = folders.map((f) => f.label)
  if (labels.includes('') || new Set(labels).size !== labels.length) throw new Error('Each profile is picked once, and the Profiles folder never.')
  if (folders.length) rowText('0'.repeat(ROW_ID_BYTES * 2), folders.map((f) => ({ label: f.label, hosts: [...f.hosts], ...STAND_IN })))
  return oneAtATime(reach, async (reach) => {
    const profiles = await mainKey(seed, '')
    const read = await readConnections(profiles, hosts, reach)
    const unread = read.failed.filter((f) => read.named.includes(f.host))
    const c = read.connections.find((c) => c.id === id)
    if (!c) throw unread.length ? new NotAnswered(unread) : new NoSuchConnection()
    if (c.ended) throw new BeingEnded()
    if (!folders.length) return { ended: await endConnection(seed, id, hosts, reach) }
    // As when connecting: a host that did not answer could record a key handed out already.
    if (unread.length) throw new NotAnswered(unread)
    const taken = takenBy(read.connections)
    const keys = new Map(c.profiles.map((p) => [p.label, p.key]))
    const shared: Shared[] = []
    for (const folder of folders) {
      const main = await mainKey(seed, folder.label)
      const key = await keyToHand(main, folder, taken, reach, keys.get(folder.label))
      shared.push({ label: folder.label, folder: folderIdOf(main.publicKey), hosts: key.hosts, id: key.id, key: b64u.encode(key.secret), ...pushedFor(read.emails, folder.label) })
    }
    // The same profiles with the same keys, and nothing under way: nothing to write. A key ended since, as when its folder was closed and started again, is a change.
    const same = shared.length === c.profiles.length && shared.every((s) => c.profiles.some((p) => p.label === s.label && p.key === s.id))
    if (same && !c.changing && !c.ending.length) return { changed: { connector: 'unchanged', takenOff: [], finished: true, connection: c, unread: read.failed } }
    const kept = new Set(shared.map((s) => s.id))
    const going = [...c.ending, ...c.profiles].filter((p, i, all) => !kept.has(p.key) && all.findIndex((q) => q.key === p.key) === i)
    const marked: Connection = { ...c, profiles: shared.map((s) => ({ label: s.label, key: s.id, hosts: s.hosts })), changing: true, ending: going }
    const path = `${CONNECTION_PATH}/${c.id}`
    await writeEntries(profiles, [{ path, body: recordBody(marked), locked: true }], hosts, reach)

    // From here on the record says what is under way: nothing is thrown as if nothing had been written.
    const answered = await toRow(c, '/share', { locked: b64u.encode(await lockRow(c.row, b64u.decode(c.secret), shared)) }, reach)
    const connector = answered === 'yes' ? 'shared' : answered
    const takenOff = await endKeys(seed, going, reach)
    const done: Connection = { ...marked, changing: connector === 'unanswered', ending: going.filter((_, i) => takenOff[i]!.key === 'not ended') }
    const notFinished =
      done.changing && done.ending.length === going.length ? null : await writeEntries(profiles, [{ path, body: recordBody(done), locked: true }], hosts, reach).then(() => null, whyNot)
    const now = notFinished === null ? done : marked
    return { changed: { connector, takenOff, finished: !now.changing && !now.ending.length, ...(notFinished !== null && { notFinished }), connection: now, unread: read.failed } }
  })
}
