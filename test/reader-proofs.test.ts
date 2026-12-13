// Proofs made for one reader, in a message (inside/reader-proofs.ts), against the host on loopback
// (test/host.ts), with a verifier key of the test's own that signs a facts list beside its signature,
// kept locked in the person's Profiles folder as a check's app keeps one. A name shown to one reader:
// a facts proof made on this device for the reader's folder id, written into a conversation as it is,
// read back and checked by that reader under the key it trusts; the same proof sent on to a third
// folder, by its maker or by its reader, fails there, and so does one whose reader is rewritten, and
// one made for that folder sent from another. A key the reader does not trust; ten minutes either
// side of the host's time of its message, exactly ten holding and one ms past failing; a version this
// app does not know; a field that is not a proof object, and reasons read only from fields of the
// right type. Nothing is checked in a conversation that has not two members, in a message not the
// other member's, or from a folder that states no label. Two checks at once take turns. Making is
// refused before the setup is fetched, the mark as it was: a reader that is not a folder id, a time
// that is not whole milliseconds, no signature by the key, none kept with its facts list, facts no
// list holds, more than the standard's eight; a clock that gives no time is refused before the mark
// is touched. The setups are served on loopback and counted: the one a proof needs, once a call, only
// when it is made. After each test, every profile entry the inside sent goes through the standard's
// own checks.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, afterEach, before, test } from 'node:test'
import { type Body, folderIdOf } from '@foundationforest/hosts'
import { newSeed, profileId, verifierNumber } from '@foundationforest/keys'
import { FACTS_SHOWN, type Fact, factsNumber, newFact, signPerson, signaturePath, verifierKey } from '@foundationforest/verifiers'

import {
  LEEWAY,
  type Mark,
  type Message,
  NoFactsList,
  NoSignature,
  type Opened,
  type Pieces,
  type Proving,
  type Speaker,
  type Trusted,
  checkMessageProofs,
  makeFactsProofFor,
  makeVerificationProofFor,
  provingThreads,
  readConversations,
  startConversation,
  startFolder,
  writeEntries,
  writeMessage,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { checkEverySent, newMain, reachOf } from './world.ts'

const SETUPS = new URL('../standard/verifiers/proof/', import.meta.url)
const FILES: Record<string, Uint8Array> = Object.fromEntries(
  ['verification/setup/verification.wasm', 'verification/setup/verification.zkey', 'facts/setup/facts.wasm', 'facts/setup/facts.zkey'].map((f) => [`/${f.split('/').pop()}`, readFileSync(new URL(f, SETUPS))]),
)
/** A verifier's ID key, of the test's own: it signs under its name, with a facts list beside, as a check does. */
const ID_NAME = 'Test ID verifier'
const ID = verifierKey(crypto.getRandomValues(new Uint8Array(32)))
/** Another key, which no one here holds a signature of. */
const OTHER = verifierKey(crypto.getRandomValues(new Uint8Array(32)))
/** The keys a reader here trusts, by the name the reader knows each by. */
const TRUSTED: Trusted[] = [{ key: ID.key, name: 'the ID verifier' }]
const NAME = { name: 'full_name', value: 'Ada Lovelace' }

let hosts: Hosts
let host: string
let server: Server
let at: { verification: { wasm: string; zkey: string }; facts: { wasm: string; zkey: string } }
/** The setup files served, each request. */
const served: string[] = []

before(async () => {
  hosts = await startHosts(1)
  host = hosts.origins[0]!
  server = createServer((req, res) => {
    served.push(req.url ?? '')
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

/** A mark kept in memory, as a caller keeps it in local storage, and each time it was set or cleared. */
const markOf = (on = false) => {
  const mark = { on, sets: [] as boolean[], isSet: () => mark.on, set: (v: boolean) => void ((mark.on = v), mark.sets.push(v)) }
  return mark satisfies Mark
}

/** What making a proof takes besides the seed and the label: the setup it needs, a mark, the Profiles folder's host. */
const proving = (setup: 'verification' | 'facts', mark: Mark = markOf()): Proving => ({ setup: at[setup], mark, profiles: [host] })

/** Pieces of the host, `n` of them. */
const piecesOf = async (n: number): Promise<Pieces> => ({ [host]: await hosts.pieces(host, n) })

type Person = { seed: Uint8Array; label: string; me: Speaker }

/**
 * A person with one profile's folder started at the host, under `label`, its app's key as a speaker.
 * With `list`, their Profiles folder started too and the ID key's signature kept there, locked, as a
 * check's app keeps one: with the list beside it, or, where `listed` is false, without it, as one
 * fetched from what the verifier holds.
 */
async function person(label: string, list?: Fact[], listed = true): Promise<Person> {
  const seed = newSeed()
  const { reach } = reachOf()
  if (list) {
    const profiles = await newMain('', seed)
    await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
    await startFolder(profiles, '', { hosts: [host] }, reach)
    const signature = signPerson(ID, { name: ID_NAME, number: await verifierNumber(seed, ID_NAME), facts: factsNumber(list), ...(listed && { factList: list }) })
    await writeEntries(profiles, [{ path: signaturePath(), body: signature as unknown as Body, locked: true }], [host], reach)
  }
  const main = await newMain(label, seed)
  await hosts.gift(folderIdOf(main.publicKey), 10, [host])
  const started = await startFolder(main, label, { hosts: [host] }, reach)
  return { seed, label, me: { ...started.app, hosts: [host] } }
}

/** The conversation `reader` is in with `writer`, read by `reader`, and its last message. */
async function lastSeen(reader: Person, writer: Person): Promise<{ c: Opened; m: Message }> {
  const read = await readConversations(reader.me, {}, reachOf().reach)
  const c = read.conversations.find((c) => c.members.includes(writer.me.folder))!
  return { c, m: c.messages.at(-1)! }
}

/** Written by `writer` into the conversation it is in with `reader`, then read by `reader`: the conversation and that message. */
async function sent(writer: Person, reader: Person, body: Parameters<typeof writeMessage>[2]): Promise<{ c: Opened; m: Message }> {
  const { c } = await lastSeen(writer, reader)
  await writeMessage(writer.me, c, body, {}, reachOf().reach)
  return lastSeen(reader, writer)
}

let ada: Person
let bob: Person
/** The facts proof Ada made for Bob, and the message Bob read it in. */
let made: Awaited<ReturnType<typeof makeFactsProofFor>>
let seen: { c: Opened; m: Message }

test('a name shown to one reader: a facts proof made on this device for their folder id, written into a message as it is, and checked by that reader', async () => {
  ada = await person('tutoring/tutor', [newFact('full_name', 'Ada Lovelace'), newFact('date_of_birth', '1815-12-10')])
  bob = await person('tutoring/student')
  await startConversation(bob.me, { folder: ada.me.folder, hosts: [host] }, { text: 'Who am I talking to?' }, await piecesOf(3), reachOf().reach)

  const mark = markOf()
  const before = served.length
  made = await makeFactsProofFor(ada.seed, ada.label, { key: ID.key, to: bob.me.folder }, [NAME], proving('facts', mark))
  assert.deepEqual(served.slice(before).sort(), ['/facts.wasm', '/facts.zkey'], 'the facts setup alone, once')
  assert.deepEqual(mark.sets, provingThreads(false).threads > 1 ? [true, false] : [], 'the mark set while several threads prove, cleared after')
  assert.deepEqual(Object.keys(made), ['factsProof'], "a message's body as it is")
  assert.deepEqual([made.factsProof.to, made.factsProof.key, made.factsProof.shown], [bob.me.folder, ID.key, [NAME]])

  seen = await sent(ada, bob, made)
  assert.deepEqual(seen.m.unchecked, made, 'read back exactly as sent, unchecked')
  assert.deepEqual(await checkMessageProofs(bob.me, seen.c, seen.m, TRUSTED), [
    { field: 'factsProof', holds: true, key: ID.key, trusted: 'the ID verifier', profileId: await profileId(ada.seed, ada.label), time: made.factsProof.time, shown: [NAME] },
  ])

  // The writer reading their own message checks nothing in it.
  const own = await lastSeen(ada, bob)
  assert.deepEqual(await checkMessageProofs(ada.me, own.c, own.m, TRUSTED), [{ field: 'factsProof', holds: false, why: 'not theirs' }])
})

test('the same proof read from a third folder fails: sent on by its maker or by its reader, or its reader rewritten; and one made for that folder fails sent from another', async () => {
  const carol = await person('tutoring/student')
  const reach = reachOf().reach
  await startConversation(ada.me, { folder: carol.me.folder, hosts: [host] }, made, await piecesOf(3), reach)
  const fromAda = await lastSeen(carol, ada)
  assert.deepEqual(await checkMessageProofs(carol.me, fromAda.c, fromAda.m, TRUSTED), [{ field: 'factsProof', holds: false, why: 'another reader' }])

  await startConversation(bob.me, { folder: carol.me.folder, hosts: [host] }, made, await piecesOf(3), reach)
  const fromBob = await lastSeen(carol, bob)
  assert.deepEqual(await checkMessageProofs(carol.me, fromBob.c, fromBob.m, TRUSTED), [{ field: 'factsProof', holds: false, why: 'another reader' }])

  // Its `to` rewritten to Carol's folder id: the proof was made for Bob's, so the standard's check refuses it.
  const rewritten = await sent(ada, carol, { factsProof: { ...made.factsProof, to: carol.me.folder } })
  assert.deepEqual(await checkMessageProofs(carol.me, rewritten.c, rewritten.m, TRUSTED), [{ field: 'factsProof', holds: false, why: 'does not hold' }])

  // One Ada made for Carol holds from Ada's folder, and fails sent to Carol from Bob's: it is checked against its writer's folder.
  const forCarol = await makeVerificationProofFor(ada.seed, ada.label, { key: ID.key, to: carol.me.folder }, proving('verification'))
  const fromItsMaker = await sent(ada, carol, forCarol)
  assert.deepEqual((await checkMessageProofs(carol.me, fromItsMaker.c, fromItsMaker.m, TRUSTED)).map((p) => [p.field, p.holds]), [['verificationProof', true]])
  const fromAnother = await sent(bob, carol, forCarol)
  assert.deepEqual(await checkMessageProofs(carol.me, fromAnother.c, fromAnother.m, TRUSTED), [{ field: 'verificationProof', holds: false, why: 'does not hold' }])
})

test('a key the reader does not trust: the proof holds, and is not taken', async () => {
  assert.deepEqual(await checkMessageProofs(bob.me, seen.c, seen.m, []), [{ field: 'factsProof', holds: false, why: 'untrusted', key: ID.key }])
  // The name the reader knows a verifier by does not make another key trusted.
  const byName = [{ key: OTHER.key, name: 'the ID verifier' }]
  assert.deepEqual(await checkMessageProofs(bob.me, seen.c, seen.m, byName), [{ field: 'factsProof', holds: false, why: 'untrusted', key: ID.key }])
})

test("ten minutes, 600,000 ms, either side of the host's time of its message: exactly ten minutes holds on both sides, one ms past fails; one its maker dated well ahead is refused", async () => {
  assert.equal(LEEWAY, 600_000)
  const before = served.length
  const proof = await makeVerificationProofFor(ada.seed, ada.label, { key: ID.key, to: bob.me.folder }, proving('verification'))
  const { c, m } = await sent(ada, bob, proof)
  const time = proof.verificationProof.time
  const read = async (message: Message) => (await checkMessageProofs(bob.me, c, message, TRUSTED)).map((p) => (p.holds ? `holds, ${p.shown.length} facts` : p.why))
  assert.deepEqual(await read(m), ['holds, 0 facts'], 'as read: a verification proof shows no fact')
  // The same message, its host's time put where each edge falls.
  assert.deepEqual(await read({ ...m, time: time - LEEWAY }), ['holds, 0 facts'], 'dated exactly ten minutes after')
  assert.deepEqual(await read({ ...m, time: time - LEEWAY - 1 }), ['too late'], 'one ms more')
  assert.deepEqual(await read({ ...m, time: time + LEEWAY }), ['holds, 0 facts'], 'dated exactly ten minutes before')
  assert.deepEqual(await read({ ...m, time: time + LEEWAY + 1 }), ['too old'], 'one ms more')

  // Dated by its maker five minutes past the edge, and sent: refused by the host's own time.
  const ahead = await makeVerificationProofFor(ada.seed, ada.label, { key: ID.key, to: bob.me.folder, time: Date.now() + LEEWAY + 5 * 60_000 }, proving('verification'))
  const late = await sent(ada, bob, ahead)
  assert.deepEqual(await read(late.m), ['too late'])
  assert.deepEqual(served.slice(before).sort(), ['/verification.wasm', '/verification.wasm', '/verification.zkey', '/verification.zkey'], 'the verification setup, once a call')
})

test('a version this app does not know is not a yes: each proof in a message given back with it', async () => {
  const proof = await makeVerificationProofFor(ada.seed, ada.label, { key: ID.key, to: bob.me.folder }, proving('verification'))
  const { c, m } = await sent(ada, bob, { verificationProof: { ...proof.verificationProof, version: '3' }, factsProof: { ...made.factsProof, version: '2' } })
  assert.deepEqual(await checkMessageProofs(bob.me, c, m, TRUSTED), [
    { field: 'verificationProof', holds: false, why: 'unknown version', unknownVersion: '3' },
    { field: 'factsProof', holds: false, why: 'unknown version', unknownVersion: '2' },
  ])
})

test('a field that is not a proof object does not hold, with no throw; why one does not hold is read only from fields of the right type', async () => {
  const { c, m } = seen
  const read = async (unchecked: object) =>
    (await checkMessageProofs(bob.me, c, { ...m, unchecked: unchecked as Message['unchecked'] }, TRUSTED)).map((p) => [p.field, p.holds ? 'holds' : p.why])
  assert.deepEqual(await read({ factsProof: null, verificationProof: [] }), [['verificationProof', 'does not hold'], ['factsProof', 'does not hold']])
  assert.deepEqual(await read({ factsProof: 'a proof' }), [['factsProof', 'does not hold']])
  // Each fails the standard's check; only a `to` that is text and a time that is whole milliseconds name why.
  assert.deepEqual(await read({ factsProof: { ...made.factsProof, to: OTHER.key } }), [['factsProof', 'another reader']])
  assert.deepEqual(await read({ factsProof: { ...made.factsProof, to: 7 } }), [['factsProof', 'does not hold']])
  assert.deepEqual(await read({ factsProof: { ...made.factsProof, time: 0 } }), [['factsProof', 'too old']])
  assert.deepEqual(await read({ factsProof: { ...made.factsProof, time: '0' } }), [['factsProof', 'does not hold']])
  assert.deepEqual(await read({ factsProof: { ...made.factsProof, time: -1 } }), [['factsProof', 'does not hold']])
})

test('two checks at once take turns, one after the other, as every run does', async () => {
  const log: string[] = []
  const before = navigator.locks
  const locks = Object.getOwnPropertyDescriptor(navigator, 'locks')
  // A lock that only records, and holds nothing back: the turns seen are the inside's own queue's, which holds with or without navigator.locks.
  const recording = {
    request: async (name: string, run: () => Promise<unknown>) => {
      log.push(`in ${name}`)
      try {
        return await run()
      } finally {
        log.push(`out ${name}`)
      }
    },
  }
  // One check that holds, and one whose proof fails before snarkjs builds anything: two that build it at once in one process hang it, so a check out of turn fails here, not hangs.
  const unreadable = { ...seen.m, unchecked: { factsProof: { ...made.factsProof, to: 7 } } as Message['unchecked'] }
  Object.defineProperty(navigator, 'locks', { value: recording, configurable: true })
  try {
    const both = await Promise.all([checkMessageProofs(bob.me, seen.c, seen.m, TRUSTED), checkMessageProofs(bob.me, seen.c, unreadable, TRUSTED)])
    assert.deepEqual(both.map((each) => each.map((p) => (p.holds ? 'holds' : p.why))), [['holds'], ['does not hold']])
  } finally {
    if (locks) Object.defineProperty(navigator, 'locks', locks)
    else delete (navigator as { locks?: unknown }).locks
  }
  assert.equal(navigator.locks, before, 'navigator.locks as it was')
  assert.deepEqual(log, ['in forest-app/proving', 'out forest-app/proving', 'in forest-app/proving', 'out forest-app/proving'])
})

test('nothing is checked in a conversation that has not two members, in a message not the other member, or from a folder that states no label', async () => {
  const { c, m } = seen
  const not = (why: string) => [{ field: 'factsProof', holds: false, why }]
  assert.deepEqual(await checkMessageProofs(bob.me, { members: [...c.members, OTHER.key] }, m, TRUSTED), not('not two'))
  assert.deepEqual(await checkMessageProofs(bob.me, { members: [bob.me.folder, bob.me.folder] }, m, TRUSTED), not('not two'))
  assert.deepEqual(await checkMessageProofs({ folder: OTHER.key }, c, m, TRUSTED), not('not theirs'), 'a reader not a member')
  assert.deepEqual(await checkMessageProofs(bob.me, c, { ...m, folder: OTHER.key }, TRUSTED), not('not theirs'), 'a writer not a member')
  const { label: _, ...unlabelled } = m.profile.fields.body!
  const closed = { ...m.profile, fields: { ...m.profile.fields, body: unlabelled } }
  assert.deepEqual(await checkMessageProofs(bob.me, c, { ...m, profile: closed }, TRUSTED), not('no label'))
  assert.deepEqual(await checkMessageProofs(bob.me, c, { ...m, unchecked: {} }, TRUSTED), [], 'a message with no proof gives none')
})

test("making is refused before the setup is fetched, the mark as it was: a reader that is not a folder id, a time that is not whole milliseconds, no signature by the key, none kept with its facts list, facts no list holds, more than the standard's eight; a clock that gives no time, before the mark is touched", async () => {
  const dee = await person('tutoring/tutor', [newFact('full_name', 'Dee Dee')], false)
  const to = { key: ID.key, to: bob.me.folder }
  const before = served.length
  await assert.rejects(makeFactsProofFor(dee.seed, dee.label, to, [{ name: 'full_name', value: 'Dee Dee' }], proving('facts')), NoFactsList)
  await assert.rejects(makeVerificationProofFor(ada.seed, ada.label, { ...to, key: OTHER.key }, proving('verification')), NoSignature)
  await assert.rejects(makeFactsProofFor(ada.seed, ada.label, { ...to, key: OTHER.key }, [NAME], proving('facts')), NoSignature)
  await assert.rejects(makeFactsProofFor(ada.seed, ada.label, to, [{ name: 'full_name', value: 'Someone Else' }], proving('facts')), /holds every fact asked/)
  const nine = Array.from({ length: FACTS_SHOWN + 1 }, () => NAME)
  await assert.rejects(makeFactsProofFor(ada.seed, ada.label, to, nine, proving('facts')), new RegExp(`up to ${FACTS_SHOWN} facts`))
  await assert.rejects(makeVerificationProofFor(ada.seed, '', to, proving('verification')), /no profile id/)

  const bad = [{ ...to, to: 'not a folder id' }, { ...to, to: '' }, { ...to, to: ` ${bob.me.folder}` }, ...[-1, 1.5, Number.NaN, 2 ** 53, '1'].map((time) => ({ ...to, time: time as number }))]
  for (const on of [false, true]) {
    const mark = markOf(on)
    for (const reader of bad) {
      await assert.rejects(makeVerificationProofFor(ada.seed, ada.label, reader, proving('verification', mark)), /folder id|whole milliseconds/)
      await assert.rejects(makeFactsProofFor(ada.seed, ada.label, reader, [NAME], proving('facts', mark)), /folder id|whole milliseconds/)
    }
    assert.deepEqual([mark.on, mark.sets], [on, []], 'the mark as it was')
  }
  assert.deepEqual(served.slice(before), [], 'nothing fetched')

  // The clock is read when proving starts, after the setup is fetched: one that gives no proof's time is refused before the mark is touched.
  const mark = markOf()
  // Half a millisecond past now: the reads before take it, as it is near enough, and the proof does not.
  await assert.rejects(makeVerificationProofFor(ada.seed, ada.label, to, proving('verification', mark), { now: () => Date.now() + 0.5 }), /clock gave \d+\.5,/)
  assert.deepEqual(mark.sets, [])
})
