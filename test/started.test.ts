// The list of started folders (inside/started.ts), against host-next on loopback: one locked entry in
// the Profiles folder, read from any host it names, written only when it changes, in one request;
// its size the same for 1 folder and for 40; "not found" only when every host asked answered, else
// "cannot reach"; and a list in a form this app does not read neither used nor written over. After
// each test, every profile entry sent goes through the standard's own checks (test/world.ts).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { canonical, folderIdOf, readAll } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'

import { CannotReach, LIST_BYTES, LIST_PATH, type Listed, ProfilesNotFound, UnknownList, listBody, openLocked, readStarted, startFolder, writeEntries, writeStarted } from '../inside/index.ts'
import { type Hosts, startHosts } from './host-next.ts'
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

const tutor: Listed = { label: 'tutoring/tutor', hosts: ['https://one.example'] }
const seller: Listed = { label: 'bikes/seller', hosts: ['https://one.example', 'https://two.example'] }

test('nothing listed yet reads as an empty list; folders added are one locked entry, written in one request, read from any host the Profiles folder names', async () => {
  const { seed, main, folder } = await person()
  assert.deepEqual(await readStarted(seed, [h1]), [])

  const { reach, sent } = reachOf()
  const written = await writeStarted(seed, [tutor, seller], [h1], reach)
  assert.deepEqual(written.folders, [seller, tutor], 'sorted by label')
  assert.deepEqual([...written.sent!.took].sort(), [h1, h2].sort())
  assert.deepEqual(
    writes(sent).map((r) => r.host).sort(),
    [h1, h2].sort(),
    'one request to each host',
  )

  const entry = (await held(h2, folder))!
  assert.equal(entry.fields.body, undefined, 'locked')
  assert.deepEqual(await openLocked(main, entry), listBody([seller, tutor]))
  assert.deepEqual(await readStarted(seed, [h2]), [seller, tutor])
})

test('the list is written only when it changes: the same folder again writes nothing; new hosts for a listed label change it, and the rest stays', async () => {
  const { seed } = await person()
  await writeStarted(seed, [tutor, seller], [h1], reachOf().reach)

  const same = reachOf()
  const again = await writeStarted(seed, [tutor], [h1], same.reach)
  assert.equal(again.sent, null)
  assert.deepEqual(again.folders, [seller, tutor])
  assert.deepEqual(writes(same.sent), [], 'nothing written')

  const moved: Listed = { label: 'tutoring/tutor', hosts: ['https://three.example'] }
  const changed = await writeStarted(seed, [moved], [h1], reachOf().reach)
  assert.ok(changed.sent)
  assert.deepEqual(await readStarted(seed, [h1]), [seller, moved])
})

test('its size does not say how many folders there are: 1 and 40 lock to the same size; past 16,384 bytes, the next multiple', async () => {
  const { seed, main, folder } = await person()
  await writeStarted(seed, [tutor], [h1], reachOf().reach)
  const one = (await held(h1, folder))!
  const many = Array.from({ length: 40 }, (_, i) => ({ label: `market-${i}/role`, hosts: ['https://host-next-production.up.railway.app'] }))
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

test('not found only when every host asked answered and none holds the Profiles folder; else cannot reach, naming the hosts', async () => {
  const { seed } = await person()
  const notThere = (await readStarted(seed, [h3]).catch((e: unknown) => e)) as ProfilesNotFound
  assert.ok(notThere instanceof ProfilesNotFound)
  assert.deepEqual(notThere.asked, [h3])
  await assert.rejects(writeStarted(seed, [tutor], [h3], reachOf().reach), ProfilesNotFound)

  const { reach, down, sent } = reachOf()
  down.add(h1)
  await assert.rejects(readStarted(seed, [h3, h1], reach), (err) => err instanceof CannotReach && err.failed.map((f) => f.host).join() === h1, 'h3 answered with nothing; h1 did not answer')
  down.delete(h1)
  down.add(h2)
  await assert.rejects(readStarted(seed, [h1], reach), (err) => err instanceof CannotReach && err.failed.map((f) => f.host).join() === h2, 'h2 could hold a newer list')
  await assert.rejects(writeStarted(seed, [tutor], [h1], reach), CannotReach)
  assert.deepEqual(writes(sent), [], 'nothing written')
})

test('a list in a form this app does not read, perhaps from a newer version, is neither used nor written over', async () => {
  const { seed, main } = await person()
  const { reach, sent } = reachOf()
  await writeEntries(main, [{ path: LIST_PATH, body: { folders: [], pad: '', since: 2 }, locked: true }], [h1], reach)
  const before = writes(sent).length
  await assert.rejects(readStarted(seed, [h1], reach), UnknownList)
  await assert.rejects(writeStarted(seed, [tutor], [h1], reach), UnknownList)
  assert.equal(writes(sent).length, before, 'nothing written over it')

  const plain = await person()
  await writeEntries(plain.main, [{ path: LIST_PATH, body: { folders: [] } }], [h1], reachOf().reach)
  await assert.rejects(readStarted(plain.seed, [h1]), UnknownList, 'a plain entry too')
})

test('a folder listed has a label and 1 to 8 hosts: the Profiles folder is not listed', async () => {
  const { seed } = await person()
  const { reach, sent } = reachOf()
  for (const wrong of [{ label: '', hosts: ['https://one.example'] }, { label: 'tutoring/tutor', hosts: [] }, { label: 'tutoring/tutor', hosts: Array.from({ length: 9 }, (_, i) => `https://h${i}.example`) }]) {
    await assert.rejects(writeStarted(seed, [wrong], [h1], reach), /A listed folder has/)
  }
  assert.deepEqual(sent, [], 'refused before anything is read')
})
