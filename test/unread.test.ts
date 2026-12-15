// News not opened on this device (inside/unread.ts), against hosts on loopback: two profiles talking,
// the counts by profile, opening a conversation here, the first listing on a device, a host that
// does not list, and that what the device keeps holds no knock id.

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'

import { type Keeper, type Pieces, type Speaker, readConversations, startConversation, startFolder, takingTurns, writeMessage } from '../inside/index.ts'
import { openOnDevice } from '../inside/device.ts'
import { openedHere, unreadCounts } from '../inside/unread.ts'
import { type Hosts, startHosts } from './host.ts'
import { checkEverySent, newMain } from './world.ts'

let hosts: Hosts
let h1: string
before(async () => {
  hosts = await startHosts(1)
  h1 = hosts.origins[0]!
})
after(() => hosts.stop())
afterEach(checkEverySent)

/** A keeper in memory: a device's storage, its turns in this process. */
function keeperOf(): Keeper & { text: () => string | null } {
  let text: string | null = null
  const turn = takingTurns()
  return { text: () => text, update: (change) => turn(async () => void (text = await change(text))) }
}

/** A profile's folder started at h1 with credits there, and its app's own key as a speaker. */
async function profile(label: string, seed: Uint8Array): Promise<Speaker> {
  const main = await newMain(label, seed)
  await hosts.gift(folderIdOf(main.publicKey), 10, [h1])
  const started = await startFolder(main, label, { hosts: [h1] })
  return { ...started.app, hosts: [h1] }
}

const pieces = async (n: number): Promise<Pieces> => ({ [h1]: await hosts.pieces(h1, n) })

test('counts by profile: news counts once a conversation, opening it here takes it off, and news after counts again', async () => {
  const seed = newSeed()
  const keeper = keeperOf()
  const tutor = await profile('tutoring/tutor', seed)
  const student = await profile('tutoring/student', newSeed())
  const first = await unreadCounts(seed, [tutor], keeper)
  assert.deepEqual(first, { counts: { [tutor.folder]: 0 }, failed: [] })

  const { conversation } = await startConversation(student, { folder: tutor.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await pieces(3))
  assert.deepEqual((await unreadCounts(seed, [tutor], keeper)).counts, { [tutor.folder]: 1 })
  await writeMessage(student, conversation, { text: 'Or Friday?' })
  assert.deepEqual((await unreadCounts(seed, [tutor], keeper)).counts, { [tutor.folder]: 1 }, 'one conversation, however many messages')

  const [mine] = (await readConversations(tutor)).conversations
  await openedHere(seed, tutor.folder, mine!.knock, keeper)
  assert.deepEqual((await unreadCounts(seed, [tutor], keeper)).counts, { [tutor.folder]: 0 })
  await openedHere(seed, tutor.folder, mine!.knock, keeper)
  assert.deepEqual((await unreadCounts(seed, [tutor], keeper)).counts, { [tutor.folder]: 0 }, 'opened twice: nothing changes')

  await writeMessage(student, conversation, { text: 'Friday it is.' })
  assert.deepEqual((await unreadCounts(seed, [tutor], keeper)).counts, { [tutor.folder]: 1 })
})

test('the first listing on a device counts nothing that came before it; each profile counts for itself', async () => {
  const seed = newSeed()
  const tutor = await profile('tutoring/tutor', seed)
  const buyer = await profile('market/buyer', seed)
  const other = await profile('tutoring/student', newSeed())
  await startConversation(other, { folder: tutor.folder, hosts: [h1] }, { text: 'Before this device listed.' }, await pieces(3))

  const keeper = keeperOf()
  assert.deepEqual((await unreadCounts(seed, [tutor, buyer], keeper)).counts, { [tutor.folder]: 0, [buyer.folder]: 0 })
  await startConversation(other, { folder: buyer.folder, hosts: [h1] }, { text: 'Is it for sale?' }, await pieces(3))
  assert.deepEqual((await unreadCounts(seed, [tutor, buyer], keeper)).counts, { [tutor.folder]: 0, [buyer.folder]: 1 })

  const another = keeperOf()
  assert.deepEqual((await unreadCounts(seed, [tutor, buyer], another)).counts, { [tutor.folder]: 0, [buyer.folder]: 0 }, 'another device counts for itself, from its own first listing')
})

test('a host that does not list keeps its place: its news counts once it lists again', async () => {
  const seed = newSeed()
  const keeper = keeperOf()
  const tutor = await profile('tutoring/tutor', seed)
  const student = await profile('tutoring/student', newSeed())
  await unreadCounts(seed, [tutor], keeper)
  await startConversation(student, { folder: tutor.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await pieces(3))

  const away = { fetch: (async () => Promise.reject(new TypeError('fetch failed'))) as typeof fetch }
  const missed = await unreadCounts(seed, [tutor], keeper, away)
  assert.deepEqual(missed.counts, { [tutor.folder]: 0 })
  assert.deepEqual(missed.failed.map((f) => [f.folder, f.host]), [[tutor.folder, h1]])
  assert.deepEqual((await unreadCounts(seed, [tutor], keeper)).counts, { [tutor.folder]: 1 })
})

test('what the device keeps is locked with the seed and holds no knock id', async () => {
  const seed = newSeed()
  const keeper = keeperOf()
  const tutor = await profile('tutoring/tutor', seed)
  const student = await profile('tutoring/student', newSeed())
  await unreadCounts(seed, [tutor], keeper)
  await startConversation(student, { folder: tutor.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await pieces(3))
  await unreadCounts(seed, [tutor], keeper)

  const [mine] = (await readConversations(tutor)).conversations
  const text = keeper.text()!
  assert.ok(!text.includes(mine!.knock))
  const kept = JSON.stringify(await openOnDevice(seed, 'forest-app/unread', text, 'unread'))
  assert.ok(!kept.includes(mine!.knock), 'opened, it holds a hash of the knock id, not the id')
  await assert.rejects(unreadCounts(newSeed(), [tutor], keeper), { name: 'NotOpened' })
})
