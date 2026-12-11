// The folders (inside/folders.ts), against host-next on loopback (test/host-next.ts): starting,
// reading, writing, ending a handed key, closing, starting again and moving; every profile entry
// built on every copy the hosts hold; a host the folder names that does not answer stops a profile
// entry; and one step at a time. After each test, every profile entry the inside sent goes through
// the standard's own checks, endKey and mergeProfiles (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { type Entry, HostError, RIGHTS, endKey, entry, folderIdOf, folderKeyOf, giveNotes, keysOf, knockOf, listKey, openEntry, openNote, profileEntry, readAll, startOf, write } from '@foundationforest/hosts'
import type { MainKey } from '@foundationforest/keys'

import {
  AlreadyStarted,
  Closed,
  NotAnswered,
  NotClosed,
  NotHanded,
  closeFolder,
  endHandedKey,
  keyOf,
  moveFolder,
  openLocked,
  readFolderAt,
  startAgain,
  startFolder,
  whose,
  writeEntries,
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

const LABEL = 'tutoring/tutor'
const sorted = (list: readonly string[]) => [...list].sort()

/** A main key with credits at every host. */
async function withCredits(label: string): Promise<MainKey> {
  const main = await newMain(label)
  await hosts.gift(folderIdOf(main.publicKey))
  return main
}

/** What one host holds of a folder: its entries, by path. */
async function at(host: string, folder: string): Promise<Map<string, Entry>> {
  return new Map((await readAll(host, { folder })).entries.map((e) => [e.fields.path, e]))
}

test('a folder starts with its hosts, label, knock key, folder key 1 and a start, the app’s key and one spare, each with all four rights', async () => {
  const { reach, sent } = reachOf()
  const main = await withCredits(LABEL)
  const started = await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  assert.deepEqual(sorted(started.sent.took), sorted([h1, h2]))
  const body = started.profile.fields.body!
  assert.deepEqual(body.hosts, [h1, h2])
  assert.equal(body.label, LABEL)
  assert.equal(knockOf(body)?.count, 1)
  assert.equal(typeof knockOf(body)?.key, 'string')
  assert.equal(folderKeyOf(body), 1)
  assert.equal(startOf(body), started.profile.fields.time, 'every first profile entry carries its start')
  const ours = await whose(main.secret, startOf(body), keysOf(body))
  assert.deepEqual(
    keysOf(body).map((k) => [ours.get(k.id), k.rights]),
    [
      [{ family: 'app', count: 1 }, [...RIGHTS]],
      [{ family: 'handed', count: 1 }, [...RIGHTS]],
    ],
  )
  assert.equal(started.app.id, keysOf(body)[0]!.id)

  const view = await readFolderAt(folderIdOf(main.publicKey), [h2], reach)
  assert.equal(view.profile?.id, started.profile.id, 'read from every host it names')
  assert.deepEqual(view.failed, [])
  await assert.rejects(startFolder(main, LABEL, { hosts: [h1] }, reach), AlreadyStarted)
  assert.equal(await checked(main, sent), 1)
})

test('the Profiles folder starts with no label, no knock key and no spare: only the app’s own key', async () => {
  const { reach, sent } = reachOf()
  const main = await withCredits('')
  const body = (await startFolder(main, '', { hosts: [h1] }, reach)).profile.fields.body!
  assert.equal(body.label, undefined)
  assert.equal(body.knock, undefined)
  assert.equal(keysOf(body).length, 1)
  assert.deepEqual([...(await whose(main.secret, startOf(body), keysOf(body))).values()], [{ family: 'app', count: 1 }])
  assert.equal(await checked(main, sent), 1)
})

test('entries are written, replaced and deleted with the app’s key, plain or locked, each dated after what it replaces, a slow clock too', async () => {
  const { reach } = reachOf()
  const main = await withCredits(LABEL)
  const folder = folderIdOf(main.publicKey)
  await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  const first = await writeEntries(
    main,
    [
      { path: 'notes/plain', body: { text: 'one' } },
      { path: 'notes/locked', body: { text: 'only the folder’s own keys' }, locked: true },
    ],
    [h1],
    reach,
  )
  assert.deepEqual(sorted(first.sent.took), sorted([h1, h2]))
  assert.equal(first.entries[1]!.fields.body, undefined, 'its body is locked')
  // A device whose clock is two minutes behind.
  const slow = reachOf(() => Date.now() - 120_000).reach
  const second = await writeEntries(main, [{ path: 'notes/plain', body: { text: 'two' } }], [h2], slow)
  assert.ok(second.entries[0]!.fields.time > first.entries[0]!.fields.time, 'dated after what it replaces')
  assert.deepEqual(sorted(second.sent.took), sorted([h1, h2]))
  const view = await readFolderAt(folder, [h1], reach)
  assert.deepEqual(view.current.get('notes/plain')!.fields.body, { text: 'two' })
  assert.deepEqual(await openLocked(main, view.current.get('notes/locked')!), { text: 'only the folder’s own keys' })
  await writeEntries(main, [{ path: 'notes/plain', body: null }], [h1], reach)
  for (const host of [h1, h2]) assert.equal((await at(host, folder)).get('notes/plain')!.fields.body, undefined, 'a delete stays current')
})

test('a folder is read from every host it names: an entry one host missed is still read', async () => {
  const { reach } = reachOf()
  const main = await withCredits(LABEL)
  const folder = folderIdOf(main.publicKey)
  const { app } = await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  await write([h2], [entry(app, 'notes/one-host', { text: 'only at h2' }, Date.now())])
  const view = await readFolderAt(folder, [h1], reach)
  assert.deepEqual(view.current.get('notes/one-host')?.fields.body, { text: 'only at h2' })
})

test('ending a handed key lists the next spare in the same profile entry, and moves the folder key and the knock key on', async () => {
  const { reach, sent } = reachOf()
  const main = await withCredits(LABEL)
  const started = await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  const start = startOf(started.profile.fields.body)
  const spare = await keyOf(main.secret, 'handed', start, 1)
  const ended = await endHandedKey(main, LABEL, spare.id, [h1], reach)
  assert.deepEqual(sorted(ended.sent.took), sorted([h1, h2]))
  const body = ended.profile.fields.body!
  const listed = new Map(keysOf(body).map((k) => [k.id, k]))
  assert.equal(listed.get(spare.id)!.end, ended.profile.fields.time)
  assert.equal(listed.get(spare.id)!.encryption, undefined)
  assert.equal(ended.spare.id, (await keyOf(main.secret, 'handed', start, 2)).id)
  assert.deepEqual(listed.get(ended.spare.id)!.rights, [...RIGHTS])
  assert.equal(listed.get(ended.spare.id)!.end, undefined)
  assert.equal(folderKeyOf(body), 2)
  assert.equal(knockOf(body)?.count, 2)
  const note = await openNote(started.app.key, listed.get(started.app.id)!.note!)
  assert.deepEqual([...note.folderKeys.keys()], [1, 2], 'the app’s new note holds the new folder key')

  await assert.rejects(endHandedKey(main, LABEL, started.app.id, [h1], reach), NotHanded, 'the app’s own key ends only when the folder closes')
  await assert.rejects(endHandedKey(main, LABEL, spare.id, [h1], reach), NotHanded, 'ended already')
  await assert.rejects(endHandedKey(main, '', spare.id, [h1], reach), NotHanded, 'the Profiles folder hands out no key')
  assert.equal(await checked(main, sent), 2)
})

test('copies made apart, each at one host, are merged before the next profile entry: nothing either did is undone', async () => {
  const { reach, sent } = reachOf()
  const main = await withCredits(LABEL)
  const started = await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  const base = started.profile.fields.body!
  const start = startOf(base)
  const time = started.profile.fields.time
  // Another device lists a second handed key, and its write reaches h1 only.
  const second = await keyOf(main.secret, 'handed', start, 2)
  const listedThere = profileEntry(main, await giveNotes(main.secret, { ...base, keys: [...keysOf(base), listKey(second.key, second.id, [...RIGHTS])] }), time + 1)
  // A third ends the spare, and its write reaches h2 only.
  const spare = await keyOf(main.secret, 'handed', start, 1)
  const endedThere = profileEntry(main, await endKey(main.secret, base, spare.id, time + 2), time + 2)
  assert.ok((await write([h1], [listedThere]))[0]!.results[0]!.ok)
  assert.ok((await write([h2], [endedThere]))[0]!.results[0]!.ok)

  const ended = await endHandedKey(main, LABEL, second.id, [h1], reach)
  assert.deepEqual(sorted(ended.sent.took), sorted([h1, h2]), 'each host takes it: it goes forward from what each held')
  const listed = new Map(keysOf(ended.profile.fields.body).map((k) => [k.id, k]))
  assert.equal(listed.get(spare.id)!.end, time + 2, 'the spare stays ended, as the other device ended it')
  assert.equal(listed.get(second.id)!.end, ended.profile.fields.time)
  assert.equal(ended.spare.id, (await keyOf(main.secret, 'handed', start, 3)).id)
  assert.ok(ended.profile.fields.time > time + 2)
  assert.equal(await checked(main, sent), 2)
})

test('a host the folder names that does not answer stops every profile entry, and nothing is sent', async () => {
  const { reach, sent, down } = reachOf()
  const main = await withCredits(LABEL)
  const started = await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  const spare = await keyOf(main.secret, 'handed', startOf(started.profile.fields.body), 1)
  down.add(h2)
  const writes = sent.filter((r) => r.path === '/v1/entries').length
  await assert.rejects(endHandedKey(main, LABEL, spare.id, [h1], reach), (err) => err instanceof NotAnswered && err.failed[0]!.host === h2)
  await assert.rejects(closeFolder(main, [h1], reach), NotAnswered)
  await assert.rejects(moveFolder(main, [h1, h2, h3], [h1], reach), NotAnswered, 'h2 is not being left')
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, writes)
  await assert.rejects(startFolder(await withCredits(LABEL), LABEL, { hosts: [h1, h2] }, reach), NotAnswered, 'nor a first one')
})

test('close ends every key a millisecond before its start, stops knocks and drops the label; start again moves on; a key from before writes nothing and opens nothing new', async () => {
  const { reach, sent } = reachOf()
  const main = await withCredits(LABEL)
  const folder = folderIdOf(main.publicKey)
  const started = await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  const before = await writeEntries(main, [{ path: 'notes/old', body: { text: 'before' }, locked: true }], [h1], reach)
  // An entry dated ahead, within the hosts' ten minutes: the close starts after it all the same.
  const ahead = await writeEntries(main, [{ path: 'notes/ahead', body: { text: 'ahead' } }], [h1], reachOf(() => Date.now() + 120_000).reach)
  // A second device that never sees the close: it holds the app's key of this life, and its note.
  const old = started.app
  const oldNote = await openNote(old.key, keysOf(started.profile.fields.body).find((k) => k.id === old.id)!.note!)

  const closed = await closeFolder(main, [h1], reach)
  const T = closed.profile.fields.time
  const body = closed.profile.fields.body!
  assert.deepEqual(sorted(closed.sent.took), sorted([h1, h2]))
  assert.ok(T > ahead.entries[0]!.fields.time && T > started.profile.fields.time, 'later than every entry and every profile entry')
  assert.equal(startOf(body), T)
  assert.ok(keysOf(body).every((k) => k.end === T - 1 && k.encryption === undefined))
  assert.equal(body.label, undefined)
  assert.deepEqual(body.knock, { count: 3 }, 'no key: no knocks; moved once for each key ended')
  assert.equal(folderKeyOf(body), 3, 'moved once for each key ended')
  for (const host of [h1, h2]) assert.deepEqual([...(await at(host, folder)).keys()], ['profile'], 'nothing from before counts, or stays')
  await assert.rejects(writeEntries(main, [{ path: 'notes/new', body: { text: 'x' } }], [h1], reach), Closed)
  await assert.rejects(closeFolder(main, [h1], reach), Closed)
  const refusedClosed = await write([h1, h2], [entry(old, 'notes/old', { text: 'after the close' }, Date.now())])
  assert.deepEqual(refusedClosed.map((o) => o.results[0]!.error), ['unlisted', 'unlisted'])

  const again = await startAgain(main, LABEL, [h2], {}, reach)
  const next = again.profile.fields.body!
  assert.ok(startOf(next) > T)
  assert.equal(next.label, LABEL)
  assert.equal(folderKeyOf(next), 4, 'one more')
  assert.equal(knockOf(next)?.count, 4)
  assert.equal(typeof knockOf(next)?.key, 'string', 'it takes knocks again')
  assert.notEqual(again.app.id, old.id, 'a new start makes new ids')
  assert.equal(keysOf(next).filter((k) => k.end === undefined).length, 2)
  await assert.rejects(startAgain(main, LABEL, [h1], {}, reach), NotClosed)

  const written = await writeEntries(main, [{ path: 'notes/new', body: { text: 'a new life' }, locked: true }], [h1], reach)
  assert.deepEqual(sorted(written.sent.took), sorted([h1, h2]))
  const view = await readFolderAt(folder, [h1], reach)
  assert.deepEqual(await openLocked(main, view.current.get('notes/new')!), { text: 'a new life' })
  // The second device, still on the old life: what it writes is refused, and its note opens nothing new.
  const refused = await write([h1, h2], [entry(old, 'notes/old', { text: 'from the old life' }, Date.now())])
  assert.deepEqual(refused.map((o) => o.results[0]!.error), ['unlisted', 'unlisted'])
  await assert.rejects(openEntry(view.current.get('notes/new')!, oldNote.folderKeys), (err) => err instanceof HostError && err.code === 'locked')
  assert.deepEqual((await openEntry(before.entries[0]!, oldNote.folderKeys)).body, { text: 'before' }, 'what it could open, it keeps')
  assert.equal(await checked(main, sent), 3)
})

test('moving: the profile entry goes to the old hosts and the new, a host being left drops the folder, and every entry is copied to the new host', async () => {
  const { reach, sent } = reachOf()
  const main = await withCredits(LABEL)
  const folder = folderIdOf(main.publicKey)
  await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  await writeEntries(main, [{ path: 'notes/kept', body: { text: 'moves along' } }], [h1], reach)
  const before = (await readFolderAt(folder, [h1], reach)).profile!
  const moved = await moveFolder(main, [h2, h3], [h1], reach)
  assert.deepEqual(sorted(moved.sent.took), sorted([h1, h2, h3]))
  assert.deepEqual(moved.copied?.took, [h3])
  assert.deepEqual([...(await at(h1, folder)).keys()], ['profile'], 'h1 keeps only the profile entry that left it')
  assert.deepEqual((await at(h3, folder)).get('notes/kept')?.fields.body, { text: 'moves along' })

  // A device that knows only h1, and the profile entry from before the move: it cannot undo it.
  const stale = reachOf()
  const replayed = await write([h2, h3], [before])
  assert.deepEqual(replayed.map((o) => o.results[0]!.error), ['older', 'older'])
  const spare = await keyOf(main.secret, 'handed', startOf(before.fields.body), 1)
  const ended = await endHandedKey(main, LABEL, spare.id, [h1], stale.reach)
  assert.deepEqual(ended.profile.fields.body!.hosts, [h2, h3])
  assert.deepEqual(sorted(ended.sent.took), sorted([h2, h3]))
  const written = await writeEntries(main, [{ path: 'notes/stale', body: { text: 'from h1 alone' } }], [h1], stale.reach)
  assert.deepEqual(sorted(written.sent.took), sorted([h2, h3]))
  assert.deepEqual([...(await at(h1, folder)).keys()], ['profile'])
  assert.equal(await checked(main, sent), 2)
  assert.equal(await checked(main, stale.sent), 1)
})

test('moving away from a host that does not answer: it may be left, and it is sent the profile entry all the same', async () => {
  const { reach, down, sent } = reachOf()
  const main = await withCredits(LABEL)
  await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  down.add(h1)
  const moved = await moveFolder(main, [h2, h3], [h2], reach)
  assert.deepEqual(sorted(moved.sent.took), sorted([h2, h3]))
  assert.deepEqual(moved.sent.refused.map((r) => [r.host, r.error]), [[h1, 'unreachable']])
  assert.equal(await checked(main, sent), 2)
})

test('one step at a time: two writes begun together run one after the other, the second built on the first', async () => {
  const { reach, sent } = reachOf()
  const main = await withCredits(LABEL)
  await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  const from = sent.length
  const [a, b] = await Promise.all([
    writeEntries(main, [{ path: 'notes/same', body: { n: 1 } }], [h1], reach),
    writeEntries(main, [{ path: 'notes/same', body: { n: 2 } }], [h1], reach),
  ])
  assert.ok(b.entries[0]!.fields.time > a.entries[0]!.fields.time)
  assert.deepEqual(sorted(b.sent.took), sorted([h1, h2]))
  const order = sent.slice(from).map((r) => r.path)
  assert.deepEqual(order.indexOf('/v1/entries') < order.lastIndexOf('/v1/folder'), true, 'the second read after the first write')
  assert.deepEqual((await readFolderAt(folderIdOf(main.publicKey), [h1], reach)).current.get('notes/same')!.fields.body, { n: 2 })
})
