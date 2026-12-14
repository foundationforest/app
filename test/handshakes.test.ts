// Handshakes in conversations (inside/handshakes.ts, giveHandshake and reading in
// inside/conversations.ts), against the host on loopback (test/host.ts): one given, signed by the
// giver's main key, with text and without, and read as holding, nothing written to any folder; a main
// key that is not the profile's refused before anything is sent, and one from a profile whose access
// keys hold no write still given, since the main key signs it; ones that do not hold, each saying why,
// in messages that still read: for another folder, for a profile id, one from a third person, one
// whose signature is another main key's; one dated anywhere holds, as an index reads no date; one
// signed by an access key, as before, refused when sent and when read; a profile entry's signed
// bytes, which the same main key signs, never read as one; the one to use, the last that holds in the
// conversation's order whatever the dates say; one from the other member that this profile's own
// message carries, holding. And nothing the giver does later undoes one: every key ended as of before
// its message, the folder closed and started again, the folder deleted, read with the entry kept and
// without, where its message is no longer shown and the handshake still holds. Nor does the start no
// longer counting: a giver who started the conversation, then deleted the folder or ended every key as
// of before the start, still gave it, found by a device that kept nothing, though nothing of the
// conversation is shown; one for someone else found that way does not hold. What a giver's other app
// would do is done with the standard's own functions.

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { readSigned, signText } from '@foundationforest/conversations'
import { type Entry, type Right, endKey, folderIdOf, keysOf, profileEntry, startOf, write } from '@foundationforest/hosts'
import { type MainKey, checkMain, newSeed, profileId, sign, signMain } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import {
  BodyRefused,
  CountsForNothing,
  type Holding,
  type Pieces,
  type Speaker,
  closeFolder,
  giveHandshake,
  newestHandshake,
  readConversation,
  readConversations,
  readHandshakes,
  startAgain,
  startConversation,
  startFolder,
  writeMessage,
} from '../inside/index.ts'
import { readBody } from '../inside/bodies.ts'
import { readHandshake } from '../inside/handshakes.ts'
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

/** A profile's folder started at h1, with credits there, its profile entry as written, and its app's own key as a speaker: its keys with `rights`, all four unless told. */
async function profile(label: string, rights?: Right[]): Promise<{ main: MainKey; me: Speaker; start: number; profile: Entry }> {
  const main = await newMain(label)
  await hosts.gift(folderIdOf(main.publicKey), 10, [h1])
  const started = await startFolder(main, label, { hosts: [h1], ...(rights && { rights }) })
  return { main, me: { ...started.app, hosts: [h1] }, start: startOf(started.profile.fields.body), profile: started.profile }
}

/** Pieces of h1, `count` of them. */
const piecesOf = async (count: number): Promise<Pieces> => ({ [h1]: await hosts.pieces(h1, count) })

/** A handshake made by hand, as another app could: signed by the main key `by`, which may be any folder's, saying it is from the folder `from`, for `to`, a folder or a profile id, dated `time`. */
const handshake = (by: MainKey, from: string, to: string | { profileId: string }, time: number) =>
  b64u.encode(signText({ v: 1, folder: from, time, handshake: typeof to === 'string' ? { folder: to } : to }, (bytes) => signMain(by, bytes)).bytes)

/** A conversation the student starts with the tutor, at h1, in which the tutor gives a handshake with the text "Deal.": the conversation as the student holds it, and that message as the student reads it, its handshake holding. */
async function dealt(student: { me: Speaker }, tutor: { main: MainKey; me: Speaker }, reach: ReturnType<typeof reachOf>['reach']) {
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  const [atTutor] = (await readConversations(tutor.me, {}, reach)).conversations
  await giveHandshake(tutor.me, tutor.main, atTutor!, { text: 'Deal.' }, await piecesOf(3), reach)
  const read = await readConversation(student.me, conversation, {}, reach)
  const given = read.messages.at(-1)!
  assert.ok(given.handshake?.holds, JSON.stringify(given.handshake))
  return { conversation, read, given: { number: given.number, time: given.time, handshake: given.handshake } }
}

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
    ['For a profile id.', handshake(student.main, student.me.folder, { profileId: await profileId(newSeed(), 'tutoring/tutor') }, now)],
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
      ['For a profile id.', 'it is for a profile id, which this app does not check'],
      ["Here is the third's.", 'its giver is not the other member of this conversation'],
      ['Signed by another.', "its signature does not check under its giver's main key"],
      ['Before my start.', 'holds'],
      ['A year on.', 'holds'],
    ],
  )
  assert.deepEqual(newestHandshake(read), read.messages[7]!.handshake, 'the last that holds')
})

test('a handshake signed by an access key, as before, is refused when sent, in the format\'s words, and when read: skipped from a body, nothing else of the message lost, and checked on its own, no', async () => {
  const { reach, sent } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf(3), reach)
  const old = b64u.encode(signText({ v: 1, folder: student.me.folder, key: student.me.id, time: Date.now(), handshake: { folder: tutor.me.folder } }, (bytes) => sign(student.me.key, bytes)).bytes)
  const before = sent.length
  await assert.rejects(writeMessage(student.me, conversation, { text: 'Deal.', handshake: old }, {}, reach), (err) => err instanceof BodyRefused && /main key/.test(err.why))
  assert.equal(sent.length, before, 'nothing sent')
  assert.deepEqual(readBody({ text: 'Deal.', handshake: old }), { shown: { text: 'Deal.' }, unchecked: {}, skipped: ['handshake'] })
  const read = readHandshake(old, conversation, tutor.me)
  assert.ok(!read.holds && /main key/.test(read.why), JSON.stringify(read))
})

test("a profile entry's signed bytes, which the same main key signs, never read as a handshake", async () => {
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const members = [student.me.folder, tutor.me.folder]
  const now = Date.now()
  // Each is signed text, framed as a handshake is. The profile entry as started may be longer than a
  // handshake can be; one with a short body, and a delete, are not, and are refused for their fields.
  const entries: Array<[Entry, RegExp]> = [
    [tutor.profile, /^handshake (takes|is longer)/],
    [profileEntry(tutor.main, { hosts: [h1] }, now), /^handshake takes /],
    [profileEntry(tutor.main, null, now), /^handshake takes /],
  ]
  for (const [e, why] of entries) {
    assert.ok(checkMain(tutor.main.publicKey, e.signed, e.signature), "the folder's main key signed it")
    const bytes = b64u.encode(e.bytes)
    const read = readHandshake(bytes, { members }, student.me)
    assert.ok(!read.holds && why.test(read.why), JSON.stringify(read))
    assert.deepEqual(readBody({ text: 'Deal.', handshake: bytes }).skipped, ['handshake'])
  }
})

test("one from the other member that this profile's own message carries holds; its giver reads it as given", async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { conversation, given } = await dealt(student, tutor, reach)
  await writeMessage(student.me, conversation, { text: 'Yours, again.', handshake: given.handshake.handshake }, await piecesOf(3), reach)

  const read = await readConversation(student.me, conversation, {}, reach)
  const mine = read.messages.at(-1)!
  assert.deepEqual([mine.folder, mine.shown, mine.handshake], [student.me.folder, { text: 'Yours, again.' }, given.handshake])
  assert.deepEqual(read.handshakes.map((h) => h.number), [given.number, mine.number])
  assert.deepEqual(newestHandshake(read), given.handshake)
  const atTutor = await readConversation(tutor.me, conversation, {}, reach)
  assert.deepEqual(atTutor.messages.at(-1)!.handshake, { holds: false, why: 'this profile gave it' })
  assert.equal(newestHandshake(atTutor), null)
})

test('a handshake still holds after its giver ended every key as of before its message: the message is no longer shown, the handshake is still read', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { conversation, given } = await dealt(student, tutor, reach)

  // Another app of the tutor's ends every key 1 ms before the host took the message, with the standard's own endKey.
  let body = tutor.profile.fields.body!
  for (const key of keysOf(body)) body = await endKey(tutor.main.secret, body, key.id, given.time - 1)
  const [ended] = await write([h1], [profileEntry(tutor.main, body, Date.now())])
  assert.ok(ended!.results[0]?.ok)

  const read = await readConversation(student.me, conversation, {}, reach)
  assert.deepEqual(read.messages.map((m) => m.shown.text), ['Thursday at 5?'], 'its key had ended when the host took it')
  assert.deepEqual(read.handshakes, [{ number: given.number, handshake: given.handshake }])
  assert.deepEqual(newestHandshake(read), given.handshake)
})

test('a handshake still holds after its giver closed the folder, and after it started the folder again', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { conversation, given } = await dealt(student, tutor, reach)

  await closeFolder(tutor.main, [h1], reach)
  assert.deepEqual(newestHandshake(await readConversation(student.me, conversation, {}, reach)), given.handshake, 'closed')
  await startAgain(tutor.main, 'tutoring/tutor', [h1], reach)
  const read = await readConversation(student.me, conversation, {}, reach)
  assert.deepEqual(read.messages.at(-1)!.handshake, given.handshake, 'started again')
  assert.deepEqual(newestHandshake(read), given.handshake)
})

test("a handshake still holds after its giver deleted the folder: read with no entry kept, its message is not shown and the handshake is still read; with the entry kept, both", async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { conversation, read, given } = await dealt(student, tutor, reach)
  const kept = read.messages.map((m) => m.profile)

  // The tutor's folder leaves h1, its only host: a delete at profile, which h1 keeps.
  const [left] = await write([h1], [profileEntry(tutor.main, null, Date.now())])
  assert.ok(left!.results[0]?.ok)

  const without = await readConversation(student.me, conversation, {}, reach)
  assert.deepEqual(without.messages.map((m) => m.shown.text), ['Thursday at 5?'], 'without the entry kept, the message counts for nothing')
  assert.deepEqual(without.handshakes, [{ number: given.number, handshake: given.handshake }])
  assert.deepEqual(newestHandshake(without), given.handshake)
  const [listed] = (await readConversations(student.me, {}, reach)).conversations
  assert.deepEqual(newestHandshake(listed!), given.handshake, 'read with the rest of the profile\'s conversations, which keep no entry')

  const withKept = await readConversation(student.me, conversation, { kept }, reach)
  const last = withKept.messages.at(-1)!
  assert.deepEqual([last.shown, last.handshake], [{ text: 'Deal.' }, given.handshake])
  assert.deepEqual(newestHandshake(withKept), given.handshake)
})

/**
 * A conversation the tutor starts with the student, at h1, in which the tutor gives the student a
 * handshake with the text "Deal.", then writes a message carrying `also` if given: the conversation's
 * host and key, the time of its start, and every handshake the student finds in it, read before
 * anything is undone.
 */
async function startedByGiver(student: { me: Speaker }, tutor: { main: MainKey; me: Speaker }, reach: ReturnType<typeof reachOf>['reach'], also?: string) {
  const { conversation } = await startConversation(tutor.me, { folder: student.me.folder, hosts: [h1] }, { text: 'I can do Thursday at 5.' }, await piecesOf(3), reach)
  const [atTutor] = (await readConversations(tutor.me, {}, reach)).conversations
  await giveHandshake(tutor.me, tutor.main, atTutor!, { text: 'Deal.' }, await piecesOf(3), reach)
  if (also !== undefined) await writeMessage(tutor.me, atTutor!, { text: 'And one more.', handshake: also }, await piecesOf(3), reach)
  const at = { host: conversation.host, key: conversation.key }
  const read = await readConversation(student.me, at, {}, reach)
  assert.equal(read.starter, tutor.me.folder)
  return { at, start: read.messages[0]!.time, before: await readHandshakes(student.me, at, reach) }
}

/** Nothing of the conversation at `at` is shown to `me`: read alone, it counts for nothing; read with the rest, it is not opened. */
async function nothingShown(me: Speaker, at: { host: string; key: Uint8Array }, reach: ReturnType<typeof reachOf>['reach']) {
  await assert.rejects(readConversation(me, at, {}, reach), (err: unknown) => err instanceof CountsForNothing && err.message.includes('its start does not count'))
  const all = await readConversations(me, {}, reach)
  assert.deepEqual([all.conversations.length, all.unopened.length], [0, 1], 'listed as not opened, nothing of it shown')
}

test('the giver started the conversation, gave a handshake, then deleted the folder: a device that kept nothing still finds it and it holds, though nothing of the conversation is shown', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { at, before } = await startedByGiver(student, tutor, reach)
  assert.equal(before.handshakes.length, 1)
  assert.ok(before.handshakes[0]!.handshake.holds)

  // The tutor's folder leaves h1, its only host: a delete at profile, which h1 keeps.
  const [left] = await write([h1], [profileEntry(tutor.main, null, Date.now())])
  assert.ok(left!.results[0]?.ok)

  const found = await readHandshakes(student.me, at, reach)
  assert.deepEqual(found, before, 'the same handshake, at the same item')
  assert.deepEqual(found.members, [tutor.me.folder, student.me.folder])
  assert.deepEqual(newestHandshake(found), before.handshakes[0]!.handshake)
  await nothingShown(student.me, at, reach)
})

test('the giver started the conversation, gave a handshake, then ended every key as of before the start: a device that kept nothing still finds it and it holds, though nothing is shown', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const { at, start, before } = await startedByGiver(student, tutor, reach)

  // Another app of the tutor's ends every key 1 ms before the host took the start, with the standard's own endKey.
  let body = tutor.profile.fields.body!
  for (const key of keysOf(body)) body = await endKey(tutor.main.secret, body, key.id, start - 1)
  const [ended] = await write([h1], [profileEntry(tutor.main, body, Date.now())])
  assert.ok(ended!.results[0]?.ok)

  const found = await readHandshakes(student.me, at, reach)
  assert.deepEqual(found, before)
  assert.ok(newestHandshake(found)?.holds)
  await nothingShown(student.me, at, reach)
})

test('a handshake for someone else, found where the start no longer counts, does not hold', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student')
  const tutor = await profile('tutoring/tutor')
  const third = await profile('tutoring/student')
  const forThird = handshake(tutor.main, tutor.me.folder, third.me.folder, Date.now())
  const { at, before } = await startedByGiver(student, tutor, reach, forThird)
  assert.equal(before.handshakes.length, 1, "the student's, and not the third's")
  assert.deepEqual(readHandshake(forThird, { members: before.members }, student.me), { holds: false, why: 'it is not for this profile' })

  const [left] = await write([h1], [profileEntry(tutor.main, null, Date.now())])
  assert.ok(left!.results[0]?.ok)
  const found = await readHandshakes(student.me, at, reach)
  assert.deepEqual(found.handshakes, before.handshakes, 'the one for the third is not among them')
  assert.deepEqual(readHandshake(forThird, { members: null }, student.me), { holds: false, why: 'it is not for this profile' }, 'nor where no start opens')
  await nothingShown(student.me, at, reach)
})
