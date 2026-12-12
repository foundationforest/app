// The conversations (inside/conversations.ts), against host-next on loopback (test/host-next.ts),
// with pieces from host-next's own client: two profiles talking both ways, each acting through an
// access key and its note alone; a message from a key ended since stops counting; reading goes only
// to hosts the person agreed to, a knock's or a member's entry's other hosts held until followed; a
// start that does not name two members is not opened; a removed knock stays removed; news and
// cursors across two devices of one person; paying: a piece refused as one dropped, a message one
// piece cannot pay for, a start that went part way given back to go on with, a knock knocked again;
// one conversation read with the entries kept; two messages in one millisecond. What another app
// would do is done with the standard's own functions.

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { addItems, addressOf, knock, knockIdOf, leaveKnocks, messageItem, openItem, readItems, startItem } from '@foundationforest/conversations'
import { folderIdOf, keysOf, profileEntry, startOf, write } from '@foundationforest/hosts'
import { type MainKey, newKey } from '@foundationforest/keys'

import {
  NeedsPieces,
  NoRight,
  type Opened,
  type Pieces,
  type Reach,
  type Speaker,
  type Started,
  Unfinished,
  endHandedKey,
  keyOf,
  knockMember,
  news,
  readConversation,
  readConversations,
  removeKnock,
  startConversation,
  startFolder,
  writeMessage,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host-next.ts'
import { checkEverySent, newMain, reachOf } from './world.ts'

let hosts: Hosts
let h1: string, h2: string, h3: string
before(async () => {
  hosts = await startHosts(3)
  ;[h1, h2, h3] = hosts.origins as [string, string, string]
})
after(() => hosts.stop())
afterEach(checkEverySent)

const sorted = <T>(list: readonly T[]) => [...list].sort()
const texts = (c: Opened | undefined) => c?.messages.map((m) => m.body.text)
/** A check for assert.rejects: NeedsPieces, missing these. */
const needs = (missing: { [host: string]: number }) => (err: unknown) => {
  assert.ok(err instanceof NeedsPieces)
  assert.deepEqual(err.missing, missing)
  return true
}

/** A profile's folder started at `at`, with credits there, and its app's own key as a speaker. */
async function profile(label: string, at: string[]): Promise<{ main: MainKey; started: Started; me: Speaker }> {
  const main = await newMain(label)
  await hosts.gift(folderIdOf(main.publicKey), 10, at)
  const started = await startFolder(main, label, { hosts: at })
  return { main, started, me: { ...started.app, hosts: at } }
}

/** Pieces of each host, `count` of each. */
async function piecesOf(counts: { [host: string]: number }): Promise<Pieces> {
  return Object.fromEntries(await Promise.all(Object.entries(counts).map(async ([host, n]) => [host, await hosts.pieces(host, n)])))
}

test('two profiles talk both ways: a start with a first message, both knocked at every host each names, and a reply', async () => {
  const { reach, sent } = reachOf()
  const student = await profile('tutoring/student', [h1])
  const tutor = await profile('tutoring/tutor', [h1, h2])
  const tutorAt = { folder: tutor.me.folder, hosts: [h2] }

  // One piece for the conversation's balance at h1, and one a knock: the student's at h1, the tutor's at h1 and h2.
  const pieces = await piecesOf({ [h1]: 2 })
  await assert.rejects(startConversation(student.me, tutorAt, { text: 'Thursday at 5?' }, pieces, reach), needs({ [h1]: 1, [h2]: 1 }))
  assert.ok(!sent.some((r) => r.path.startsWith('/v1/items') || r.path.startsWith('/v1/knocks') || r.path.startsWith('/credits')), 'nothing sent short of pieces')
  pieces[h1]!.push(...(await hosts.pieces(h1, 2)))
  pieces[h2] = await hosts.pieces(h2, 1)

  const started = await startConversation(student.me, tutorAt, { text: 'Thursday at 5?' }, pieces, reach)
  assert.equal(started.conversation.host, h1, 'a host both use')
  assert.equal(started.number, 2, 'the start, then the first message')
  assert.deepEqual(sorted(started.knocks.map((k) => `${k.folder === tutor.me.folder ? 'tutor' : 'student'} ${k.host} ${k.ok}`)), sorted([`student ${h1} true`, `tutor ${h1} true`, `tutor ${h2} true`]))
  assert.deepEqual([pieces[h1]!.length, pieces[h2]!.length], [1, 0], 'the pieces spent are taken out; one stays')

  const tutorRead = await readConversations(tutor.me, {}, reach)
  assert.deepEqual([tutorRead.held, tutorRead.unopened, tutorRead.failed], [[], [], []])
  assert.equal(tutorRead.conversations.length, 1, 'one conversation, though knocked at two hosts')
  const atTutor = tutorRead.conversations[0]!
  assert.equal(atTutor.starter, student.me.folder)
  assert.deepEqual(atTutor.members, [student.me.folder, tutor.me.folder])
  assert.equal(atTutor.knock, await knockIdOf(atTutor.key, tutor.me.folder))
  assert.deepEqual(texts(atTutor), ['Thursday at 5?'])
  assert.equal(atTutor.messages[0]!.profile.fields.folder, student.me.folder, 'the profile entry the message was checked against')

  const reply = await writeMessage(tutor.me, atTutor, { text: 'Yes, see you then.' }, {}, reach)
  assert.equal(reply.number, 3)
  assert.ok(reply.flags.length === 3 && reply.flags.every((f) => f.ok), 'every member flagged at every host it names')

  const studentRead = await readConversations(student.me, {}, reach)
  const atStudent = studentRead.conversations[0]!
  assert.equal(atStudent.knock, started.conversation.knock)
  assert.deepEqual(texts(atStudent), ['Thursday at 5?', 'Yes, see you then.'])
  const [first, second] = atStudent.messages
  assert.deepEqual([first!.folder, first!.key, second!.folder, second!.key], [student.me.folder, student.me.id, tutor.me.folder, tutor.me.id])
  assert.equal(second!.profile.fields.folder, tutor.me.folder)
  assert.ok(first!.time <= second!.time && first!.number < second!.number, "in the host's order, by its clock")
})

test('a message from a key ended since stops counting; what it wrote before its end still counts', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student', [h1])
  const tutor = await profile('tutoring/tutor', [h1])
  // The tutor's AI app holds the spare, handed out: it reads and writes as the app's own key does.
  const spare = await keyOf(tutor.main.secret, 'handed', startOf(tutor.started.profile.fields.body), 1)
  const ai: Speaker = { folder: tutor.me.folder, id: spare.id, key: spare.key, hosts: [h1] }

  await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Is Thursday free?' }, await piecesOf({ [h1]: 3 }), reach)
  const [c] = (await readConversations(ai, {}, reach)).conversations
  await writeMessage(ai, c!, { text: 'It is, at 5.' }, {}, reach)

  await endHandedKey(tutor.main, ai.id, [h1], reach)
  await assert.rejects(readConversations(ai, {}, reach), NoRight)
  // Whoever holds the key still holds the conversation's key, and writes as anyone can: the host takes it.
  const [late] = (await addItems(h1, [await messageItem(ai, c!.key, { text: 'Actually, Friday.' }, Date.now())])).results
  assert.ok(late!.ok)

  const [seen] = (await readConversations(student.me, {}, reach)).conversations
  assert.deepEqual(texts(seen), ['Is Thursday free?', 'It is, at 5.'])
  const checkedWith = seen!.messages[1]!.profile
  const ended = keysOf(checkedWith.fields.body).find((k) => k.id === ai.id)
  assert.ok(ended?.end !== undefined && seen!.messages[1]!.time <= ended.end, 'checked against the profile entry that ended the key, taken before its end')
})

test('a knock that names a host the profile does not use is held back, nothing read there, until the caller follows that host', async () => {
  const { reach, sent } = reachOf()
  const tutor = await profile('tutoring/tutor', [h1])
  const other = await profile('tutoring/student', [h3])
  // Another app starts a conversation with the tutor at h3, its own host, with the standard's own functions.
  const key = newKey()
  await hosts.spend(h3, await addressOf(key), await hosts.pieces(h3, 1))
  const time = Date.now()
  const added = await addItems(h3, [await startItem(other.me, key, h3, [other.me.folder, tutor.me.folder], time), await messageItem(other.me, key, { text: 'Hello from elsewhere.' }, time)])
  assert.ok(added.results.every((r) => r.ok))
  const [piece] = await hosts.pieces(h1, 1)
  const [left] = await leaveKnocks([h1], [await knock(key, h3, tutor.started.profile)], { payment: () => `piece ${piece}` })
  assert.ok(left!.results[0]!.ok)
  const id = await knockIdOf(key, tutor.me.folder)

  const before = sent.length
  const unfollowed = await readConversations(tutor.me, {}, reach)
  assert.deepEqual(unfollowed.held, [{ knock: id, host: h3 }])
  assert.deepEqual(unfollowed.conversations.map((c) => c.knock), [])
  assert.ok(!sent.slice(before).some((r) => r.host === h3), 'nothing asked of h3')

  const followed = await readConversations(tutor.me, { follow: [h3] }, reach)
  assert.deepEqual(followed.held, [])
  assert.deepEqual(texts(followed.conversations[0]), ['Hello from elsewhere.'])
  assert.equal(followed.conversations[0]!.starter, other.me.folder, "the starter's profile entry found at the host it names")
})

test('a removed knock stays removed: its conversation no longer shows, and no knock or flag under its id is taken again', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student', [h1])
  const tutor = await profile('tutoring/tutor', [h1, h2])
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Buy my course?' }, await piecesOf({ [h1]: 3, [h2]: 1 }), reach)
  const [c] = (await readConversations(tutor.me, {}, reach)).conversations

  const removed = await removeKnock(tutor.me, c!.knock, reach)
  assert.deepEqual([sorted(removed.removed), removed.failed], [sorted([h1, h2]), []])
  assert.deepEqual((await readConversations(tutor.me, {}, reach)).conversations.map((c) => c.knock), [])

  const written = await writeMessage(student.me, conversation, { text: 'Are you there?' }, {}, reach)
  const toTutor = written.flags.filter((f) => f.folder === tutor.me.folder)
  assert.deepEqual(sorted(toTutor.map((f) => `${f.host} ${f.ok} ${f.error}`)), sorted([`${h1} false closed`, `${h2} false closed`]))

  // Knocked again, as anyone holding the conversation's key can: refused, and its piece not spent.
  const [piece] = await hosts.pieces(h1, 1)
  const [again] = await leaveKnocks([h1], [await knock(conversation.key, conversation.host, tutor.started.profile)], { payment: () => `piece ${piece}` })
  assert.equal(again!.results[0]!.error, 'closed')
  await hosts.spend(h1, conversation.address, [piece!])

  assert.deepEqual((await readConversations(tutor.me, {}, reach)).conversations.map((c) => c.knock), [])
  assert.ok(!(await news(tutor.me, {}, reach)).knocks.includes(c!.knock))
})

test('news and cursors across two devices of one person: each keeps its own cursor, and each hears of what the other wrote', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student', [h1])
  const tutor = await profile('tutoring/tutor', [h1, h2])
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf({ [h1]: 3, [h2]: 1 }), reach)
  const id = await knockIdOf(conversation.key, tutor.me.folder)

  // The tutor's phone and laptop: the same key of the profile, the app's own, and a cursor each.
  let phone = await news(tutor.me, {}, reach)
  let laptop = await news(tutor.me, {}, reach)
  assert.deepEqual([phone.knocks, laptop.knocks], [[id], [id]])
  assert.deepEqual(sorted(Object.keys(phone.cursor)), sorted([h1, h2]), 'a place at each host')
  assert.deepEqual((await news(tutor.me, phone.cursor, reach)).knocks, [], 'nothing new since')

  await writeMessage(student.me, conversation, { text: 'Or Friday?' }, {}, reach)
  phone = await news(tutor.me, phone.cursor, reach)
  assert.deepEqual(phone.knocks, [id])

  // The phone answers. The laptop, its cursor from before both messages, hears of the conversation once.
  const [atPhone] = (await readConversations(tutor.me, {}, reach)).conversations
  await writeMessage(tutor.me, atPhone!, { text: 'Friday works.' }, {}, reach)
  laptop = await news(tutor.me, laptop.cursor, reach)
  assert.deepEqual(laptop.knocks, [id])
  const [atLaptop] = (await readConversations(tutor.me, {}, reach)).conversations
  assert.deepEqual(texts(atLaptop), ['Thursday at 5?', 'Or Friday?', 'Friday works.'])
  assert.deepEqual((await news(tutor.me, laptop.cursor, reach)).knocks, [])

  // The phone's own message raised the tutor's flag too.
  phone = await news(tutor.me, phone.cursor, reach)
  assert.deepEqual(phone.knocks, [id])
  assert.deepEqual((await news(tutor.me, phone.cursor, reach)).knocks, [])
})

test("a message the conversation's balance cannot pay for asks for a piece, and takes one when given", async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student', [h1])
  const tutor = await profile('tutoring/tutor', [h1])
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Here are my notes.' }, await piecesOf({ [h1]: 3 }), reach)
  // About 15 kB: more than what is left of the first piece, less than that and one more.
  const notes = { text: 'x'.repeat(15_000) }
  await assert.rejects(writeMessage(student.me, conversation, notes, {}, reach), needs({ [h1]: 1 }))
  const pieces = await piecesOf({ [h1]: 2 })
  const written = await writeMessage(student.me, conversation, notes, pieces, reach)
  assert.equal(written.number, 3)
  assert.equal(pieces[h1]!.length, 1, 'one piece went into the balance')
  const [c] = (await readConversations(tutor.me, {}, reach)).conversations
  assert.equal(c!.messages.at(-1)!.body.text, notes.text)
})

test("a stranger's conversation at the person's own host: a host the stranger's profile entry names is not asked until followed", async () => {
  const { reach, sent } = reachOf()
  const tutor = await profile('tutoring/tutor', [h1])
  const stranger = await profile('tutoring/student', [h1, h3])
  await startConversation(stranger.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'A question about Thursday.' }, await piecesOf({ [h1]: 3, [h3]: 1 }), reach)

  const before = sent.length
  const read = await readConversations(tutor.me, {}, reach)
  const [c] = read.conversations
  assert.deepEqual([texts(c), c!.held, c!.failed, read.held], [['A question about Thursday.'], [h3], [], []])
  assert.ok(!sent.slice(before).some((r) => r.host === h3), 'nothing asked of h3')

  const followed = await readConversations(tutor.me, { follow: [h3] }, reach)
  assert.deepEqual(followed.conversations[0]!.held, [])
  assert.ok(sent.slice(before).some((r) => r.host === h3 && r.path === '/v1/folder'), "the stranger's entry read at h3 once followed")
})

test("a start that does not name two members is not opened, and no member's profile entry is read", async () => {
  const { reach } = reachOf()
  const tutor = await profile('tutoring/tutor', [h1])
  const other = await profile('tutoring/student', [h1])
  const third = folderIdOf((await newMain('tutoring/third')).publicKey)
  // Another app starts a conversation with three members, with the standard's own functions, and knocks the tutor.
  const key = newKey()
  await hosts.spend(h1, await addressOf(key), await hosts.pieces(h1, 1))
  const time = Date.now()
  const added = await addItems(h1, [await startItem(other.me, key, h1, [other.me.folder, tutor.me.folder, third], time), await messageItem(other.me, key, { text: 'Hello, both.' }, time)])
  assert.ok(added.results.every((r) => r.ok))
  const [piece] = await hosts.pieces(h1, 1)
  const [left] = await leaveKnocks([h1], [await knock(key, h1, tutor.started.profile)], { payment: () => `piece ${piece}` })
  assert.ok(left!.results[0]!.ok)

  const folders: string[] = []
  const watched: Reach = {
    fetch: (input, init) => {
      if (String(input).endsWith('/v1/folder')) folders.push((JSON.parse(String(init!.body)) as { folder: string }).folder)
      return reach.fetch!(input, init)
    },
  }
  const read = await readConversations(tutor.me, {}, watched)
  assert.deepEqual(read.conversations.map((c) => c.knock), [])
  assert.deepEqual(read.unopened.map((u) => u.knock), [await knockIdOf(key, tutor.me.folder)])
  assert.match(read.unopened[0]!.error, /two members/)
  assert.deepEqual([...new Set(folders)], [tutor.me.folder], "only the person's own profile entry read")
})

test('a piece a host refuses as a piece is dropped and the next one goes; a knock no piece paid for is knocked again', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student', [h1])
  const tutor = await profile('tutoring/tutor', [h1, h2])
  // At h1, first a piece no host sold, then three; at h2, only one spent before.
  const [spent] = await hosts.pieces(h2, 1)
  await hosts.spend(h2, await addressOf(newKey()), [spent!])
  const pieces: Pieces = { [h1]: ['AAAAAAAAAAAA', ...(await hosts.pieces(h1, 3))], [h2]: [spent!] }

  const { conversation, knocks } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, pieces, reach)
  assert.deepEqual(sorted(knocks.map((k) => `${k.host} ${k.ok} ${k.error}`)), sorted([`${h1} true undefined`, `${h1} true undefined`, `${h2} false pieces`]))
  assert.deepEqual([pieces[h1]!.length, pieces[h2]!.length], [0, 0], 'the pieces refused dropped, the others spent')

  const more = await piecesOf({ [h1]: 1, [h2]: 1 })
  const again = await knockMember(conversation, tutor.me.folder, more, reach)
  assert.deepEqual(sorted(again.map((k) => `${k.host} ${k.ok}`)), sorted([`${h1} true`, `${h2} true`]))
  assert.deepEqual([more[h1]!.length, more[h2]!.length], [1, 0], 'the knock h1 held already spent nothing')
  const id = await knockIdOf(conversation.key, tutor.me.folder)
  assert.deepEqual((await news({ ...tutor.me, hosts: [h2] }, {}, reach)).knocks, [id], 'h2 lists it now')
})

test('a first message larger than one piece pays for takes two; given too few, the start comes back unfinished, to go on with', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student', [h1])
  const tutor = await profile('tutoring/tutor', [h1])
  // About 15 kB: with the start, more than one piece pays for.
  const notes = { text: 'x'.repeat(15_000) }
  const pieces = await piecesOf({ [h1]: 4 })
  const started = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, notes, pieces, reach)
  assert.equal(started.number, 2)
  assert.equal(pieces[h1]!.length, 0, 'two into the balance, one for each knock')
  assert.deepEqual(texts((await readConversations(tutor.me, {}, reach)).conversations[0]), [notes.text])

  // Three: one goes into the balance, two are kept for the knocks, and the first message is not taken.
  const few = await piecesOf({ [h1]: 3 })
  const err = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, notes, few, reach).then(
    () => assert.fail('started whole'),
    (e: unknown) => e,
  )
  assert.ok(err instanceof Unfinished && err.cause instanceof NeedsPieces)
  assert.equal(few[h1]!.length, 2)
  const { conversation } = err
  // The caller goes on: the start is there and no message, so it writes it again, then knocks both.
  assert.deepEqual(texts(await readConversation(student.me, conversation, {}, reach)), [])
  few[h1]!.push(...(await hosts.pieces(h1, 1)))
  await writeMessage(student.me, conversation, notes, few, reach)
  const knocks = [...(await knockMember(conversation, student.me.folder, few, reach)), ...(await knockMember(conversation, tutor.me.folder, few, reach))]
  assert.ok(knocks.length === 2 && knocks.every((k) => k.ok))
  assert.equal(few[h1]!.length, 0)
  const id = await knockIdOf(conversation.key, tutor.me.folder)
  const found = (await readConversations(tutor.me, {}, reach)).conversations.find((c) => c.knock === id)
  assert.deepEqual(texts(found), [notes.text])
})

test('one conversation read again by its host and key; a member whose folder is gone is checked against the entry kept', async () => {
  const { reach } = reachOf()
  const student = await profile('tutoring/student', [h1])
  const tutor = await profile('tutoring/tutor', [h1])
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf({ [h1]: 3 }), reach)
  const [atTutor] = (await readConversations(tutor.me, {}, reach)).conversations
  await writeMessage(tutor.me, atTutor!, { text: 'Yes, see you then.' }, {}, reach)
  const read = await readConversation(student.me, conversation, {}, reach)
  assert.deepEqual([texts(read), read.held, read.failed], [['Thursday at 5?', 'Yes, see you then.'], [], []])
  const kept = read.messages.map((m) => m.profile)

  // The tutor's folder leaves h1, its only host: a delete at profile, which h1 keeps.
  const [left] = await write([h1], [profileEntry(tutor.main, null, Date.now())])
  assert.ok(left!.results[0]?.ok)
  assert.deepEqual(texts(await readConversation(student.me, conversation, {}, reach)), ['Thursday at 5?'], 'without it, the reply counts for nothing')
  assert.deepEqual(texts(await readConversation(student.me, conversation, { kept }, reach)), ['Thursday at 5?', 'Yes, see you then.'])
})

test('two messages from one key in the same millisecond both count: each is signed at a later time than the last', async () => {
  const at = Date.now()
  const { reach } = reachOf(() => at)
  const student = await profile('tutoring/student', [h1])
  const tutor = await profile('tutoring/tutor', [h1])
  const { conversation } = await startConversation(student.me, { folder: tutor.me.folder, hosts: [h1] }, { text: 'Thursday at 5?' }, await piecesOf({ [h1]: 3 }), reach)
  await writeMessage(student.me, conversation, { text: 'ok' }, {}, reach)
  await writeMessage(student.me, conversation, { text: 'ok' }, {}, reach)
  assert.deepEqual(texts(await readConversation(tutor.me, conversation, {}, reach)), ['Thursday at 5?', 'ok', 'ok'])
  const { rows } = await readItems(h1, conversation.address)
  const times = await Promise.all(rows.map(async (r) => (await openItem(r.item, conversation.key)).fields.time))
  assert.deepEqual(times, [at, at + 1, at + 2, at + 3], 'the start, then each message a millisecond on')
})
