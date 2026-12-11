// The backup (inside/backup.ts) and unlocking (inside/unlock.ts), against host-next on loopback, with
// a stand-in for the backup passkey: its seed and id, of kind backup. Adding writes the record, then
// the backup's folder with the seed; any device lists the backups; a backup opens the person's seed,
// one step; removing deletes the seed, then the record, then drops the passkey; a failed add is
// undone; and unlocking only reports. After each test, every profile entry the inside sent goes
// through the standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf, isDelete, keysOf, readAll, startOf } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'

import {
  BACKUP_PATH,
  BackupNotFound,
  BackupRemoved,
  CannotReach,
  NotABackup,
  NotRemoved,
  NotTaken,
  type Passkey,
  SEED_PATH,
  addBackup,
  closeFolder,
  keyOf,
  listBackups,
  openLocked,
  readFolderAt,
  removeBackup,
  startFolder,
  unlock,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host-next.ts'
import { checkEverySent, checked, newMain, reachOf } from './world.ts'

let hosts: Hosts
let h1: string, h2: string, h3: string
before(async () => {
  hosts = await startHosts(3)
  ;[h1, h2, h3] = hosts.origins as [string, string, string]
})
after(() => hosts.stop())
afterEach(checkEverySent)

const sorted = (list: readonly string[]) => [...list].sort()

/** A person: their seed, and their Profiles folder started at h1 and h2, with credits there. */
async function person() {
  const seed = newSeed()
  const main = await newMain('', seed)
  await hosts.gift(folderIdOf(main.publicKey))
  await startFolder(main, '', { hosts: [h1, h2] }, reachOf().reach)
  return { seed, main }
}

/** A stand-in for a backup passkey just made: its seed, kept here too, and the passkeys dropped at the manager. */
async function backupPasskey({ credits = true, kind = 'backup' as Passkey['kind'] } = {}) {
  const seed = newSeed()
  // Kept: adding zeroes the seed it is given.
  const kept = seed.slice()
  const main = await newMain('', seed)
  if (credits) await hosts.gift(folderIdOf(main.publicKey))
  const id = `backup-${Math.random().toString(36).slice(2)}`
  const dropped: string[] = []
  return {
    seed,
    main,
    id,
    dropped,
    how: { hosts: [h1], make: async (): Promise<Passkey> => ({ seed, id, kind }), drop: async (dropping: string) => void dropped.push(dropping) },
    passkey: (): Passkey => ({ seed: kept.slice(), id, kind: 'backup' }),
  }
}

test('a backup is added: its locked record in the Profiles folder, then its own folder with the seed, at the hosts the Profiles folder names', async () => {
  const { reach, sent } = reachOf()
  const { seed, main } = await person()
  const b = await backupPasskey()
  const added = await addBackup(seed, b.how, reach)
  assert.match(added.id, /^[0-9a-f]{32}$/)
  assert.equal(added.folder, folderIdOf(b.main.publicKey))
  assert.deepEqual(added.hosts, [h1, h2])
  assert.equal(added.passkey, b.id)
  assert.deepEqual(b.dropped, [])
  assert.ok(b.seed.every((x) => x === 0), 'the backup passkey’s seed is zeroed once used')

  // The record: locked, holding exactly these fields.
  const profiles = await readFolderAt(folderIdOf(main.publicKey), [h1], reach)
  const record = profiles.current.get(`${BACKUP_PATH}/${added.id}`)!
  assert.equal(record.fields.body, undefined)
  const opened = await openLocked(main, record)
  assert.deepEqual(Object.keys(opened).sort(), ['folder', 'hosts', 'key', 'made', 'passkey', 'secret'])
  assert.deepEqual(opened, { key: added.key, secret: added.secret, folder: added.folder, hosts: [h1, h2], passkey: b.id, made: added.made })

  // The backup's folder: one access key, write alone, so no note; no label, no knock key, no spare; the seed locked.
  const folder = await readFolderAt(added.folder, [h2], reach)
  const body = folder.profile!.fields.body!
  assert.deepEqual(sorted(folder.hosts), sorted([h1, h2]))
  assert.equal(body.label, undefined)
  assert.equal(body.knock, undefined)
  const keys = keysOf(body)
  assert.deepEqual(keys.map((k) => [k.id, k.rights, k.note]), [[added.key, ['write'], undefined]])
  assert.equal(added.key, (await keyOf(b.main.secret, 'app', startOf(body), 1)).id)
  const held = folder.current.get(SEED_PATH)!
  assert.equal(held.fields.body, undefined, 'locked')
  assert.deepEqual(await openLocked(b.main, held), { seed: Buffer.from(seed).toString('base64url') })

  // Any device with the seed lists it.
  assert.deepEqual(await listBackups(seed, [h2]), [added])
  assert.equal(await checked(main, sent), 0, 'the Profiles folder’s profile entry is not touched')
  assert.equal(await checked(b.main, sent), 1)
})

test('unlock: a main passkey opens with nothing read; a backup follows its seed entry one step, and only reports', async () => {
  const { seed } = await person()
  const b = await backupPasskey()
  await addBackup(seed, b.how, reachOf().reach)

  const main = reachOf()
  const own = newSeed()
  assert.equal(await unlock({ seed: own, id: 'main', kind: 'main' }, [h1], main.reach), own)
  assert.deepEqual(main.sent, [], 'no host asked')

  const backup = reachOf()
  const theirs = b.passkey()
  assert.deepEqual(await unlock(theirs, [h1], backup.reach), seed)
  assert.ok(theirs.seed.every((x) => x === 0), 'the backup’s own seed is zeroed once read')
  assert.ok(backup.sent.length > 0)
  assert.ok(backup.sent.every((r) => r.path === '/v1/folder'), 'it reads, and writes nothing')
  const notThere = (await unlock(b.passkey(), [h3], reachOf().reach).catch((e: unknown) => e)) as BackupNotFound
  assert.ok(notThere instanceof BackupNotFound)
  assert.deepEqual(notThere.asked, [h3], 'it says which hosts were asked')
  const nobody = reachOf()
  nobody.down.add(h1)
  nobody.down.add(h2)
  await assert.rejects(unlock(b.passkey(), [h1, h2], nobody.reach), (err) => err instanceof CannotReach && sorted(err.hosts).join() === sorted([h1, h2]).join())
  const one = reachOf()
  one.down.add(h1)
  assert.deepEqual(await unlock(b.passkey(), [h1, h2], one.reach), seed, 'one host answering is enough')
})

test('removing: the seed deleted at every host of the backup’s folder, then the record, then the passkey dropped; unlocking then says removed', async () => {
  const { reach, sent } = reachOf()
  const { seed, main } = await person()
  const b = await backupPasskey()
  const added = await addBackup(seed, b.how, reach)
  await removeBackup(seed, added.id, [h1], reach, b.how.drop)
  assert.deepEqual(b.dropped, [b.id])
  assert.deepEqual(await listBackups(seed, [h1]), [])
  for (const host of [h1, h2]) {
    const there = new Map((await readAll(host, { folder: added.folder })).entries.map((e) => [e.fields.path, e]))
    assert.ok(there.has('profile'), 'removing does not close the backup’s folder')
    assert.ok(isDelete(there.get(SEED_PATH)!), `the seed is deleted at ${host}`)
  }
  await assert.rejects(unlock(b.passkey(), [h1], reach), BackupRemoved)
  assert.equal(await checked(main, sent), 0)
  assert.equal(await checked(b.main, sent), 1)
})

test('removing while a host of the backup’s folder does not answer: nothing is removed, the record stays, and it is tried again', async () => {
  const { reach, down } = reachOf()
  const { seed } = await person()
  const b = await backupPasskey()
  const added = await addBackup(seed, b.how, reach)
  down.add(h2)
  await assert.rejects(removeBackup(seed, added.id, [h1], reach, b.how.drop), (err) => err instanceof NotRemoved && err.failed[0]!.host === h2)
  assert.deepEqual(b.dropped, [])
  down.delete(h2)
  assert.deepEqual(await listBackups(seed, [h1], reach), [added], 'the record stays')
  await removeBackup(seed, added.id, [h1], reach, b.how.drop)
  assert.deepEqual(b.dropped, [b.id])
  assert.deepEqual(await listBackups(seed, [h1], reach), [])
})

test('a backup whose folder was closed says removed', async () => {
  const { seed } = await person()
  const b = await backupPasskey()
  const added = await addBackup(seed, b.how, reachOf().reach)
  await closeFolder(b.main, added.hosts, reachOf().reach)
  await assert.rejects(unlock(b.passkey(), [h1], reachOf().reach), BackupRemoved)
})

test('a failed add is undone: its folder has no credits to start, so the record is deleted and the passkey dropped', async () => {
  const { reach } = reachOf()
  const { seed, main } = await person()
  const b = await backupPasskey({ credits: false })
  await assert.rejects(addBackup(seed, b.how, reach), NotTaken)
  assert.deepEqual(b.dropped, [b.id])
  assert.deepEqual(await listBackups(seed, [h1], reach), [])
  const records = [...(await readFolderAt(folderIdOf(main.publicKey), [h1], reach)).current].filter(([path]) => path.startsWith(`${BACKUP_PATH}/`))
  assert.equal(records.length, 1)
  assert.ok(isDelete(records[0]![1]), 'the record written first is deleted')
  await assert.rejects(unlock(b.passkey(), [h1], reach), BackupNotFound, 'an unfinished backup opens nothing')
})

test('a passkey made for a backup that is not one is refused, and never dropped', async () => {
  const { seed } = await person()
  const b = await backupPasskey({ kind: 'main' })
  await assert.rejects(addBackup(seed, b.how, reachOf().reach), NotABackup)
  assert.deepEqual(b.dropped, [])
  assert.deepEqual(await listBackups(seed, [h1]), [])
})
