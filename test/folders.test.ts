// The folders (inside/folders.ts), against the host on loopback (test/host.ts): starting,
// reading, writing, ending a handed key, closing and starting again; every profile entry built on
// every copy the hosts hold, three made apart too; two devices at once, ending with every host
// holding the same profile entry; a host the folder names that does not answer, or answers with a
// copy this device cannot use (dated ahead of its clock, or rows it refuses), stops a profile entry;
// and one step at a time. A change of hosts is made here with the standard's own functions, as
// another device would. After each test, every profile entry the inside sent goes through the
// standard's own checks, endKey and mergeProfiles (test/world.ts, checkEverySent).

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
  NotTaken,
  type Reach,
  closeFolder,
  endHandedKey,
  keyOf,
  openLocked,
  readFolderAt,
  startAgain,
  startFolder,
  whose,
  writeEntries,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { checkEverySent, checked, entriesSent, newMain, reachOf } from './world.ts'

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

/** The origin and path a request goes to. */
const urlOf = (input: Parameters<typeof fetch>[0]) => new URL(input instanceof Request ? input.url : String(input))

/** A device whose every write waits, the first time, for `between` to run: another device's write landing between this one's read and its send. */
function racing(between: () => Promise<void>) {
  const device = reachOf()
  const through = device.reach.fetch!
  let landed: Promise<void> | undefined
  device.reach.fetch = async (input, init) => {
    if (urlOf(input).pathname === '/v1/entries') await (landed ??= between())
    return through(input, init)
  }
  return device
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
  assert.deepEqual(first.unread, [])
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

test('a write gives back the hosts it could not read; one no host took throws NotTaken', async () => {
  const { reach, down } = reachOf()
  const main = await withCredits(LABEL)
  await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  down.add(h2)
  const written = await writeEntries(main, [{ path: 'notes/one', body: { text: 'h1 alone' } }], [h1], reach)
  assert.deepEqual(written.sent.took, [h1])
  assert.deepEqual(
    written.unread.map((f) => f.host),
    [h2],
    'an entry h2 holds at the same path, dated later, would still win',
  )
  down.delete(h2)
  const through = reach.fetch!
  const cut: Reach = { fetch: (input, init) => (urlOf(input).pathname === '/v1/entries' ? Promise.reject(new TypeError('cut')) : through(input, init)) }
  await assert.rejects(writeEntries(main, [{ path: 'notes/one', body: { text: 'nowhere' } }], [h1], cut), (err) => err instanceof NotTaken && err.sent.took.length === 0)
})

test('no host took it, two ways: every host said no, known, so nothing changed, with why; or one that was sent it did not answer, not known, and may hold it. Tried again, the write looks, and sends nothing the host holds, a locked entry opened to see', async () => {
  const { reach, sent } = reachOf()
  const main = await withCredits(LABEL)
  const folder = folderIdOf(main.publicKey)
  await startFolder(main, LABEL, { hosts: [h1] }, reach)
  const posts = () => sent.filter((r) => r.path === '/v1/entries' && r.method === 'POST').length
  const failed = (step: Promise<unknown>) => step.then(() => null, (err: unknown) => err)

  // Every host said no: the folder's balance pays for nothing.
  hosts.empty(folder)
  const refused = await failed(writeEntries(main, [{ path: 'notes/one', body: { text: 'refused' } }], [h1], reach))
  assert.ok(refused instanceof NotTaken && refused.known, String(refused))
  assert.match(refused.message, /^No host took it, and nothing changed: \S+ refused \(costs /)
  assert.equal((await at(h1, folder)).get('notes/one'), undefined, 'nothing changed')

  // The host took it, and its answer was lost on the way.
  await hosts.gift(folder)
  const through = reach.fetch!
  const lossy: Reach = {
    fetch: async (input, init) => {
      const res = await through(input, init)
      if (urlOf(input).pathname === '/v1/entries' && init?.method === 'POST') throw new TypeError('the answer was lost on the way')
      return res
    },
  }
  const changes = [
    { path: 'notes/one', body: { text: 'plain' } },
    { path: 'notes/two', body: { text: 'locked' }, locked: true },
  ]
  const lost = await failed(writeEntries(main, changes, [h1], lossy))
  assert.ok(lost instanceof NotTaken && !lost.known, String(lost))
  assert.match(lost.message, /^It may have been taken: \S+ did not answer\. Look before trying again\.$/)
  const held = await at(h1, folder)
  assert.deepEqual(held.get('notes/one')!.fields.body, { text: 'plain' }, 'the host holds what it was sent')
  assert.deepEqual(await openLocked(main, held.get('notes/two')!), { text: 'locked' })

  // Tried again: it reads, finds both as they are, and sends nothing, so nothing is paid again.
  const before = posts()
  const again = await writeEntries(main, changes, [h1], reach)
  assert.deepEqual(again.entries, [])
  assert.equal(posts(), before, 'no second request')
  const now = await at(h1, folder)
  assert.deepEqual([now.get('notes/one')!.id, now.get('notes/two')!.id], [held.get('notes/one')!.id, held.get('notes/two')!.id], 'the same entries')

  // A locked change with another body is another entry, and is sent.
  const other = await writeEntries(main, [{ path: 'notes/two', body: { text: 'other' }, locked: true }], [h1], reach)
  assert.equal(other.entries.length, 1)
  assert.deepEqual(await openLocked(main, (await at(h1, folder)).get('notes/two')!), { text: 'other' })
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
  const ended = await endHandedKey(main, spare.id, [h1], reach)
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

  await assert.rejects(endHandedKey(main, started.app.id, [h1], reach), NotHanded, 'the app’s own key ends only when the folder closes')
  await assert.rejects(endHandedKey(main, spare.id, [h1], reach), NotHanded, 'ended already')
  await assert.rejects(endHandedKey(main, spare.id, [h1], reach), NotHanded, 'not twice')
  assert.equal(await checked(main, sent), 2)
})

test('three copies made apart, each at one host, are merged before the next profile entry, with nothing in between signed: nothing any did is undone', async () => {
  const { reach, sent } = reachOf()
  const main = await withCredits(LABEL)
  const started = await startFolder(main, LABEL, { hosts: [h1, h2, h3] }, reach)
  const base = started.profile.fields.body!
  const start = startOf(base)
  const time = started.profile.fields.time
  const listing = async (count: number, at: number) => {
    const key = await keyOf(main.secret, 'handed', start, count)
    return { key, entry: profileEntry(main, await giveNotes(main.secret, { ...base, keys: [...keysOf(base), listKey(key.key, key.id, [...RIGHTS])] }), at) }
  }
  // Another device lists a second handed key, and its write reaches h1 only.
  const second = await listing(2, time + 1)
  // A third ends the spare, and its write reaches h2 only.
  const spare = await keyOf(main.secret, 'handed', start, 1)
  const endedThere = profileEntry(main, await endKey(main.secret, base, spare.id, time + 2), time + 2)
  // A fourth lists a third handed key, and its write reaches h3 only.
  const third = await listing(3, time + 3)
  assert.ok((await write([h1], [second.entry]))[0]!.results[0]!.ok)
  assert.ok((await write([h2], [endedThere]))[0]!.results[0]!.ok)
  assert.ok((await write([h3], [third.entry]))[0]!.results[0]!.ok)

  const from = sent.length
  const ended = await endHandedKey(main, second.key.id, [h1], reach)
  assert.deepEqual(sorted(ended.sent.took), sorted([h1, h2, h3]), 'each host takes it: it goes forward from what each held')
  const listed = new Map(keysOf(ended.profile.fields.body).map((k) => [k.id, k]))
  assert.equal(listed.get(spare.id)!.end, time + 2, 'the spare stays ended, as the other device ended it')
  assert.equal(listed.get(second.key.id)!.end, ended.profile.fields.time)
  assert.equal(listed.get(third.key.id)!.end, undefined, 'the third key stays listed')
  assert.equal(ended.spare.id, (await keyOf(main.secret, 'handed', start, 4)).id)
  assert.ok(ended.profile.fields.time > time + 3)
  assert.equal(entriesSent(sent.slice(from)).length, 1, 'one profile entry signed and sent: the merges in between are not')
  assert.equal(await checked(main, sent), 2)
})

test('two devices at once: a host that refuses this one’s profile entry as older holds the other’s; it reads again, merges, applies its step again, and every host ends holding the same one', async () => {
  const main = await withCredits(LABEL)
  const folder = folderIdOf(main.publicKey)
  const started = await startFolder(main, LABEL, { hosts: [h1, h2] }, reachOf().reach)
  const base = started.profile.fields.body!
  const second = await keyOf(main.secret, 'handed', startOf(base), 2)
  // The other device lists a second handed key, dated a second ahead; its write lands at h1 alone, between this device's read and its send.
  const { reach, sent } = racing(async () => {
    const other = profileEntry(main, await giveNotes(main.secret, { ...base, keys: [...keysOf(base), listKey(second.key, second.id, [...RIGHTS])] }), Date.now() + 1000)
    assert.ok((await write([h1], [other]))[0]!.results[0]!.ok)
  })
  const closed = await closeFolder(main, [h1], reach)
  for (const host of [h1, h2]) assert.equal((await at(host, folder)).get('profile')!.id, closed.profile.id, `${host} holds the same profile entry`)
  const listed = new Map(keysOf(closed.profile.fields.body).map((k) => [k.id, k]))
  assert.equal(listed.get(second.id)!.end, closed.profile.fields.time - 1, 'what the other device did stands, and the close applied to it')
  assert.ok([...listed.values()].every((k) => k.end !== undefined), 'every key ended')
  assert.equal(await checked(main, sent), 2, 'its first close, which h1 refused, then the one every host took')
})

test('a host the folder names that does not answer stops every profile entry, and nothing is sent', async () => {
  const { reach, sent, down } = reachOf()
  const main = await withCredits(LABEL)
  const started = await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  const spare = await keyOf(main.secret, 'handed', startOf(started.profile.fields.body), 1)
  down.add(h2)
  const writes = sent.filter((r) => r.path === '/v1/entries').length
  await assert.rejects(endHandedKey(main, spare.id, [h1], reach), (err) => err instanceof NotAnswered && err.failed[0]!.host === h2)
  await assert.rejects(closeFolder(main, [h1], reach), NotAnswered)
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, writes)
  await assert.rejects(startFolder(await withCredits(LABEL), LABEL, { hosts: [h1, h2] }, reach), NotAnswered, 'nor a first one')
})

test('a device whose clock is more than ten minutes behind reads a copy dated ahead as a host not answering, with why, and writes nothing', async () => {
  const main = await withCredits(LABEL)
  const started = await startFolder(main, LABEL, { hosts: [h1, h2] }, reachOf().reach)
  const slow = reachOf(() => Date.now() - 11 * 60_000)
  const spare = await keyOf(main.secret, 'handed', startOf(started.profile.fields.body), 1)
  const ahead = (err: unknown) => err instanceof NotAnswered && sorted(err.failed.map((f) => f.host)).join() === sorted([h1, h2]).join() && err.failed.every((f) => f.error === "it holds a profile entry dated ahead of this device's clock")
  await assert.rejects(endHandedKey(main, spare.id, [h1, h2], slow.reach), ahead)
  await assert.rejects(closeFolder(main, [h1, h2], slow.reach), ahead)
  await assert.rejects(writeEntries(main, [{ path: 'notes/x', body: { text: 'x' } }], [h1, h2], slow.reach), ahead)
  await assert.rejects(startFolder(main, LABEL, { hosts: [h1, h2] }, slow.reach), ahead, 'never read as no folder, so never started twice')
  assert.equal(slow.sent.filter((r) => r.path === '/v1/entries').length, 0)
})

test('a host that serves rows this device refuses, and no profile entry, counts as not answering, with why: the folder never reads as not started', async () => {
  const main = await withCredits(LABEL)
  const folder = folderIdOf(main.publicKey)
  await startFolder(main, LABEL, { hosts: [h1, h2] }, reachOf().reach)
  const other = await withCredits('other/one')
  await startFolder(other, 'other/one', { hosts: [h2] }, reachOf().reach)
  // h2 answers every read with another folder's rows.
  const { reach, sent } = reachOf()
  const through = reach.fetch!
  reach.fetch = (input, init) => {
    if (urlOf(input).origin !== h2 || urlOf(input).pathname !== '/v1/folder') return through(input, init)
    return through(input, { ...init, body: JSON.stringify({ ...JSON.parse(String(init!.body)), folder: folderIdOf(other.publicKey) }) })
  }
  const refused = (err: unknown) => err instanceof NotAnswered && err.failed.length === 1 && err.failed[0]!.host === h2 && err.failed[0]!.error.startsWith('it served rows this device refused: ')
  const spare = await keyOf(main.secret, 'handed', startOf((await at(h1, folder)).get('profile')!.fields.body), 1)
  await assert.rejects(endHandedKey(main, spare.id, [h1], reach), refused)
  await assert.rejects(startFolder(await withCredits(LABEL), LABEL, { hosts: [h1, h2] }, reach), refused, 'a new folder is not started over what h2 may hold')
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, 0)
  const written = await writeEntries(main, [{ path: 'notes/one', body: { text: 'read at h1' } }], [h1], reach)
  assert.ok(refused(new NotAnswered(written.unread)), 'a write goes on, and says what it could not read')
})

test('close ends every key a millisecond before its start, stops knocks and drops the label; start again moves on; a key from before writes nothing and opens nothing new', async () => {
  const { reach, sent } = reachOf()
  const main = await withCredits(LABEL)
  const folder = folderIdOf(main.publicKey)
  const started = await startFolder(main, LABEL, { hosts: [h1, h2] }, reach)
  const before = await writeEntries(main, [{ path: 'notes/old', body: { text: 'before' }, locked: true }], [h1], reach)
  // An entry dated ahead, within the hosts' ten minutes: the close is dated before it, and drops it all the same.
  const ahead = await writeEntries(main, [{ path: 'notes/ahead', body: { text: 'ahead' } }], [h1], reachOf(() => Date.now() + 120_000).reach)
  // A second device that never sees the close: it holds the app's key of this life, and its note.
  const old = started.app
  const oldNote = await openNote(old.key, keysOf(started.profile.fields.body).find((k) => k.id === old.id)!.note!)

  const closed = await closeFolder(main, [h1], reach)
  const T = closed.profile.fields.time
  const body = closed.profile.fields.body!
  assert.deepEqual(sorted(closed.sent.took), sorted([h1, h2]))
  assert.ok(T > started.profile.fields.time && T < ahead.entries[0]!.fields.time, 'later than every profile entry; no other entry read')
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

  const again = await startAgain(main, LABEL, [h2], reach)
  const next = again.profile.fields.body!
  assert.ok(startOf(next) > T)
  assert.equal(next.label, LABEL)
  assert.equal(folderKeyOf(next), 4, 'one more')
  assert.equal(knockOf(next)?.count, 4)
  assert.equal(typeof knockOf(next)?.key, 'string', 'it takes knocks again')
  assert.notEqual(again.app.id, old.id, 'a new start makes new ids')
  assert.equal(keysOf(next).filter((k) => k.end === undefined).length, 2)
  await assert.rejects(startAgain(main, LABEL, [h1], reach), NotClosed)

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

test('a device that knows only a host the folder left builds on the newest copy, and writes where it names: the change of hosts stands', async () => {
  const main = await withCredits(LABEL)
  const folder = folderIdOf(main.publicKey)
  const before = (await startFolder(main, LABEL, { hosts: [h1, h2] }, reachOf().reach)).profile
  // Another device changes the hosts to h2 and h3, with the standard's own functions; h1, sent it too, drops the folder.
  const moved = profileEntry(main, { ...before.fields.body!, hosts: [h2, h3] }, Date.now() + 1)
  for (const outcome of await write([h1, h2, h3], [moved])) assert.ok(outcome.results[0]!.ok, outcome.host)
  assert.deepEqual([...(await at(h1, folder)).keys()], ['profile'])
  const replayed = await write([h2, h3], [before])
  assert.deepEqual(
    replayed.map((o) => o.results[0]!.error),
    ['older', 'older'],
  )

  // This device knows h1 alone.
  const { reach, sent } = reachOf()
  const spare = await keyOf(main.secret, 'handed', startOf(before.fields.body), 1)
  const ended = await endHandedKey(main, spare.id, [h1], reach)
  assert.deepEqual(ended.profile.fields.body!.hosts, [h2, h3])
  assert.deepEqual(sorted(ended.sent.took), sorted([h2, h3]))
  const written = await writeEntries(main, [{ path: 'notes/stale', body: { text: 'from h1 alone' } }], [h1], reach)
  assert.deepEqual(sorted(written.sent.took), sorted([h2, h3]))
  assert.deepEqual([...(await at(h1, folder)).keys()], ['profile'])
  assert.equal(await checked(main, sent), 1)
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
