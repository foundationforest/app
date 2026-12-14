// Handshakes in conversations (inside/handshakes.ts, giveHandshake and reading in
// inside/conversations.ts), against the host on loopback (test/host.ts): one given, signed by the
// giver's main key, with text and without, and read as holding, nothing written to any folder; a main
// key that is not the profile's refused before anything is sent, and one from a profile whose access
// keys hold no write still given, since the main key signs it; ones that do not hold, each saying why,
// in messages that still read: for another folder, one copied from a third person, one whose signature
// is another main key's; one dated anywhere holds, as an index reads no date; one signed by an access
// key, as before, refused when sent and skipped when read; the one to use, the last that holds in the
// conversation's order whatever the dates say; and one whose giver's folder is deleted since, read with
// the entry kept: the text reads, the handshake does not hold. What a giver's other app would do is
// done with the standard's own functions.

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { readSigned, signText } from '@foundationforest/conversations'
import { type Right, folderIdOf, profileEntry, startOf, write } from '@foundationforest/hosts'
import { type MainKey, sign, signMain } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import { BodyRefused, type Holding, type Pieces, type Speaker, giveHandshake, newestHandshake, readConversation, readConversations, startConversation, startFolder, writeMessage } from '../inside/index.ts'
import { readBody } from '../inside/bodies.ts'
import { type Hosts, startHosts } from './host.ts'
import { checkEverySent, newMain, reachOf } from './world.ts'

let hosts: Hosts
let h1: string
before(async () => {
  hosts = await startHosts(1)
  ;[h1] = hosts.origins as [string]
})
after(() => hosts.stop())
afterEach(checkEverySent)

/** A profile's folder started at h1, with credits there, and its app's own key as a speaker: its keys with `rights`, all four unless told. */
async function profile(label: string, rights?: Right[]): Promise<{ main: MainKey; me: Speaker; start: number }> {
  const main = await newMain(label)
  await hosts.gift(folderIdOf(main.publicKey), 10, [h1])
  const started = await startFolder(main, label, { hosts: [h1], ...(rights && { rights }) })
  return { main, me: { ...started.app, hosts: [h1] }, start: startOf(started.profile.fields.body) }
}

/** Pieces of h1, `count` of them. */
const piecesOf = async (count: number): Promise<Pieces> => ({ [h1]: await hosts.pieces(h1, count) })

/** A handshake made by hand, as another app could: signed by the main key `by`, which may be any folder's, saying it is from the folder `from`, for `to`, dated `time`. */
const handshake = (by: MainKey, from: string, to: string, time: number) =>
  b64u.encode(signText({ v: 1, folder: from, time, handshake: { folder: to } }, (bytes) => signMain(by, bytes)).bytes)

test('a handshake given and read as holding, with text and without; the newest that holds is the one to use; nothing is written to any folder', async () => {
  const { reach, sent } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  const [atTutor] = (await readConversations(tutor.me, {}, reach)).conversations

  const before = sent.length
  await giveHandshake(tutor.me, tutor.main, atTutor!, { text: 'Deal.' }, await piecesOf(3), reach)
  assert.ok(sent.slice(before).every((r) => r.path !== '/v1/entries'), 'nothing written to a folder: the conversation holds it')

  const [first] = (await readConversations(student.me, {}, reach)).conversations
  const given = first!.messages.at(-1)!
  assert.deepEqual([given.folder, given.shown, given.unchecked, given.skipped], [tutor.me.folder, { text: 'Deal.' }, {}, []])
  assert.ok(given.handshake?.holds, JSON.stringify(given.handshake))
  const { value } = readSigned(b64u.decode(given.handshake.handshake))
  assert.deepEqual(value, { v: 1, folder: tutor.me.folder, time: given.handshake.time, handshake: { folder: student.me.folder } }, 'four fields, and no key: the main key signs it')
  assert.deepEqual(newestHandshake(first!), given.handshake)

  assert.deepEqual((await readConversation(tutor.me, conversation, {}, reach)).messages.at(-1)!.handshake, { holds: false, why: 'this profile gave it' }, "the giver's own app reads it as given, not received")
  assert.equal(newestHandshake(await readConversation(tutor.me, conversation, {}, reach)), null, 'the student gave none')

  await giveHandshake(tutor.me, tutor.main, atTutor!, {}, await piecesOf(3), reach)
  const again = await readConversation(student.me, conversation, {}, reach)
  const last = again.messages.at(-1)!
  assert.deepEqual([last.shown, last.handshake?.holds], [{}, true], 'a handshake alone, with no text')
  assert.deepEqual(newestHandshake(again), last.handshake as Holding, 'the newer one')
})

test("the one to use is the last that holds in the conversation's order, not the one its giver dated last", async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  const [atTutor] = (await readConversations(tutor.me, {}, reach)).conversations
  // The tutor's other device, its clock behind: its handshake comes later, dated earlier.
  await giveHandshake(tutor.me, tutor.main, atTutor!, { text: 'Deal.' }, await piecesOf(3), reach)
  await writeMessage(tutor.me, atTutor!, { text: 'Deal, from my phone.', handshake: handshake(tutor.main, tutor.me.folder, student.me.folder, tutor.start) }, await piecesOf(3), reach)

  const read = await readConversation(student.me, conversation, {}, reach)
  const [given, later] = read.messages.slice(-2).map((m) => m.handshake as Holding)
  assert.ok(given?.holds && later?.holds && later.time < given.time, JSON.stringify([given, later]))
  assert.deepEqual(newestHandshake(read), later)
})

test("a main key that is not the profile's gives no handshake, refused before anything is sent; access keys without write still give one, since the main key signs it", async () => {
  const { reach, sent } = reachOf()
  const student = await profile('tutoring/student', ['read-conversations', 'write-conversations'])
  const tutor = await profile('tutoring/tutor')
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  const before = sent.length
  await assert.rejects(giveHandshake(student.me, tutor.main, conversation, { text: 'Deal.' }, {}, reach), /The main key is not this profile's/)
  assert.equal(sent.length, before, 'nothing sent')

  await giveHandshake(student.me, student.main, conversation, { text: 'Deal.' }, await piecesOf(3), reach)
  const read = await readConversation(tutor.me, conversation, {}, reach)
  assert.ok(read.messages.at(-1)!.handshake?.holds, JSON.stringify(read.messages.at(-1)!.handshake))
})

test('ones that do not hold say why, in messages that still read; one dated anywhere holds, as an index reads no date', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const third = await profile('tutoring/student')
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  await giveHandshake(student.me, student.main, conversation, { text: 'Deal.' }, await piecesOf(3), reach)

  const now = Date.now()
  const rows: Array<[string, string]> = [
    ['For someone else.', handshake(student.main, student.me.folder, third.me.folder, now)],
    ["Here is the third's.", handshake(third.main, third.me.folder, tutor.me.folder, now)],
    ['Signed by another.', handshake(third.main, student.me.folder, tutor.me.folder, now)],
    ['Before my start.', handshake(student.main, student.me.folder, tutor.me.folder, student.start - 1)],
    ['A year on.', handshake(student.main, student.me.folder, tutor.me.folder, now + 365 * 24 * 3600_000)],
  ]
  for (const [text, h] of rows) await writeMessage(student.me, conversation, { text, handshake: h }, await piecesOf(3), reach)

  const read = await readConversation(tutor.me, conversation, {}, reach)
  assert.deepEqual(
    read.messages.map((m) => [m.shown.text, m.handshake?.holds ? 'holds' : (m.handshake?.why ?? null)]),
    [
      ['Thursday at 5?', null],
      ['Deal.', 'holds'],
      ['For someone else.', 'it is not for this profile'],
      ["Here is the third's.", 'its giver did not write the message'],
      ['Signed by another.', "its signature does not check under its giver's main key"],
      ['Before my start.', 'holds'],
      ['A year on.', 'holds'],
    ],
  )
  assert.deepEqual(newestHandshake(read), read.messages[6]!.handshake, 'the last that holds')
})

test('a handshake signed by an access key, as before, is refused when sent, in the format\'s words, and skipped when read: nothing else of the message is lost', async () => {
  const { reach, sent } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  const old = b64u.encode(signText({ v: 1, folder: student.me.folder, key: student.me.id, time: Date.now(), handshake: { folder: tutor.me.folder } }, (bytes) => sign(student.me.key, bytes)).bytes)
  const before = sent.length
  await assert.rejects(writeMessage(student.me, conversation, { text: 'Deal.', handshake: old }, {}, reach), (err) => err instanceof BodyRefused && /main key/.test(err.why))
  assert.equal(sent.length, before, 'nothing sent')
  assert.deepEqual(readBody({ text: 'Deal.', handshake: old }), { shown: { text: 'Deal.' }, unchecked: {}, skipped: ['handshake'] })
})

test("a handshake whose giver's folder is deleted since does not hold, read with the entry kept: the text still reads", async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  const [atTutor] = (await readConversations(tutor.me, {}, reach)).conversations
  await giveHandshake(tutor.me, tutor.main, atTutor!, { text: 'Deal.' }, await piecesOf(3), reach)
  const read = await readConversation(student.me, conversation, {}, reach)
  assert.ok(read.messages.at(-1)!.handshake?.holds)
  const kept = read.messages.map((m) => m.profile)

  // The tutor's folder leaves h1, its only host: a delete at profile, which h1 keeps.
  const [left] = await write([h1], [profileEntry(tutor.main, null, Date.now())])
  assert.ok(left!.results[0]?.ok)
  assert.equal((await readConversation(student.me, conversation, {}, reach)).messages.length, 1, 'without the entry kept, the message counts for nothing')
  const again = await readConversation(student.me, conversation, { kept }, reach)
  const last = again.messages.at(-1)!
  assert.deepEqual([last.shown, last.handshake], [{ text: 'Deal.' }, { holds: false, why: "the giver's folder is deleted" }])
  assert.equal(newestHandshake(again), null)
})
