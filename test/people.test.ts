// People in the inside (inside/people.ts), against the host on loopback (test/host.ts), with its
// pieces and credits, and verifier keys of the test's own, an ID key that signs a name in its facts
// list and a face key that signs none, each signature kept locked in the person's Profiles folder as
// a check's app keeps one. Asking: one side asking writes nothing; an ask carries its words, and the
// asker's name as a facts proof made for the reader, which the reader's check shows with its
// verifier, a face-only ask its words with no mark, and a name proof made for someone else no mark.
// Both asked: each writes its own connection, naming the other by profile id when their folder shows
// one under a trusted key, by folder when not, and by profile id once it does. Removing: a delete,
// the other told nothing; after it an old ask brings nothing back, and a new one does; dated after
// every ask read, so a slow clock brings none back; sent only over a connection there. A write
// decides in its own turn, so a removal made while it looked up the subject stands. Only between
// two People profiles: a market profile neither asks nor is asked, and no one connects with
// themselves, by folder or by profile id. Their connection about me is held only where the format's
// check takes it. A write tried again after a lost answer pays once. After each test, every profile
// entry the inside sent through a recorded reach goes through the standard's own checks.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, afterEach, before, test } from 'node:test'
import { type Body, folderIdOf } from '@foundationforest/hosts'
import { mainKey, newSeed, profileId, profileIdNumber, verifierNumber } from '@foundationforest/keys'
import { type Fact, VERIFICATION_PATH, VERIFICATION_VERSION, type VerifierKey, factsNumber, newFact, signPerson, signaturePath, verifierKey } from '@foundationforest/verifiers'

import {
  ConnectRefused,
  type Keeper,
  type Mark,
  NAME_FACTS,
  NotTaken,
  type Opened,
  PEOPLE,
  type Proving,
  type Reach,
  type Speaker,
  type Trusted,
  askToConnect,
  connectionPath,
  connectionWith,
  makeFactsProofFor,
  makeVerificationProofs,
  peopleSpeaker,
  readConversations,
  refillStock,
  removeConnection,
  startConversation,
  startFolder,
  startMarketProfile,
  startPeople,
  stockAt,
  takingTurns,
  theirName,
  withStock,
  writeConnection,
  writeEntries,
  writeMessage,
} from '../inside/index.ts'
import { shapes } from '../inside/markets.ts'
import { prove } from '../standard/verifiers/dist/proof.js'
import { madeForOf, secretNumber, signatureFor, verificationInput } from '../standard/verifiers/dist/verification.js'
import { type Hosts, startHosts } from './host.ts'
import { checkEverySent, newMain, reachOf } from './world.ts'

const SETUPS = new URL('../standard/verifiers/proof/', import.meta.url)
const FILES: Record<string, Uint8Array> = Object.fromEntries(
  ['verification/setup/verification.wasm', 'verification/setup/verification.zkey', 'facts/setup/facts.wasm', 'facts/setup/facts.zkey'].map((f) => [`/${f.split('/').pop()}`, readFileSync(new URL(f, SETUPS))]),
)
/** A verifier's ID key and its face key, of the test's own, each signing under its name with a facts list beside, as a check does. */
const ID = { name: 'Test ID verifier', key: verifierKey(crypto.getRandomValues(new Uint8Array(32))) }
const FACE = { name: 'Test face verifier', key: verifierKey(crypto.getRandomValues(new Uint8Array(32))) }
/** The keys a reader here trusts, each with the facts that are a name beside it, as ours are by default. */
const TRUSTED: Trusted[] = [
  { key: ID.key.key, name: 'the ID verifier', nameFacts: NAME_FACTS },
  { key: FACE.key.key, name: 'the face verifier', nameFacts: NAME_FACTS },
]
const ADA = [newFact('date_of_birth', '1815-12-10'), newFact('first_name', 'Ada'), newFact('full_name', 'Ada Lovelace'), newFact('last_name', 'Lovelace')]
const A_FACE = [newFact('model', 'test-model'), newFact('embedding', 'AAAA')]

let hosts: Hosts
let host: string
let server: Server
let at: { verification: { wasm: string; zkey: string }; facts: { wasm: string; zkey: string } }

before(async () => {
  hosts = await startHosts(1)
  host = hosts.origins[0]!
  server = createServer((req, res) => {
    const body = FILES[req.url ?? '']
    if (body) res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
    else res.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  at = {
    verification: { wasm: `${origin}/verification.wasm`, zkey: `${origin}/verification.zkey` },
    facts: { wasm: `${origin}/facts.wasm`, zkey: `${origin}/facts.zkey` },
  }
})
after(async () => {
  await hosts.stop()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})
afterEach(checkEverySent)

/** A mark kept in memory, as a caller keeps it in local storage. */
const markOf = (): Mark => {
  let on = false
  return { isSet: () => on, set: (v) => void (on = v) }
}
const proving = (setup: 'verification' | 'facts'): Proving => ({ setup: at[setup], mark: markOf(), profiles: [host] })
/** Proving with a setup nobody serves: a People folder started with it shows no proof, its proofs owed, until a test makes them (makeProofs). */
const owing = (): Proving => ({ ...proving('verification'), setup: { wasm: `${at.verification.wasm}.missing`, zkey: `${at.verification.zkey}.missing` } })

/** A keeper in memory, as a page's storage is, each change in its turn. */
function memoryKeeper(): Keeper {
  let text: string | null = null
  const turn = takingTurns()
  return { update: (change) => turn(async () => void (text = (await change(text)) ?? text)) }
}

type Person = { seed: Uint8Array; keeper: Keeper; folder: string; me: Speaker; pieces(): Promise<number>; signature?: ReturnType<typeof signPerson> }

/**
 * A person: their Profiles folder started at the host with credits, a signature by `signed`'s key
 * kept there with its facts list where given, their stock bought, and their People folder started,
 * funded from it, with no proof: its proofs owed, as a start whose proving failed leaves them, so a
 * test shows one only once it makes it (makeProofs).
 */
async function person(signed?: { key: { name: string; key: VerifierKey }; list: Fact[] }): Promise<Person> {
  const seed = newSeed()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
  await startFolder(profiles, '', { hosts: [host] })
  const signature = signed && signPerson(signed.key.key, { name: signed.key.name, number: await verifierNumber(seed, signed.key.name), facts: factsNumber(signed.list), factList: signed.list })
  if (signature) await writeEntries(profiles, [{ path: signaturePath(), body: signature as unknown as Body, locked: true }], [host])
  const keeper = memoryKeeper()
  await refillStock(seed, keeper, host)
  const started = await startPeople(seed, keeper, [host], owing())
  assert.equal(started.owed === null, !signature, 'a signature held: its proofs owed')
  const me = await peopleSpeaker(seed, [host])
  return { seed, keeper, folder: me.folder, me, pieces: async () => (await stockAt(seed, keeper, host)).pieces, ...(signature && { signature }) }
}

/** `p`'s People folder showing a verification proof, made from the signature kept in their Profiles folder. */
async function makeProofs(p: Person): Promise<void> {
  await hosts.gift(p.folder, 1, [host])
  assert.equal((await makeVerificationProofs(p.seed, p.keeper, PEOPLE, [host], proving('verification'))).made.length, 1)
}

/** The conversations of `p`'s People profile, as readConversations gives them. */
const conversationsOf = async (p: Person): Promise<Opened[]> => (await readConversations(p.me, {}, reachOf().reach)).conversations

/** `from` asks `to`, in their conversation where there is one, with `text` where given. */
async function ask(from: Person, to: Person, text?: string) {
  const conversation = (await conversationsOf(from)).find((c) => c.members.length === 2 && c.members.includes(to.folder))
  return askToConnect(from.seed, from.keeper, { folder: to.folder, hosts: [host] }, { ...(text !== undefined && { text }), ...(conversation && { conversation }) }, { trusted: TRUSTED, proving: proving('facts') }, [host], reachOf().reach)
}

const standing = async (p: Person, other: string) => connectionWith(p.seed, await conversationsOf(p), other, [host], reachOf().reach)
const write = async (p: Person, other: string, reach: Reach = reachOf().reach) => writeConnection(p.seed, p.keeper, await conversationsOf(p), other, TRUSTED, [host], reach)

const pathOf = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : String(input)).pathname

/** A reach whose `nth` POST to `path`, from 1, is answered by the host and the answer lost on the way; with how many it sent there. */
const losing = (path: string, nth: number): Reach & { posts: number } => {
  const counted = {
    posts: 0,
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const lost = pathOf(input) === path && init?.method === 'POST' && ++counted.posts === nth
      const res = await fetch(input, init)
      if (lost) throw new TypeError('the answer was lost on the way')
      return res
    },
  }
  return counted
}

/** Entries written into `p`'s People folder with its main key, around the inside, funded first. */
async function writtenInto(p: Person, entries: { path: string; body: unknown }[]): Promise<void> {
  await hosts.gift(p.folder, 1, [host])
  await writeEntries(await mainKey(p.seed, PEOPLE), entries.map((e) => ({ path: e.path, body: e.body as Body })), [host])
}

/** Two new people who have both asked. */
async function bothAsked(signed?: Parameters<typeof person>[0]): Promise<[Person, Person]> {
  const [p, q] = [await person(signed), await person()]
  await ask(p, q)
  await ask(q, p)
  return [p, q]
}

/** The newest ask's host time between `p` and `other`, from `p`'s conversations. */
const newestAskTime = async (p: Person, other: string) =>
  Math.max(...(await conversationsOf(p)).filter((c) => c.members.includes(other)).flatMap((c) => c.messages.filter((m) => m.unchecked.connect === true).map((m) => m.time)))

/** A reach that counts every request, and answers none. */
const counting = () => {
  const reach = { asked: 0, fetch: async (): Promise<Response> => void reach.asked++ as never }
  return reach
}

let ada: Person
let bob: Person

test('one side asking writes nothing: Ada asks Bob, with her name as a facts proof made for his folder id; each sees where they stand', async () => {
  ada = await person({ key: ID, list: ADA })
  bob = await person({ key: FACE, list: A_FACE })
  await makeProofs(ada)
  assert.equal((await standing(ada, bob.folder)).stands, 'nobody asked')

  const asked = await ask(ada, bob, 'Hello Bob, it is Ada')
  const name = [
    { name: 'full_name', value: 'Ada Lovelace' },
    { name: 'first_name', value: 'Ada' },
    { name: 'last_name', value: 'Lovelace' },
  ]
  assert.deepEqual(asked.named, { name, key: ID.key.key, verifier: 'the ID verifier' }, 'the name facts her list holds, in the setting’s order, and nothing else')
  assert.deepEqual(asked.conversation.members, [ada.folder, bob.folder], 'a new conversation of the two')

  const mine = await standing(ada, bob.folder)
  assert.deepEqual([mine.stands, mine.written, mine.removed, mine.held, mine.theirs === null], ['I asked', null, null, false, true])
  assert.equal(mine.mine?.message.number, asked.number)
  const theirs = await standing(bob, ada.folder)
  assert.deepEqual([theirs.stands, theirs.mine === null, theirs.held], ['they asked', true, false])
  assert.equal(theirs.theirs?.message.shown.text, 'Hello Bob, it is Ada')

  for (const [p, other] of [
    [ada, bob],
    [bob, ada],
  ] as const) {
    const { reach, sent } = reachOf()
    const tried = await write(p, other.folder, reach)
    assert.deepEqual([tried.subject, tried.written], [null, null])
    assert.deepEqual(
      sent.filter((r) => r.method === 'POST' && r.path === '/v1/entries'),
      [],
      'nothing sent',
    )
  }
})

test('a name proof that holds shows the name and its verifier; a face-only ask shows its words with no mark; a name proof made for someone else gives no mark', async () => {
  const fromAda = (await standing(bob, ada.folder)).theirs!
  assert.deepEqual(await theirName(bob.me, fromAda.conversation, fromAda.message, TRUSTED), {
    name: [
      { name: 'full_name', value: 'Ada Lovelace' },
      { name: 'first_name', value: 'Ada' },
      { name: 'last_name', value: 'Lovelace' },
    ],
    key: ID.key.key,
    verifier: 'the ID verifier',
  })
  // A reader whose setting calls only full_name a name sees that alone.
  const narrow = [{ key: ID.key.key, name: 'the ID verifier', nameFacts: ['full_name'] }]
  assert.deepEqual((await theirName(bob.me, fromAda.conversation, fromAda.message, narrow))?.name, [{ name: 'full_name', value: 'Ada Lovelace' }])
  // A key the reader trusts with no setting beside it shows no name.
  assert.equal(await theirName(bob.me, fromAda.conversation, fromAda.message, [{ key: ID.key.key, name: 'the ID verifier' }]), null)

  // Bob has a face check alone: he asks with his words and no proof.
  const answered = await ask(bob, ada, 'Hi Ada')
  assert.equal(answered.named, null)
  const fromBob = (await standing(ada, bob.folder)).theirs!
  assert.equal(fromBob.message.shown.text, 'Hi Ada')
  assert.deepEqual(fromBob.message.unchecked, { connect: true }, 'no proof')
  assert.equal(await theirName(ada.me, fromBob.conversation, fromBob.message, TRUSTED), null)

  // A name proof Ada made for another folder, sent to Bob with a connect: no mark.
  const carol = folderIdOf((await newMain(PEOPLE)).publicKey)
  const forCarol = await makeFactsProofFor(ada.seed, PEOPLE, { key: ID.key.key, to: carol }, [{ name: 'full_name', value: 'Ada Lovelace' }], proving('facts'))
  const c = (await conversationsOf(ada)).find((c) => c.members.includes(bob.folder))!
  await withStock(ada.seed, ada.keeper, (pieces, reach) => writeMessage(ada.me, c, { connect: true, ...forCarol }, pieces, reach))
  const forSomeoneElse = (await standing(bob, ada.folder)).theirs!
  assert.deepEqual(forSomeoneElse.message.unchecked, { connect: true, ...forCarol }, 'her newest ask')
  assert.equal(await theirName(bob.me, forSomeoneElse.conversation, forSomeoneElse.message, TRUSTED), null)
})

test('both asked: each writes its own connection, naming the other by profile id when verified and by folder when not, and by profile id once their folder shows one', async () => {
  assert.equal((await standing(ada, bob.folder)).stands, 'both asked')
  const byBob = await write(bob, ada.folder)
  assert.deepEqual(byBob.subject, { profileId: await profileId(ada.seed, PEOPLE) }, 'Ada’s folder shows a verification proof under a key Bob trusts')
  assert.deepEqual(byBob.written?.entries.map((e) => [e.fields.path, e.fields.body]), [[connectionPath(ada.folder), { subject: byBob.subject }]])
  const byAda = await write(ada, bob.folder)
  assert.deepEqual(byAda.subject, { folder: bob.folder }, 'Bob’s shows none')

  for (const [p, other, subject] of [
    [ada, bob, { folder: bob.folder }],
    [bob, ada, byBob.subject],
  ] as const) {
    const now = await standing(p, other.folder)
    assert.deepEqual([now.stands, now.written, now.held], ['connected', subject, true], 'each holds one about the other')
  }

  // Writing again, as it is, sends nothing.
  assert.deepEqual((await write(ada, bob.folder)).written?.entries, [])

  // Bob's folder shows a verification proof now: Ada's next write names him by it.
  await makeProofs(bob)
  const again = await write(ada, bob.folder)
  assert.deepEqual(again.subject, { profileId: await profileId(bob.seed, PEOPLE) })
  assert.equal(again.written?.entries.length, 1, 'the same path, replaced')
  assert.deepEqual([(await standing(bob, ada.folder)).held, (await standing(ada, bob.folder)).written], [true, again.subject])
})

test('after I remove, reading again writes nothing, and a new ask of mine brings it back; the other side is told nothing', async () => {
  const told = (await conversationsOf(bob)).flatMap((c) => c.messages).length
  const removed = await removeConnection(ada.seed, ada.keeper, await conversationsOf(ada), bob.folder, [host])
  assert.deepEqual(removed.entries.map((e) => [e.fields.path, e.fields.body]), [[connectionPath(bob.folder), undefined]], 'a delete at its path')
  assert.deepEqual((await removeConnection(ada.seed, ada.keeper, await conversationsOf(ada), bob.folder, [host])).entries, [], 'removing again writes nothing')
  assert.equal((await conversationsOf(bob)).flatMap((c) => c.messages).length, told, 'no message')

  const now = await standing(ada, bob.folder)
  // `mine` as a yes or no: a failing compare of a whole ask, its proof inside, builds a diff too big to print.
  assert.deepEqual([now.stands, now.written, now.mine === null, now.removed], ['removed', null, true, removed.entries[0]!.fields.time])
  assert.ok(now.theirs, 'Bob’s ask still counts')
  const theirs = await standing(bob, ada.folder)
  assert.deepEqual([theirs.stands, theirs.held], ['connected', false], 'Bob’s own stays; Ada no longer holds one')

  assert.deepEqual(await write(ada, bob.folder).then((w) => [w.standing.stands, w.written]), ['removed', null], 'her old ask brings nothing back')

  await ask(ada, bob)
  assert.equal((await standing(ada, bob.folder)).stands, 'both asked')
  const back = await write(ada, bob.folder)
  assert.deepEqual([back.subject, back.written?.entries.length], [{ profileId: await profileId(bob.seed, PEOPLE) }, 1])
  assert.deepEqual([(await standing(ada, bob.folder)).stands, (await standing(bob, ada.folder)).held], ['connected', true])
})

test('a market profile cannot ask or be asked: asking one is refused before any proof or piece; its ask is no ask, and a connection with it is refused', async () => {
  const dan = await person()
  const market = await startMarketProfile(dan.seed, dan.keeper, 'tutoring/tutor', [host], proving('verification'))
  const danMarket: Speaker = { ...market.app, hosts: [host] }

  const stocked = await ada.pieces()
  await assert.rejects(ask(ada, { ...dan, folder: danMarket.folder }), (err) => err instanceof ConnectRefused && /no People profile/.test(err.why))
  assert.equal(await ada.pieces(), stocked, 'nothing paid')

  // Dan's market profile writes a connect to Ada's People profile, around the inside's ask.
  await withStock(dan.seed, dan.keeper, (pieces, reach) => startConversation(danMarket, { folder: ada.folder, hosts: [host] }, { connect: true, text: 'Connect?' }, pieces, reach))
  const seen = await conversationsOf(ada)
  assert.ok(seen.some((c) => c.members.includes(danMarket.folder) && c.messages.some((m) => m.unchecked.connect === true)), 'Ada reads it')
  await assert.rejects(connectionWith(ada.seed, seen, danMarket.folder, [host]), (err) => err instanceof ConnectRefused && /no People profile/.test(err.why))
  await assert.rejects(writeConnection(ada.seed, ada.keeper, seen, danMarket.folder, TRUSTED, [host]), ConnectRefused)
  assert.equal((await connectionWith(ada.seed, seen, dan.folder, [host])).stands, 'nobody asked', 'nor does it count for Dan’s People profile')
})

test('no one connects with themselves, nor with what is no folder id: refused before anything is read', async () => {
  const reach = counting()
  const seen = await conversationsOf(ada)
  const refused = (why: RegExp) => (err: unknown) => err instanceof ConnectRefused && why.test(err.why)
  await assert.rejects(askToConnect(ada.seed, ada.keeper, { folder: ada.folder, hosts: [host] }, {}, { trusted: TRUSTED, proving: proving('facts') }, [host], reach), refused(/your own People folder/))
  await assert.rejects(connectionWith(ada.seed, seen, ada.folder, [host], reach), refused(/your own/))
  await assert.rejects(writeConnection(ada.seed, ada.keeper, seen, ada.folder, TRUSTED, [host], reach), refused(/your own/))
  await assert.rejects(removeConnection(ada.seed, ada.keeper, seen, ada.folder, [host], reach), refused(/your own/))
  await assert.rejects(removeConnection(ada.seed, ada.keeper, seen, 'not-a-folder', [host], reach), refused(/no folder id/))
  assert.equal(reach.asked, 0)
})

test('a write tried again after a lost answer pays once', async () => {
  const erin = await person()
  const fay = await person()
  await ask(erin, fay)
  await ask(fay, erin)
  hosts.empty(erin.folder)
  const stocked = await erin.pieces()

  // Refused for lack of credits, funded, sent again: that answer lost, though the host took it.
  const lost = losing('/v1/entries', 2)
  await assert.rejects(write(erin, fay.folder, lost), NotTaken)
  assert.equal(lost.posts, 2, 'tried, then sent again')
  const funded = stocked - (await erin.pieces())
  assert.ok(funded >= 1, 'funded from the stock')

  const again = await write(erin, fay.folder)
  assert.deepEqual([again.written?.entries, again.written?.funded], [[], {}], 'held already: nothing sent, nothing funded')
  assert.equal(stocked - (await erin.pieces()), funded, 'paid once')
  assert.equal((await standing(erin, fay.folder)).stands, 'connected')
})

test('a write paused while it looks up the subject, a removal, the write resumed: it stays removed', async () => {
  const [gil, hal] = await bothAsked()
  await write(gil, hal.folder)
  assert.equal((await standing(gil, hal.folder)).stands, 'connected')

  // Gil's next write stops at its read of Hal's verification proofs, until let go.
  let paused!: () => void
  let letGo!: () => void
  const reached = new Promise<void>((resolve) => (paused = resolve))
  const released = new Promise<void>((resolve) => (letGo = resolve))
  const gated: Reach = {
    fetch: async (input, init) => {
      const body = typeof init?.body === 'string' ? init.body : ''
      if (pathOf(input) === '/v1/folder' && body.includes(hal.folder) && body.includes(VERIFICATION_PATH)) {
        paused()
        await released
      }
      return fetch(input, init)
    },
  }
  const writing = write(gil, hal.folder, gated)
  await reached
  const removed = await removeConnection(gil.seed, gil.keeper, await conversationsOf(gil), hal.folder, [host])
  assert.equal(removed.entries.length, 1, 'removed while the write waits')
  letGo()

  const resumed = await writing
  assert.deepEqual([resumed.standing.stands, resumed.written], ['removed', null], 'decided again in its turn: nothing written')
  const now = await standing(gil, hal.folder)
  assert.deepEqual([now.stands, now.written, now.removed], ['removed', null, removed.entries[0]!.fields.time])
})

test('a removal on a clock two minutes slow is dated after every ask read: old asks do not bring it back', async () => {
  const [ivy, jon] = await bothAsked()
  const slow: Reach = { now: () => Date.now() - 120_000 }
  await write(ivy, jon.folder, slow)
  assert.equal((await standing(ivy, jon.folder)).stands, 'connected')

  const asked = await newestAskTime(ivy, jon.folder)
  const removed = await removeConnection(ivy.seed, ivy.keeper, await conversationsOf(ivy), jon.folder, [host], slow)
  assert.ok(removed.entries[0]!.fields.time > asked, 'dated after the newest ask, not by the slow clock')
  assert.ok(removed.entries[0]!.fields.time > Date.now() - 120_000 + 1_000, 'later than the slow clock')

  const again = await write(ivy, jon.folder, slow)
  assert.deepEqual([again.standing.stands, again.written], ['removed', null], 'her old ask brings nothing back')
  const now = await standing(ivy, jon.folder)
  assert.deepEqual([now.stands, now.mine === null], ['removed', true])
})

test('no one connects with themselves by profile id either: a folder showing my own People profile id is refused, and nothing is written', async () => {
  // Kim's proof secret and signature, driven through the circuit for Lee's folder: the library makes
  // a proof only for the seed's own folder, but the circuit takes any, so Kim, holding a second seed,
  // could put one there.
  const [kim, lee] = await bothAsked({ key: ID, list: ADA })
  const id = await profileId(kim.seed, PEOPLE)
  const { input, publicNumbers } = verificationInput(await secretNumber(kim.seed), await signatureFor(kim.seed, kim.signature!), PEOPLE, profileIdNumber(id), madeForOf(lee.folder))
  const proof = await prove(input, publicNumbers, { wasm: FILES['/verification.wasm']!, zkey: FILES['/verification.zkey']! })
  await writtenInto(lee, [{ path: `${VERIFICATION_PATH}/${ID.key.key}`, body: { name: ID.name, profileId: id, version: VERIFICATION_VERSION, proof } }])

  const { reach, sent } = reachOf()
  await assert.rejects(write(kim, lee.folder, reach), (err) => err instanceof ConnectRefused && /your own People profile id/.test(err.why))
  assert.ok(!sent.some((r) => r.path === '/v1/entries'), 'nothing sent')
  assert.equal((await standing(kim, lee.folder)).written, null)
})

test('they hold one about me only where their entry passes the format’s check: one with a field the format does not name is not held', async () => {
  const [mia, ned] = await bothAsked()
  await writtenInto(ned, [{ path: connectionPath(mia.folder), body: { subject: { folder: mia.folder }, note: 'a field no connection holds' } }])
  assert.ok(shapes.checkEntry(PEOPLE, 'connection', { subject: { folder: mia.folder }, note: 'x' }), 'the format refuses it')
  assert.equal((await standing(mia, ned.folder)).held, false)

  await write(ned, mia.folder)
  assert.equal((await standing(mia, ned.folder)).held, true, 'the one his app writes is')
})

test('removing what is not there sends nothing and pays nothing: no public delete names a folder never connected', async () => {
  const [ola, pia] = await bothAsked()
  const stocked = await ola.pieces()
  const { reach, sent } = reachOf()
  const removed = await removeConnection(ola.seed, ola.keeper, await conversationsOf(ola), pia.folder, [host], reach)
  assert.deepEqual([removed.entries, removed.funded], [[], {}])
  assert.ok(!sent.some((r) => r.path === '/v1/entries'), 'nothing sent')
  assert.equal(await ola.pieces(), stocked, 'nothing paid')
  const now = await standing(ola, pia.folder)
  assert.deepEqual([now.stands, now.removed], ['both asked', null], 'no removal: her ask still counts')
})
