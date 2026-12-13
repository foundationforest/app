// The connector's message tools (connector/messages.ts), against the host and the verifier on
// loopback: a person connects an AI app to a market profile, and other people's profiles write to
// it, as their app writes (inside/conversations.ts). Bea holds a face check: her market profile
// keeps a verification proof under the verifier's face key, made once here. Cal holds none. The AI
// app checks what came in, reads, and answers, paid from the profile's own credits.
//
// The host is reached through a proxy on loopback, its origin, which can lose the answer to one buy
// after the host took it. Every answer a tool gives is kept, and the last test checks that none holds
// a folder id, a host or a key. The row's own rules, two changes at once and marks that outgrow it,
// are tested on the table directly.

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

import { MOST, RowKept } from '../connector/kept.ts'
import type { News } from '../connector/messages.ts'
import { Table } from '../connector/table.ts'
import { lockRow } from '../inside/handoff.ts'
import {
  type AtHost,
  type Conversation,
  NeedsPieces,
  type Offer,
  type Speaker,
  balanceOf,
  keepSignatures,
  makeVerificationProofs,
  readConversation,
  readVerifier,
  startConversation,
  startFolder,
  writeMessage,
  writeStarted,
  writerAt,
} from '../inside/index.ts'
import { type Shelf, buyPieces } from '../inside/stock.ts'
import { aiApp, mcpClient, signIn, startConnector, stopAll } from './connecting.ts'
import { type Hosts, startHosts } from './host.ts'
import { VERIFIER_NAME, type Verifier, startVerifier, verifierSecret } from './verifier.ts'
import { checkEverySent, newMain, reachOf } from './world.ts'

const SETUP = new URL('../standard/verifiers/proof/verification/setup/', import.meta.url)
const FILES: Record<string, Uint8Array> = { '/verification.wasm': readFileSync(new URL('verification.wasm', SETUP)), '/verification.zkey': readFileSync(new URL('verification.zkey', SETUP)) }

/** A piece at the test host, in millionths. */
const PIECE = 50_000
/** What Bea writes to run a conversation's balance down, and what the AI app writes then: longer, so the balance left never pays for it. */
const DRAIN = 'x'.repeat(2_000)
const LONG = 'y'.repeat(2_500)

let hosts: Hosts
/** The host's origin: the proxy's. */
let host: string
let verifier: Verifier
let offer: Offer
let files: Server
let proxy: Server
/** Set, the next buy is sent on to the host, and its answer never comes back. */
const lose = { next: false, lost: 0 }
let bea: Speaker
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
  let upstream = ''
  proxy = createServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk as Buffer)
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !['host', 'connection', 'content-length', 'transfer-encoding'].includes(k))) as Record<string, string>
    const answer = await fetch(`${upstream}${req.url}`, { method: req.method!, headers, ...(chunks.length && { body: Buffer.concat(chunks) }) })
    const body = Buffer.from(await answer.arrayBuffer())
    if (lose.next && req.method === 'POST' && req.url === '/credits/buy') {
      lose.next = false
      lose.lost++
      return void req.socket.destroy()
    }
    const back = Object.fromEntries([...answer.headers].filter(([k]) => !['content-length', 'transfer-encoding', 'content-encoding', 'connection'].includes(k)))
    res.writeHead(answer.status, { ...back, 'content-length': String(body.length) }).end(body)
  })
  await new Promise<void>((done) => proxy.listen(0, '127.0.0.1', done))
  const origin = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`
  const secret = await verifierSecret()
  hosts = await startHosts(1, [secret.sponsor], [origin])
  upstream = hosts.urls[0]!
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
  const made = await makeVerificationProofs(b.seed, 'market/bea', [host], { setup: { wasm: `${setupAt}/verification.wasm`, zkey: `${setupAt}/verification.zkey` }, mark, profiles: [host] }, reachOf().reach)
  assert.deepEqual(made.made, [offer.face.key])
  bea = b.me
  cal = (await someone('market/cal')).me
})
after(async () => {
  // Checking a proof builds snarkjs's curve, and its threads: ended here, so the process can end.
  await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
  await verifier.stop()
  await hosts.stop()
  for (const server of [files, proxy]) {
    server.closeAllConnections()
    await new Promise((done) => server.close(done))
  }
})
afterEach(checkEverySent)
afterEach(stopAll)

/** A person who connects an AI app to their profiles `labels`, each with `credits` at the host, their Profiles folder there too: what the AI app calls with. */
async function person(labels = ['market/ana'], credits = 10) {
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
  const c = await startConnector(undefined, { verifierUrl: verifier.address, verifierName: VERIFIER_NAME })
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), seed, folders, [host])
  const folderOf = async (label: string) => folderIdOf((await mainKey(seed, label)).publicKey)
  secrets.push(...(await Promise.all(labels.map(folderOf))), ...connection.profiles.map((p) => p.key))

  /** One tool call, as the AI app makes it: its answer kept for the last test. */
  const call = async (name: string, args: Record<string, string> = {}) => {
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
  const ok = async <T>(name: string, args: Record<string, string> = {}): Promise<T> => {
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
  return { seed, folderOf, ok, refused, balance: async (label = labels[0]!) => balanceOf(await mainKey(seed, label), host) }
}

type Checked = { news: News[]; unreadable: unknown[]; notChecked: unknown[] }
type Read = { profile: string; conversation: string; with: { label: string | null; checks: string[] }; messages: Array<{ from: string; time: string; text?: string; place?: unknown; also?: string; new?: true }>; earlier: number; hidden: number }

/** A conversation `from` starts with the profile `to`, its first message `text`, paid with pieces bought here. */
async function started(from: Speaker, to: string, text: string): Promise<Conversation> {
  const { conversation } = await startConversation(from, { folder: to, hosts: [host] }, { text }, { [host]: await hosts.pieces(host, 4) }, reachOf().reach)
  secrets.push(b64u.encode(conversation.key), conversation.address)
  return conversation
}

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

/** The last message's text in the conversation, as `who` reads it. */
const lastText = async (who: Speaker, conversation: Conversation) => (await readConversation(who, conversation, {}, reachOf().reach)).messages.at(-1)?.shown.text

test('a new conversation shows once in check_messages, then not again; read_conversation gives its text, the other’s label and check, and names what it cannot show', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  assert.deepEqual(await p.ok<Checked>('check_messages'), { news: [], unreadable: [], notChecked: [] }, 'nothing yet')

  const conversation = await started(bea, ana, 'Hello Ana')
  const name = await nameIn(conversation, ana)
  const first = await p.ok<Checked>('check_messages')
  assert.deepEqual(first, { news: [{ profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: true, unread: 1 }], unreadable: [], notChecked: [] })
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [], 'shown once')
  assert.deepEqual((await p.ok<Checked>('check_messages', { profile: 'market/ana' })).news, [], 'by its label too')

  const read = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.deepEqual({ ...read, messages: read.messages.map(({ time, ...m }) => m) }, {
    profile: 'market/ana',
    conversation: name,
    with: { label: 'market/bea', checks: ['face'] },
    messages: [{ from: 'the other', text: 'Hello Ana', new: true }],
    earlier: 0,
    hidden: 0,
  })
  assert.ok(Math.abs(Date.parse(read.messages[0]!.time) - Date.now()) < 60_000, 'the host’s time, as ISO text')
  assert.equal((await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })).messages[0]!.new, undefined, 'read now')

  // A message with a place and a listing: the place shown, the listing only named, its folder id never.
  await writeMessage(bea, conversation, { text: 'This one', place: { lat: '51.5', lon: '-0.12', radiusKm: 2 }, listing: { folder: bea.folder, id: 'flat' } }, {}, reachOf().reach)
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [{ profile: 'market/ana', conversation: name, with: { label: 'market/bea', checks: ['face'] }, new: false, unread: 1 }])
  const again = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: name })
  assert.deepEqual(
    again.messages.map(({ time, ...m }) => m),
    [
      { from: 'the other', text: 'Hello Ana' },
      { from: 'the other', text: 'This one', place: { lat: '51.5', lon: '-0.12', radiusKm: 2 }, also: 'a listing: open the Forest app to see it', new: true },
    ],
  )

  // Names it does not know, in plain words.
  assert.match(await p.refused('read_conversation', { profile: 'market/ana', conversation: 'nothing1' }), /no conversation named "nothing1": check_messages names them/)
  assert.match(await p.refused('read_conversation', { profile: 'market/nobody', conversation: name }), /No profile shared with this connection is labelled "market\/nobody"/)
})

test('read_conversation hides the messages of a member with no check, and check_messages does not count them', async () => {
  const p = await person()
  const ana = await p.folderOf('market/ana')
  const conversation = await started(cal, ana, 'Buy my stuff')
  await writeMessage(cal, conversation, { text: 'Please' }, {}, reachOf().reach)
  assert.deepEqual(await p.ok<Checked>('check_messages'), { news: [], unreadable: [], notChecked: [] }, 'nothing came in from a member with a check')
  const read = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: await nameIn(conversation, ana) })
  assert.deepEqual(read.messages, [])
  assert.equal(read.hidden, 2)
  assert.deepEqual(read.with, { label: 'market/cal', checks: [] })
})

test('send_message arrives, and the other side reads it; the AI app’s own message is no news to it', async () => {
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
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [], 'its own message raised its flag: nothing unread')
  const read = await p.ok<Read>('read_conversation', { profile: 'market/ana', conversation: news!.conversation })
  assert.deepEqual(read.messages.map((m) => [m.from, m.text]), [['the other', 'Is the flat free?'], ['this profile', 'Yes, from Monday.']])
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
  assert.equal(said, 'This profile is out of credits: the person adds some in the Forest app, then the message can be sent. Nothing was sent.')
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

  lose.next = true
  const said = await p.refused('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(lose.lost, 1, 'the host took the buy; its answer never came')
  assert.equal(said, 'A host did not answer as it should, and nothing was lost: try again later.')
  assert.equal(await lastText(bea, conversation), DRAIN, 'nothing sent')
  assert.equal(await p.balance(), before - 3 * PIECE, 'the host took the credits')

  await p.ok('send_message', { profile: 'market/ana', conversation: name, text: LONG })
  assert.equal(await lastText(bea, conversation), LONG)
  assert.equal(await p.balance(), before - 3 * PIECE, 'the same buy sent again, its pieces collected: the credits taken once')
})

test('two calls at once each keep their change to the row', async () => {
  const p = await person(['market/ana', 'market/ann'])
  await started(bea, await p.folderOf('market/ana'), 'To Ana')
  await started(bea, await p.folderOf('market/ann'), 'To Ann')
  const [one, two] = await Promise.all([p.ok<Checked>('check_messages', { profile: 'market/ana' }), p.ok<Checked>('check_messages', { profile: 'market/ann' })])
  assert.deepEqual([one!.news.length, two!.news.length], [1, 1])
  assert.deepEqual((await p.ok<Checked>('check_messages')).news, [], 'both places kept: neither conversation shows again')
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
      assert.equal(table.put(randomBytes(32), Date.now() + 60_000, id, Date.now() + 60_000, randomBytes(32), await lockRow(id, secret, shared)), 'put')
      assert.ok(table.claim(id, Date.now()))
    },
    open: () => new RowKept(table, id, secret, shared),
    locked: () => table.get(id)!.locked,
    end() {
      table.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

test('the row: two changes at once both stay, as each is applied again over what the other wrote', async () => {
  const r = aRow()
  try {
    await r.put()
    const folder = r.shared[0]!.folder
    await Promise.all([
      r.open().change((k) => void (k.cursors[folder] = { 'https://host.forest.test': 7 })),
      r.open().change((k) => void k.marks.push(['one', 3])),
      r.open().change((k) => void k.marks.push(['two', 4])),
    ])
    const kept = await r.open().read()
    assert.deepEqual(kept.cursors, { [folder]: { 'https://host.forest.test': 7 } })
    assert.deepEqual([...kept.marks].sort(), [['one', 3], ['two', 4]])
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
