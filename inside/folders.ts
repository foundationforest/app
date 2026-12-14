// A profile's folder at its hosts, on the standard's own functions, unchanged: its profile entry
// (profileEntry, giveNotes, listKey, listKnock), ending a key (endKey), merging copies made apart
// (mergeProfiles, copies.ts), reading (viewFolder, read.ts) and writing (write, send.ts).
//
// A profile is never created or deleted: its folder is started, closed and started again. Each step
// that writes a profile entry builds it on the newest one every host the folder names or named holds
// (copies.ts), dates it after every copy, and sends it to every host it names. Another device may
// write between the read and the send: a host that answers `older` or `backward` holds what it
// wrote. Then the step reads again, merges, and applies itself again if it still applies, until
// every host that answered holds the same profile entry; or it stops with HostsDiffer, which says
// what each holds. Never success while they differ. Every step runs whole, one at a time (send.ts).
// Hosts are passed in: the inside names none.

import {
  type Body,
  type Entry,
  RIGHTS,
  type Right,
  type View,
  type Writer,
  canonical,
  endKey,
  entry,
  type FileName,
  fileOf,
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
  startOf,
} from '@foundationforest/hosts'
import { type MainKey, folderKey } from '@foundationforest/keys'

import { type Newest, mustHaveAnswered, newest } from './copies.ts'
import { type Keyed, keyOf, lifeKeys, listedKeys, whose } from './keys.ts'
import { type Failed, NotAnswered, readFolderAt } from './read.ts'
import { type Reach, type Sent, nowOf, oneAtATime, saidNo, send, sendFile } from './send.ts'

/** Some host already holds a profile entry for this folder, a delete among them: it is started, or closed and started again by `startAgain`. */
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

/**
 * No host took it, one of two ways. `known`: every host asked said no, as a host does, naming why
 * (send.ts, saidNo), so nothing changed. Not `known`: one that was asked did not answer, or answered
 * with no word of its own, and may have taken it: look before trying again. A write of entries tried
 * again looks by itself, and sends only what no host holds; so does a message sent again
 * (conversations.ts).
 */
export class NotTaken extends Error {
  readonly sent: Sent
  readonly known: boolean
  constructor(sent: Sent) {
    const known = sent.outcomes.every(saidNo)
    const why = sent.refused.map((r) => `${r.host} ${r.error}${r.message === undefined ? '' : ` (${r.message})`}`).join(', ')
    const silent = sent.outcomes.filter((o) => !saidNo(o)).map((o) => o.host)
    super(known ? `No host took it, and nothing changed: ${why || 'none was asked'}.` : `It may have been taken: ${silent.join(', ')} did not answer. Look before trying again.`)
    this.name = 'NotTaken'
    this.sent = sent
    this.known = known
  }
}

/** The access key is not listed with this right, or it ended. */
export class NoRight extends Error {
  readonly right: Right
  constructor(right: Right) {
    super(`This access key is not listed with ${right}, or it ended.`)
    this.name = 'NoRight'
    this.right = right
  }
}

/**
 * The entry at `path` is written, and its file `sha256` is not taken by any host that took the entry.
 * `known` where every such host said no; otherwise one did not answer, and may hold it. Tried again,
 * the write offers it again. `cause`, where a step after it failed too: funding it, or the try again.
 */
export class FileNotTaken extends NotTaken {
  readonly path: string
  readonly sha256: string
  constructor(path: string, sha256: string, sent: Sent, cause?: unknown) {
    super(sent)
    this.path = path
    this.sha256 = sha256
    const silent = sent.outcomes.filter((o) => !saidNo(o)).map((o) => o.host)
    this.message = this.known
      ? `${path} is written; its file ${sha256} is not: ${sent.refused.map((r) => `${r.host} ${r.error}`).join(', ')}.`
      : `${path} is written; whether its file ${sha256} is too is not known: ${silent.join(', ')} did not answer. Try again: the write offers it again.`
    if (cause !== undefined) {
      this.cause = cause
      this.message += ` Trying again failed: ${cause instanceof Error ? cause.message : String(cause)}`
    }
    this.name = 'FileNotTaken'
  }

  /** This, with `cause`: a step after it failed too, the entry still written and the file still not. */
  after(cause: unknown): FileNotTaken {
    return new FileNotTaken(this.path, this.sha256, this.sent, cause)
  }
}

/** Only a handed key of the folder's present life is ended this way: the app's own key ends when the folder closes. */
export class NotHanded extends Error {
  constructor() {
    super('Only a key handed out, and not yet ended, is ended this way.')
    this.name = 'NotHanded'
  }
}

/** What one host holds of a folder's profile entry: its id and time, none, or, where it did not answer, why. */
export type Holds = { host: string; profile: { id: string; time: number } | null } | { host: string; error: string }

/** The hosts that answered do not hold the same profile entry, and this device could not bring them together: what each holds. */
export class HostsDiffer extends Error {
  readonly holds: Holds[]
  constructor(holds: Holds[]) {
    const said = holds.map((h) => ('error' in h ? `${h.host} did not answer (${h.error})` : `${h.host} holds ${h.profile ? `the one dated ${h.profile.time}` : 'none'}`))
    super(`The hosts hold different profile entries: ${said.join('; ')}.`)
    this.name = 'HostsDiffer'
    this.holds = holds
  }
}

/** What each host of `hosts`, and each host a copy names, holds of `folder`'s profile entry now. */
async function differ(folder: string, hosts: readonly string[], reach: Reach): Promise<HostsDiffer> {
  const read = await readFolderAt(folder, hosts, reach, [])
  return new HostsDiffer(
    [...read.asked].sort().map((host): Holds => {
      const view = read.copies.get(host)
      if (!view) return { host, error: read.failed.find((f) => f.host === host)!.error }
      return { host, profile: view.profile && { id: view.profile.id, time: view.profile.fields.time } }
    }),
  )
}

/** Whether a profile entry's body leaves the folder closed: no key listed that has not ended, so nothing it signs counts from now on. */
export const isClosed = (body: Body | undefined): boolean => keysOf(body).every((k) => k.end !== undefined)

/** A folder key and its count, from the main key: what a locked entry is locked with. */
const lockOf = async (main: MainKey, count: number) => ({ count, key: await folderKey(main.secret, count) })

/** The body a step builds on: refused, NotStarted, when there is none or the folder was deleted. */
function ground(n: Newest): Body {
  if (!n.body) throw new NotStarted()
  return n.body
}

/** What each host that answered made of a request whose first entry is a profile entry. */
function answersOf(sent: Sent): { took: string[]; stale: string[]; refused: string[] } {
  const answers = { took: [] as string[], stale: [] as string[], refused: [] as string[] }
  for (const outcome of sent.outcomes) {
    if (outcome.status === 0) continue // It did not answer: a later read finds what it holds.
    const first = outcome.status === 200 ? outcome.results[0] : undefined
    if (first?.ok) answers.took.push(outcome.host)
    else if (first?.error === 'older' || first?.error === 'backward') answers.stale.push(outcome.host)
    else answers.refused.push(outcome.host)
  }
  return answers
}

/** How many times a step reads again after another device's write, before it stops with HostsDiffer. */
const ROUNDS = 3

/** One step's change to the profile entry. */
type Step = {
  /** When the first round's profile entry is dated, if not now: no earlier than every copy all the same. */
  at?: number
  /** The new body, built on `n` and dated `time`; throws when the step does not apply to `n`. */
  apply(n: Newest, time: number): Promise<Body>
  /** After the first round: whether `n`, merged from what the hosts hold, has this step's change already, from this device's own earlier send. */
  done(n: Newest): boolean
  /** Entries sent after the profile entry, in the same request: a start's. */
  also?(time: number): Promise<Entry[]>
}

/**
 * The hosts that answered left holding the same profile entry, the merge of what they hold, when a
 * step stops after the first round; HostsDiffer where they will not take it.
 */
async function agree(main: MainKey, n: Newest, time: number, reach: Reach): Promise<void> {
  if (!n.body) return
  const profile = n.base ?? profileEntry(main, n.body, time)
  const lacking = n.hosts.filter((host) => n.read.copies.get(host)?.profile?.id !== profile.id)
  if (!lacking.length) return
  const answers = answersOf(await send(lacking, [profile], reach))
  if (answers.stale.length || answers.refused.length) throw await differ(n.folder, n.hosts, reach)
}

/**
 * A step's profile entry, read for at `hosts`, written to every host it names: read again, merged and
 * applied again where a host answers `older` or `backward`, until every host that answered took it.
 * Every host of `named`, those the newest copy names unless told, must answer each read.
 */
async function settle(main: MainKey, hosts: readonly string[], step: Step, reach: Reach, named?: readonly string[]): Promise<{ profile: Entry; sent: Sent; also: Entry[] }> {
  let also: Entry[] = []
  for (let round = 1; ; round++) {
    const n = await newest(main, hosts, reach)
    mustHaveAnswered(n, named ?? n.hosts)
    const time = Math.max(round === 1 && step.at !== undefined ? step.at : nowOf(reach), n.after)
    let profile: Entry
    if (round > 1 && step.done(n)) profile = n.base ?? profileEntry(main, n.body!, time)
    else {
      let body: Body
      try {
        body = await step.apply(n, time)
      } catch (err) {
        if (round > 1) await agree(main, n, time, reach)
        throw err
      }
      profile = profileEntry(main, body, time)
      also = step.also ? await step.also(time) : []
    }
    const targets = hostsOf(profile.fields.body)
    const sent = await send(targets, [profile, ...also], reach)
    const answers = answersOf(sent)
    if (answers.stale.length && round < ROUNDS) continue
    if (answers.stale.length || (answers.refused.length && answers.took.length)) throw await differ(n.folder, targets, reach)
    if (!answers.took.length) throw new NotTaken(sent)
    return { profile, sent, also }
  }
}

export type StartOptions = {
  /** Where the folder lives: 1 to 8 origins. */
  hosts: readonly string[]
  /** The rights of the keys it lists: all four unless told. */
  rights?: readonly Right[]
  /** Its start, which makes its keys' ids: now unless told, so a caller can name a key before the folder starts. */
  start?: number
  /** Entries sent in the same request, after the profile entry, each signed with the app's key: given it, folder key 1, and the profile entry's time. */
  with?: (app: Writer, lock: { count: number; key: Uint8Array }, time: number) => Promise<Entry[]>
}

/** A folder started: its first profile entry, the app's key as a writer, what hosts made of the request, and the entries sent with it. */
export type Started = { profile: Entry; app: Writer; sent: Sent; also: Entry[] }

/**
 * A folder's first profile entry, at `hosts`, dated its start: its label and its knock key, but on
 * the Profiles folder, which has neither; folder key 1; its start, which every first profile entry
 * carries; and its keys, the app's own and, but on the Profiles folder, one spare (listedKeys). Each
 * host is read first: one that holds a profile entry for the folder, or does not answer, stops it.
 */
export function startFolder(main: MainKey, label: string, options: StartOptions, reach: Reach = {}): Promise<Started> {
  return oneAtATime(reach, async (reach) => {
    const hosts = [...new Set(options.hosts)]
    const start = options.start ?? nowOf(reach)
    const keys = await lifeKeys(main, label, start)
    const app: Writer = { folder: keys.folder, id: keys.app.id, key: keys.app.key }
    const step: Step = {
      at: start,
      async apply(n) {
        if (n.newest) throw new AlreadyStarted()
        return giveNotes(main.secret, { hosts, ...(label !== '' && { label, knock: await listKnock(main.secret, 1) }), folderKey: 1, start, keys: listedKeys(keys, options.rights) })
      },
      done: (n) => keysOf(n.body).some((k) => k.id === app.id),
      ...(options.with && { also: async (time: number) => options.with!(app, await lockOf(main, 1), time) }),
    }
    return { ...(await settle(main, hosts, step, reach, hosts)), app }
  })
}

/** A locked entry of `main`'s folder opened, with the folder key of its count, made from the main key. A plain entry is no locked one. */
export async function openLocked(main: MainKey, e: Entry): Promise<Body> {
  const count = e.fields.locked
  if (count === undefined) throw new Error('This entry is not locked.')
  return (await openEntry(e, new Map([[count, await folderKey(main.secret, count)]]))).body
}

/** A file an entry names beside its body: its bytes and their media type, such as image/jpeg. */
export type FileGiven = { bytes: Uint8Array; type: string }

/**
 * One change to a folder's entries: a body at `path`, locked when asked, or null to delete it. A plain
 * entry may name files beside its body: first `kept`, files the hosts hold already, named again and
 * not sent; then `files`, in order, each by the standard's `fileOf`, and uploaded. `after`, where
 * given, is a time it is dated later than, as it is dated later than what it replaces: a removal
 * dated after the asks it answers (people.ts).
 */
export type Change = { path: string; body: Body | null; locked?: boolean; kept?: readonly FileName[]; files?: readonly FileGiven[]; after?: number }

/**
 * Whether `view` holds `c` at its path as it is: the same plain body and files, or a delete; for a
 * locked change, an entry locked with the present folder key, `lock`, that opens to the same body, as
 * its bytes are new each time it is locked.
 */
async function holds(view: View | undefined, c: Change, files: readonly FileName[], lock: { count: number; key: Uint8Array } | null): Promise<boolean> {
  const held = view?.current.get(c.path)
  if (!held) return false
  if (c.body === null) return isDelete(held)
  if (isDelete(held)) return false
  if (c.locked) {
    if (!lock || held.fields.locked !== lock.count) return false
    const opened = await openEntry(held, new Map([[lock.count, lock.key]])).catch(() => null)
    return opened !== null && canonical(opened.body) === canonical(c.body)
  }
  if (held.fields.locked !== undefined) return false
  return canonical(held.fields.body) === canonical(c.body) && canonical(held.fields.files ?? []) === canonical(files)
}

/** The app's key of the folder's present life, as a writer: refused, Closed, unless the profile entry lists it with `write` and it has not ended. */
export async function appWriter(main: MainKey, view: View): Promise<Writer> {
  const app = await keyOf(main.secret, 'app', startOf(view.profile!.fields.body), 1)
  const listed = view.keys.find((k) => k.id === app.id)
  if (!listed || listed.end !== undefined || !listed.rights.includes('write')) throw new Closed()
  return { folder: view.folder, id: app.id, key: app.key }
}

/** The access key `writer` as the folder's profile entry lists it: refused, Closed, on a closed folder, and NoRight unless it lists the key with `write`, not ended. */
function listedWriter(writer: Writer): (view: View) => Promise<Writer> {
  return async (view) => {
    const body = view.profile!.fields.body
    if (isClosed(body)) throw new Closed()
    if (!keysOf(body).some((k) => k.id === writer.id && k.end === undefined && k.rights.includes('write'))) throw new NoRight('write')
    return writer
  }
}

/**
 * Entries written, replaced or deleted with the app's own key, in one request, to every host the
 * folder names: plain, or locked with the present folder key. Each is dated later than what it
 * replaces, and than its `after`, so a slow clock never makes it lose, and no earlier than the
 * folder's start, so it counts.
 * A change every host the folder names holds already, as it is, is not sent again, so a step tried
 * again after its answer was lost pays once: a locked one where each holds an entry locked with the
 * present folder key that opens to the same body. Then each file the changes name goes to the hosts
 * that hold their entries, one upload each, a file a host holds already counting as taken. Gives back
 * the entries sent and the hosts it could not read: an entry one of them holds at the same path, dated
 * later, still wins there and wherever it is copied. No host taking the entries throws NotTaken; no
 * host taking a file, once the entries are written, FileNotTaken. One change a path.
 */
export function writeEntries(main: MainKey, changes: readonly Change[], hosts: readonly string[], reach: Reach = {}): Promise<Written> {
  return written(folderIdOf(main.publicKey), (view) => appWriter(main, view), async (count) => lockOf(main, count), changes, hosts, reach)
}

/**
 * Plain entries written, replaced or deleted with an access key the folder's profile entry lists with
 * `write`, as writeEntries writes them with the app's key: what an AI app writes with the key handed
 * to it. Closed on a closed folder; NoRight where the key is not listed with `write`, or ended. It
 * locks nothing: only the main key makes folder keys.
 */
export function writeEntriesAs(writer: Writer, changes: readonly Change[], hosts: readonly string[], reach: Reach = {}): Promise<Written> {
  return written(writer.folder, listedWriter(writer), null, changes, hosts, reach)
}

/** What writing entries came to: the entries sent, what the hosts made of them, and the hosts not read. */
export type Written = { entries: Entry[]; sent: Sent; unread: Failed[] }

/** writeEntries and writeEntriesAs, with the writer the folder's profile entry gives, and `lock` for a locked change, where there is one. */
function written(folder: string, writerOf: (view: View) => Promise<Writer>, lock: ((count: number) => Promise<{ count: number; key: Uint8Array }>) | null, changes: readonly Change[], hosts: readonly string[], reach: Reach): Promise<Written> {
  return oneAtATime(reach, async (reach) => {
    if (new Set(changes.map((c) => c.path)).size < changes.length) throw new Error('One change a path in a write.')
    for (const c of changes) {
      if ((c.files?.length || c.kept?.length) && (c.body === null || c.locked)) throw new Error('Only a plain entry names files here: a delete names none, and this app locks none.')
      if (c.locked && !lock) throw new Error('Only the main key locks an entry: an access key writes plain ones.')
    }
    const named = new Map(changes.map((c) => [c, [...(c.kept ?? []), ...(c.files ?? []).map((f) => fileOf(f.bytes, f.type))]]))
    const read = await readFolderAt(folder, hosts, reach, changes.map((c) => c.path))
    if (!read.profile && read.failed.length) throw new NotAnswered(read.failed)
    if (!read.profile || isDelete(read.profile)) throw new NotStarted()
    const writer = await writerOf(read)
    const body = read.profile.fields.body
    const count = folderKeyOf(body)
    const present = count && lock && changes.some((c) => c.body !== null && c.locked) ? await lock(count) : null
    const todo: Change[] = []
    for (const c of changes) {
      const held = await Promise.all(read.hosts.map((host) => holds(read.copies.get(host), c, named.get(c)!, present)))
      if (!held.every(Boolean)) todo.push(c)
    }
    const time = Math.max(nowOf(reach), startOf(body), ...todo.map((c) => Math.max(read.current.get(c.path)?.fields.time ?? -1, c.after ?? -1) + 1))
    const entries: Entry[] = []
    for (const c of todo) {
      if (c.body !== null && c.locked) {
        if (!present) throw new Error('This folder has no folder key to lock with.')
        entries.push(await lockedEntry(writer, c.path, c.body, time, present))
      } else entries.push(entry(writer, c.path, c.body, time, named.get(c)!.length ? named.get(c) : undefined))
    }
    const sent: Sent = entries.length ? await send(read.hosts, entries, reach) : { took: [...read.hosts], refused: [], outcomes: [] }
    if (!sent.took.length) throw new NotTaken(sent)
    for (const c of changes) {
      for (const [i, file] of (c.files ?? []).entries()) {
        const uploaded = await sendFile(sent.took, file.bytes, file.type, reach)
        // Its name comes after those of the files kept.
        if (!uploaded.took.length) throw new FileNotTaken(c.path, named.get(c)![(c.kept?.length ?? 0) + i]!.sha256, uploaded)
      }
    }
    return { entries, sent, unread: read.failed }
  })
}

/** The next handed key of the folder's present life: one count past every handed key it lists, ended or not, so no count comes twice. */
async function nextHanded(main: MainKey, body: Body): Promise<Keyed> {
  const start = startOf(body)
  const ours = await whose(main.secret, start, keysOf(body))
  const counts = [...ours.values()].filter((w) => w.family === 'handed').map((w) => w.count)
  return keyOf(main.secret, 'handed', start, Math.max(0, ...counts) + 1)
}

/**
 * A handed key ended, and the next spare listed, in one profile entry: handed out keys go one at a
 * time, and a spare is listed when a profile entry is written anyway, so connecting an AI app
 * writes nothing. The ended key's end is the entry's own time. Ending is the standard's endKey: a
 * key that held the present folder key or knock secret moves them on, and every key still listed
 * gets its note again. The Profiles folder hands out no key, so none ends this way there.
 */
export function endHandedKey(main: MainKey, id: string, hosts: readonly string[], reach: Reach = {}): Promise<{ profile: Entry; sent: Sent; spare: Keyed }> {
  return oneAtATime(reach, async (reach) => {
    let spare: Keyed | undefined
    const step: Step = {
      async apply(n, time) {
        const body = ground(n)
        const keys = keysOf(body)
        const ours = await whose(main.secret, startOf(body), keys)
        if (ours.get(id)?.family !== 'handed' || keys.find((k) => k.id === id)?.end !== undefined) throw new NotHanded()
        spare = await nextHanded(main, body)
        return endKey(main.secret, { ...body, keys: [...keys, listKey(spare.key, spare.id, [...RIGHTS])] }, id, time)
      },
      done(n) {
        const keys = keysOf(n.body)
        return spare !== undefined && keys.some((k) => k.id === spare!.id) && keys.find((k) => k.id === id)?.end !== undefined
      },
    }
    return { ...(await settle(main, hosts, step, reach)), spare: spare! }
  })
}

/**
 * The next spare listed, with all four rights, in one profile entry that changes nothing else but
 * the notes, which every live key gets again: for when the spare listed is handed out already. Its
 * id comes from its count, so two devices listing the next spare at once list the same key. Refused,
 * Closed, on a closed folder. Only a profile's own folder hands keys out, never the Profiles folder.
 */
export function listSpare(main: MainKey, hosts: readonly string[], reach: Reach = {}): Promise<{ profile: Entry; sent: Sent; spare: Keyed }> {
  return oneAtATime(reach, async (reach) => {
    let spare: Keyed | undefined
    const step: Step = {
      async apply(n) {
        const body = ground(n)
        if (isClosed(body)) throw new Closed()
        spare = await nextHanded(main, body)
        return giveNotes(main.secret, { ...body, keys: [...keysOf(body), listKey(spare.key, spare.id, [...RIGHTS])] })
      },
      done: (n) => spare !== undefined && keysOf(n.body).some((k) => k.id === spare!.id),
    }
    return { ...(await settle(main, hosts, step, reach)), spare: spare! }
  })
}

/** Whether a body is closed as closing leaves it: every key ended, no label, and knocks stopped. */
const closedAsLeft = (body: Body | undefined): boolean => isClosed(body) && body?.label === undefined && knockOf(body)?.key === undefined

/**
 * A folder closed: one profile entry that ends every key not yet ended, stops knocks (its knock key
 * listed without a key), drops the label and moves the start. Its time and start are later than
 * every profile entry read, and each key ends one millisecond before: no entry counts any more,
 * whatever its date, since one dated before the start does not count, and one dated at or after it
 * was signed by a key already ended. Each key is ended by the standard's endKey, so each that held
 * the present folder key or knock secret moves them on.
 */
export function closeFolder(main: MainKey, hosts: readonly string[], reach: Reach = {}): Promise<{ profile: Entry; sent: Sent }> {
  return oneAtATime(reach, (reach) =>
    settle(
      main,
      hosts,
      {
        async apply(n, time) {
          let body = ground(n)
          if (closedAsLeft(body)) throw new Closed()
          for (const key of keysOf(body)) if (key.end === undefined) body = await endKey(main.secret, body, key.id, time - 1)
          const { label: _, ...closed } = body
          const knock = knockOf(closed)
          return { ...closed, ...(knock && { knock: { count: knock.count } }), start: time }
        },
        done: (n) => closedAsLeft(n.body),
      },
      reach,
    ),
  )
}

/**
 * A closed folder started again, at the hosts it names: a start later than every copy, so nothing
 * from its earlier lives counts; new keys, whose ids that start makes new; its label back; and the
 * folder key and the knock key one count on, so no key of an earlier life holds them.
 */
export function startAgain(main: MainKey, label: string, hosts: readonly string[], reach: Reach = {}): Promise<{ profile: Entry; sent: Sent; app: Writer }> {
  return oneAtATime(reach, async (reach) => {
    let app: Keyed | undefined
    const step: Step = {
      async apply(n, time) {
        const body = ground(n)
        if (!isClosed(body)) throw new NotClosed()
        const keys = await lifeKeys(main, label, time)
        app = keys.app
        const knock = knockOf(body)
        return giveNotes(main.secret, {
          ...body,
          ...(label !== '' && { label }),
          ...(knock && { knock: await listKnock(main.secret, knock.count + 1) }),
          folderKey: folderKeyOf(body) + 1,
          start: time,
          keys: [...keysOf(body), ...listedKeys(keys)],
        })
      },
      done: (n) => app !== undefined && keysOf(n.body).some((k) => k.id === app!.id && k.end === undefined),
    }
    const written = await settle(main, hosts, step, reach)
    return { ...written, app: { folder: folderIdOf(main.publicKey), id: app!.id, key: app!.key } }
  })
}
