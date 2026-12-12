// Connecting an AI app to some of a person's profiles, through a connector, and ending it. The AI
// app gets one access key of each profile the person picks: the profile's spare, already listed, so
// connecting writes nothing at that profile's hosts. Where its spare is handed out already, the next
// one is listed first, one profile at a time (listSpare), then handed.
//
// Before any key leaves the device, the connection is written into the person's Profiles folder,
// locked, at `connection/<id>`: the connector's origin, the AI app's name, the row's id and secret,
// each profile's label and the id of the key it handed, and when. So any of the person's devices
// lists it and ends it, and knows which handed keys are taken: a handed key that no connection
// names, and that has not ended, is a spare. Then the row goes to the connector, locked with its
// secret (handoff.ts), and the browser goes back to the AI app.
//
// Ending tells the connector to delete the row, showing it the row's secret, then ends each key, one
// profile at a time (endHandedKey, which lists the next spare), then removes the record. A connector
// that does not answer does not stop it: the keys end anyway, and the caller is told. A key that
// does not end keeps the record, so ending can be tried again.
//
// The record's body is padded, as the list of started folders is (started.ts): a locked entry shows
// its size, and it would say how many profiles the connection shares.

import { type Body, type Entry, canonical, folderIdOf, isDelete, keysOf, startOf } from '@foundationforest/hosts'
import { type MainKey, mainKey } from '@foundationforest/keys'
import { base64urlnopad as b64u, hex } from '@scure/base'

import { Closed, NotHanded, NotStarted, endHandedKey, isClosed, listSpare, openLocked, writeEntries } from './folders.ts'
import { ROW_ID_BYTES, SECRET_BYTES, type Shared, bytesOf, isRowId, lockRow, readRequest } from './handoff.ts'
import { keyOf, whose } from './keys.ts'
import { type Failed, NotAnswered, readFolderAt } from './read.ts'
import { type Reach, nowOf, oneAtATime } from './send.ts'
import { type Listed, readStarted } from './started.ts'
import { NoHosts } from './unlock.ts'

/** Where a connection's record lives in the Profiles folder: `connection/<id>`. */
export const CONNECTION_PATH = 'connection'
/** The size a record's canonical text is padded to, or to a multiple of. */
export const RECORD_BYTES = 4_096

/**
 * A connection, as its record says: its id, the last segment of its record's path, 16 random bytes
 * in lower-case hex; the connector's origin; the AI app's name; the row's id at the connector and
 * its secret, in base64url; each profile shared, its label and the id of the key handed out; and
 * when it was made, in ms since 1970.
 */
export type Connection = { id: string; connector: string; name: string; row: string; secret: string; profiles: Array<{ label: string; key: string }>; made: number }

/** The request is past its time: the AI app asks again. */
export class RequestExpired extends Error {
  constructor() {
    super('This sign-in is too old. Start it again from the AI app.')
    this.name = 'RequestExpired'
  }
}

/** The connector did not take the row, or did not answer. The keys count as handed, and the connection is listed: end it. */
export class NotConnected extends Error {
  readonly connection: Connection
  constructor(connection: Connection, why: string) {
    super(`The connector did not take the connection (${why}). Its keys count as handed out: end it.`)
    this.name = 'NotConnected'
    this.connection = connection
  }
}

/** No record of this connection in the Profiles folder. */
export class NoSuchConnection extends Error {
  constructor() {
    super('No such connection.')
    this.name = 'NoSuchConnection'
  }
}

const isText = (v: unknown): v is string => typeof v === 'string'
const randomHex = (bytes: number) => hex.encode(crypto.getRandomValues(new Uint8Array(bytes)))

/** A record's body: the connection, its canonical text padded with spaces to a multiple of RECORD_BYTES. */
function recordBody(c: Connection): Body {
  const body = { connector: c.connector, name: c.name, row: c.row, secret: c.secret, profiles: c.profiles.map(({ label, key }) => ({ label, key })), made: c.made }
  const size = new TextEncoder().encode(canonical({ ...body, pad: '' })).length
  return { ...body, pad: ' '.repeat(Math.ceil(size / RECORD_BYTES) * RECORD_BYTES - size) }
}

/** The connection a record's body holds, or null where it is not one. */
function connectionOf(id: string, body: Body): Connection | null {
  const { connector, name, row, secret, profiles, made } = body
  if (!isText(connector) || !isText(name) || !isRowId(row) || !bytesOf(secret, SECRET_BYTES) || !Number.isSafeInteger(made)) return null
  if (!Array.isArray(profiles) || !profiles.every((p) => typeof p === 'object' && p !== null && isText((p as Body).label) && isText((p as Body).key))) return null
  return { id, connector, name, row, secret: secret as string, profiles: (profiles as Body[]).map((p) => ({ label: p.label as string, key: p.key as string })), made: made as number }
}

/** The connection a record entry holds; null for a delete, a plain entry, one that does not open, or one that is no record. */
async function recordOf(main: MainKey, id: string, e: Entry): Promise<Connection | null> {
  if (isDelete(e) || e.fields.locked === undefined) return null
  try {
    return connectionOf(id, await openLocked(main, e))
  } catch {
    return null
  }
}

/** The connections `main`'s Profiles folder records, oldest first, and the hosts that did not answer. NotStarted when no host holds it, NotAnswered when none that may hold it answered. */
async function readConnections(main: MainKey, hosts: readonly string[], reach: Reach): Promise<{ connections: Connection[]; failed: Failed[] }> {
  if (!hosts.length) throw new NoHosts()
  const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [CONNECTION_PATH])
  if (!read.profile || isDelete(read.profile)) throw read.failed.length ? new NotAnswered(read.failed) : new NotStarted()
  const connections: Connection[] = []
  for (const [path, e] of read.current) {
    if (!path.startsWith(`${CONNECTION_PATH}/`)) continue
    const c = await recordOf(main, path.slice(CONNECTION_PATH.length + 1), e)
    if (c) connections.push(c)
  }
  return { connections: connections.sort((a, b) => a.made - b.made), failed: read.failed }
}

/** The connections the person's Profiles folder records, oldest first: any device holding the seed lists them. A plain entry there, or one that does not open as a record, is skipped. */
export async function listConnections(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<Connection[]> {
  return (await readConnections(await mainKey(seed, ''), hosts, reach)).connections
}

/** What to connect: the connector's request, as it came in the address, the profiles the person picked (label and hosts, from the list of started folders), and the Profiles folder's hosts. */
export type ConnectHow = { request: string; folders: readonly Listed[]; hosts: readonly string[] }

/**
 * The key `folder`'s profile hands out now: its first handed key of the present life that has not
 * ended and that no connection names, or, where there is none, the next one, listed first. The
 * folder must be started and not closed.
 */
async function keyToHand(main: MainKey, folder: Listed, taken: ReadonlySet<string>, reach: Reach): Promise<{ hosts: string[]; id: string; secret: Uint8Array }> {
  const read = await readFolderAt(folderIdOf(main.publicKey), folder.hosts, reach, [])
  if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
  if (!read.profile || isDelete(read.profile)) throw new NotStarted()
  const body = read.profile.fields.body!
  if (isClosed(body)) throw new Closed()
  const start = startOf(body)
  const ours = await whose(main.secret, start, keysOf(body))
  const live = new Set(keysOf(body).filter((k) => k.end === undefined).map((k) => k.id))
  const free = [...ours]
    .filter(([id, w]) => w.family === 'handed' && live.has(id) && !taken.has(id))
    .sort((a, b) => a[1].count - b[1].count)
  if (free.length) {
    const key = await keyOf(main.secret, 'handed', start, free[0]![1].count)
    return { hosts: read.hosts, id: key.id, secret: key.key.secret }
  }
  const { spare, profile } = await listSpare(main, folder.hosts, reach)
  return { hosts: [...(profile.fields.body!.hosts as string[])], id: spare.id, secret: spare.key.secret }
}

/** Where the browser goes, from the connector's answer: an https address, or http on loopback. */
function redirectOf(answer: unknown): string | null {
  const redirect = (answer as { redirect?: unknown } | null)?.redirect
  if (!isText(redirect)) return null
  try {
    const u = new URL(redirect)
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) ? redirect : null
  } catch {
    return null
  }
}

/**
 * An AI app connected to the profiles picked: a key of each handed out (keyToHand), the record
 * written into the Profiles folder, then the row, locked with its secret, given to the connector the
 * request names. Gives where the browser goes now, back to the AI app, and the connection. The
 * request is read, not checked: the connector checks it. Every host the Profiles folder names must
 * answer, since one that did not could record a key handed out already. RequestExpired when it is
 * past its time; NotConnected, with the connection, once the record is written but the connector
 * did not take the row.
 */
export async function connect(seed: Uint8Array, how: ConnectHow, reach: Reach = {}): Promise<{ redirect: string; connection: Connection }> {
  const asked = readRequest(how.request)
  if (!how.folders.length) throw new Error('Pick at least one profile.')
  const labels = how.folders.map((f) => f.label)
  if (labels.includes('') || new Set(labels).size !== labels.length) throw new Error('Each profile is picked once, and the Profiles folder never.')
  return oneAtATime(reach, async (reach) => {
    if (nowOf(reach) >= asked.until) throw new RequestExpired()
    const profiles = await mainKey(seed, '')
    const read = await readConnections(profiles, how.hosts, reach)
    if (read.failed.length) throw new NotAnswered(read.failed)
    const taken = new Set(read.connections.flatMap((c) => c.profiles.map((p) => p.key)))
    const shared: Shared[] = []
    for (const folder of how.folders) {
      const main = await mainKey(seed, folder.label)
      const key = await keyToHand(main, folder, taken, reach)
      shared.push({ label: folder.label, folder: folderIdOf(main.publicKey), hosts: key.hosts, id: key.id, key: b64u.encode(key.secret) })
    }
    const secret = crypto.getRandomValues(new Uint8Array(SECRET_BYTES))
    const connection: Connection = {
      id: randomHex(16),
      connector: asked.connector,
      name: asked.name,
      row: randomHex(ROW_ID_BYTES),
      secret: b64u.encode(secret),
      profiles: shared.map((s) => ({ label: s.label, key: s.id })),
      made: nowOf(reach),
    }
    await writeEntries(profiles, [{ path: `${CONNECTION_PATH}/${connection.id}`, body: recordBody(connection), locked: true }], how.hosts, reach)
    const locked = await lockRow(connection.row, secret, shared)
    let res: Response
    try {
      res = await (reach.fetch ?? fetch)(`${asked.connector}/connect`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ request: how.request, row: connection.row, secret: connection.secret, locked: b64u.encode(locked) }),
        referrerPolicy: 'no-referrer',
      })
    } catch (err) {
      throw new NotConnected(connection, `it did not answer: ${(err as Error).message}`)
    }
    const answer: unknown = await res.json().catch(() => null)
    const redirect = res.ok ? redirectOf(answer) : null
    if (!redirect) throw new NotConnected(connection, res.ok ? 'its answer names no address to go back to' : `${res.status} ${String((answer as { error?: unknown } | null)?.error ?? '')}`.trim())
    return { redirect, connection }
  })
}

/** How a connection ended: what the connector said of its row, each profile's key, and whether the record was removed. */
export type Ended = {
  /** `ended`: it deleted the row; `gone`: it held none by that id; `unanswered`: it did not answer, or refused, and the keys ended anyway. */
  connector: 'ended' | 'gone' | 'unanswered'
  /** Each profile shared: its key ended now, ended before, or not, with why. */
  profiles: Array<{ label: string; key: 'ended' | 'was ended' } | { label: string; key: 'not ended'; error: string }>
  /** Whether the record was removed: only once every key is ended. */
  removed: boolean
}

/** The connector told to delete the row: shown its secret, in the body, never in the address. */
async function deleteRow(c: Connection, reach: Reach): Promise<Ended['connector']> {
  try {
    const res = await (reach.fetch ?? fetch)(`${c.connector}/end`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ row: c.row, secret: c.secret }),
      referrerPolicy: 'no-referrer',
    })
    await res.body?.cancel()
    return res.ok ? 'ended' : res.status === 404 ? 'gone' : 'unanswered'
  } catch {
    return 'unanswered'
  }
}

/**
 * A connection ended: the connector told to delete its row, then each key it handed ended, one
 * profile at a time, with endHandedKey, at the hosts the list of started folders gives, then its
 * record removed, once every key is ended. A connector that does not answer stops nothing: it is
 * said in what this gives back. A key that did not end keeps the record, to try again.
 */
export function endConnection(seed: Uint8Array, id: string, hosts: readonly string[], reach: Reach = {}): Promise<Ended> {
  return oneAtATime(reach, async (reach) => {
    const profiles = await mainKey(seed, '')
    const c = (await readConnections(profiles, hosts, reach)).connections.find((c) => c.id === id)
    if (!c) throw new NoSuchConnection()
    const connector = await deleteRow(c, reach)
    const started = new Map((await readStarted(seed, hosts, reach)).folders.map((f) => [f.label, f.hosts]))
    const ended: Ended['profiles'] = []
    for (const p of c.profiles) {
      const at = started.get(p.label)
      if (!at) {
        ended.push({ label: p.label, key: 'not ended', error: 'its folder is not in the list of started folders' })
        continue
      }
      try {
        await endHandedKey(await mainKey(seed, p.label), p.key, at, reach)
        ended.push({ label: p.label, key: 'ended' })
      } catch (err) {
        // NotHanded: ended already, or of an earlier life of a folder closed since, which ended it.
        if (err instanceof NotHanded) ended.push({ label: p.label, key: 'was ended' })
        else ended.push({ label: p.label, key: 'not ended', error: (err as Error).message })
      }
    }
    const removed = ended.every((p) => p.key !== 'not ended')
    if (removed) await writeEntries(profiles, [{ path: `${CONNECTION_PATH}/${c.id}`, body: null }], hosts, reach)
    return { connector, profiles: ended, removed }
  })
}
