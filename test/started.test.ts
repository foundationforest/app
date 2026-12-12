// The list of started folders (inside/started.ts), against the host on loopback: one locked entry in
// the Profiles folder, read from any host it names, from the hosts that answered when one does not,
// written only when it lacks a folder given, in one request to each host; two devices writing at
// once, and a folder dropped by the later write coming back; its size the same for 1 folder and for
// 40; "not started" only when every host asked answered; folders and hosts refused before anything
// is read when not as the list holds them; and a list with fields this app does not know read, but
// not written over. After each test, every profile entry sent goes through the standard's own
// checks (test/world.ts).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { type Entry, canonical, folderIdOf, folderKeyOf, lockedEntry, readAll, write } from '@foundationforest/hosts'
import { type MainKey, folderKey, newSeed } from '@foundationforest/keys'

import { type Listed, NoHosts, NotAnswered, NotStarted, NotTaken, UnknownList, appWriter, openLocked, readFolderAt, readStarted, startFolder, writeEntries, writeStarted } from '../inside/index.ts'
import { LIST_BYTES, LIST_PATH, listBody } from '../inside/started.ts'
import { type Hosts, startHosts } from './host.ts'
import { type Log, checkEverySent, newMain, reachOf } from './world.ts'

let hosts: Hosts
let h1: string, h2: string, h3: string
before(async () => {
  hosts = await startHosts(3)
  ;[h1, h2, h3] = hosts.origins as [string, string, string]
})
after(() => hosts.stop())
afterEach(checkEverySent)

/** A person: their seed, and their Profiles folder started at h1 and h2, with credits there. */
async function person() {
  const seed = newSeed()
  const main = await newMain('', seed)
  await hosts.gift(folderIdOf(main.publicKey))
  await startFolder(main, '', { hosts: [h1, h2] }, reachOf().reach)
  return { seed, main, folder: folderIdOf(main.publicKey) }
}

/** The requests `sent` made that write. */
const writes = (sent: Log) => sent.filter((r) => r.path === '/v1/entries')
/** The list's entry as a host holds it. */
const held = async (host: string, folder: string) => (await readAll(host, { folder })).entries.find((e) => e.fields.path === LIST_PATH)

/**
 * The list `list`, as another device writes it, by the standard's own functions and not the
 * inside's, dated `time`: the Profiles folder as it stands now, its app key and its folder key.
 */
async function listFromAnotherDevice(main: MainKey, list: Listed[], time: number): Promise<Entry> {
  const view = await readFolderAt(folderIdOf(main.publicKey), [h1], reachOf().reach, [])
  const count = folderKeyOf(view.profile!.fields.body)!
  return lockedEntry(await appWriter(main, view), LIST_PATH, listBody(list), time, { count, key: await folderKey(main.secret, count) })
}

const tutor: Listed = { label: 'tutoring/tutor', hosts: ['https://one.example'] }
const seller: Listed = { label: 'bikes/seller', hosts: ['https://one.example', 'https://two.example'] }

test('nothing listed yet reads as an empty list; folders added are one locked entry, written in one request to each host, read from any host the Profiles folder names', async () => {
  const { seed, main, folder } = await person()
  assert.deepEqual(await readStarted(seed, [h1]), { folders: [], unread: [] })

  const { reach, sent } = reachOf()
  const written = await writeStarted(seed, [tutor, seller], [h1], reach)
  assert.deepEqual(written.folders, [seller, tutor], 'sorted by label')
  assert.deepEqual([...written.sent!.took].sort(), [h1, h2].sort())
  assert.deepEqual(writes(sent).map((r) => r.host).sort(), [h1, h2].sort(), 'one request to each host')

  const entry = (await held(h2, folder))!
  assert.equal(entry.fields.body, undefined, 'locked')
  assert.deepEqual(await openLocked(main, entry), listBody([seller, tutor]))
  assert.deepEqual(await readStarted(seed, [h2]), { folders: [seller, tutor], unread: [] })
})

test('the list is written only when it lacks a folder given: a listed label is no change, whatever its hosts or their order; a new one is added and the rest stays', async () => {
  const { seed } = await person()
  await writeStarted(seed, [tutor, seller], [h1], reachOf().reach)

  const same = reachOf()
  const reordered: Listed = { label: seller.label, hosts: [...seller.hosts].reverse() }
  const elsewhere: Listed = { label: tutor.label, hosts: ['https://three.example'] }
  const again = await writeStarted(seed, [reordered, elsewhere], [h1], same.reach)
  assert.equal(again.sent, null)
  assert.deepEqual(again.folders, [seller, tutor], 'a listed folder keeps the hosts the list gives it')
  assert.deepEqual(writes(same.sent), [], 'nothing written, nothing paid')

  const drawing: Listed = { label: 'art/teacher', hosts: ['https://three.example'] }
  const added = await writeStarted(seed, [tutor, seller, drawing], [h1], reachOf().reach)
  assert.ok(added.sent)
  assert.deepEqual((await readStarted(seed, [h1])).folders, [drawing, seller, tutor])
})

test('two devices writing at once: a host holding the other one\'s newer list answers older, and the write reads again and applies again; a folder a later write dropped comes back at the next opening of a device that knows it', async () => {
  const { seed, main } = await person()

  // While this device writes the tutor, another writes the seller, dated later, landing first.
  const other = await listFromAnotherDevice(main, [seller], Date.now() + 1000)
  const { reach, sent } = reachOf()
  let landed = false
  const meanwhile = {
    ...reach,
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!landed && new URL(String(input)).pathname === '/v1/entries') {
        landed = true
        await write([h1, h2], [other])
      }
      return reach.fetch!(input, init)
    },
  }
  const written = await writeStarted(seed, [tutor], [h1], meanwhile)
  assert.ok(landed)
  assert.deepEqual(written.folders, [seller, tutor])
  assert.equal(writes(sent).length, 4, 'two rounds, one request to each host in each')
  assert.deepEqual((await readStarted(seed, [h1, h2])).folders, [seller, tutor], 'both listed')

  // A write dated later but built before this device's: the host takes it, and the tutor is gone.
  const stale = await listFromAnotherDevice(main, [seller, { label: 'art/teacher', hosts: ['https://three.example'] }], Date.now() + 2000)
  await write([h1, h2], [stale])
  assert.deepEqual((await readStarted(seed, [h1])).folders.map((f) => f.label), ['art/teacher', 'bikes/seller'])

  // This device's next opening gives every folder it knows; the list lacks the tutor, so it is written.
  const healed = await writeStarted(seed, [tutor, seller], [h1], reachOf().reach)
  assert.ok(healed.sent)
  assert.deepEqual((await readStarted(seed, [h2])).folders.map((f) => f.label), ['art/teacher', 'bikes/seller', 'tutoring/tutor'])
})

test('a list another device keeps writing: three rounds, each a read and one request to each host, then the hosts\' own answers', async () => {
  const { seed, main } = await person()
  const { reach, sent } = reachOf()
  // Before each round's two requests reach their hosts, the other device's newer list lands at both.
  let requests = 0
  const landed: Promise<unknown>[] = []
  const busy = {
    ...reach,
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(String(input)).pathname === '/v1/entries') {
        const round = Math.floor(requests++ / 2)
        landed[round] ??= listFromAnotherDevice(main, [seller], Date.now() + 1000 * (round + 1)).then((e) => write([h1, h2], [e]))
        await landed[round]
      }
      return reach.fetch!(input, init)
    },
  }
  await assert.rejects(writeStarted(seed, [tutor], [h1], busy), (err) => err instanceof NotTaken && err.sent.refused.every((r) => r.error === 'older'))
  assert.equal(landed.length, 3, 'three rounds')
  assert.equal(writes(sent).length, 6)
  assert.deepEqual((await readStarted(seed, [h1])).folders, [seller], 'the other device\'s list stands; the next opening adds the tutor')
})

test('one of two hosts down: reading gives the list from the one that answered and names the other; writing refuses and writes nothing', async () => {
  const { seed } = await person()
  await writeStarted(seed, [tutor], [h1], reachOf().reach)

  const { reach, down, sent } = reachOf()
  down.add(h2)
  const read = await readStarted(seed, [h1], reach)
  assert.deepEqual(read.folders, [tutor])
  assert.deepEqual(read.unread.map((f) => f.host), [h2], 'h2 could hold a newer list')

  await assert.rejects(writeStarted(seed, [seller], [h1], reach), (err) => err instanceof NotAnswered && err.failed.map((f) => f.host).join() === h2)
  assert.deepEqual(writes(sent), [], 'nothing written')
})

test('its size does not say how many folders there are: 1 and 40 lock to the same size; past 16,384 bytes, the next multiple', async () => {
  const { seed, main, folder } = await person()
  await writeStarted(seed, [tutor], [h1], reachOf().reach)
  const one = (await held(h1, folder))!
  const many = Array.from({ length: 40 }, (_, i) => ({ label: `market-${i}/role`, hosts: ['https://one.example'] }))
  await writeStarted(seed, many, [h1], reachOf().reach)
  const forty = (await held(h1, folder))!
  assert.equal(forty.locked!.length, one.locked!.length)
  const size = async (e: typeof one) => new TextEncoder().encode(canonical(await openLocked(main, e))).length
  assert.equal(await size(one), LIST_BYTES)
  assert.equal(await size(forty), LIST_BYTES)

  const long = Array.from({ length: 80 }, (_, i) => ({ label: `a-long-market-name-${i}/a-long-role`, hosts: Array.from({ length: 8 }, (_, j) => `https://host-${j}.example.foundation`) }))
  assert.ok(canonical({ folders: long, pad: '' }).length > LIST_BYTES)
  assert.equal(new TextEncoder().encode(canonical(listBody(long))).length, 2 * LIST_BYTES)
})

test('not started only when every host asked answered and none holds the Profiles folder; not answered when no host that holds it answered; no hosts given', async () => {
  const { seed } = await person()
  await assert.rejects(readStarted(seed, [h3]), NotStarted)
  await assert.rejects(writeStarted(seed, [tutor], [h3], reachOf().reach), NotStarted)

  const { reach, down } = reachOf()
  down.add(h1)
  await assert.rejects(readStarted(seed, [h3, h1], reach), (err) => err instanceof NotAnswered && err.failed.map((f) => f.host).join() === h1, 'h3 answered with nothing; h1 did not answer')

  await assert.rejects(readStarted(seed, []), NoHosts)
  await assert.rejects(writeStarted(seed, [tutor], [], reachOf().reach), NoHosts)
})

test('a folder is listed only as the list holds it: a label of any form, not empty and well formed, given once, and 1 to 8 hosts, each an origin, none twice; refused before anything is read', async () => {
  const { seed } = await person()
  const { reach, sent } = reachOf()
  const one = 'https://one.example'
  const wrong: Listed[] = [
    { label: '', hosts: [one] },
    { label: 'tutoring/\uD800tutor', hosts: [one] },
    { label: 'tutoring/tutor', hosts: [] },
    { label: 'tutoring/tutor', hosts: Array.from({ length: 9 }, (_, i) => `https://h${i}.example`) },
    { label: 'tutoring/tutor', hosts: ['https://one.example/'] },
    { label: 'tutoring/tutor', hosts: [one, one] },
    { label: 'tutoring/tutor', hosts: ['one.example'] },
    { label: 'tutoring/tutor', hosts: ['http://one.example'] },
  ]
  for (const f of wrong) await assert.rejects(writeStarted(seed, [f], [h1], reach), /A folder is listed only when/, JSON.stringify(f))
  await assert.rejects(writeStarted(seed, [tutor, { label: tutor.label, hosts: ['https://two.example'] }], [h1], reach), /Each label is given once/)
  assert.deepEqual(sent, [], 'refused before anything is read')

  const others: Listed[] = [{ label: 'People', hosts: [one] }, { label: 'Ana María, tutora de piano', hosts: [one] }]
  await writeStarted(seed, others, [h1], reach)
  assert.deepEqual((await readStarted(seed, [h1])).folders.map((f) => f.label), ['Ana María, tutora de piano', 'People'], 'labels of other forms are taken')
})

test('a list with fields this app does not know, perhaps from a newer version, is read for its labels and hosts and never written over', async () => {
  const { seed, main } = await person()
  const { reach, sent } = reachOf()
  const newer = { folders: [{ ...tutor, since: 1 }], pad: '', since: 2 }
  await writeEntries(main, [{ path: LIST_PATH, body: newer, locked: true }], [h1], reach)
  const before = writes(sent).length
  assert.deepEqual((await readStarted(seed, [h1], reach)).folders, [tutor])
  await assert.rejects(writeStarted(seed, [seller], [h1], reach), UnknownList)
  assert.equal(writes(sent).length, before, 'nothing written over it')

  const plain = await person()
  await writeEntries(plain.main, [{ path: LIST_PATH, body: { folders: [] } }], [h1], reachOf().reach)
  await assert.rejects(readStarted(plain.seed, [h1]), UnknownList, 'a plain entry is not a list')

  const bad = await person()
  await writeEntries(bad.main, [{ path: LIST_PATH, body: { folders: [{ label: '', hosts: ['https://one.example'] }], pad: '' }, locked: true }], [h1], reachOf().reach)
  await assert.rejects(readStarted(bad.seed, [h1]), UnknownList, 'nor one whose folder is not as the list holds it')
})
