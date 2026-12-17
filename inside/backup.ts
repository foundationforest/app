// A backup: a second passkey, of kind backup, kept in another password manager or on another
// device, that opens the person's Forest when their main passkey is lost. It never opens a Forest of
// its own. Its secret is the label-less main key of a folder of its own, the backup's folder, which
// holds one locked entry, `seed`: the person's seed. Unlocking with it reads that entry, one step
// (unlock.ts).
//
// The person's Profiles folder keeps a locked record of each backup at `backup/<id>`, so any of
// their devices lists them and can remove one without the backup passkey: the record holds the
// secret of the backup folder's one access key, which has `write` alone and is what deletes the
// seed. No main key is stored: the record holds an access key, and the seed entry the seed.
//
// The caller makes the backup passkey in the person's tap, before anything is read, so the browser
// still counts the tap; beforeBackup reads, first, what the make needs: that the Profiles folder is
// started, and the recorded backups' passkeys, to exclude. Adding then reads the passkey's own folder,
// checks that every host the Profiles folder names answers, writes the record, and starts the
// backup's folder at those hosts, its profile entry and its seed entry in one request. The backup's
// folder holds no credits: where a host refuses its start for lack of them, it is funded there from
// the person's stock, with the pieces the request costs at the host's rates, and started again with
// the same start, as a market profile's start is (funding.ts). A failed add is undone the way a backup
// is removed: the seed deleted at every host that holds it, then the record, then the passkey dropped
// at its manager. Its handle says backup, so even a backup left unfinished opens nothing on its own.
//
// Adding again with the same passkey finishes what an add cut short left (a page closed midway): a
// record that names it is used again, its folder started from the record's start, so with the
// record's key; a backup already whole is given back as it is. A passkey is dropped only when its
// folder is known to hold nothing: one whose folder is started is refused (AlreadyABackup), and one
// whose folder could not be read is kept.
//
// Removing, and undoing, delete the seed with the record's key, at each host of the backup's folder
// that holds it. Every host the folder names must answer, and each holding the seed take the delete:
// otherwise the record stays, since it holds the only key that deletes the seed, and the passkey
// stays. Removing does not close the backup's folder: it stays at its hosts, without the seed.

import { type Body, type Entry, type Writer, entry, folderIdOf, isDelete, lockedEntry } from '@foundationforest/hosts'
import { type MainKey, accessKeyFrom, mainKey } from '@foundationforest/keys'
import { base64urlnopad as b64u, hex } from '@scure/base'

import type { Keeper } from './credits.ts'
import { type Change, NotStarted, NotTaken, type StartOptions, type Started, openLocked, startFolder, writeEntries } from './folders.ts'
import { fundFolderId, piecesRefused, pricing } from './funding.ts'
import { keyOf } from './keys.ts'
import { type Passkey, dropPasskey } from './passkey.ts'
import { type Failed, NotAnswered, readFolderAt } from './read.ts'
import { type Reach, nowOf, oneAtATime, send } from './send.ts'

/** Where a backup's record lives in the person's Profiles folder: `backup/<id>`. */
export const BACKUP_PATH = 'backup'
/** Where the backup's folder keeps the person's seed. */
export const SEED_PATH = 'seed'

/**
 * A backup, as its record says: its id, the last segment of its record's path, 16 random bytes in
 * lower-case hex (a path takes no capitals); the id and the secret, in base64url, of the backup
 * folder's one access key; that folder's id and hosts; the backup passkey's id; and when it was made,
 * in ms since 1970.
 */
export type Backup = { id: string; key: string; secret: string; folder: string; hosts: string[]; passkey: string; made: number }

/** The passkey given to be a backup is not one. */
export class NotABackup extends Error {
  constructor() {
    super('This passkey is not a backup.')
    this.name = 'NotABackup'
  }
}

/** The passkey's own folder is started already: it holds a backup, this Forest's or another's, or held one since removed. It can't hold another. Nothing is written, and it is not dropped. */
export class AlreadyABackup extends Error {
  constructor() {
    super('This passkey already holds a Forest backup, or held one that was removed, so it cannot hold another. Make a new one.')
    this.name = 'AlreadyABackup'
  }
}

/** No record of this backup in the Profiles folder. */
export class NoSuchBackup extends Error {
  constructor() {
    super('No such backup.')
    this.name = 'NoSuchBackup'
  }
}

/** The seed may still be at a host of the backup's folder: `left`, each with why. The record stays, to try again. */
export class NotRemoved extends Error {
  readonly left: Failed[]
  constructor(left: Failed[]) {
    super(`The backup's seed may still be at ${left.map((f) => `${f.host} (${f.error})`).join(', ')}. It stays listed: try again once they answer.`)
    this.name = 'NotRemoved'
    this.left = left
  }
}

/** A failed add (`cause`) could not be undone: the seed may still be at `left`, or, with none left, its record was not deleted. It stays listed, to remove. */
export class NotUndone extends Error {
  readonly left: Failed[]
  constructor(cause: unknown, left: Failed[]) {
    super(
      left.length
        ? `The backup was not added, and its seed may still be at ${left.map((f) => `${f.host} (${f.error})`).join(', ')}. It stays listed: remove it once they answer.`
        : 'The backup was not added, and its record could not be deleted. It stays listed: remove it.',
      { cause },
    )
    this.name = 'NotUndone'
    this.left = left
  }
}

const isText = (v: unknown): v is string => typeof v === 'string'

/** A record's body read back, or null where it is not one. */
function backupOf(id: string, body: Body): Backup | null {
  const { key, secret, folder, hosts, passkey, made } = body
  if (!isText(key) || !isText(secret) || !isText(folder) || !Array.isArray(hosts) || !hosts.every(isText) || !isText(passkey) || !Number.isSafeInteger(made)) return null
  return { id, key, secret, folder, hosts: hosts as string[], passkey, made: made as number }
}

/** The backup a record entry holds; null for a plain entry, one that does not open, or one that is no record: skipped, never a crash. */
async function recordOf(main: MainKey, id: string, e: Entry): Promise<Backup | null> {
  if (isDelete(e) || e.fields.locked === undefined) return null
  try {
    return backupOf(id, await openLocked(main, e))
  } catch {
    return null
  }
}

/** The backups a read of the Profiles folder holds records of, oldest first. */
async function recordsIn(main: MainKey, view: { current: Map<string, Entry> }): Promise<Backup[]> {
  const backups: Backup[] = []
  for (const [path, e] of view.current) {
    if (!path.startsWith(`${BACKUP_PATH}/`)) continue
    const backup = await recordOf(main, path.slice(BACKUP_PATH.length + 1), e)
    if (backup) backups.push(backup)
  }
  return backups.sort((a, b) => a.made - b.made)
}

/** The backups the person's Profiles folder records, oldest first: any device holding the seed reads them. */
export async function listBackups(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<Backup[]> {
  const main = await mainKey(seed, '')
  return recordsIn(main, await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [BACKUP_PATH]))
}

/** The Profiles folder read at `hosts` with its records, every host it names answering: NotAnswered where one did not, NotStarted where it is not started. */
async function profilesRead(main: MainKey, hosts: readonly string[], reach: Reach) {
  const profiles = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [BACKUP_PATH])
  if (!profiles.profile && profiles.failed.length) throw new NotAnswered(profiles.failed)
  if (!profiles.profile || isDelete(profiles.profile)) throw new NotStarted()
  const unread = profiles.failed.filter((f) => profiles.hosts.includes(f.host))
  if (unread.length) throw new NotAnswered(unread)
  return profiles
}

/**
 * What making a backup passkey needs, read before the person's tap: the backups the Profiles folder
 * records, oldest first, whose passkeys the make excludes, so a password manager that keeps one
 * refuses another (`SameManager`) and the person can use the one it keeps. NotStarted where the
 * Profiles folder is not started, as for words from another app: no backup can be added, so no
 * passkey is made. NotAnswered where a host it names did not answer.
 */
export async function beforeBackup(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<Backup[]> {
  const main = await mainKey(seed, '')
  return recordsIn(main, await profilesRead(main, hosts, reach))
}

/**
 * The seed deleted with the record's key at each host of the backup's folder that holds a live seed
 * entry; a host that answers holding none is done already. Gives each host that may still hold it,
 * with why: one that did not answer, or did not take the delete. None left means it is gone.
 */
async function deleteSeed(backup: Backup, reach: Reach): Promise<Failed[]> {
  const read = await readFolderAt(backup.folder, backup.hosts, reach, [SEED_PATH])
  const holding = [...read.copies].flatMap(([host, view]) => {
    const e = view.current.get(SEED_PATH)
    return e && !isDelete(e) ? [{ host, time: e.fields.time }] : []
  })
  const left = [...read.failed]
  if (holding.length) {
    const key = await accessKeyFrom(b64u.decode(backup.secret))
    const time = Math.max(nowOf(reach), ...holding.map((h) => h.time + 1))
    const sent = await send(
      holding.map((h) => h.host),
      [entry({ folder: backup.folder, id: backup.key, key }, SEED_PATH, null, time)],
      reach,
    )
    left.push(...sent.refused.map((r) => ({ host: r.host, error: r.error })))
  }
  return left
}

export type AddHow = {
  /** Where to find the person's Profiles folder. The backup's folder goes to the hosts it names. */
  hosts: readonly string[]
  /** Drops a passkey at its manager: passkey.ts's dropPasskey unless told. */
  drop?: (id: string) => Promise<unknown>
  /** The person's stock, which funds the backup's folder where a host refuses its start for lack of credits; with none, that refusal stands. */
  keeper?: Keeper
}

/**
 * A backup added for `seed`, the person's own, with `passkey`, of kind backup, made in the person's
 * tap: its record written, then its folder started with the seed in it. Done when at least one host
 * took both the folder's entries; otherwise undone, and the error thrown again, or NotUndone where
 * undoing could not finish. Called again with the same passkey, it finishes what an add cut short
 * left, or gives back the backup whole. A passkey whose own folder is started is refused
 * (AlreadyABackup). A passkey that is not a backup is refused. Neither is ever dropped: either may
 * open a Forest.
 */
export function addBackup(seed: Uint8Array, passkey: Passkey, how: AddHow, reach: Reach = {}): Promise<Backup> {
  return oneAtATime(reach, async (reach) => {
    if (passkey.kind !== 'backup') {
      passkey.secret.fill(0)
      throw new NotABackup()
    }
    const main = await mainKey(seed, '')
    const id = hex.encode(crypto.getRandomValues(new Uint8Array(16)))
    const path = `${BACKUP_PATH}/${id}`
    let hosts: string[] = []
    let recorded = false
    // Set once the passkey's own folder is read and found not started at every host asked: only then may a failure drop it.
    let holdsNothing = false
    // Set as the folder's start is sent: from then on, the seed may be at a host whose answer was lost.
    let sending: Backup | null = null
    try {
      const backupMain = await mainKey(passkey.secret, '')
      const folder = folderIdOf(backupMain.publicKey)
      const own = await readFolderAt(folder, how.hosts, reach, [SEED_PATH])
      if (own.profile) {
        const profiles = await profilesRead(main, how.hosts, reach)
        const before = (await recordsIn(main, profiles)).find((b) => b.passkey === passkey.id && b.folder === folder)
        if (before && (await holdsSeed(backupMain, own.current.get(SEED_PATH), seed))) return before
        throw new AlreadyABackup()
      }
      if (own.failed.length) throw new NotAnswered(own.failed)
      holdsNothing = true
      const profiles = await profilesRead(main, how.hosts, reach)
      hosts = profiles.hosts
      const withSeed = async (app: Writer, lock: { count: number; key: Uint8Array }, time: number) => [await lockedEntry(app, SEED_PATH, { seed: b64u.encode(seed) }, time, lock)]
      // An add cut short after its record: the record used again, its folder started from the record's start, so with its key. Kept, with the passkey, whatever happens.
      const before = (await recordsIn(main, profiles)).find((b) => b.passkey === passkey.id && b.folder === folder)
      if (before) {
        holdsNothing = false
        await startFunded(seed, backupMain, { hosts: before.hosts, rights: ['write'], start: before.made, with: withSeed }, how.keeper, reach)
        return before
      }
      const start = nowOf(reach)
      const key = await keyOf(backupMain.secret, 'app', start, 1)
      const backup: Backup = { id, key: key.id, secret: b64u.encode(key.key.secret), folder, hosts, passkey: passkey.id, made: start }
      const { id: _, ...record } = backup
      const change: Change = { path, body: record, locked: true }
      await writeEntries(main, [change], hosts, reach)
      recorded = true
      sending = backup
      await startFunded(seed, backupMain, { hosts, rights: ['write'], start, with: withSeed }, how.keeper, reach)
      return backup
    } catch (err) {
      if (holdsNothing || recorded) await undo(main, hosts, path, recorded, sending, passkey.id, how.drop ?? dropPasskey, err, reach)
      throw err
    } finally {
      passkey.secret.fill(0)
    }
  })
}

/**
 * The backup's folder started as `how` says, taken by at least one host: tried first; where a host
 * refuses it for lack of credits and there is a `keeper`, the folder funded there from the person's
 * stock with the pieces the whole request costs (piecesRefused), then started again with the same
 * start. A host that takes it free, or from what the folder's balance holds, funds nothing, so a
 * second try after a funded one that failed pays nothing twice. NeedsPieces where the stock is short,
 * nothing spent.
 */
async function startFunded(seed: Uint8Array, backupMain: MainKey, how: StartOptions, keeper: Keeper | undefined, reach: Reach): Promise<void> {
  const priced = pricing(reach)
  let started: Started
  try {
    started = await startFolder(backupMain, '', how, priced.reach)
  } catch (err) {
    const counts = keeper ? await piecesRefused(err, priced, reach) : null
    if (!counts) throw err
    await fundFolderId(seed, keeper!, folderIdOf(backupMain.publicKey), counts, reach)
    started = await startFolder(backupMain, '', how, reach)
  }
  if (!started.sent.took.length) throw new NotTaken(started.sent)
}

/** Whether a backup folder's seed entry holds `seed`, opened with the folder's main key. */
async function holdsSeed(backupMain: MainKey, held: Entry | undefined, seed: Uint8Array): Promise<boolean> {
  if (!held || isDelete(held) || held.fields.locked === undefined) return false
  try {
    return (await openLocked(backupMain, held)).seed === b64u.encode(seed)
  } catch {
    return false
  }
}

/**
 * A failed add undone in removing's order, each step only once the one before it finished: the seed
 * deleted wherever it may be, the record deleted, the passkey dropped. NotUndone where a step could
 * not finish: the record then stays, and so does the passkey.
 */
async function undo(main: MainKey, hosts: string[], path: string, recorded: boolean, sending: Backup | null, passkey: string, drop: (id: string) => Promise<unknown>, cause: unknown, reach: Reach): Promise<void> {
  if (sending) {
    const left = await deleteSeed(sending, reach).catch((err: unknown) => [{ host: sending!.hosts.join(', '), error: (err as Error).message }])
    if (left.length) throw new NotUndone(cause, left)
  }
  if (recorded) {
    try {
      await writeEntries(main, [{ path, body: null }], hosts, reach)
    } catch {
      throw new NotUndone(cause, [])
    }
  }
  await drop(passkey).catch(() => undefined)
}

/**
 * A backup removed: its seed deleted with its key at each host of its folder that holds it, then its
 * record, then its passkey dropped at its manager. Throws NotRemoved, the record and the passkey
 * kept, unless every host the folder names answered and each that held the seed took the delete.
 */
export function removeBackup(seed: Uint8Array, id: string, hosts: readonly string[], reach: Reach = {}, drop: (id: string) => Promise<unknown> = dropPasskey): Promise<void> {
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, '')
    const path = `${BACKUP_PATH}/${id}`
    const profiles = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [path])
    const held = profiles.current.get(path)
    const backup = held ? await recordOf(main, id, held) : null
    if (!backup && profiles.failed.length) throw new NotAnswered(profiles.failed)
    if (!backup) throw new NoSuchBackup()
    const left = await deleteSeed(backup, reach)
    if (left.length) throw new NotRemoved(left)
    await writeEntries(main, [{ path, body: null }], hosts, reach)
    await drop(backup.passkey)
  })
}
