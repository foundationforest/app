// Handshakes in conversations (inside/handshakes.ts, giveHandshake and reading in
// inside/conversations.ts), against the host on loopback (test/host.ts): one given, with text and
// without, and read as holding, the newest of them the one to use, nothing written to any folder; a
// key without write refused before anything is sent; and handshakes that do not hold, each saying
// why, in messages that still read: by a key without write, by an ended key dated after its end, for
// another folder, one copied from a third person, one whose signature is another key's, and ones
// dated before the giver's folder started or an hour ahead. What a giver's other app would do is
// done with the standard's own functions.

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { readSigned, signText } from '@foundationforest/conversations'
import { type Right, folderIdOf, keysOf, startOf } from '@foundationforest/hosts'
import { type MainKey, sign } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import { type Holding, NoRight, type Pieces, type Speaker, endHandedKey, giveHandshake, keyOf, newestHandshake, readConversation, readConversations, startConversation, startFolder, writeMessage } from '../inside/index.ts'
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

/** A handshake made by hand, as another app could: signed by `by`, which may be any key of any folder, saying it is from `from`, for `to`, dated `time`. */
const handshake = (by: { key: Speaker['key'] }, from: { folder: string; id: string }, to: string, time: number) =>
  b64u.encode(signText({ v: 1, folder: from.folder, key: from.id, time, handshake: { folder: to } }, (bytes) => sign(by.key, bytes)).bytes)

test('a handshake given and read as holding, with text and without; the newest that holds is the one to use; nothing is written to any folder', async () => {
  const { reach, sent } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  const [atTutor] = (await readConversations(tutor.me, {}, reach)).conversations

  const before = sent.length
  await giveHandshake(tutor.me, atTutor!, { text: 'Deal.' }, {}, reach)
  assert.ok(sent.slice(before).every((r) => r.path !== '/v1/entries'), 'nothing written to a folder: the conversation holds it')

  const [first] = (await readConversations(student.me, {}, reach)).conversations
  const given = first!.messages.at(-1)!
  assert.deepEqual([given.folder, given.shown, given.unchecked, given.skipped], [tutor.me.folder, { text: 'Deal.' }, {}, []])
  assert.ok(given.handshake?.holds, JSON.stringify(given.handshake))
  const { value } = readSigned(b64u.decode(given.handshake.handshake))
  assert.deepEqual(value, { v: 1, folder: tutor.me.folder, key: tutor.me.id, time: given.handshake.time, handshake: { folder: student.me.folder } })
  assert.deepEqual(newestHandshake(first!), given.handshake)

  assert.deepEqual((await readConversation(tutor.me, conversation, {}, reach)).messages.at(-1)!.handshake, { holds: false, why: 'this profile gave it' }, "the giver's own app reads it as given, not received")
  assert.equal(newestHandshake(await readConversation(tutor.me, conversation, {}, reach)), null, 'the student gave none')

  await giveHandshake(tutor.me, atTutor!, {}, {}, reach)
  const again = await readConversation(student.me, conversation, {}, reach)
  const last = again.messages.at(-1)!
  assert.deepEqual([last.shown, last.handshake?.holds], [{}, true], 'a handshake alone, with no text')
  assert.deepEqual(newestHandshake(again), last.handshake as Holding, 'the newer one')
})

test('a key the profile entry lists without write gives no handshake: refused before anything is sent', async () => {
  const { reach, sent } = reachOf()
  const student = await profile('tutoring/student', ['read-conversations', 'write-conversations'])
  const tutor = await profile('tutoring/tutor')
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  const before = sent.length
  await assert.rejects(giveHandshake(student.me, conversation, { text: 'Deal.' }, {}, reach), (err) => err instanceof NoRight && err.right === 'write')
  assert.equal(sent.length, before, 'nothing sent')
})

test('handshakes that do not hold, each saying why, in messages that still read; the newest that holds is still the one to use', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const third = await profile('tutoring/student')
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  await giveHandshake(student.me, conversation, { text: 'Deal.' }, {}, reach)

  // The student's spare, handed out and ended since: what it dates after its end does not count.
  const spare = await keyOf(student.main.secret, 'handed', student.start, 1)
  await endHandedKey(student.main, spare.id, [h1], reach)
  const [ended] = (await readConversations(student.me, {}, reach)).conversations
  const end = keysOf(ended!.profiles.get(student.me.folder)!.fields.body).find((k) => k.id === spare.id)!.end!
  const now = Date.now()
  const bad: Array<[string, string]> = [
    ['From an ended key.', handshake(spare, { folder: student.me.folder, id: spare.id }, tutor.me.folder, end + 1)],
    ['For someone else.', handshake(student.me, student.me, third.me.folder, now)],
    ["Here is the third's.", handshake(third.me, third.me, tutor.me.folder, now)],
    ['Signed by another.', handshake(third.me, student.me, tutor.me.folder, now)],
    ['From before my start.', handshake(student.me, student.me, tutor.me.folder, student.start - 1)],
    ['From an hour on.', handshake(student.me, student.me, tutor.me.folder, now + 3_600_000)],
  ]
  for (const [text, h] of bad) await writeMessage(student.me, ended!, { text, handshake: h }, {}, reach)

  // A student whose keys hold no write: its app writes in conversations, and signs a handshake no index counts.
  const limited = await profile('tutoring/student', ['read-conversations', 'write-conversations'])
  const other = await startConversation(limited.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Friday?' }, await piecesOf(3), reach)
  await writeMessage(limited.me, other.conversation, { text: 'Deal.', handshake: handshake(limited.me, limited.me, tutor.me.folder, now) }, {}, reach)

  const read = await readConversation(tutor.me, conversation, {}, reach)
  assert.deepEqual(
    read.messages.map((m) => [m.shown.text, m.handshake?.holds ? 'holds' : (m.handshake?.why ?? null)]),
    [
      ['Thursday at 5?', null],
      ['Deal.', 'holds'],
      ['From an ended key.', 'it is dated after its key ended'],
      ['For someone else.', 'it is not for this profile'],
      ["Here is the third's.", 'its giver did not write the message'],
      ['Signed by another.', 'its signature does not check'],
      ['From before my start.', "it is dated before the giver's folder started"],
      ['From an hour on.', 'it is dated ahead of this clock'],
    ],
  )
  assert.deepEqual(newestHandshake(read), read.messages[1]!.handshake, 'the one that holds, though six came later')

  const fromLimited = await readConversation(tutor.me, other.conversation, {}, reach)
  assert.deepEqual(
    fromLimited.messages.map((m) => [m.shown.text, m.handshake ?? null]),
    [
      ['Friday?', null],
      ['Deal.', { holds: false, why: "its key is not one the giver's profile entry lists with write" }],
    ],
  )
  assert.equal(newestHandshake(fromLimited), null)
})
