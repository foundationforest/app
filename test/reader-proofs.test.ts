// Proofs made for one reader, in a message (inside/reader-proofs.ts), against the host on loopback
// (test/host.ts), with a verifier key of the test's own that signs a facts list beside its signature,
// kept locked in the person's Profiles folder as a check's app keeps one. A name shown to one reader:
// a facts proof made on this device for the reader's folder id, written into a conversation as it is,
// read back and checked by that reader under the key it trusts; the same proof sent on to a third
// folder, by its maker or by its reader, fails there, and so does one whose reader is rewritten. A
// key the reader does not trust; a proof dated more than ten minutes after the host's time of its
// message, or before it; a version this app does not know. Nothing is checked in a conversation that
// has not two members, in a message not the other member's, or from a folder that states no label.
// Making is refused before the setup is fetched: no signature by the key, none kept with its facts
// list, facts no list holds, more than the standard's eight. The setups are served on loopback and
// counted: the one a proof needs, once a call, only when it is made. After each test, every profile
// entry the inside sent goes through the standard's own checks.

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
const markOf = () => {
  const mark = { on: false, sets: [] as boolean[], isSet: () => mark.on, set: (v: boolean) => void ((mark.on = v), mark.sets.push(v)) }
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

test('the same proof read from a third folder fails: sent on by its maker or by its reader, or its reader rewritten', async () => {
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
})

test('a key the reader does not trust: the proof holds, and is not taken', async () => {
  assert.deepEqual(await checkMessageProofs(bob.me, seen.c, seen.m, []), [{ field: 'factsProof', holds: false, why: 'untrusted', key: ID.key }])
  // The name the reader knows a verifier by does not make another key trusted.
  const byName = [{ key: OTHER.key, name: 'the ID verifier' }]
  assert.deepEqual(await checkMessageProofs(bob.me, seen.c, seen.m, byName), [{ field: 'factsProof', holds: false, why: 'untrusted', key: ID.key }])
})

test("a proof dated more than ten minutes after the host's time of its message is refused, as is one dated more than ten minutes before it", async () => {
  const each = async (offset: number) => {
    const proof = await makeVerificationProofFor(ada.seed, ada.label, { key: ID.key, to: bob.me.folder, time: Date.now() + offset }, proving('verification'))
    const { c, m } = await sent(ada, bob, proof)
    return checkMessageProofs(bob.me, c, m, TRUSTED)
  }
  const before = served.length
  // Five minutes past each edge, so a slow proof does not move the host's time across it.
  assert.deepEqual(await each(LEEWAY + 5 * 60_000), [{ field: 'verificationProof', holds: false, why: 'too late' }])
  assert.deepEqual(await each(-LEEWAY - 5 * 60_000), [{ field: 'verificationProof', holds: false, why: 'too old' }])
  const near = await each(LEEWAY - 60_000)
  assert.deepEqual(near.map((p) => [p.field, p.holds, p.holds && p.shown]), [['verificationProof', true, []]], 'within ten minutes ahead it holds, and shows no fact')
  assert.deepEqual(served.slice(before).sort(), ['/verification.wasm', '/verification.wasm', '/verification.wasm', '/verification.zkey', '/verification.zkey', '/verification.zkey'], 'the verification setup, once a call')
})

test('a version this app does not know is not a yes: each proof in a message given back with it', async () => {
  const proof = await makeVerificationProofFor(ada.seed, ada.label, { key: ID.key, to: bob.me.folder }, proving('verification'))
  const { c, m } = await sent(ada, bob, { verificationProof: { ...proof.verificationProof, version: '3' }, factsProof: { ...made.factsProof, version: '2' } })
  assert.deepEqual(await checkMessageProofs(bob.me, c, m, TRUSTED), [
    { field: 'verificationProof', holds: false, why: 'unknown version', unknownVersion: '3' },
    { field: 'factsProof', holds: false, why: 'unknown version', unknownVersion: '2' },
  ])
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

test("making is refused before the setup is fetched: no signature by the key, none kept with its facts list, facts no list holds, more than the standard's eight", async () => {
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
  assert.deepEqual(served.slice(before), [], 'nothing fetched')
})
