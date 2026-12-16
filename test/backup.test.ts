// The backup (inside/backup.ts) and unlocking (inside/unlock.ts), against the host on loopback, with
// a stand-in for the backup passkey: its secret and id, of kind backup, made before the add as the
// caller makes it in the person's tap. Adding checks every host the Profiles folder names answers,
// writes the record, then the backup's folder with the seed; any device lists the backups, skipping
// what is no record; a backup opens the person's seed, one step; removing deletes the seed where it
// is, then the record, then drops the passkey; a failed add is undone, or says what is left; and
// unlocking only reports, saying "not found", "removed" or "cannot reach" only when it knows; a
// backup's folder with no credits is funded from the person's stock where a host asks. After
// each test, every profile entry the inside sent goes through the standard's own checks
// (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { entry, folderIdOf, isDelete, keysOf, readAll, readEntry, splitEntries, startOf } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'

import {
  AlreadyABackup,
  BACKUP_PATH,
  BackupNotFound,
  BackupRemoved,
  CannotReach,
  HostsDiffer,
  NeedsPieces,
  NoHosts,
  NotABackup,
  NotAnswered,
  NotRemoved,
  NotStarted,
  NotTaken,
  NotUndone,
  type Passkey,
  type Reach,
  SEED_PATH,
  addBackup,
  beforeBackup,
  closeFolder,
  keyOf,
  listBackups,
  openLocked,
  readFolderAt,
  refillStock,
  removeBackup,
  startFolder,
  stockAt,
  unlock,
  writeEntries,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { type Log, checkEverySent, checked, memoryKeeper, newMain, reachOf } from './world.ts'

let hosts: Hosts
let h1: string, h2: string, h3: string
before(async () => {
  hosts = await startHosts(3)
  ;[h1, h2, h3] = hosts.origins as [string, string, string]
})
after(() => hosts.stop())
afterEach(checkEverySent)

const sorted = (list: readonly string[]) => [...list].sort()
const urlOf = (input: Parameters<typeof fetch>[0]) => new URL(input instanceof Request ? input.url : String(input))

/** A person: their seed, and their Profiles folder started at h1 and h2, with credits there. */
async function person() {
  const seed = newSeed()
  const main = await newMain('', seed)
  await hosts.gift(folderIdOf(main.publicKey))
  await startFolder(main, '', { hosts: [h1, h2] }, reachOf().reach)
  return { seed, main }
}

/** A stand-in for a backup passkey: its secret, its folder's credits at `creditsAt`, and the passkeys dropped at the manager. */
async function backupPasskey({ creditsAt = [h1, h2, h3], kind = 'backup' as Passkey['kind'] } = {}) {
  const secret = newSeed()
  const main = await newMain('', secret)
  if (creditsAt.length) await hosts.gift(folderIdOf(main.publicKey), 10, creditsAt)
  const id = `backup-${Math.random().toString(36).slice(2)}`
  const dropped: string[] = []
  return {
    main,
    id,
    dropped,
    how: { hosts: [h1], drop: async (dropping: string) => void dropped.push(dropping) },
    /** The passkey as made, of `kind`: each a copy, as adding and unlocking zero the secret they are given. */
    made: (): Passkey => ({ secret: secret.slice(), id, kind }),
    /** The passkey as it answers later, to unlock. */
    passkey: (): Passkey => ({ secret: secret.slice(), id, kind: 'backup' }),
  }
}

/** The hosts `sent` wrote an entry of `folder` to. */
const wroteTo = (sent: Log, folder: string) =>
  sent.filter((r) => r.path === '/v1/entries' && r.body && splitEntries(r.body).some((bytes) => readEntry(bytes).fields.folder === folder)).map((r) => r.host)

test('a backup is added: its locked record in the Profiles folder, then its own folder with the seed, at the hosts the Profiles folder names', async () => {
  const { reach, sent } = reachOf()
  const { seed, main } = await person()
  const b = await backupPasskey()
  const given = b.made()
  const added = await addBackup(seed, given, b.how, reach)
  assert.match(added.id, /^[0-9a-f]{32}$/)
  assert.equal(added.folder, folderIdOf(b.main.publicKey))
  assert.deepEqual(added.hosts, [h1, h2])
  assert.equal(added.passkey, b.id)
  assert.deepEqual(b.dropped, [])
  assert.ok(given.secret.every((x) => x === 0), 'the backup passkey’s secret is zeroed once used')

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
  assert.deepEqual(
    keys.map((k) => [k.id, k.rights, k.note]),
    [[added.key, ['write'], undefined]],
  )
  assert.equal(added.key, (await keyOf(b.main.secret, 'app', startOf(body), 1)).id)
  const held = folder.current.get(SEED_PATH)!
  assert.equal(held.fields.body, undefined, 'locked')
  assert.deepEqual(await openLocked(b.main, held), { seed: Buffer.from(seed).toString('base64url') })

  // Any device with the seed lists it.
  assert.deepEqual(await listBackups(seed, [h2]), [added])
  assert.equal(await checked(main, sent), 0, 'the Profiles folder’s profile entry is not touched')
  assert.equal(await checked(b.main, sent), 1)
})

test('adding checks every host the Profiles folder names answers before writing anything; a failed add drops the passkey made for it', async () => {
  const { reach, down, sent } = reachOf()
  const { seed } = await person()
  const b = await backupPasskey()
  down.add(h2)
  await assert.rejects(addBackup(seed, b.made(), b.how, reach), (err) => err instanceof NotAnswered && err.failed.length === 1 && err.failed[0]!.host === h2)
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, 0, 'nothing written')
  assert.deepEqual(b.dropped, [b.id])
})

test('unlock: a main passkey opens with nothing read; a backup follows its seed entry one step, and only reports', async () => {
  const { seed } = await person()
  const b = await backupPasskey()
  await addBackup(seed, b.made(), b.how, reachOf().reach)

  const main = reachOf()
  const own = newSeed()
  assert.equal(await unlock({ secret: own, id: 'main', kind: 'main' }, [h1], main.reach), own)
  assert.deepEqual(main.sent, [], 'no host asked')

  const backup = reachOf()
  const theirs = b.passkey()
  assert.deepEqual(await unlock(theirs, [h1], backup.reach), seed)
  assert.ok(theirs.secret.every((x) => x === 0), 'the backup’s own secret is zeroed once read')
  assert.ok(backup.sent.length > 0)
  assert.ok(
    backup.sent.every((r) => r.path === '/v1/folder'),
    'it reads, and writes nothing',
  )
  const one = reachOf()
  one.down.add(h1)
  assert.deepEqual(await unlock(b.passkey(), [h1, h2], one.reach), seed, 'one host answering is enough')
})

test('unlock says not found only when every host asked answered, and cannot reach, naming them, when a host did not', async () => {
  const { seed } = await person()
  const b = await backupPasskey()
  await addBackup(seed, b.made(), b.how, reachOf().reach)
  const notThere = (await unlock(b.passkey(), [h3], reachOf().reach).catch((e: unknown) => e)) as BackupNotFound
  assert.ok(notThere instanceof BackupNotFound)
  assert.deepEqual(notThere.asked, [h3], 'it says which hosts were asked')
  // h3 answers, holding nothing of it; h1, which holds it, does not.
  const down = reachOf()
  down.down.add(h1)
  down.down.add(h2)
  await assert.rejects(unlock(b.passkey(), [h3, h1], down.reach), (err) => err instanceof CannotReach && err.failed.map((f) => f.host).join() === h1)
  await assert.rejects(unlock(b.passkey(), [h1, h2], down.reach), (err) => err instanceof CannotReach && sorted(err.failed.map((f) => f.host)).join() === sorted([h1, h2]).join())
  await assert.rejects(unlock(b.passkey(), [], reachOf().reach), NoHosts)
})

test('removing: the seed deleted at every host of the backup’s folder, then the record, then the passkey dropped; unlocking then says removed', async () => {
  const { reach, sent } = reachOf()
  const { seed, main } = await person()
  const b = await backupPasskey()
  const added = await addBackup(seed, b.made(), b.how, reach)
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

test('a backup added while one of two hosts takes no write is added at the other; removing sends the delete only where the seed is', async () => {
  const { reach, sent } = reachOf()
  const { seed } = await person()
  const b = await backupPasskey()
  const through = reach.fetch!
  const h2TakesNothing: Reach = { fetch: (input, init) => (urlOf(input).origin === h2 && urlOf(input).pathname === '/v1/entries' ? Promise.reject(new TypeError('h2 does not answer')) : through(input, init)) }
  const added = await addBackup(seed, b.made(), b.how, h2TakesNothing)
  assert.deepEqual(added.hosts, [h1, h2])
  assert.ok((await readAll(h1, { folder: added.folder })).entries.some((e) => e.fields.path === SEED_PATH))
  assert.deepEqual((await readAll(h2, { folder: added.folder })).entries, [], 'h2 holds nothing of it')
  assert.deepEqual(await listBackups(seed, [h2], reach), [added], 'the record, at h1, is read from any host')

  const from = sent.length
  await removeBackup(seed, added.id, [h1], reach, b.how.drop)
  assert.deepEqual(wroteTo(sent.slice(from), added.folder), [h1], 'h2 answered holding no seed: it is done')
  assert.deepEqual(b.dropped, [b.id])
  await assert.rejects(unlock(b.passkey(), [h1, h2], reach), BackupRemoved)
})

test('removing while a host of the backup’s folder does not answer: NotRemoved names it, the record and the passkey stay, and it is tried again', async () => {
  const { reach, down } = reachOf()
  const { seed } = await person()
  const b = await backupPasskey()
  const added = await addBackup(seed, b.made(), b.how, reach)
  down.add(h2)
  await assert.rejects(removeBackup(seed, added.id, [h1], reach, b.how.drop), (err) => err instanceof NotRemoved && err.left.length === 1 && err.left[0]!.host === h2)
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
  const added = await addBackup(seed, b.made(), b.how, reachOf().reach)
  await closeFolder(b.main, added.hosts, reachOf().reach)
  await assert.rejects(unlock(b.passkey(), [h1], reachOf().reach), BackupRemoved)
})

test('a failed add is undone: its folder has no credits to start and no stock is given to fund it, so the record is deleted and the passkey dropped', async () => {
  const { reach } = reachOf()
  const { seed, main } = await person()
  const b = await backupPasskey({ creditsAt: [] })
  await assert.rejects(addBackup(seed, b.made(), b.how, reach), NotTaken)
  assert.deepEqual(b.dropped, [b.id])
  assert.deepEqual(await listBackups(seed, [h1], reach), [])
  const records = [...(await readFolderAt(folderIdOf(main.publicKey), [h1], reach)).current].filter(([path]) => path.startsWith(`${BACKUP_PATH}/`))
  assert.equal(records.length, 1)
  assert.ok(isDelete(records[0]![1]), 'the record written first is deleted')
  await assert.rejects(unlock(b.passkey(), [h1], reach), BackupNotFound, 'an unfinished backup opens nothing')
})

test('a backup’s folder with no credits is funded from the person’s stock where a host refuses its start for lack of them, with the pieces the start costs there, then started; a stock short of them is NeedsPieces, nothing spent, and the add undone', async () => {
  const { reach } = reachOf()
  const { seed } = await person()
  // A stock never bought: short at both hosts, so nothing is spent and the add is undone.
  const short = await backupPasskey({ creditsAt: [] })
  await assert.rejects(addBackup(seed, short.made(), { ...short.how, keeper: memoryKeeper() }, reach), NeedsPieces)
  assert.deepEqual(short.dropped, [short.id])
  assert.deepEqual(await listBackups(seed, [h1], reach), [])

  // A stock bought at both hosts pays for the start at each, and the backup opens.
  const b = await backupPasskey({ creditsAt: [] })
  const keeper = memoryKeeper()
  for (const h of [h1, h2]) await refillStock(seed, keeper, h)
  const before = { [h1]: (await stockAt(seed, keeper, h1)).pieces, [h2]: (await stockAt(seed, keeper, h2)).pieces }
  const added = await addBackup(seed, b.made(), { ...b.how, keeper }, reach)
  assert.deepEqual(added.hosts, [h1, h2])
  for (const h of [h1, h2]) assert.equal(before[h]! - (await stockAt(seed, keeper, h)).pieces, 2, `the start, about 0.07 credits, takes 2 pieces of 0.05 at ${h}`)
  assert.deepEqual(await listBackups(seed, [h1], reach), [added])
  assert.deepEqual(await unlock(b.passkey(), [h1, h2], reach), seed)

  // Added again, whole: nothing funded twice. Removed: the seed's delete over a live entry is free.
  const pieces = (await stockAt(seed, keeper, h1)).pieces
  assert.deepEqual(await addBackup(seed, b.made(), { ...b.how, keeper }, reach), added)
  assert.equal((await stockAt(seed, keeper, h1)).pieces, pieces)
  await removeBackup(seed, added.id, [h1, h2], reach, b.how.drop)
  await assert.rejects(unlock(b.passkey(), [h1], reach), BackupRemoved)
})

test('an add undone while a host that took the seed stays down: NotUndone names it, and the record and the passkey stay, to remove later', async () => {
  const { reach, down } = reachOf()
  const { seed } = await person()
  // Credits at h1 alone: h1 takes the backup's folder, h2 refuses it, and h1 goes down right after.
  const b = await backupPasskey({ creditsAt: [h1] })
  const through = reach.fetch!
  let writesAtH1 = 0
  const h1GoesDown: Reach = {
    fetch: async (input, init) => {
      const answer = await through(input, init)
      if (urlOf(input).origin === h1 && urlOf(input).pathname === '/v1/entries' && ++writesAtH1 === 2) down.add(h1)
      return answer
    },
  }
  const err = (await addBackup(seed, b.made(), b.how, h1GoesDown).catch((e: unknown) => e)) as NotUndone
  assert.ok(err instanceof NotUndone, String(err))
  assert.ok(err.cause instanceof HostsDiffer, 'h1 took the start, h2 refused it')
  assert.deepEqual(
    err.left.map((f) => f.host),
    [h1],
  )
  assert.deepEqual(b.dropped, [], 'the passkey stays')
  down.delete(h1)
  const [kept] = await listBackups(seed, [h1], reach)
  assert.equal(kept?.passkey, b.id, 'the record stays')
  await removeBackup(seed, kept!.id, [h1], reach, b.how.drop)
  assert.deepEqual(b.dropped, [b.id])
  await assert.rejects(unlock(b.passkey(), [h1], reach), BackupRemoved)
})

test('a plain entry at seed, or under backup/, is skipped, never a crash', async () => {
  const { seed, main } = await person()
  await writeEntries(main, [{ path: `${BACKUP_PATH}/plain`, body: { text: 'not a record' } }], [h1], reachOf().reach)
  assert.deepEqual(await listBackups(seed, [h1]), [])
  // A backup's folder whose seed entry is plain: every host it names answers with no seed.
  const b = await backupPasskey()
  await startFolder(b.main, '', { hosts: [h1, h2], rights: ['write'], with: async (app, _lock, time) => [entry(app, SEED_PATH, { seed: 'in the open' }, time)] }, reachOf().reach)
  await assert.rejects(unlock(b.passkey(), [h1], reachOf().reach), BackupRemoved)
  const one = reachOf()
  one.down.add(h2)
  await assert.rejects(unlock(b.passkey(), [h1], one.reach), (err) => err instanceof CannotReach && err.failed[0]!.host === h2, 'h2 could hold a seed')
})

test('a passkey made for a backup that is not one is refused, and never dropped', async () => {
  const { seed } = await person()
  const b = await backupPasskey({ kind: 'main' })
  const given = b.made()
  await assert.rejects(addBackup(seed, given, b.how, reachOf().reach), NotABackup)
  assert.ok(given.secret.every((x) => x === 0), 'its secret is zeroed')
  assert.deepEqual(b.dropped, [])
  assert.deepEqual(await listBackups(seed, [h1]), [])
})

// Coming in with the 24 words: the words give the seed on a device with no passkey of the person's,
// and the app makes a backup passkey there for it. What the inside's calls do for that flow.

test('before a backup passkey is made: a Profiles folder not started, as from another app’s words, is NotStarted, nothing written; one started gives its backups, whose passkeys the make excludes', async () => {
  const { reach, sent } = reachOf()
  const elsewhere = newSeed()
  await assert.rejects(beforeBackup(elsewhere, [h1], reach), NotStarted)
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, 0, 'nothing written')

  const { seed } = await person()
  assert.deepEqual(await beforeBackup(seed, [h1], reach), [])
  const b = await backupPasskey()
  const added = await addBackup(seed, b.made(), b.how, reach)
  assert.deepEqual((await beforeBackup(seed, [h1], reach)).map((k) => k.passkey), [b.id])
  assert.deepEqual(await beforeBackup(seed, [h1], reach), [added])

  const one = reachOf()
  one.down.add(h2)
  await assert.rejects(beforeBackup(seed, [h1], one.reach), (err) => err instanceof NotAnswered && err.failed[0]!.host === h2)
})

test('adding again with a passkey whose backup is whole gives it back: nothing written, no second record, nothing dropped', async () => {
  const { reach, sent } = reachOf()
  const { seed } = await person()
  const b = await backupPasskey()
  const added = await addBackup(seed, b.made(), b.how, reach)
  const writes = sent.filter((r) => r.path === '/v1/entries').length
  assert.deepEqual(await addBackup(seed, b.made(), b.how, reach), added)
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, writes, 'nothing written again')
  assert.deepEqual(await listBackups(seed, [h1], reach), [added])
  assert.deepEqual(b.dropped, [])
})

test('a page closed after the record, before the backup’s folder: adding again with the same passkey uses the record, starts the folder with its key, and the backup opens', async () => {
  const { reach } = reachOf()
  const { seed, main } = await person()
  const b = await backupPasskey()
  // What the first add left when the page closed: its record, as it writes it, and no folder.
  const made = Date.now() - 60_000
  const key = await keyOf(b.main.secret, 'app', made, 1)
  const record = { key: key.id, secret: Buffer.from(key.key.secret).toString('base64url'), folder: folderIdOf(b.main.publicKey), hosts: [h1, h2], passkey: b.id, made }
  await writeEntries(main, [{ path: `${BACKUP_PATH}/0123456789abcdef0123456789abcdef`, body: record, locked: true }], [h1, h2], reach)
  await assert.rejects(unlock(b.passkey(), [h1], reach), BackupNotFound, 'half added, it opens nothing')

  const finished = await addBackup(seed, b.made(), b.how, reach)
  assert.deepEqual(finished, { id: '0123456789abcdef0123456789abcdef', ...record }, 'the record’s own backup')
  assert.deepEqual(await listBackups(seed, [h1], reach), [finished], 'one record still')
  assert.deepEqual(await unlock(b.passkey(), [h1], reach), seed)
  await removeBackup(seed, finished.id, [h1], reach, b.how.drop)
  await assert.rejects(unlock(b.passkey(), [h1], reach), BackupRemoved, 'its key, the record’s, deletes its seed')
})

test('a passkey whose own folder is started is refused, written to nowhere and never dropped: another Forest’s backup, or one removed', async () => {
  const { reach, sent } = reachOf()
  const other = await person()
  const b = await backupPasskey()
  const theirs = await addBackup(other.seed, b.made(), b.how, reach)

  const { seed, main } = await person()
  const before = sent.filter((r) => r.path === '/v1/entries').length
  await assert.rejects(addBackup(seed, b.made(), b.how, reach), AlreadyABackup)
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, before, 'nothing written')
  assert.deepEqual(b.dropped, [], 'it opens the other Forest still')
  assert.deepEqual(await unlock(b.passkey(), [h1], reach), other.seed)
  assert.equal(await checked(main, sent), 0)

  await removeBackup(other.seed, theirs.id, [h1], reach, async () => {})
  await assert.rejects(addBackup(other.seed, b.made(), b.how, reach), AlreadyABackup, 'removed, its folder stays started without the seed')
  assert.deepEqual(b.dropped, [])
})

test('a passkey whose own folder can’t be read is kept: NotAnswered, nothing written, nothing dropped', async () => {
  const { reach, down, sent } = reachOf()
  const { seed } = await person()
  const b = await backupPasskey()
  down.add(h1)
  await assert.rejects(addBackup(seed, b.made(), b.how, reach), (err) => err instanceof NotAnswered && err.failed[0]!.host === h1)
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, 0)
  assert.deepEqual(b.dropped, [], 'it may hold a backup: kept')
  down.delete(h1)
  const added = await addBackup(seed, b.made(), b.how, reach)
  assert.deepEqual(await unlock(b.passkey(), [h1], reach), seed, 'the same passkey, once the host answers')
  assert.equal(added.passkey, b.id)
})
