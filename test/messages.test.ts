// The connector's message tools (connector/messages.ts), against the host and the verifier on
// loopback: a person connects an AI app to a market profile, and other people's profiles write to
// it, as their app writes (inside/conversations.ts). The host pings the notify service on loopback
// (test/notify.ts), so a person with morning emails on gets one only for what the AI app did not read.
// Bea holds a face check: her market profile
// keeps a verification proof under the verifier's face key, made once here. Cal holds none. The AI
// app checks what came in, reads, and answers, paid from the profile's own credits.
//
// The host is reached through a proxy on loopback, its origin, which can lose the answer to a request
// after the host took it, or fail a request without sending it on. Every answer a tool gives is kept,
// and the last test checks that none holds a folder id, a host or a key. The row's own rules, changes
// one after another and marks that outgrow it, are tested on the table directly.

import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, afterEach, before, test } from 'node:test'
import { knockIdOf } from '@foundationforest/conversations'
import { folderIdOf } from '@foundationforest/hosts'
import { mainKey, newSeed, verifierNumber } from '@foundationforest/keys'
import { signPerson } from '@foundationforest/verifiers'
import { base58, base64urlnopad as b64u } from '@scure/base'

import { MOST, RowKept, type Waiting } from '../connector/kept.ts'
import { connectorKey } from '../connector/key.ts'
import { type News, alsoIn, knockNamed, namesOf } from '../connector/messages.ts'
import { TABLE_FILE } from '../connector/server.ts'
import { givesOf } from '../connector/test-network.ts'
import { Table } from '../connector/table.ts'
import { keysOf, openToken } from '../connector/tokens.ts'
import { lockRow, openRow } from '../inside/handoff.ts'
import {
  type AtHost,
  type Conversation,
  NeedsPieces,
  type Offer,
  type Speaker,
  balanceOf,
  giveHandshake,
  keepSignatures,
  makeVerificationProofs,
  readConversation,
  readEmails,
  readVerifier,
  removeKnock,
  startConversation,
  startFolder,
  turnOnEmails,
  writeMessage,
  writeStarted,
  writerAt,
} from '../inside/index.ts'
import { type Shelf, buyPieces } from '../inside/stock.ts'
import { aiApp, mcpClient, signIn, startConnector, stopAll } from './connecting.ts'
import { type Hosts, startHosts } from './host.ts'
import { type NotifyRun, ZONE, startNotify } from './notify.ts'
import { VERIFIER_NAME, type Verifier, startVerifier, verifierSecret } from './verifier.ts'
import { type Proxy, startProxy } from './proxy.ts'
import { checkEverySent, memoryKeeper, newMain, reachOf } from './world.ts'

const SETUP = new URL('../standard/verifiers/proof/verification/setup/', import.meta.url)
const FILES: Record<string, Uint8Array> = { '/verification.wasm': readFileSync(new URL('verification.wasm', SETUP)), '/verification.zkey': readFileSync(new URL('verification.zkey', SETUP)) }

/** A piece at the test host, in millionths. */
const PIECE = 50_000
/** What Bea writes to run a conversation's balance down, and what the AI app writes then: longer, so the balance left never pays for it. */
const DRAIN = 'x'.repeat(2_000)
const LONG = 'y'.repeat(2_500)

let hosts: Hosts
let notify: NotifyRun
/** The host's origin: the proxy's. */
let host: string
let verifier: Verifier
let offer: Offer
let files: Server
/** In front of the host: what it does to the requests a test picks (proxy.ts). */
let proxy: Proxy
let tamper: Proxy['tamper']
/** The next buy is sent on to the host, and its answer never comes back. */
const loseNextBuy = () => void (tamper.now = { match: (method, url) => method === 'POST' && url === '/credits/buy', how: 'lose', once: true })
let bea: Speaker
/** Bea's seed: Bea's main key signs the handshake. */
let beaSeed: Uint8Array
let cal: Speaker
/** Every answer a tool gave, as its text. */
const answers: string[] = []
/** Every folder id, key id and key that must never show in an answer. */
const secrets: string[] = []

/** A profile `label` of a new person, started at the host with `credits` there: as their app writes, with its own key. */
async function someone(label: string, credits = 10): Promise<{ seed: Uint8Array; me: Speaker }> {
  const seed = newSeed()
  const main = await newMain(label, seed)
  await hosts.gift(folderIdOf(main.publicKey), credits, [host])
  await startFolder(main, label, { hosts: [host] }, reachOf().reach)
  const me = { ...(await writerAt(main, host)), hosts: [host] }
  secrets.push(me.folder, me.id)
  return { seed, me }
}

before(async () => {
  // The proxy first: the host is named by its origin.
  proxy = await startProxy()
  tamper = proxy.tamper
  const origin = proxy.origin
  const secret = await verifierSecret()
  notify = await startNotify()
  hosts = await startHosts(1, [secret.sponsor], [origin], undefined, notify.pushes)
  proxy.to(hosts.urls[0]!)
  host = origin
  verifier = await startVerifier(secret, host)
  offer = await readVerifier(verifier.address, { name: VERIFIER_NAME })
  files = createServer((req, res) => {
    const body = FILES[req.url ?? '']
    if (body) res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
    else res.writeHead(404).end()
  })
  await new Promise<void>((done) => files.listen(0, '127.0.0.1', done))
  const setupAt = `http://127.0.0.1:${(files.address() as AddressInfo).port}`

  // Bea: her face signature, by the verifier's face key, kept in her Profiles folder, and her market profile's proof made from it.
  const b = await someone('market/bea')
  const profiles = await newMain('', b.seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
  await startFolder(profiles, '', { hosts: [host] }, reachOf().reach)
  const signature = signPerson(secret.faceKey, { name: VERIFIER_NAME, number: await verifierNumber(b.seed, VERIFIER_NAME), facts: 0n })
  await keepSignatures(b.seed, offer, [signature], [host], reachOf().reach)
  const mark = { isSet: () => false, set: () => {} }
  const made = await makeVerificationProofs(b.seed, memoryKeeper(), 'market/bea', [host], { setup: { wasm: `${setupAt}/verification.wasm`, zkey: `${setupAt}/verification.zkey` }, mark, profiles: [host] }, reachOf().reach)
  assert.deepEqual(made.made, [offer.face.key])
  bea = b.me
  beaSeed = b.seed
  cal = (await someone('market/cal')).me
})
after(async () => {
  // Checking a proof builds snarkjs's curve, and its threads: ended here, so the process can end.
  await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
  await verifier.stop()
  await hosts.stop()
  files.closeAllConnections()
  await new Promise((done) => files.close(done))
  await proxy.stop()
  await notify.stop()
})
afterEach(checkEverySent)
afterEach(stopAll)
afterEach(() => void (tamper.now = null))

/**
 * A person who connects an AI app to their profiles `labels`, each with `credits` at the host, their
 * Profiles folder there too: what the AI app calls with. With `email`, morning emails on to it, its
 * link pressed, before they connect. The connector as at the real launch, unless `testNetwork`
 * (connector/test-network.ts).
 */
async function person(labels = ['market/ana'], credits = 10, email?: string, testNetwork = false) {
  const seed = newSeed()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
  await startFolder(profiles, '', { hosts: [host] }, reachOf().reach)
  const folders = []
  for (const label of labels) {
    const main = await newMain(label, seed)
    await hosts.gift(folderIdOf(main.publicKey), credits, [host])
    await startFolder(main, label, { hosts: [host] }, reachOf().reach)
    folders.push({ label, hosts: [host] })
  }
  await writeStarted(seed, folders, [host], reachOf().reach)
  if (email) {
    await turnOnEmails(seed, { service: notify.url, email, zone: ZONE, lang: 'en', folders }, [host], reachOf().reach)
    assert.equal(await notify.press(email), 200)
  }
  const c = await startConnector(undefined, { verifierUrl: verifier.address, verifierName: VERIFIER_NAME, testNetwork })
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), seed, folders, [host])
  const folderOf = async (label: string) => folderIdOf((await mainKey(seed, label)).publicKey)
  secrets.push(...(await Promise.all(labels.map(folderOf))), ...connection.profiles.map((p) => p.key))

  /** One tool call, as the AI app makes it: its answer kept for the last test. */
  const call = async (name: string, args: Record<string, string | number> = {}) => {
    const client = await mcpClient(c, token)
    try {
      const got = await client.callTool({ name, arguments: args })
      const text = (got.content as Array<{ type: string; text: string }>).map((b) => b.text).join('\n')
      answers.push(text)
      return { got, text }
    } finally {
      await client.close()
    }
  }
  /** A tool's answer, which must not be an error. */
  const ok = async <T>(name: string, args: Record<string, string | number> = {}): Promise<T> => {
    const { got, text } = await call(name, args)
    assert.equal(got.isError, undefined, text)
    return got.structuredContent as T
  }
  /** A tool's error, in its words. */
  const refused = async (name: string, args: Record<string, string>): Promise<string> => {
    const { got, text } = await call(name, args)
    assert.equal(got.isError, true, text)
    return text
  }
  /** The connection's row, opened from its token as a call opens it, beside the connector's own table: for a test to fill or remove. */
  const row = async () => {
    const t = (await openToken(await keysOf(connectorKey(c.dataDir), c.origin), token))!
    const table = new Table(join(c.dataDir, TABLE_FILE))
    const secret = b64u.decode(t.secret)
    const { shared } = await openRow(t.row, secret, table.get(t.row)!.locked)
    return { kept: new RowKept(table, t.row, secret, shared), locked: () => table.get(t.row)!.locked, remove: () => table.remove(t.row), close: () => table.close() }
  }
  return { seed, folderOf, ok, refused, row, balance: async (label = labels[0]!) => balanceOf(await mainKey(seed, label), host) }
}

type Checked = { news: News[]; notChecked: unknown[] }
type Said = { number: number; from: string; time: string; text?: string; place?: unknown; also?: string; new?: true }
type Read = { profile: string; conversation: string; with: { label: string | null; checks: string[] }; theirHandshake?: boolean; messages: Said[]; earlier: number; later: number; hidden: number }

/** A conversation `from` starts with the profile `to`, its first message `text`, paid with pieces bought here. */
async function started(from: Speaker, to: string, text: string): Promise<Conversation> {
  const { conversation } = await startConversation(from, { folder: to, hosts: [host] }, { text }, { [host]: await hosts.pieces(host, 4) }, reachOf().reach)
  secrets.push(b64u.encode(conversation.key), conversation.address)
  return conversation
}

/** Messages `from` writes in the conversation, `first` to `last`, each `m` and its count: pieces bought here where its balance runs out. */
async function wrote(from: Speaker, conversation: Conversation, first: number, last: number): Promise<void> {
  for (let i = first; i <= last; i++) {
    try {
      await writeMessage(from, conversation, { text: `m${i}` }, {}, reachOf().reach)
    } catch (err) {
      if (!(err instanceof NeedsPieces)) throw err
      await writeMessage(from, conversation, { text: `m${i}` }, { [host]: await hosts.pieces(host, 4) }, reachOf().reach)
    }
  }
}

/** The texts `m` from `first` to `last`. */
const texts = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, i) => `m${first + i}`)

/** The short name the AI app knows the conversation by, for the profile `folder`: what check_messages gives. */
const nameIn = async (conversation: Conversation, folder: string) => (await knockIdOf(conversation.key, folder)).slice(0, 8)

/** The conversation's balance run down by `from`, writing DRAIN with no pieces, till it no longer pays for one. */
async function drained(from: Speaker, conversation: Conversation): Promise<void> {
  for (;;) {
    try {
      await writeMessage(from, conversation, { text: DRAIN }, {}, reachOf().reach)
    } catch (err) {
      if (err instanceof NeedsPieces) return
      throw err
    }
  }
}

/** `count` conversations with news that are not real, as the row keeps them: each at `at`, with the key `key`, or a random one. */
const madeUp = (count: number, at: string, key?: Uint8Array): Waiting[] =>
  Array.from({ length: count }, () => ({ knock: base58.encode(randomBytes(32)), host: at, key: b64u.encode(key ?? randomBytes(32)) }))

/** The last message's text in the conversation, as `who` reads it. */
const lastText = async (who: Speaker, conversation: Conversation) => (await readConversation(who, conversation, {}, reachOf().reach)).messages.at(-1)?.shown.text

test('a conversation with news stays listed until it is read; read_conversation gives its text, the other’s label and check, and names what it cannot show', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  assert.deepEqual(await p.ok<Checked>('check_messages'), { news: [], notChecked: [] }, 'nothing yet')

  const conversation = await started(bea, ana, 'Hello Ana')
  const name = await nameIn(conversation, ana)
  const listed = { news: [{ profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: true, unread: 1, theirHandshake: false }], notChecked: [] }
  assert.deepEqual(await p.ok<Checked>('check_messages'), listed)
  assert.deepEqual(await p.ok<Checked>('check_messages'), listed, 'the same, until it is read')
  assert.deepEqual(await p.ok<Checked>('check_messages', { profile: 'market/ana' }), listed, 'by its label too')

  const read = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.deepEqual({ ...read, messages: read.messages.map(({ time, number, ...m }) => m) }, {
    profile: 'market/ana',
    conversation: name,
    with: { label: 'market/bea', checks: ['face'] },
    theirHandshake: false,
    messages: [{ from: 'the other', text: 'Hello Ana', new: true }],
    earlier: 0,
    later: 0,
    hidden: 0,
  })
  assert.ok(Number.isSafeInteger(read.messages[0]!.number), 'its number')
  assert.ok(Math.abs(Date.parse(read.messages[0]!.time) - Date.now()) < 60_000, 'the host’s time, as ISO text')
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [], 'read: off the list')
  assert.equal((await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })).messages[0]!.new, undefined, 'read now')

  // A message with a place and a listing: the place shown, the listing only named, its folder id never.
  await writeMessage(bea, conversation, { text: 'This one', place: { lat: '51.5', lon: '-0.12', radiusKm: 2 }, listing: { folder: bea.folder, id: 'flat' } }, {}, reachOf().reach)
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [{ profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: false, unread: 1, theirHandshake: false }])
  const again = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.deepEqual(
    again.messages.map(({ time, number, ...m }) => m),
    [{ from: 'the other', text: 'This one', place: { lat: '51.5', lon: '-0.12', radiusKm: 2 }, also: 'a listing: open the Forest app to see it', new: true }],
    'only what was unread',
  )
  assert.equal(again.earlier, 1)

  // A handshake: only named, whether it holds or not; and once Bea gave one that holds, both tools say Ana holds it.
  assert.equal(again.theirHandshake, false, 'none given yet')
  await giveHandshake(bea, await mainKey(beaSeed, 'market/bea'), conversation, { text: 'Deal' }, { [host]: await hosts.pieces(host, 3) }, reachOf().reach)
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [{ profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: false, unread: 1, theirHandshake: true }])
  const held = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.equal(held.theirHandshake, true, 'Bea’s handshake, held')
  const deal = held.messages.at(-1)!
  assert.deepEqual(deal, { number: deal.number, from: 'the other', time: deal.time, text: 'Deal', also: 'a handshake: open the Forest app to see it', new: true })
  assert.equal((await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })).theirHandshake, true, 'still held once read')

  // Names it does not know, in plain words.
  assert.match(await p.refused('read_conversation', { profile: 'market/ana', conversation: 'nothing1' }), /no conversation named "nothing1": check_messages names them/)
  assert.match(await p.refused('read_conversation', { profile: 'market/nobody', conversation: name }), /No profile shared with this connection is labelled "market\/nobody"/)
})

test('on the test network no answer says whether a handshake is held, and a message names its listing but no handshake, connect or proof', async () => {
  const p = await person(['market/ana'], 10, undefined, true)
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'Hello Ana (test)')
  const name = await nameIn(conversation, ana)
  const news = { profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: true, unread: 1 }
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [news], 'no theirHandshake')
  const first = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.equal('theirHandshake' in first, false)

  await writeMessage(bea, conversation, { text: 'This one', listing: { folder: bea.folder, id: 'flat' } }, {}, reachOf().reach)
  await giveHandshake(bea, await mainKey(beaSeed, 'market/bea'), conversation, { text: 'Deal' }, { [host]: await hosts.pieces(host, 3) }, reachOf().reach)
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [{ ...news, new: false, unread: 2 }], 'held now, and still not said')
  const read = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.equal('theirHandshake' in read, false)
  assert.deepEqual(
    read.messages.map(({ time, number, ...m }) => m),
    [
      { from: 'the other', text: 'This one', also: 'a listing: open the Forest app to see it', new: true },
      { from: 'the other', text: 'Deal', new: true },
    ],
    'the listing named, the handshake not',
  )
})

test('also names a listing, a handshake, a connect and a proof at the real launch, and on the test network only the listing', () => {
  const m = { shown: { listing: { folder: 'f', id: 'i' } }, handshake: {}, unchecked: { connect: {}, verificationProof: {} } } as unknown as Parameters<typeof alsoIn>[0]
  assert.equal(alsoIn(m, givesOf(false)), 'a listing, a handshake, a connect and a proof: open the Forest app to see them')
  assert.equal(alsoIn(m, givesOf(true)), 'a listing: open the Forest app to see it')
  assert.equal(alsoIn({ ...m, shown: {} }, givesOf(true)), undefined, 'nothing to name')
})

test('51 unread arrive whole over two calls, none skipped; before reaches back, and marks nothing', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'm1')
  await wrote(bea, conversation, 2, 51)
  const name = await nameIn(conversation, ana)
  assert.deepEqual((await p.ok<Checked>('check_messages')).news.map((n) => 'unread' in n && n.unread), [51])

  const one = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.deepEqual(one.messages.map((m) => m.text), texts(1, 50), 'the oldest unread first, 50 of them')
  assert.ok(one.messages.every((m) => m.new))
  assert.deepEqual([one.earlier, one.later], [0, 1])
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [{ profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: false, unread: 1, theirHandshake: false }], 'one left')

  const two = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.deepEqual(two.messages.map((m) => [m.text, m.new]), [['m51', true]])
  assert.deepEqual([two.earlier, two.later], [50, 0])
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [], 'all read')

  const back = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name, before: two.messages[0]!.number })
  assert.deepEqual(back.messages.map((m) => [m.text, m.new]), texts(1, 50).map((t) => [t, undefined]))
  assert.deepEqual([back.earlier, back.later], [0, 1])
  const latest = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.deepEqual(latest.messages.map((m) => m.text), texts(2, 51), 'none unread: the latest 50')
  assert.deepEqual([latest.earlier, latest.later], [1, 0])
})

test('two calls at once on one connection take turns: the second reads after the first, and the newer mark stays', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'm1')
  await wrote(bea, conversation, 2, 51)
  const name = await nameIn(conversation, ana)
  const both = await Promise.all([1, 2].map(() => p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })))
  const given = both.flatMap((r) => r.messages.map((m) => m.text))
  assert.deepEqual([...given].sort(), texts(1, 51).sort(), 'each message given once, none twice')
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [], 'the mark past all 51')
})

test('a check whose answer never reached the AI app loses nothing: the next lists the same, and what came since', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const first = await started(bea, ana, 'One')
  await p.ok<Checked>('check_messages') // its answer lost on the way: the connector cannot tell
  const second = await started(bea, ana, 'Two')
  const names = (await p.ok<Checked>('check_messages')).news.map((n) => n.conversation)
  assert.deepEqual(names.sort(), [await nameIn(first, ana), await nameIn(second, ana)].sort())
})

test('a conversation whose read failed stays listed, as not readable now, until it reads', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'Hello')
  const name = await nameIn(conversation, ana)
  // Bea's own folder does not answer: her entries cannot be read, so neither can the conversation.
  tamper.now = { match: (method, url, body) => method === 'POST' && url === '/v1/folder' && body.includes(bea.folder), how: 'fail' }
  const failing = { news: [{ profile: 'market/ana', conversation: name, notReadableNow: true }], notChecked: [] }
  assert.deepEqual(await p.ok<Checked>('check_messages'), failing)
  assert.deepEqual(await p.ok<Checked>('check_messages'), failing, 'still listed')
  assert.match(await p.refused('read_conversation', { profile: 'market/ana', conversation: name }), /^A host did not answer as it should/)
  tamper.now = null
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [{ profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: true, unread: 1, theirHandshake: false }])
})

test('a call opens at most 20 conversations: the rest stay listed, not opened yet, for the next', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  await Promise.all(Array.from({ length: 22 }, (_, i) => started(bea, ana, `Hello ${i}`)))
  const one = (await p.ok<Checked>('check_messages')).news
  assert.equal(one.length, 22)
  assert.equal(one.filter((n) => 'notOpenedYet' in n).length, 2)
  const two = (await p.ok<Checked>('check_messages')).news
  assert.equal(two.length, 22)
  assert.equal(two.filter((n) => 'unread' in n).length, 22, 'all opened now')
})

test('read_conversation hides the messages of a member with no check, and check_messages does not count them', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(cal, ana, 'Buy my stuff')
  await writeMessage(cal, conversation, { text: 'Please' }, {}, reachOf().reach)
  assert.deepEqual(await p.ok<Checked>('check_messages'), { news: [], notChecked: [] }, 'nothing came in from a member with a check')
  const read = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: await nameIn(conversation, ana) })
  assert.deepEqual(read.messages, [])
  assert.equal(read.hidden, 2)
  assert.deepEqual(read.with, { label: 'market/cal', checks: [] })
})

test('send_message arrives, and the other side reads it; the AI app’s own message reads what came before it', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'Is the flat free?')
  const [news] = (await p.ok<Checked>('check_messages')).news
  const before = await p.balance()
  assert.deepEqual(await p.ok('send_message', { profile: 'market/ana', conversation: news!.conversation, text: 'Yes, from Monday.' }), { sent: true, profile: 'market/ana', conversation: news!.conversation })
  assert.equal(await lastText(bea, conversation), 'Yes, from Monday.')
  const theirs = await readConversation(bea, conversation, {}, reachOf().reach)
  assert.equal(theirs.messages.at(-1)!.folder, ana, 'written as the profile')
  assert.equal(await p.balance(), before, 'the conversation’s balance paid it')
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [], 'its own message reads what came before it: off the list')
  const read = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: news!.conversation })
  assert.deepEqual(read.messages.map((m) => [m.from, m.text]), [['the other', 'Is the flat free?'], ['this profile', 'Yes, from Monday.']])
})

test('with morning emails on, what the AI app only lists stays news for the morning; what it reads through read_conversation or answers with send_message is cleared, and no email comes', async () => {
  const email = 'ana-reads-with-ai@example.com'
  const p = await person(['market/ana'], 10, email)
  const ana = await p.folderOf('market/ana')
  const address = (await readEmails(p.seed, [host])).emails!.addresses[0]!.address
  const conversation = await started(bea, ana, 'Is the flat free?')
  await notify.pinged(address, 1)
  const [news] = (await p.ok<Checked>('check_messages')).news
  assert.ok(news, 'listed')
  await notify.morning()
  assert.equal(notify.news(email).length, 1, 'listed, not read: the morning email comes')

  await writeMessage(bea, conversation, { text: 'Hello?' }, {}, reachOf().reach)
  await notify.pinged(address, 2)
  const read = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: news!.conversation })
  assert.deepEqual(read.messages.map((m) => m.text), ['Is the flat free?', 'Hello?'])
  await notify.morning()
  assert.equal(notify.news(email).length, 1, 'read by the AI app: no second email')

  // Answered with send_message alone, nothing read first: its own message reads what came before it.
  await writeMessage(bea, conversation, { text: 'Still free?' }, {}, reachOf().reach)
  await notify.pinged(address, 3)
  assert.equal((await p.ok<Checked>('check_messages')).news.length, 1, 'listed')
  await p.ok('send_message', { profile: 'market/ana', conversation: news!.conversation, text: 'Yes, still free.' })
  await notify.morning()
  assert.equal(notify.news(email).length, 1, 'answered by the AI app: no third email')
})

test('a write whose answer was lost: the message may have been sent, and the AI is told to read before sending again; sent again all the same, it is there once', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'Hello')
  const name = await nameIn(conversation, ana)
  const hits = tamper.hits
  tamper.now = { match: (method, url) => method === 'POST' && url === '/v1/items', how: 'lose', once: true }
  const said = await p.refused('send_message', { profile: 'market/ana', conversation: name, text: 'Maybe' })
  assert.equal(tamper.hits, hits + 1, 'the write reached the host; its answer never came')
  assert.equal(said, 'The message may have been sent: a host did not answer as it should. Read the conversation before sending it again.')
  assert.equal(await lastText(bea, conversation), 'Maybe', 'the host kept it')
  // Sent again all the same, with no read first: the same message, as it was signed, so it is there once.
  await p.ok('send_message', { profile: 'market/ana', conversation: name, text: 'Maybe' })
  const fromAna = (await readConversation(bea, conversation, {}, reachOf().reach)).messages.filter((m) => m.folder === ana)
  assert.deepEqual(fromAna.map((m) => m.shown.text), ['Maybe'], 'once')
})

test('a conversation out of balance: a few pieces are bought from the profile’s balance, one goes into the conversation, and the message goes; the next time, a piece kept is spent first', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'Hello')
  const name = await nameIn(conversation, ana)
  await drained(bea, conversation)
  const before = await p.balance()
  await p.ok('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(await lastText(bea, conversation), LONG)
  assert.equal(await p.balance(), before - 3 * PIECE, 'three pieces bought, from the profile’s own balance')

  await drained(bea, conversation)
  await p.ok('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(await lastText(bea, conversation), LONG)
  assert.equal(await p.balance(), before - 3 * PIECE, 'a piece kept in the row paid: nothing bought')
})

test('an empty balance: the plain refusal, and nothing lost; with credits added, the same message goes', async () => {
  const p = await person(['market/ana'], 1)
  const ana = await p.folderOf('market/ana')
  // The profile's balance spent down below a piece, by its own app, on pieces kept elsewhere.
  const main = await mainKey(p.seed, 'market/ana')
  let elsewhere: AtHost | undefined
  const shelf: Shelf = { read: async () => elsewhere, change: async (apply) => apply((elsewhere ??= { pieces: [] })) }
  await buyPieces(shelf, await writerAt(main, host), host, 100, reachOf().reach)
  const left = await p.balance()
  assert.ok(left < PIECE)

  const conversation = await started(bea, ana, 'Hello')
  const name = await nameIn(conversation, ana)
  await drained(bea, conversation)
  const said = await p.refused('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(said, 'The profile market/ana has too few credits of its own for this. Ask the person to add credits to market/ana in the Forest app, then try again. Nothing was sent.')
  assert.equal(await lastText(bea, conversation), DRAIN, 'nothing sent')
  assert.equal(await p.balance(), left, 'nothing taken')

  await hosts.gift(ana, 1, [host])
  await p.ok('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(await lastText(bea, conversation), LONG)
  assert.equal(await p.balance(), left + 1_000_000 - 3 * PIECE)
})

test('a buy whose answer was lost is collected at the next call, and the host takes its credits once', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'Hello')
  const name = await nameIn(conversation, ana)
  await drained(bea, conversation)
  const before = await p.balance()

  const hits = tamper.hits
  loseNextBuy()
  const said = await p.refused('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(tamper.hits, hits + 1, 'the host took the buy; its answer never came')
  assert.equal(said, 'The message was not sent: a host did not answer as it should. Try again later.')
  assert.equal(await lastText(bea, conversation), DRAIN, 'nothing sent')
  assert.equal(await p.balance(), before - 3 * PIECE, 'the host took the credits')

  await p.ok('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(await lastText(bea, conversation), LONG)
  assert.equal(await p.balance(), before - 3 * PIECE, 'the same buy sent again, its pieces collected: the credits taken once')
})

test('a buy the host was paid for stays kept in the row through a 429 that is not the host’s word, and is collected at the call after: the credits taken once', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'Hello')
  const name = await nameIn(conversation, ana)
  await drained(bea, conversation)
  const before = await p.balance()

  loseNextBuy()
  await p.refused('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(await p.balance(), before - 3 * PIECE, 'the host took the credits; its answer never came')

  // The same buy, sent again: something between the connector and the host answers 429, in no words of the host's.
  const hits = tamper.hits
  tamper.now = { match: (method, url) => method === 'POST' && url === '/credits/buy', how: () => ({ status: 429, body: 'Too many requests' }), once: true }
  const said = await p.refused('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(tamper.hits, hits + 1)
  assert.equal(said, 'The message was not sent: a host did not answer as it should. Try again later.')
  assert.equal(await lastText(bea, conversation), DRAIN, 'nothing sent')

  await p.ok('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(await lastText(bea, conversation), LONG, 'the buy was still kept: its pieces came, and paid for the message')
  assert.equal(await p.balance(), before - 3 * PIECE, 'the credits taken once')
})

test('two collectors of one buy: its pieces go onto the shelf once, and a piece spent meanwhile is not put back', async () => {
  const { me } = await someone('market/dan')
  let at: AtHost | undefined
  let spent: string | undefined
  const shelf: Shelf = {
    read: async () => structuredClone(at),
    change: async (apply) => {
      const h = (at ??= { pieces: [] })
      apply(h)
      // The first pieces to arrive: one spent at once, before the other answer is collected.
      if (spent === undefined && h.pieces.length) spent = h.pieces.shift()
    },
  }
  loseNextBuy()
  await assert.rejects(buyPieces(shelf, me, host, 3, reachOf().reach))
  assert.equal(at?.buying?.length, 1, 'the buy kept, under way')
  const both = await Promise.all([1, 2].map(() => buyPieces(shelf, me, host, 3, reachOf().reach)))
  assert.deepEqual(both.map((b) => b.bought).sort(), [0, 3], 'one collector adds them, the other nothing')
  assert.equal(at!.pieces.length, 2)
  assert.ok(spent !== undefined && !at!.pieces.includes(spent), 'the spent one stays spent')
  assert.deepEqual(at!.buying ?? [], [])
})

test('before, with unread messages still waiting, moves no mark: they stay unread, and the next read gives them all', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'm1')
  await wrote(bea, conversation, 2, 3)
  const name = await nameIn(conversation, ana)
  const listed = [{ profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: true, unread: 3, theirHandshake: false }]
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, listed)
  const last = (await readConversation(bea, conversation, {}, reachOf().reach)).messages.at(-1)!.number
  const back = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name, before: last })
  assert.deepEqual(back.messages.map((m) => [m.text, m.new]), [['m1', true], ['m2', true]], 'unread, and shown so')
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, listed, 'still listed, all three unread')
  const read = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.deepEqual(read.messages.map((m) => [m.text, m.new]), [['m1', true], ['m2', true], ['m3', true]])
})

test('a reply that only flags a conversation read before: where listing from the start fails, the place stays, and the next check lists it', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'Hello')
  const name = await nameIn(conversation, ana)
  await p.ok<Checked>('check_messages')
  await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [], 'read: off the list, its knock behind the place')
  await writeMessage(bea, conversation, { text: 'Still free?' }, {}, reachOf().reach)
  // The listing after the place gives the reply's flag alone; the one from the start, after 0, would find its conversation, and fails.
  const hits = tamper.hits
  tamper.now = { match: (method, url, body) => method === 'POST' && url === '/v1/knocks/list' && /"after":0[,}]/.test(body), how: 'fail' }
  assert.deepEqual(await p.ok<Checked>('check_messages'), { news: [], notChecked: [{ profile: 'market/ana', why: 'Not every host of this profile answered: what came in there shows at a later check.' }] })
  assert.equal(tamper.hits, hits + 1, 'the listing from the start was the one that failed')
  tamper.now = null
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [{ profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: false, unread: 1, theirHandshake: false }], 'the news kept')
})

test('a full list still answers: the oldest conversations go, and new news comes in', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const first = await started(bea, ana, 'Hello')
  // The list filled past its room with conversations that each open as the real one does: opened, each grows.
  const r = await p.row()
  try {
    await r.kept.change((k) => void (k.news[ana] = madeUp(700, host, first.key)))
    const full = (await r.kept.read()).news[ana]!
    assert.ok(full.length > 300 && full.length < 700, `the oldest went: ${full.length} stay`)
    assert.ok(r.locked().length <= MOST)

    const second = await started(bea, ana, 'Again')
    const one = await p.ok<Checked>('check_messages')
    assert.deepEqual(one.notChecked, [])
    assert.ok(one.news.some((n) => 'unread' in n), 'some opened, each grown')
    assert.equal(one.news.at(-1)!.conversation, await nameIn(second, ana), 'the new conversation listed, last')
    assert.ok(r.locked().length <= MOST, 'within its room')
    const two = await p.ok<Checked>('check_messages')
    assert.equal(two.news.at(-1)!.conversation, await nameIn(second, ana), 'and the next answers too')
    assert.ok(r.locked().length <= MOST)
  } finally {
    r.close()
  }
})

test('a conversation that fails to open goes to the back of the line: twenty that keep failing never hold up the next', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  // Twenty at a host that answers nothing.
  const dead = `http://127.0.0.1:${(files.address() as AddressInfo).port}`
  const r = await p.row()
  try {
    await r.kept.change((k) => void (k.news[ana] = madeUp(20, dead)))
  } finally {
    r.close()
  }
  const conversation = await started(bea, ana, 'Hello')
  const name = await nameIn(conversation, ana)
  const one = (await p.ok<Checked>('check_messages')).news
  assert.deepEqual(one[0], { profile: 'market/ana', conversation: name, notOpenedYet: true }, 'the twenty failed, and went behind it')
  assert.equal(one.filter((n) => 'notReadableNow' in n).length, 20)
  const two = (await p.ok<Checked>('check_messages')).news
  assert.deepEqual(two.find((n) => n.conversation === name), { profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: true, unread: 1, theirHandshake: false }, 'opened at the next check')
})

test('a conversation removed in the app leaves the list once read_conversation can no longer find it', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'Hello')
  const name = await nameIn(conversation, ana)
  assert.equal((await p.ok<Checked>('check_messages')).news.length, 1)
  // The person blocks it in the app: its knock removed at the host.
  const app = { ...(await writerAt(await mainKey(p.seed, 'market/ana'), host)), hosts: [host] }
  await removeKnock(app, await knockIdOf(conversation.key, ana), reachOf().reach)
  assert.equal((await p.ok<Checked>('check_messages')).news.length, 1, 'still listed: the list keeps its host and key')
  assert.match(await p.refused('read_conversation', { profile: 'market/ana', conversation: name }), /no conversation named/)
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [], 'off the list')
})

test('a message the host took is sent, even where writing the row after it fails', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(bea, ana, 'Hello')
  const name = await nameIn(conversation, ana)
  await drained(bea, conversation)
  // Once the pieces are bought, as one goes into the conversation, the person ends the connection: taking it out of the row then fails.
  const r = await p.row()
  try {
    tamper.now = {
      match: (method, url) => {
        if (method === 'POST' && url === '/credits/spend') r.remove()
        return false
      },
      how: 'fail',
    }
    assert.deepEqual(await p.ok('send_message', { profile: 'market/ana', conversation: name, text: LONG }), { sent: true, profile: 'market/ana', conversation: name })
    assert.equal(await lastText(bea, conversation), LONG)
  } finally {
    r.close()
  }
})

test('a short name names one conversation: where two start alike, the name is refused, and longer ones given', () => {
  const knocks = ['AbCdEfGh1234', 'AbCdEfGh5678', 'Zyxwvuts0000']
  assert.deepEqual([...namesOf(knocks).values()], ['AbCdEfGh1', 'AbCdEfGh5', 'Zyxwvuts'])
  assert.equal(knockNamed(knocks, 'Zyxwvuts'), 'Zyxwvuts0000')
  assert.equal(knockNamed(knocks, 'AbCdEfGh5'), 'AbCdEfGh5678')
  assert.throws(() => knockNamed(knocks, 'AbCdEfGh'), { message: 'More than one conversation of this profile is named "AbCdEfGh": name one by its longer name, "AbCdEfGh1", "AbCdEfGh5".' })
  assert.throws(() => knockNamed(knocks, 'AbCd'), /no conversation named "AbCd"/)
})

/** A row put in a new table as the app hands it over, its token given: the table, and the row as one call reads it. */
function aRow() {
  const dir = mkdtempSync(join(tmpdir(), 'forest-kept-'))
  const table = new Table(join(dir, 'connector.sqlite'))
  const id = randomBytes(16).toString('hex')
  const secret = randomBytes(32)
  const shared = [{ label: 'market/ana', folder: base58.encode(randomBytes(32)), hosts: ['https://host.forest.test'], id: randomBytes(16).toString('hex'), key: b64u.encode(randomBytes(32)) }]
  return {
    shared,
    async put() {
      assert.equal(table.put(randomBytes(32), Date.now() + 60_000, id, Date.now(), Date.now() + 60_000, randomBytes(32), await lockRow(id, secret, shared)), 'put')
      assert.ok(table.claim(id, Date.now()))
    },
    open: () => new RowKept(table, id, secret, shared),
    /** What the row keeps, written over as it is, for a row kept by an older connector. */
    write: async (kept: unknown) => assert.ok(table.rewrite(id, await lockRow(id, secret, shared, kept as never, MOST))),
    locked: () => table.get(id)!.locked,
    end() {
      table.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

test('the row: changes made at once are applied one after another, and all stay', async () => {
  const r = aRow()
  try {
    await r.put()
    const folder = r.shared[0]!.folder
    const row = r.open()
    await Promise.all([
      row.change((k) => void (k.cursors[folder] = { 'https://host.forest.test': 7 })),
      row.change((k) => void k.marks.push(['one', 3])),
      row.change((k) => void k.marks.push(['two', 4])),
    ])
    const kept = await r.open().read()
    assert.deepEqual(kept.cursors, { [folder]: { 'https://host.forest.test': 7 } })
    assert.deepEqual(kept.marks, [['one', 3], ['two', 4]])
  } finally {
    r.end()
  }
})

test('the row: marks that outgrow it go, the oldest first, and a piece is never dropped for one', async () => {
  const r = aRow()
  try {
    await r.put()
    const folder = r.shared[0]!.folder
    const piece = b64u.encode(randomBytes(354))
    await r.open().change((k) => void (k.credits[folder] = { 'https://host.forest.test': { pieces: [piece] } }))
    // Knock ids as long as real ones: 32 bytes in base58.
    const knock = (n: number) => base58.encode(createHash('sha256').update(String(n)).digest())
    const MARKS = 2_000
    for (let n = 0; n < MARKS; n += 200) await r.open().change((k) => void Array.from({ length: 200 }, (_, i) => k.marks.push([knock(n + i), n + i])))
    const kept = await r.open().read()
    assert.ok(r.locked().length <= MOST, 'within its room')
    assert.ok(kept.marks.length > 500 && kept.marks.length < MARKS, `some marks went: ${kept.marks.length} stay`)
    assert.deepEqual(kept.marks.at(-1), [knock(MARKS - 1), MARKS - 1], 'the newest stays')
    assert.deepEqual(kept.marks[0], [knock(MARKS - kept.marks.length), MARKS - kept.marks.length], 'the oldest went first')
    assert.deepEqual(kept.credits[folder], { 'https://host.forest.test': { pieces: [piece] } }, 'the piece stays')
  } finally {
    r.end()
  }
})

test('the row: a conversation opened before the row kept whether a handshake is held opens again at the next check, and the rest stays', async () => {
  const r = aRow()
  try {
    await r.put()
    const folder = r.shared[0]!.folder
    const [w] = madeUp(1, 'https://host.forest.test')
    await r.write({ cursors: {}, credits: {}, news: { [folder]: [{ ...w!, seen: { with: { label: 'market/bea', checks: ['face'] }, new: true, unread: 2 } }] }, marks: [['one', 3]], starts: {} })
    const kept = await r.open().read()
    assert.deepEqual(kept.news[folder], [w], 'kept as not opened yet')
    assert.deepEqual(kept.marks, [['one', 3]])
  } finally {
    r.end()
  }
})

test('no answer of any tool holds a folder id, a host or a key', () => {
  assert.ok(answers.length > 20, `answers kept: ${answers.length}`)
  for (const text of answers) {
    // The texts written in the tests aside: what is left is the connector's own.
    const own = text.replaceAll(DRAIN, '').replaceAll(LONG, '')
    for (const secret of secrets) assert.ok(!own.includes(secret), `${secret} in ${own}`)
    assert.ok(!/127\.0\.0\.1|localhost|https?:/.test(own), own)
    assert.ok(!/[A-Za-z0-9_-]{24,}/.test(own), `nothing as long as an id or a key: ${own}`)
  }
})
