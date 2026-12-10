// A profile's keys (inside/keys.ts): the same seed, label and start give the same keys; access key
// ids come from the main key's secret, a family, a start and a count, recomputed here without the
// inside; any device tells the families apart from the ids alone; and the hosts take a profile entry
// listing them. Pinned values for the seed 00 01 … 1f catch any change to the id's text.

import assert from 'node:assert/strict'
import { hkdfSync } from 'node:crypto'
import { test } from 'node:test'

import { RIGHTS, checkProfileBody, checkProfileSignature, folderIdOf, giveNotes, listKey, listKnock, profileEntry, readEntry } from '@foundationforest/hosts'
import { accessKey, folderKey, knockKey, mainKey } from '@foundationforest/keys'

import { KEY_ID_BYTES, keyId, keyOf, keyText, profileKeys, whose } from '../inside/keys.ts'

const SEED = Uint8Array.from({ length: 32 }, (_, i) => i)
const START = 1765400000000
const LABEL = 'tutoring/tutor'
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex')

test('the text of an id is its family, start and count, and nothing else is taken', () => {
  assert.equal(keyText('app', START, 1), 'forest-app/key/app/1765400000000/1')
  assert.equal(keyText('handed', 0, 12), 'forest-app/key/handed/0/12')
  assert.throws(() => keyText('other' as 'app', START, 1))
  assert.throws(() => keyText('app', -1, 1))
  assert.throws(() => keyText('app', 1.5, 1))
  assert.throws(() => keyText('app', START, 0))
  assert.throws(() => keyText('app', START, Number.MAX_SAFE_INTEGER + 1))
})

test("an id is HKDF-SHA512 of the main key's secret with its text, 16 bytes, in hex", async () => {
  const main = await mainKey(SEED, LABEL)
  for (const [family, count] of [['app', 1], ['app', 2], ['handed', 1], ['handed', 7]] as const) {
    const id = await keyId(main.secret, family, START, count)
    const again = Buffer.from(hkdfSync('sha512', main.secret, new Uint8Array(0), keyText(family, START, count), KEY_ID_BYTES)).toString('hex')
    assert.equal(id, again)
    assert.match(id, /^[0-9a-f]{32}$/)
  }
})

test('pinned: the ids for the seed 00 01 … 1f', async () => {
  const keys = await profileKeys(SEED, LABEL, START)
  assert.equal(keys.folder, '8mX1jDhDDehQHZKE1Ar5iBC19f4rJbGYiqadSaZPq34n')
  assert.equal(keys.profileId, '3KMEcBwGsHsFhk5T3DM5qYZiWVh43sdqmkmjkMc1abPT')
  assert.equal(keys.app.id, '781cd8d8b7fd50ebe5e7bb7db807e6ac')
  assert.equal(keys.spare.id, '281a7b91d41739a51d6ee560bfa49efe')
})

test('every id differs: by family, by start, by count, by label', async () => {
  const main = await mainKey(SEED, LABEL)
  const other = await mainKey(SEED, 'tutoring/student')
  const ids = [
    await keyId(main.secret, 'app', START, 1),
    await keyId(main.secret, 'app', START, 2),
    await keyId(main.secret, 'handed', START, 1),
    await keyId(main.secret, 'app', START + 1, 1),
    await keyId(main.secret, 'handed', START + 1, 1),
    await keyId(other.secret, 'app', START, 1),
  ]
  assert.equal(new Set(ids).size, ids.length)
})

test("a key is the standard's access key for its id", async () => {
  const main = await mainKey(SEED, LABEL)
  const { id, key } = await keyOf(main.secret, 'handed', START, 3)
  const standard = await accessKey(main.secret, id)
  assert.equal(hex(key.signing), hex(standard.signing))
  assert.equal(hex(key.encryption), hex(standard.encryption))
})

test("a profile's keys: the same each time; a new start changes only the access keys", async () => {
  const a = await profileKeys(SEED, LABEL, START)
  const b = await profileKeys(SEED, LABEL, START)
  const c = await profileKeys(SEED, LABEL, START + 60_000)
  assert.equal(a.folder, folderIdOf(a.main.publicKey))
  assert.deepEqual([a.app.id, a.spare.id, a.folder, a.profileId], [b.app.id, b.spare.id, b.folder, b.profileId])
  assert.equal(c.folder, a.folder)
  assert.equal(c.profileId, a.profileId)
  assert.equal(hex(c.knock.encryption), hex(a.knock.encryption))
  assert.equal(hex(c.folderKey.key), hex(a.folderKey.key))
  assert.notEqual(c.app.id, a.app.id)
  assert.notEqual(c.spare.id, a.spare.id)
  assert.equal(hex(a.knock.encryption), hex((await knockKey(a.main.secret, 1)).encryption))
  assert.equal(hex(a.folderKey.key), hex(await folderKey(a.main.secret, 1)))
  const counted = await profileKeys(SEED, LABEL, START, { app: 2, spare: 3, knock: 4, folderKey: 5 })
  assert.equal(counted.app.id, await keyId(a.main.secret, 'app', START, 2))
  assert.equal(counted.spare.id, await keyId(a.main.secret, 'handed', START, 3))
  assert.deepEqual([counted.knock.count, counted.folderKey.count], [4, 5])
})

test('the Profiles folder, at the empty label, has no profile id', async () => {
  const keys = await profileKeys(SEED, '', START)
  assert.equal(keys.profileId, undefined)
  assert.equal(keys.folder, folderIdOf((await mainKey(SEED, '')).publicKey))
})

test("any device tells the app's keys, the handed-out keys and others apart from the ids alone", async () => {
  const main = await mainKey(SEED, LABEL)
  const id = (family: 'app' | 'handed', count: number, start = START) => keyId(main.secret, family, start, count)
  const earlier = await id('app', 1, START - 1)
  const stranger = 'ab'.repeat(16)
  const listed = [await id('app', 1), await id('handed', 1), await id('handed', 2), await id('app', 2), await id('handed', 3), earlier, stranger]
  const found = await whose(main.secret, START, listed)
  assert.deepEqual(found.get(listed[0]!), { family: 'app', count: 1 })
  assert.deepEqual(found.get(listed[1]!), { family: 'handed', count: 1 })
  assert.deepEqual(found.get(listed[2]!), { family: 'handed', count: 2 })
  assert.deepEqual(found.get(listed[3]!), { family: 'app', count: 2 })
  assert.deepEqual(found.get(listed[4]!), { family: 'handed', count: 3 })
  assert.equal(found.has(earlier), false, 'a key of an earlier life is not this life’s')
  assert.equal(found.has(stranger), false)
  assert.equal(found.size, 5)
})

test('a profile entry listing the app’s key and the spare, each with all four rights, is one a host takes', async () => {
  const keys = await profileKeys(SEED, LABEL, START)
  const all = [...RIGHTS]
  const body = await giveNotes(keys.main.secret, {
    hosts: ['https://host.example'],
    label: LABEL,
    start: START,
    knock: await listKnock(keys.main.secret, 1),
    folderKey: 1,
    keys: [listKey(keys.app.key, keys.app.id, all), listKey(keys.spare.key, keys.spare.id, all)],
  })
  const e = readEntry(profileEntry(keys.main, body, START).bytes)
  checkProfileBody(e.fields.body!, e.fields.time)
  assert.equal(checkProfileSignature(e), true)
  assert.equal(e.fields.folder, keys.folder)
})
