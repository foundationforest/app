// A profile's folder at its hosts, on the standard's own functions, unchanged: its profile entry
// (profileEntry, giveNotes, listKey, listKnock), ending a key (endKey), merging copies made apart
// (mergeProfiles, copies.ts), reading (readFolder) and writing (write, send.ts).
//
// A profile is never created or deleted: its folder is started, closed and started again. Each step
// that writes a profile entry builds it on the newest one every host the folder names or named holds
// (copies.ts), dates it after every copy, and sends it to every host the new entry names and every
// host that still holds the folder, so one being left drops it. Every step runs whole, one at a time
// (send.ts). Hosts are passed in: the inside names none.

import {
  type Body,
  type Entry,
  RIGHTS,
  type Right,
  type View,
  type Writer,
  endKey,
  entry,
  folderIdOf,
  folderKeyOf,
  giveNotes,
  hostsOf,
  isDelete,
  keysOf,
  knockOf,
  listKey,
  listKnock,
  lockedEntry,
  openEntry,
  profileEntry,
  readFolder,
  startOf,
} from '@foundationforest/hosts'
import { type MainKey, folderKey } from '@foundationforest/keys'

import { type Newest, mustHaveAnswered, newest } from './copies.ts'
import { type Keyed, keyOf, lifeKeys, whose } from './keys.ts'
import { type Reach, type Sent, nowOf, oneAtATime, send } from './send.ts'

/** Some host already holds a profile entry for this folder: it is started, or closed and started again by `startAgain`. */
export class AlreadyStarted extends Error {
  constructor() {
    super('This folder was started already.')
    this.name = 'AlreadyStarted'
  }
}

/** No host asked holds this folder, or it was deleted. */
export class NotStarted extends Error {
  constructor() {
    super('No host asked holds this folder.')
    this.name = 'NotStarted'
  }
}

/** The folder is closed: every key ended. It writes nothing until it is started again. */
export class Closed extends Error {
  constructor() {
    super('This folder is closed. Start it again first.')
    this.name = 'Closed'
  }
}

/** Only a closed folder is started again. */
export class NotClosed extends Error {
  constructor() {
    super('This folder is not closed.')
    this.name = 'NotClosed'
  }
}

/** No host took the profile entry: nothing changed. */
export class NotTaken extends Error {
  readonly sent: Sent
  constructor(sent: Sent) {
    super(`No host took it: ${sent.refused.map((r) => `${r.host} ${r.error}`).join(', ')}.`)
    this.name = 'NotTaken'
    this.sent = sent
  }
}

/** Only a handed key of the folder's present life is ended this way: the app's own key ends when the folder closes. */
export class NotHanded extends Error {
  constructor() {
    super('Only a key handed out, and not yet ended, is ended this way.')
    this.name = 'NotHanded'
  }
}

/** Whether a profile entry's body leaves the folder closed: no key listed that has not ended, so nothing it signs counts from now on. */
export const isClosed = (body: Body | undefined): boolean => keysOf(body).every((k) => k.end !== undefined)

/** A folder key and its count, from the main key: what a locked entry is locked with. */
const lockOf = async (main: MainKey, count: number) => ({ count, key: await folderKey(main.secret, count) })

/** The building ground of a step that writes a profile entry: the newest one, and that the folder is there. */
async function ground(main: MainKey, hosts: readonly string[], reach: Reach, options?: { everything?: boolean }): Promise<Newest & { body: Body }> {
  const n = await newest(main, hosts, reach, options)
  if (!n.body) throw new NotStarted()
  return n as Newest & { body: Body }
}

/**
 * A profile entry with `body`, dated `time`, sent to every host it names, every host still holding
 * the folder, and every host the newest copy named that did not answer the read: one being left may
 * be back. No host taking it throws NotTaken.
 */
async function writeProfile(main: MainKey, n: Newest, body: Body, time: number, reach: Reach): Promise<{ profile: Entry; sent: Sent }> {
  const profile = profileEntry(main, body, time)
  const unread = n.copies.failed.map((f) => f.host).filter((h) => n.hosts.includes(h))
  const sent = await send([...hostsOf(profile.fields.body), ...n.holding, ...unread], [profile], reach)
  if (!sent.took.length) throw new NotTaken(sent)
  return { profile, sent }
}

export type StartOptions = {
  /** Where the folder lives: 1 to 8 origins. */
  hosts: readonly string[]
  /** Whether the folder takes knocks, its knock key listed: every folder but a Profiles folder, unless told. */
  knocks?: boolean
  /** The rights of the app's own key: all four unless told. */
  rights?: readonly Right[]
  /** Its start, which makes its keys' ids: now unless told, so a caller can name a key before the folder starts. */
  start?: number
  /** Entries sent in the same request, after the profile entry, each signed with the app's key: given it, folder key 1, and the profile entry's time. */
  with?: (app: Writer, lock: { count: number; key: Uint8Array }, time: number) => Promise<Entry[]>
}

/** A folder started: its first profile entry, the app's key as a writer, what hosts made of the request, and the entries sent with it. */
export type Started = { profile: Entry; app: Writer; sent: Sent; also: Entry[] }

/**
 * A folder's first profile entry, at `hosts`: its label (but the Profiles folder's, which is empty);
 * its knock key, where it takes knocks; folder key 1; its start, the entry's own time, which every
 * first profile entry carries; and its keys, the app's own and, but on the Profiles folder, one spare
 * with all four rights. Each host is read first: one that holds the folder already, or does not
 * answer, stops it.
 */
export function startFolder(main: MainKey, label: string, options: StartOptions, reach: Reach = {}): Promise<Started> {
  return oneAtATime(reach, async (reach) => {
    const hosts = [...new Set(options.hosts)]
    const n = await newest(main, hosts, reach)
    mustHaveAnswered(n, hosts)
    if (n.newest) throw new AlreadyStarted()
    const time = options.start ?? nowOf(reach)
    const keys = await lifeKeys(main, label, time)
    const listed = [listKey(keys.app.key, keys.app.id, [...(options.rights ?? RIGHTS)]), ...(keys.spare ? [listKey(keys.spare.key, keys.spare.id, [...RIGHTS])] : [])]
    const knocks = options.knocks ?? label !== ''
    const body = await giveNotes(main.secret, { hosts, ...(label !== '' && { label }), ...(knocks && { knock: await listKnock(main.secret, 1) }), folderKey: 1, start: time, keys: listed })
    const profile = profileEntry(main, body, time)
    const app: Writer = { folder: keys.folder, id: keys.app.id, key: keys.app.key }
    const also = options.with ? await options.with(app, await lockOf(main, 1), time) : []
    const sent = await send(hosts, [profile, ...also], reach)
    if (!sent.took.length) throw new NotTaken(sent)
    return { profile, app, sent, also }
  })
}

/** A folder as its hosts show it: the standard's readFolder, from `hosts` and every host its profile entry names, every copy checked; only `paths`, and the profile entry, when asked. */
export function readFolderAt(folder: string, hosts: readonly string[], reach: Reach = {}, paths?: string[]): ReturnType<typeof readFolder> {
  return readFolder([...hosts], folder, nowOf(reach), { ...(reach.fetch && { fetch: reach.fetch }), ...(paths && { paths }) })
}

/** A locked entry of `main`'s folder opened, with the folder key of its count, made from the main key. */
export async function openLocked(main: MainKey, e: Entry): Promise<Body> {
  return (await openEntry(e, new Map([[e.fields.locked ?? 0, await folderKey(main.secret, e.fields.locked ?? 0)]]))).body
}

/** One change to a folder's entries: a body at `path`, locked when asked, or null to delete it. */
export type Change = { path: string; body: Body | null; locked?: boolean }

/** The app's key of the folder's present life, as a writer: refused, Closed, unless the profile entry lists it with `write` and it has not ended. */
async function appWriter(main: MainKey, view: View): Promise<Writer> {
  if (!view.profile || isDelete(view.profile)) throw new NotStarted()
  const app = await keyOf(main.secret, 'app', startOf(view.profile.fields.body), 1)
  const listed = view.keys.find((k) => k.id === app.id)
  if (!listed || listed.end !== undefined || !listed.rights.includes('write')) throw new Closed()
  return { folder: view.folder, id: app.id, key: app.key }
}

/**
 * Entries written, replaced or deleted with the app's own key, in one request, to every host the
 * folder names: plain, or locked with the present folder key. Each is dated later than what it
 * replaces, so a slow clock never makes it lose, and no earlier than the folder's start, so it counts.
 */
export function writeEntries(main: MainKey, changes: readonly Change[], hosts: readonly string[], reach: Reach = {}): Promise<{ entries: Entry[]; sent: Sent }> {
  return oneAtATime(reach, async (reach) => {
    const view = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, changes.map((c) => c.path))
    const writer = await appWriter(main, view)
    const time = Math.max(nowOf(reach), startOf(view.profile!.fields.body), ...changes.map((c) => (view.current.get(c.path)?.fields.time ?? -1) + 1))
    const count = folderKeyOf(view.profile!.fields.body)
    const entries: Entry[] = []
    for (const c of changes) {
      if (c.body !== null && c.locked) {
        if (!count) throw new Error('This folder has no folder key to lock with.')
        entries.push(await lockedEntry(writer, c.path, c.body, time, await lockOf(main, count)))
      } else entries.push(entry(writer, c.path, c.body, time))
    }
    return { entries, sent: await send(view.hosts, entries, reach) }
  })
}

/**
 * A handed key ended, and the next spare listed, in one profile entry: handed out keys go one at a
 * time, and a spare is listed when a profile entry is written anyway, so connecting an AI app
 * writes nothing. The ended key's end is the entry's own time. Moving on is the standard's endKey:
 * a key that held the present folder key or knock secret moves them on, and every key still listed
 * gets its note again. Never on the Profiles folder, which hands out no key.
 */
export function endHandedKey(main: MainKey, label: string, id: string, hosts: readonly string[], reach: Reach = {}): Promise<{ profile: Entry; sent: Sent; spare: Keyed }> {
  return oneAtATime(reach, async (reach) => {
    if (label === '') throw new NotHanded()
    const n = await ground(main, hosts, reach)
    mustHaveAnswered(n)
    const start = startOf(n.body)
    const keys = keysOf(n.body)
    const ours = await whose(main.secret, start, keys)
    if (ours.get(id)?.family !== 'handed' || keys.find((k) => k.id === id)?.end !== undefined) throw new NotHanded()
    const counts = [...ours.values()].filter((w) => w.family === 'handed').map((w) => w.count)
    const spare = await keyOf(main.secret, 'handed', start, Math.max(...counts) + 1)
    const time = Math.max(nowOf(reach), n.after)
    const body = await endKey(main.secret, { ...n.body, keys: [...keys, listKey(spare.key, spare.id, [...RIGHTS])] }, id, time)
    return { ...(await writeProfile(main, n, body, time, reach)), spare }
  })
}

/**
 * A folder closed: one profile entry that ends every key not yet ended, stops knocks (its knock key
 * listed without a key), drops the label and moves the start. Its time and start are later than
 * every entry and every profile entry read, and each key ends one millisecond before, so nothing
 * dated before the start counts, and nothing dated at it either: no key that wrote before can write
 * at it. Each key is ended by the standard's endKey, so each that held the present folder key or
 * knock secret moves them on.
 */
export function closeFolder(main: MainKey, hosts: readonly string[], reach: Reach = {}): Promise<{ profile: Entry; sent: Sent }> {
  return oneAtATime(reach, async (reach) => {
    const n = await ground(main, hosts, reach, { everything: true })
    mustHaveAnswered(n)
    if (isClosed(n.body)) throw new Closed()
    const time = Math.max(nowOf(reach), n.after, n.copies.latest + 1)
    let body = n.body
    for (const key of keysOf(body)) if (key.end === undefined) body = await endKey(main.secret, body, key.id, time - 1)
    const { label: _, ...closed } = body
    const knock = knockOf(closed)
    return writeProfile(main, n, { ...closed, ...(knock && { knock: { count: knock.count } }), start: time }, time, reach)
  })
}

/**
 * A closed folder started again, at the hosts it names: a start later than the one before, so
 * nothing from its earlier lives counts; new keys, whose ids that start makes new; its label back;
 * and the folder key and the knock key one count on, so no key of an earlier life holds them.
 */
export function startAgain(main: MainKey, label: string, hosts: readonly string[], options: Pick<StartOptions, 'rights'> = {}, reach: Reach = {}): Promise<{ profile: Entry; sent: Sent; app: Writer }> {
  return oneAtATime(reach, async (reach) => {
    const n = await ground(main, hosts, reach)
    mustHaveAnswered(n)
    if (!isClosed(n.body)) throw new NotClosed()
    const time = Math.max(nowOf(reach), n.after, startOf(n.body) + 1)
    const keys = await lifeKeys(main, label, time)
    const knock = knockOf(n.body)
    const body = await giveNotes(main.secret, {
      ...n.body,
      ...(label !== '' && { label }),
      ...(knock && { knock: await listKnock(main.secret, knock.count + 1) }),
      folderKey: folderKeyOf(n.body) + 1,
      start: time,
      keys: [...keysOf(n.body), listKey(keys.app.key, keys.app.id, [...(options.rights ?? RIGHTS)]), ...(keys.spare ? [listKey(keys.spare.key, keys.spare.id, [...RIGHTS])] : [])],
    })
    return { ...(await writeProfile(main, n, body, time, reach)), app: { folder: keys.folder, id: keys.app.id, key: keys.app.key } }
  })
}

/**
 * A folder moved to the hosts `to`: first its profile entry naming them, sent to them and to every
 * host that held it, so each host being left drops it; then every entry that counts, copied in one
 * request to each host new to it. Entries only: no file is copied. A host being left may be down;
 * every other host it names must answer.
 */
export function moveFolder(main: MainKey, to: readonly string[], hosts: readonly string[], reach: Reach = {}): Promise<{ profile: Entry; sent: Sent; copied: Sent | null }> {
  return oneAtATime(reach, async (reach) => {
    const next = [...new Set(to)]
    const n = await ground(main, hosts, reach)
    const leaving = [...n.hosts, ...n.holding].filter((h) => !next.includes(h))
    mustHaveAnswered(n, n.hosts, leaving)
    if (isClosed(n.body)) throw new Closed()
    // Read before the move: once it has left them, the hosts being left hold no entry.
    const view = await readFolderAt(n.folder, n.holding, reach)
    const time = Math.max(nowOf(reach), n.after)
    const written = await writeProfile(main, n, { ...n.body, hosts: next }, time, reach)
    const joining = next.filter((h) => !n.holding.includes(h))
    const entries = [...view.current].filter(([path]) => path !== 'profile').map(([, e]) => e)
    const copied = joining.length && entries.length ? await send(joining, entries, reach) : null
    return { ...written, copied }
  })
}
