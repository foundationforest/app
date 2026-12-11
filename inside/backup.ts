// A backup: a second passkey, of kind backup, kept in another password manager or on another
// device, that opens the person's Forest when their main passkey is lost. It never opens a Forest of
// its own. Its seed is the label-less main key of a folder of its own, the backup's folder, which
// holds one locked entry, `seed`: the person's seed. Unlocking with it reads that entry, one step
// (unlock.ts).
//
// The person's Profiles folder keeps a locked record of each backup at `backup/<id>`, so any of
// their devices lists them and can remove one without the backup passkey: the record holds the
// secret of the backup folder's one access key, which has `write` alone and is what deletes the
// seed. No main key is kept anywhere: the record holds an access key, and the seed entry the seed.
//
// Adding writes the record first, then starts the backup's folder at the hosts the Profiles folder
// names, its profile entry and its seed entry in one request. A failed add is undone: the seed
// deleted where it may have been written, the record deleted, and the new passkey dropped at its
// manager. Its handle says backup, so even a backup left unfinished opens nothing on its own.
//
// Removing deletes the seed with that key, at every host the backup's folder names, then the record,
// then drops the passkey; while the first step fails, the record stays, to try again. Removing does
// not close the backup's folder: it stays at its hosts, without the seed (README.md, Limits).

import { type Body, type Entry, type Writer, entry, folderIdOf, isDelete, lockedEntry } from '@foundationforest/hosts'
import { type MainKey, accessKeyFrom, mainKey } from '@foundationforest/keys'
import { base64urlnopad as b64u, hex } from '@scure/base'

import { type Change, NotStarted, NotTaken, openLocked, readFolderAt, startFolder, writeEntries } from './folders.ts'
import { keyOf } from './keys.ts'
import { type Passkey, dropPasskey } from './passkey.ts'
import { type Reach, type Sent, nowOf, oneAtATime, send } from './send.ts'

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

/** The passkey asked to be a backup is not one. */
export class NotABackup extends Error {
  constructor() {
    super('The passkey made is not a backup.')
    this.name = 'NotABackup'
  }
}

/** No record of this backup in the Profiles folder. */
export class NoSuchBackup extends Error {
  constructor() {
    super('No such backup.')
    this.name = 'NoSuchBackup'
  }
}

/** The seed was not deleted at every host the backup's folder names: the record stays, to try again. */
export class NotRemoved extends Error {
  readonly failed: Array<{ host: string; error: string }>
  constructor(failed: Array<{ host: string; error: string }>) {
    super(`The backup's seed is not yet deleted at ${failed.map((f) => f.host).join(', ')}. Try again.`)
    this.name = 'NotRemoved'
    this.failed = failed
  }
}

const isText = (v: unknown): v is string => typeof v === 'string'

/** A record's body read back, or null where it is not one. */
function backupOf(id: string, body: Body): Backup | null {
  const { key, secret, folder, hosts, passkey, made } = body
  if (!isText(key) || !isText(secret) || !isText(folder) || !Array.isArray(hosts) || !hosts.every(isText) || !isText(passkey) || !Number.isSafeInteger(made)) return null
  return { id, key, secret, folder, hosts: hosts as string[], passkey, made: made as number }
}

/** The backups the person's Profiles folder records, oldest first: any device holding the seed reads them. */
export async function listBackups(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<Backup[]> {
  const main = await mainKey(seed, '')
  const view = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [BACKUP_PATH])
  const backups: Backup[] = []
  for (const [path, e] of view.current) {
    if (!path.startsWith(`${BACKUP_PATH}/`) || isDelete(e)) continue
    const backup = backupOf(path.slice(BACKUP_PATH.length + 1), await openLocked(main, e))
    if (backup) backups.push(backup)
  }
  return backups.sort((a, b) => a.made - b.made)
}

/** The delete of the seed in the backup's folder, with its key, dated after `after`. */
async function seedDelete(backup: Pick<Backup, 'key' | 'secret' | 'folder'>, after: number, reach: Reach): Promise<Entry> {
  const key = await accessKeyFrom(b64u.decode(backup.secret))
  return entry({ folder: backup.folder, id: backup.key, key }, SEED_PATH, null, Math.max(nowOf(reach), after + 1))
}

export type AddHow = {
  /** Where to find the person's Profiles folder. The backup's folder goes to the hosts it names. */
  hosts: readonly string[]
  /** Makes the backup passkey: in a browser, passkey.ts's make, of kind backup, every passkey this device knows excluded. */
  make: () => Promise<Passkey>
  /** Drops a passkey at its manager: passkey.ts's dropPasskey unless told. */
  drop?: (id: string) => Promise<void>
}

/**
 * A backup added for `seed`, the person's own: a backup passkey made, its record written, then its
 * folder started with the seed in it. Done when at least one host took both the folder's entries;
 * otherwise undone, and the error thrown again.
 */
export function addBackup(seed: Uint8Array, how: AddHow, reach: Reach = {}): Promise<Backup> {
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, '')
    const profiles = await readFolderAt(folderIdOf(main.publicKey), how.hosts, reach, [BACKUP_PATH])
    if (!profiles.profile || isDelete(profiles.profile)) throw new NotStarted()
    const hosts = profiles.hosts
    const passkey = await how.make()
    if (passkey.kind !== 'backup') {
      // Never dropped: it may be the person's main passkey.
      passkey.seed.fill(0)
      throw new NotABackup()
    }
    const drop = how.drop ?? dropPasskey
    const id = hex.encode(crypto.getRandomValues(new Uint8Array(16)))
    const path = `${BACKUP_PATH}/${id}`
    let recorded = false
    // Set as the folder's start is sent: from then on, the seed may be at a host whose answer was lost.
    let sending: Backup | null = null
    try {
      const backupMain = await mainKey(passkey.seed, '')
      const start = nowOf(reach)
      const key = await keyOf(backupMain.secret, 'app', start, 1)
      const backup: Backup = { id, key: key.id, secret: b64u.encode(key.key.secret), folder: folderIdOf(backupMain.publicKey), hosts, passkey: passkey.id, made: start }
      const { id: _, ...record } = backup
      const change: Change = { path, body: record, locked: true }
      const written = await writeEntries(main, [change], hosts, reach)
      if (!written.sent.took.length) throw new NotTaken(written.sent)
      recorded = true
      sending = backup
      const withSeed = async (app: Writer, lock: { count: number; key: Uint8Array }, time: number) => [await lockedEntry(app, SEED_PATH, { seed: b64u.encode(seed) }, time, lock)]
      await startFolder(backupMain, '', { hosts, knocks: false, rights: ['write'], start, with: withSeed }, reach)
      return backup
    } catch (err) {
      await undo(main, hosts, path, recorded, sending, passkey.id, drop, reach)
      throw err
    } finally {
      passkey.seed.fill(0)
    }
  })
}

/** A failed add undone, each step tried whatever the others did: the seed deleted at every host it may have reached, the record deleted, the passkey dropped. */
async function undo(main: MainKey, hosts: string[], path: string, recorded: boolean, sending: Backup | null, passkey: string, drop: (id: string) => Promise<void>, reach: Reach): Promise<void> {
  if (sending) await send(hosts, [await seedDelete(sending, sending.made, reach)], reach).catch(() => undefined)
  if (recorded) await writeEntries(main, [{ path, body: null }], hosts, reach).catch(() => undefined)
  await drop(passkey).catch(() => undefined)
}

/**
 * A backup removed: its seed deleted with its key at every host its folder names, then its record,
 * then its passkey dropped at its manager. Throws NotRemoved, the record kept, unless every one of
 * those hosts answered and took the delete.
 */
export function removeBackup(seed: Uint8Array, id: string, hosts: readonly string[], reach: Reach = {}, drop: (id: string) => Promise<void> = dropPasskey): Promise<void> {
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, '')
    const path = `${BACKUP_PATH}/${id}`
    const profiles = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [path])
    const held = profiles.current.get(path)
    const backup = held && !isDelete(held) ? backupOf(id, await openLocked(main, held)) : null
    if (!backup) throw new NoSuchBackup()
    const folder = await readFolderAt(backup.folder, backup.hosts, reach, [SEED_PATH])
    const named = [...new Set([...backup.hosts, ...folder.hosts])]
    const unread = folder.failed.filter((f) => named.includes(f.host))
    if (unread.length) throw new NotRemoved(unread)
    const current = folder.current.get(SEED_PATH)
    if (current) {
      // A delete already current is sent again as it is, to each host that may have missed it.
      const sent: Sent = await send(folder.hosts, [isDelete(current) ? current : await seedDelete(backup, current.fields.time, reach)], reach)
      if (sent.refused.length) throw new NotRemoved(sent.refused)
    }
    const removed = await writeEntries(main, [{ path, body: null }], hosts, reach)
    if (!removed.sent.took.length) throw new NotTaken(removed.sent)
    await drop(backup.passkey)
  })
}
