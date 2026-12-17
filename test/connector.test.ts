// The connector (connector/) with the inside's connecting (inside/connections.ts), against the host
// on loopback and a stand-in AI app: a loopback server with its client document. The AI app's side
// of the sign-in is done by hand, as the MCP specification's authorization flow has it (test/connecting.ts), and once by
// the MCP SDK's own client, start to end; its MCP calls go through that client, in both the
// 2026-07-28 protocol and the older one. After each test, every profile entry the inside sent goes
// through the standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf, startOf } from '@foundationforest/hosts'
import { mainKey, newSeed } from '@foundationforest/keys'
import { Client, type OAuthClientProvider, StreamableHTTPClientTransport, UnauthorizedError } from '@modelcontextprotocol/client'
import { base64urlnopad as b64u } from '@scure/base'

import { MOST } from '../connector/kept.ts'
import { SWEEP_MS, TABLE_FILE, createConnector } from '../connector/server.ts'
import { Table } from '../connector/table.ts'
import { CODE_MS, keysOf, signRequest } from '../connector/tokens.ts'
import { ON_THE_TEST_NETWORK, TEST_NETWORK } from '../connector/test-network.ts'
import { type ProfileNow, instructionsOf } from '../connector/tools.ts'
import { inTurnOf } from '../connector/turns.ts'
import { lockRow, openRow } from '../inside/handoff.ts'
import { HIDDEN } from '../screens/hidden.ts'
import {
  type Connection,
  type Listed,
  MAX_SHARED,
  NotAnswered,
  NotConnected,
  NotHanded,
  type Reach,
  RequestExpired,
  RequestRefused,
  UntrustedConnector,
  closeFolder,
  connect,
  endConnection,
  endHandedKey,
  keyOf,
  listConnections,
  shareProfiles,
  startAgain,
  startFolder,
  writeStarted,
} from '../inside/index.ts'
import { APP_URL, type AiApp, type Started, aiApp, authorize, mcpClient, pkce, redeem, signIn as signInWith, startConnector, stopAll } from './connecting.ts'
import { type Hosts, startHosts } from './host.ts'
import { checkEverySent, entriesSent, newMain, reachOf } from './world.ts'

let hosts: Hosts
let h1: string, h2: string
before(async () => {
  hosts = await startHosts(2)
  ;[h1, h2] = hosts.origins as [string, string]
})
after(() => hosts.stop())
afterEach(checkEverySent)
afterEach(stopAll)

const DAY_MS = 86_400_000

/** A person: their seed, their Profiles folder at h1, and `labels`, each a profile started at `at` and listed as started. */
async function person(labels = ['tutoring/tutor', 'cooking/cook'], at: string[] = [h2]) {
  const seed = newSeed()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 100, [h1])
  await startFolder(profiles, '', { hosts: [h1] }, reachOf().reach)
  const folders: Listed[] = []
  const starts = new Map<string, number>()
  for (const label of labels) {
    const main = await newMain(label, seed)
    await hosts.gift(folderIdOf(main.publicKey), 100, at)
    starts.set(label, startOf((await startFolder(main, label, { hosts: at }, reachOf().reach)).profile.fields.body))
    folders.push({ label, hosts: at })
  }
  await writeStarted(seed, folders, [h1], reachOf().reach)
  return {
    seed,
    folders,
    profilesFolder: folderIdOf(profiles.publicKey),
    folderOf: async (label: string) => folderIdOf((await mainKey(seed, label)).publicKey),
    /** The profile's handed key of `count`, in the life its folder started here. */
    handed: async (label: string, count: number) => keyOf((await mainKey(seed, label)).secret, 'handed', starts.get(label)!, count),
  }
}
type Person = Awaited<ReturnType<typeof person>>

/** The app connects `folders` for `request`, trusting the connector `c`, the Profiles folder at `profilesHosts`. */
const connectAt = (c: Started, p: Person, request: string, folders: readonly Listed[], reach: Reach = reachOf().reach, profilesHosts = [h1]) =>
  connect(p.seed, { request, trusted: [c.origin], folders, hosts: profilesHosts }, reach)

/** A whole sign-in for `p`, their Profiles folder at h1 (connecting.ts). */
const signIn = (c: Started, ai: AiApp, p: Person, folders: readonly Listed[], reach: Reach = reachOf().reach) => signInWith(c, ai, p.seed, folders, [h1], reach)

/** list_my_profiles, called with `token`. */
async function listMine(c: Started, token: string, modern = true): Promise<ProfileNow[]> {
  const client = await mcpClient(c, token, modern)
  try {
    return ((await client.callTool({ name: 'list_my_profiles', arguments: {} })).structuredContent as { profiles: ProfileNow[] }).profiles
  } finally {
    await client.close()
  }
}

/** An MCP request as raw HTTP, with `token` if given: what the connector answers before any MCP. */
function rawCall(c: Started, token?: string): Promise<Response> {
  return fetch(`${c.origin}/`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  })
}

/** A row as the app hands one over, made up: right in form, its locked part one page. */
const madeUpRow = (request: string) => ({ request, row: randomBytes(16).toString('hex'), secret: b64u.encode(randomBytes(32)), locked: b64u.encode(randomBytes(4_096)) })
const postJson = (c: Started, path: string, body: unknown) => fetch(`${c.origin}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

const both = (started: boolean, keyCounts: boolean) => [
  { label: 'tutoring/tutor', started, keyCounts },
  { label: 'cooking/cook', started, keyCounts },
]

test('an AI app signs in, the person picks two profiles, it lists them, and once the connection ends its next call answers 401', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const p = await person()

  // No token: the challenge, naming the resource's metadata, which names the connector as its own authorization server.
  const none = await rawCall(c)
  assert.equal(none.status, 401)
  assert.equal(none.headers.get('www-authenticate'), `Bearer resource_metadata="${c.origin}/.well-known/oauth-protected-resource"`)
  const resource = (await (await fetch(`${c.origin}/.well-known/oauth-protected-resource`)).json()) as Record<string, unknown>
  assert.equal(resource.resource, c.origin)
  assert.deepEqual(resource.authorization_servers, [c.origin])
  const server = (await (await fetch(`${c.origin}/.well-known/oauth-authorization-server`)).json()) as Record<string, unknown>
  assert.equal(server.issuer, c.origin)
  assert.deepEqual(server.code_challenge_methods_supported, ['S256'])
  assert.deepEqual(server.token_endpoint_auth_methods_supported, ['none'])
  assert.equal(server.client_id_metadata_document_supported, true)
  assert.equal(server.authorization_response_iss_parameter_supported, true)
  assert.equal(server.registration_endpoint, undefined)

  const { token, connection } = await signIn(c, ai, p, p.folders)
  assert.deepEqual(
    connection.profiles,
    await Promise.all(p.folders.map(async (f) => ({ label: f.label, key: (await p.handed(f.label, 1)).id, hosts: [h2] }))),
    'each profile handed its spare, its hosts kept',
  )
  assert.deepEqual(await listConnections(p.seed, [h1], reachOf().reach), { connections: [connection], unread: [] }, 'any device lists the connection')

  // The fifteen tools, each with its title and all four hints; then the first, in the 2026-07-28 protocol and the older one.
  const client = await mcpClient(c, token)
  const { tools } = await client.listTools()
  await client.close()
  assert.deepEqual(
    tools.map((t) => [t.name, t.title, t.annotations]),
    [
      ['list_my_profiles', 'List my profiles', { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }],
      ['check_messages', 'Check messages', { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false }],
      ['read_conversation', 'Read a conversation', { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false }],
      ['send_message', 'Send a message', { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }],
      ['list_markets', 'List markets', { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }],
      ['search_listings', 'Search listings', { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }],
      ['read_listing', 'Read a listing', { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }],
      ['find_places', 'Find places', { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }],
      ['read_profile', 'Read a profile', { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }],
      ['read_reviews', 'Read reviews', { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }],
      ['my_listings', 'My listings', { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }],
      ['post_listing', 'Post a listing', { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }],
      ['change_listing', 'Change a listing', { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true }],
      ['remove_listing', 'Remove a listing', { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true }],
      ['start_conversation', 'Start a conversation', { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }],
    ],
  )
  assert.ok(tools.every((t) => t.description && t.description.length > 0))
  assert.deepEqual(await listMine(c, token), both(true, true))
  assert.deepEqual(await listMine(c, token, false), both(true, true))

  const ended = await endConnection(p.seed, connection.id, [h1], reachOf().reach)
  assert.deepEqual(ended, {
    connector: 'ended',
    profiles: [
      { label: 'tutoring/tutor', key: 'ended' },
      { label: 'cooking/cook', key: 'ended' },
    ],
    removed: true,
    unread: [],
  })
  assert.deepEqual((await listConnections(p.seed, [h1], reachOf().reach)).connections, [])
  const after = await rawCall(c, token)
  assert.equal(after.status, 401)
  assert.equal(after.headers.get('www-authenticate'), `Bearer resource_metadata="${c.origin}/.well-known/oauth-protected-resource", error="invalid_token"`)
  await assert.rejects(listMine(c, token))
})

test('on the test network the instructions start with where the AI is and what to do first, and no tool names a handshake, a report, a connection or a proof; at the real launch they say all they said before', async () => {
  // Words that name what the test network leaves out; "this connection" and "connect again" are the AI app's own.
  const leftOut = /handshake|\breports?\b|judgment|\bproofs?\b|\ba connect\b|\bconnections\b|connected with/i
  for (const testNetwork of [true, false]) {
    const c = await startConnector(undefined, { testNetwork })
    const p = await person()
    const { token } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
    for (const modern of [true, false]) {
      const client = await mcpClient(c, token, modern)
      const instructions = client.getInstructions()
      const { tools } = await client.listTools()
      await client.close()
      const protocol = modern ? '2026-07-28' : 'with initialize'
      assert.equal(instructions, instructionsOf(testNetwork), protocol)
      const said = (name: string) => tools.find((t) => t.name === name)!.description!
      if (testNetwork) {
        assert.ok(instructions!.startsWith(ON_THE_TEST_NETWORK), `the test network's part first, ${protocol}`)
        for (const words of [
          'This is Forest’s test network: everything in it is deleted before the real launch.',
          'Anything marked (test), a listing, a message or a review, is made up, and so is the person behind it.',
          'A test person may already have written to the person’s new market profile; test people answer only where they wrote first, and only once.',
          'When the person asks for help, first check their messages and help them answer, then search offers near them (ask where they are if you do not know), then suggest something they could post.',
          'This connection cannot do the face check or give the person’s handshake: for a review of the person to count, they write once in that conversation in the Forest app.',
        ])
          assert.ok(instructions!.includes(words), words)
        assert.ok(instructions!.slice(0, 512).includes('suggest something they could post.'), 'what to do first, within the 512 characters ChatGPT reads')
        assert.equal(instructions!.slice(ON_THE_TEST_NETWORK.length).match(leftOut), null, 'the rest names none of what is left out')
        for (const t of tools) assert.equal(t.description!.match(leftOut), null, `${t.name}: ${t.description}`)
        assert.match(said('read_reviews'), /No tool writes a review: the person writes theirs in the Forest app/)
      } else {
        assert.ok(!instructions!.includes('test network'), 'no test network at the real launch')
        assert.match(instructions!, /No tool gives a handshake or writes a review or a report/)
        assert.match(said('check_messages'), /theirHandshake says whether this profile holds a handshake/)
        assert.match(said('read_conversation'), /A listing, handshake, proof or connect in a message is only named/)
        assert.match(said('read_profile'), /For a People profile, also connections/)
        assert.match(said('read_reviews'), /with how many reports about it count/)
        assert.match(said('search_listings'), /from the people connected with the person and the reports about them/)
      }
    }
  }
  assert.equal(TEST_NETWORK, HIDDEN.size > 0, 'one switch: the screens’ list')
})

test('the MCP SDK’s own client signs in, start to end: from the 401 to the metadata, the browser sent to sign in, the code and its iss taken back, the token, then the tool', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const p = await person(['tutoring/tutor'])
  // The SDK takes a client document's address only over https: the stand-in's is on loopback, so it is given as the client's id, as the SDK keeps one.
  const kept: { verifier?: string; tokens?: Parameters<OAuthClientProvider['saveTokens']>[0]; sentTo?: URL; discovery?: Parameters<NonNullable<OAuthClientProvider['saveDiscoveryState']>>[0] } = {}
  const provider: OAuthClientProvider = {
    get redirectUrl() {
      return ai.redirect
    },
    get clientMetadata() {
      return { client_name: ai.name, redirect_uris: [ai.redirect], token_endpoint_auth_method: 'none', grant_types: ['authorization_code'], response_types: ['code'] }
    },
    clientInformation: () => ({ client_id: ai.id }),
    tokens: () => kept.tokens,
    saveTokens: (tokens) => void (kept.tokens = tokens),
    redirectToAuthorization: (url) => void (kept.sentTo = url),
    saveCodeVerifier: (verifier) => void (kept.verifier = verifier),
    codeVerifier: () => kept.verifier!,
    saveDiscoveryState: (state) => void (kept.discovery = state),
    discoveryState: () => kept.discovery,
  }
  const at = new URL(`${c.origin}/`)
  const first = new StreamableHTTPClientTransport(at, { authProvider: provider })
  await assert.rejects(new Client({ name: 'stand-in', version: '1.0.0' }).connect(first), UnauthorizedError)
  assert.equal(`${kept.sentTo!.origin}${kept.sentTo!.pathname}`, `${c.origin}/authorize`)

  // The browser: to /authorize, on to the app's connect page, where the person connects; back with the code.
  const res = await fetch(kept.sentTo!, { redirect: 'manual' })
  const request = new URL(res.headers.get('location')!).searchParams.get('request')!
  const { redirect } = await connectAt(c, p, request, p.folders)
  const back = new URL(redirect)
  await first.finishAuth(back.searchParams.get('code')!, back.searchParams.get('iss') ?? undefined)
  assert.equal(kept.tokens?.token_type, 'Bearer')

  const client = new Client({ name: 'stand-in', version: '1.0.0' })
  await client.connect(new StreamableHTTPClientTransport(at, { authProvider: provider }))
  try {
    const called = await client.callTool({ name: 'list_my_profiles', arguments: {} })
    assert.deepEqual((called.structuredContent as { profiles: ProfileNow[] }).profiles, [{ label: 'tutoring/tutor', started: true, keyCounts: true }])
  } finally {
    await client.close()
  }
})

test('list_my_profiles reads each profile fresh from its hosts; once no key it shares counts, every host having answered, the row goes and the call answers 401', async () => {
  const c = await startConnector()
  const p = await person()
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
  await endHandedKey(await mainKey(p.seed, 'tutoring/tutor'), connection.profiles[0]!.key, [h2], reachOf().reach)
  assert.deepEqual(await listMine(c, token), [
    { label: 'tutoring/tutor', started: true, keyCounts: false },
    { label: 'cooking/cook', started: true, keyCounts: true },
  ])
  assert.equal(c.rows(), 1)
  await closeFolder(await mainKey(p.seed, 'cooking/cook'), [h2], reachOf().reach)
  await assert.rejects(listMine(c, token), /401|invalid_token|Unauthorized/i)
  assert.equal(c.rows(), 0, 'the connector deleted the row itself')
  const after = await rawCall(c, token)
  assert.equal(after.status, 401)
  assert.match(after.headers.get('www-authenticate')!, /error="invalid_token"/)
  const ended = await endConnection(p.seed, connection.id, [h1], reachOf().reach)
  assert.deepEqual(ended, {
    connector: 'gone',
    profiles: [
      { label: 'tutoring/tutor', key: 'was ended' },
      { label: 'cooking/cook', key: 'was ended' },
    ],
    removed: true,
    unread: [],
  })
})

test('ending with the connector silent ends the keys and keeps the record, marked; the AI app’s next call answers 401, and ending is finished later', async () => {
  const c = await startConnector()
  const p = await person(['tutoring/tutor'])
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
  const silent = reachOf()
  silent.down.add(c.origin)
  assert.deepEqual(await endConnection(p.seed, connection.id, [h1], silent.reach), {
    connector: 'unanswered',
    profiles: [{ label: 'tutoring/tutor', key: 'ended' }],
    removed: false,
    unread: [],
  })
  assert.deepEqual((await listConnections(p.seed, [h1], reachOf().reach)).connections, [{ ...connection, ended: true }], 'the record stays, marked as ended')
  await assert.rejects(listMine(c, token), 'its key counts no more: the connector heals itself')
  assert.equal(c.rows(), 0)
  assert.equal((await rawCall(c, token)).status, 401)
  assert.deepEqual(await endConnection(p.seed, connection.id, [h1], reachOf().reach), {
    connector: 'gone',
    profiles: [{ label: 'tutoring/tutor', key: 'was ended' }],
    removed: true,
    unread: [],
  })
  assert.deepEqual((await listConnections(p.seed, [h1], reachOf().reach)).connections, [])
})

test('ending with the Profiles folder’s host gone quiet once the record is marked: nothing is thrown as if nothing had been written. What was done is given, the row gone and the key ended, and why the record stays; ending again removes it', async () => {
  const c = await startConnector()
  const p = await person(['tutoring/tutor'])
  const { connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
  const { reach } = reachOf()
  let marked = false
  const quiet: Reach = {
    fetch: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      if (marked && url.origin === h1) throw new TypeError(`${url.origin} does not answer`)
      const res = await reach.fetch!(input, init)
      if (url.origin === h1 && url.pathname === '/v1/entries' && init?.method === 'POST') marked = true
      return res
    },
  }
  const { notRemoved, ...ended } = await endConnection(p.seed, connection.id, [h1], quiet)
  assert.deepEqual(ended, { connector: 'ended', profiles: [{ label: 'tutoring/tutor', key: 'ended' }], removed: false, unread: [] })
  assert.match(notRemoved!, /did not answer$/)
  assert.doesNotMatch(notRemoved!, /Nothing was written/)
  assert.equal(c.rows(), 0, 'the connector deleted the row')
  assert.deepEqual((await listConnections(p.seed, [h1], reachOf().reach)).connections, [{ ...connection, ended: true }], 'the record stays, marked as ended')
  assert.deepEqual(await endConnection(p.seed, connection.id, [h1], reachOf().reach), {
    connector: 'gone',
    profiles: [{ label: 'tutoring/tutor', key: 'was ended' }],
    removed: true,
    unread: [],
  })
})

test('the table’s file holds no access key, label, folder id, host or secret in the clear, is its own user’s alone, its rows padded, and a row ended leaves nothing of itself', async () => {
  const c = await startConnector()
  const p = await person()
  const { connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
  const files = () => readdirSync(c.dataDir).map((name) => readFileSync(join(c.dataDir, name)))
  const found = (bytes: Uint8Array | string) => files().some((file) => file.includes(typeof bytes === 'string' ? Buffer.from(bytes) : Buffer.from(bytes)))
  assert.ok(found(connection.row), 'the row’s id is there: a token finds its row by it')
  const clear: Array<Uint8Array | string> = [connection.secret, b64u.decode(connection.secret), h2]
  for (const f of p.folders) {
    const key = await p.handed(f.label, 1)
    clear.push(f.label, await p.folderOf(f.label), key.id, key.key.secret, b64u.encode(key.key.secret))
  }
  for (const bytes of clear) assert.ok(!found(bytes), `${typeof bytes === 'string' ? bytes : b64u.encode(bytes)} is not in the clear`)
  for (const name of readdirSync(c.dataDir)) assert.equal(statSync(join(c.dataDir, name)).mode & 0o777, 0o600, `${name} is the connector's user's alone`)
  assert.equal(statSync(c.dataDir).mode & 0o777, 0o700)

  const table = new Table(join(c.dataDir, TABLE_FILE))
  const locked = table.get(connection.row)!.locked
  table.close()
  assert.equal(locked.length, 4_096, 'two profiles fill one page, as one would')
  // A page of it does not fit in one of SQLite's pages: its start and its end are each found whole.
  const pieces = [locked.subarray(0, 128), locked.subarray(-128)]
  assert.ok(pieces.every(found))
  assert.equal((await endConnection(p.seed, connection.id, [h1], reachOf().reach)).connector, 'ended')
  assert.ok(!pieces.some(found), 'secure_delete overwrote it')
  assert.ok(!found(connection.row))
})

test('connecting with a free spare sends no write to that profile’s hosts', async () => {
  const c = await startConnector()
  const p = await person()
  const { reach, sent } = reachOf()
  const { connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders, reach)
  const atProfiles = sent.filter((r) => r.host === h2)
  assert.ok(atProfiles.length >= 2, 'each profile is read')
  assert.deepEqual(
    atProfiles.filter((r) => r.path !== '/v1/folder'),
    [],
    'and nothing else',
  )
  assert.deepEqual(
    entriesSent(sent).map((e) => [e.fields.folder, e.fields.path]),
    [[p.profilesFolder, `connection/${connection.id}`]],
    'the one entry written is the record, in the Profiles folder',
  )
})

test('two AI apps on one profile hold two different keys, and ending one leaves the other working', async () => {
  const c = await startConnector()
  const first = await aiApp('First')
  const second = await aiApp('Second')
  const p = await person(['tutoring/tutor'])
  const tutor = await p.folderOf('tutoring/tutor')
  const one = await signIn(c, first, p, p.folders)
  const { reach, sent } = reachOf()
  const two = await signIn(c, second, p, p.folders, reach)
  assert.equal(one.connection.profiles[0]!.key, (await p.handed('tutoring/tutor', 1)).id)
  assert.equal(two.connection.profiles[0]!.key, (await p.handed('tutoring/tutor', 2)).id)
  assert.equal(entriesSent(sent).filter((e) => e.fields.folder === tutor).length, 1, 'its spare handed out, the next one was listed first: one profile entry')

  const counts = [{ label: 'tutoring/tutor', started: true, keyCounts: true }]
  assert.deepEqual(await listMine(c, one.token), counts)
  assert.deepEqual(await listMine(c, two.token), counts)
  await endConnection(p.seed, one.connection.id, [h1], reachOf().reach)
  assert.equal((await rawCall(c, one.token)).status, 401)
  assert.deepEqual(await listMine(c, two.token), counts)
  assert.deepEqual(
    (await listConnections(p.seed, [h1], reachOf().reach)).connections.map((x) => x.id),
    [two.connection.id],
  )

  // Ending listed the next spare, handed 3: free, so the next connection writes nothing at the profile's hosts.
  const third = reachOf()
  const three = await signIn(c, first, p, p.folders, third.reach)
  assert.equal(three.connection.profiles[0]!.key, (await p.handed('tutoring/tutor', 3)).id)
  assert.deepEqual(
    third.sent.filter((r) => r.host === h2 && r.path !== '/v1/folder'),
    [],
  )
})

/** `reach`, but the connector's answer to /share is lost: the request reaches it, and the app hears nothing. */
const losingShare = (reach: Reach): Reach => ({
  fetch: async (input, init) => {
    const res = await reach.fetch!(input, init)
    if (new URL(String(input)).pathname !== '/share') return res
    await res.body?.cancel()
    throw new TypeError('the answer was lost')
  },
})

/** The profiles the row of `connection` shares, and what it keeps, as the connector's table holds them. */
async function rowOf(c: Started, connection: Connection) {
  const table = new Table(join(c.dataDir, TABLE_FILE))
  try {
    return await openRow(connection.row, b64u.decode(connection.secret), table.get(connection.row)!.locked)
  } finally {
    table.close()
  }
}

test('a profile taken off: the record says so first, then the connector takes the list, then its key ends; the AI app’s next call no longer has it, and the other profile is untouched', async () => {
  const c = await startConnector()
  const p = await person()
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
  const [tutor, cook] = connection.profiles
  const { reach, sent } = reachOf()
  const changed = await shareProfiles(p.seed, connection.id, [p.folders[1]!], [h1], reach)
  const now = { ...connection, profiles: [cook!] }
  assert.deepEqual(changed, { changed: { connector: 'shared', takenOff: [{ label: 'tutoring/tutor', key: 'ended' }], finished: true, connection: now, unread: [] } })
  assert.deepEqual(
    sent.filter((r) => r.method === 'POST' && r.path !== '/v1/folder').map((r) => `${r.host}${r.path}`),
    [`${h1}/v1/entries`, `${c.origin}/share`, `${h2}/v1/entries`, `${h1}/v1/entries`],
    'the record, marked; the list, to the connector; the key, ended; the record, plain',
  )
  const cookFolder = await p.folderOf('cooking/cook')
  assert.deepEqual(entriesSent(sent).filter((e) => e.fields.folder === cookFolder), [], 'nothing written at the profile that stays')
  assert.deepEqual(await listMine(c, token), [{ label: 'cooking/cook', started: true, keyCounts: true }])
  await assert.rejects(endHandedKey(await mainKey(p.seed, 'tutoring/tutor'), tutor!.key, [h2], reachOf().reach), NotHanded, 'its key is ended')
  assert.deepEqual((await listConnections(p.seed, [h1], reachOf().reach)).connections, [now])
})

test('a change whose answer from the connector was lost is finished later, once: the same key for the profile added, no spare listed again, and then nothing left to do', async () => {
  const c = await startConnector()
  const p = await person()
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), p, [p.folders[0]!])
  const cut = await shareProfiles(p.seed, connection.id, p.folders, [h1], losingShare(reachOf().reach))
  const marked = { ...connection, profiles: [...connection.profiles, { label: 'cooking/cook', key: (await p.handed('cooking/cook', 1)).id, hosts: [h2] }], changing: true }
  assert.deepEqual(cut, { changed: { connector: 'unanswered', takenOff: [], finished: false, connection: marked, unread: [] } })
  assert.deepEqual((await listConnections(p.seed, [h1], reachOf().reach)).connections, [marked], 'the record stays marked')
  assert.deepEqual(await listMine(c, token), both(true, true), 'the connector took the list: the AI app has the profile added already')

  const again = reachOf()
  const done = await shareProfiles(p.seed, connection.id, p.folders, [h1], again.reach)
  assert.deepEqual(done, { changed: { connector: 'shared', takenOff: [], finished: true, connection: { ...marked, changing: false }, unread: [] } })
  assert.deepEqual(
    entriesSent(again.sent).map((e) => [e.fields.folder, e.fields.path]),
    [[p.profilesFolder, `connection/${connection.id}`]],
    'the same keys: nothing written but the record',
  )
  assert.deepEqual(await listMine(c, token), both(true, true))

  const third = reachOf()
  assert.deepEqual(await shareProfiles(p.seed, connection.id, p.folders, [h1], third.reach), {
    changed: { connector: 'unchanged', takenOff: [], finished: true, connection: { ...marked, changing: false }, unread: [] },
  })
  assert.deepEqual(entriesSent(third.sent), [], 'nothing written')
  assert.deepEqual(third.sent.filter((r) => r.host === c.origin), [], 'and the connector not asked')
})

test('with the connector silent, a profile taken off loses its key at once: the AI app keeps the old list, that key no longer counting, until the change is finished', async () => {
  const c = await startConnector()
  const p = await person()
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
  const silent = reachOf()
  silent.down.add(c.origin)
  const cut = await shareProfiles(p.seed, connection.id, [p.folders[1]!], [h1], silent.reach)
  const marked = { ...connection, profiles: [connection.profiles[1]!], changing: true }
  assert.deepEqual(cut, { changed: { connector: 'unanswered', takenOff: [{ label: 'tutoring/tutor', key: 'ended' }], finished: false, connection: marked, unread: [] } })
  assert.deepEqual(await listMine(c, token), [
    { label: 'tutoring/tutor', started: true, keyCounts: false },
    { label: 'cooking/cook', started: true, keyCounts: true },
  ])
  const done = await shareProfiles(p.seed, connection.id, [p.folders[1]!], [h1], reachOf().reach)
  assert.deepEqual(done, { changed: { connector: 'shared', takenOff: [], finished: true, connection: { ...marked, changing: false }, unread: [] } })
  assert.deepEqual(await listMine(c, token), [{ label: 'cooking/cook', started: true, keyCounts: true }])
})

test('with the connector silent, swapping every profile the AI app holds ends its keys: its next call finds none counting and the row goes, so the change finds it gone, and the person connects again', async () => {
  const c = await startConnector()
  const p = await person()
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), p, [p.folders[0]!])
  const silent = reachOf()
  silent.down.add(c.origin)
  const cut = await shareProfiles(p.seed, connection.id, [p.folders[1]!], [h1], silent.reach)
  assert.ok('changed' in cut && cut.changed.connector === 'unanswered' && !cut.changed.finished)
  await assert.rejects(listMine(c, token))
  assert.equal(c.rows(), 0)
  const done = await shareProfiles(p.seed, connection.id, [p.folders[1]!], [h1], reachOf().reach)
  assert.ok('changed' in done)
  assert.deepEqual([done.changed.connector, done.changed.finished, done.changed.connection.changing], ['gone', true, false])
})

test('a profile closed and started again while connected: the same list hands it a new key, and the AI app can use it again', async () => {
  const c = await startConnector()
  const p = await person()
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
  const tutor = await mainKey(p.seed, 'tutoring/tutor')
  await closeFolder(tutor, [h2], reachOf().reach)
  await startAgain(tutor, 'tutoring/tutor', [h2], reachOf().reach)
  assert.deepEqual(await listMine(c, token), [
    { label: 'tutoring/tutor', started: true, keyCounts: false },
    { label: 'cooking/cook', started: true, keyCounts: true },
  ])
  const changed = await shareProfiles(p.seed, connection.id, p.folders, [h1], reachOf().reach)
  assert.ok('changed' in changed)
  assert.deepEqual([changed.changed.connector, changed.changed.finished, changed.changed.takenOff], ['shared', true, [{ label: 'tutoring/tutor', key: 'was ended' }]])
  const [tutorNow, cookNow] = changed.changed.connection.profiles
  assert.notEqual(tutorNow!.key, connection.profiles[0]!.key, 'a key of the folder’s new life')
  assert.equal(cookNow!.key, connection.profiles[1]!.key, 'the other profile keeps its key')
  assert.deepEqual(await listMine(c, token), both(true, true))
})

test('/share is refused without the row’s secret, for a row not here, with profiles not locked for that row or named twice, and from another origin; the row stays as it was', async () => {
  const c = await startConnector()
  const p = await person()
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
  const other = await signIn(c, await aiApp('Other'), p, [p.folders[0]!])
  const { shared } = await rowOf(c, connection)
  const secret = b64u.decode(connection.secret)
  const lockedFor = async (list: typeof shared) => b64u.encode(await lockRow(connection.row, secret, list))
  const one = await lockedFor([shared[1]!])
  const refusal = async (res: Response) => [res.status, ((await res.json()) as { error: string }).error]

  assert.deepEqual(await refusal(await postJson(c, '/share', { row: connection.row, secret: b64u.encode(randomBytes(32)), locked: one })), [403, 'not_yours'])
  assert.deepEqual(await refusal(await postJson(c, '/share', { row: randomBytes(16).toString('hex'), secret: connection.secret, locked: one })), [404, 'gone'])
  const othersLocked = b64u.encode(await lockRow(other.connection.row, b64u.decode(other.connection.secret), [shared[0]!]))
  assert.deepEqual(await refusal(await postJson(c, '/share', { row: connection.row, secret: connection.secret, locked: othersLocked })), [400, 'bad_row'])
  assert.deepEqual(await refusal(await postJson(c, '/share', { row: connection.row, secret: connection.secret, locked: await lockedFor([shared[1]!, shared[1]!]) })), [400, 'bad_row'])
  assert.deepEqual(await refusal(await postJson(c, '/share', { row: connection.row, secret: connection.secret })), [400, 'bad_row'])
  const elsewhere = await fetch(`${c.origin}/share`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://elsewhere.test' },
    body: JSON.stringify({ row: connection.row, secret: connection.secret, locked: one }),
  })
  assert.deepEqual(await refusal(elsewhere), [403, 'not_the_app'])
  assert.deepEqual(await listMine(c, token), both(true, true), 'the row is as it was')

  const taken = await postJson(c, '/share', { row: connection.row, secret: connection.secret, locked: one })
  assert.deepEqual([taken.status, await taken.json()], [200, { shared: true }])
  assert.deepEqual(await listMine(c, token), [{ label: 'cooking/cook', started: true, keyCounts: true }])
  assert.deepEqual(await listMine(c, other.token), [{ label: 'tutoring/tutor', started: true, keyCounts: true }], 'the other connection is untouched')
})

test('what the row kept for the profile that stays is still there, and what it kept for the one taken off goes; a call running as the change comes finishes first, and loses nothing', async () => {
  const c = await startConnector()
  const p = await person()
  const { connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
  const [tutor, cook] = await Promise.all(p.folders.map((f) => p.folderOf(f.label)))
  const secret = b64u.decode(connection.secret)
  const keptBy = (folder: string, n: number, name: string) => ({
    cursors: { [folder]: { [h2]: n } },
    credits: { [folder]: { [h2]: { pieces: [`${name}-piece`] } } },
    news: { [folder]: [{ knock: `${name}-knock`, host: h2, key: `${name}-key` }] },
    starts: { [folder]: [{ key: `${name}-start`, host: h2, folder: `${name}-other`, listing: `${name}-listing` }] },
  })
  const t = keptBy(tutor!, 3, 'tutor')
  const k = keptBy(cook!, 5, 'cook')
  const marks = [
    ['tutor-knock', 2],
    ['cook-knock', 4],
  ]
  const kept = { cursors: { ...t.cursors, ...k.cursors }, credits: { ...t.credits, ...k.credits }, news: { ...t.news, ...k.news }, marks, starts: { ...t.starts, ...k.starts } }
  const before = await rowOf(c, connection)

  // A call in its turn on the row: it opened the row before the change came, and writes what it keeps after.
  let go!: () => void
  const gate = new Promise<void>((done) => (go = done))
  const call = inTurnOf(connection.row, async () => {
    await gate
    const table = new Table(join(c.dataDir, TABLE_FILE))
    try {
      assert.ok(table.rewrite(connection.row, await lockRow(connection.row, secret, before.shared, kept, MOST)))
    } finally {
      table.close()
    }
  })
  const { reach, sent } = reachOf()
  let answered = false
  const changing = shareProfiles(p.seed, connection.id, [p.folders[1]!], [h1], {
    fetch: async (input, init) => {
      const res = await reach.fetch!(input, init)
      if (new URL(String(input)).pathname === '/share') answered = true
      return res
    },
  })
  while (!sent.some((r) => r.path === '/share')) await new Promise((done) => setTimeout(done, 5))
  await new Promise((done) => setTimeout(done, 200))
  assert.equal(answered, false, '/share waits for the call’s turn')
  go()
  await call
  const changed = await changing
  assert.ok('changed' in changed && changed.changed.connector === 'shared' && changed.changed.finished)

  const after = await rowOf(c, connection)
  assert.deepEqual(after.shared, [before.shared[1]], 'the new list, not the old one the call held')
  assert.deepEqual(after.kept, { ...k, marks }, 'the profile that stays keeps its places, news, pieces and starts; the marks, kept by conversation, stay')
})

test('the app goes on only for a connector it trusts, and only for a request that connector answers for: nothing is read or written otherwise', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const p = await person(['tutoring/tutor'])
  const request = await authorize(c, ai, pkce().challenge)

  // A connector the caller does not trust: nothing is asked of anyone.
  const untrusted = reachOf()
  await assert.rejects(connect(p.seed, { request, trusted: ['https://mcp.forest.test'], folders: p.folders, hosts: [h1] }, untrusted.reach), UntrustedConnector)
  assert.deepEqual(untrusted.sent, [])

  // A made-up request, naming the connector, signed with another key: it answers that it is not its own, and nothing is written.
  const madeUp = signRequest(await keysOf(randomBytes(32), c.origin), { connector: c.origin, name: 'Made up', client: ai.id, redirect: 'https://elsewhere.test/callback', challenge: 'c'.repeat(43), until: Date.now() + 600_000 })
  const asked = reachOf()
  await assert.rejects(connectAt(c, p, madeUp, p.folders, asked.reach), (err) => err instanceof RequestRefused && err.code === 'not_ours')
  assert.deepEqual(
    asked.sent.map((r) => `${r.method} ${r.host}${r.path}`),
    [`GET ${c.origin}/request`],
  )
  assert.equal((await fetch(`${c.origin}/denied?request=${encodeURIComponent(madeUp)}`, { redirect: 'manual' })).status, 400)
})

test('one row for each request: a second /connect with the same request is refused, and the app, asking first, writes nothing', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const p = await person(['tutoring/tutor'])
  const request = await authorize(c, ai, pkce().challenge)
  assert.equal((await postJson(c, '/connect', madeUpRow(request))).status, 200)
  const again = await postJson(c, '/connect', madeUpRow(request))
  assert.equal(again.status, 409)
  assert.equal(((await again.json()) as { error: string }).error, 'used')
  assert.equal(c.rows(), 1)
  const { reach, sent } = reachOf()
  await assert.rejects(connectAt(c, p, request, p.folders, reach), (err) => err instanceof RequestRefused && err.code === 'used')
  assert.deepEqual(entriesSent(sent), [])
})

test('past a cap of the table a sign-in is told to try again later and nothing is kept, its request included: rows waiting for their token, a row whose minute ended freeing its place before any sweep, and rows in all, those given their token counting', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const c = await startConnector(undefined, { maxWaiting: 2, maxRows: 3 })
  const ai = await aiApp('Stand-in')
  const p = await person(['tutoring/tutor'])
  const asked = () => authorize(c, ai, pkce().challenge)
  const busy = async (res: Response) => {
    assert.equal(res.status, 503)
    assert.equal(res.headers.get('retry-after'), '60')
    assert.deepEqual(await res.json(), { error: 'busy', message: 'This connector takes no more sign-ins right now: try again later.' })
  }

  // Two rows wait for their token: a third is refused, and no row is made.
  for (let i = 0; i < 2; i++) assert.equal((await postJson(c, '/connect', madeUpRow(await asked()))).status, 200)
  const third = await asked()
  await busy(await postJson(c, '/connect', madeUpRow(third)))
  assert.equal(c.rows(), 2)
  // A person connecting then: the app wrote its record, the connector took no row, and the person ends it.
  await assert.rejects(connectAt(c, p, await asked(), p.folders), (err) => err instanceof NotConnected && err.message.includes('(503 busy)'))
  assert.equal(c.rows(), 2)

  // Their minute ended, with no sweep: their places are free, and the same request makes its row.
  c.skew.ms = CODE_MS
  assert.equal((await postJson(c, '/connect', madeUpRow(third))).status, 200)
  assert.equal(c.rows(), 3, 'nothing swept')

  // Two given their token beside the one waiting: three in all, so a fourth is refused until that one's minute ends.
  await signIn(c, ai, p, p.folders)
  await signIn(c, ai, p, p.folders)
  await busy(await postJson(c, '/connect', madeUpRow(await asked())))
  c.skew.ms = 2 * CODE_MS
  await signIn(c, ai, p, p.folders)
})

test('the key handed is the newest across every host the folder names; a host that does not answer stops the connect, and a host the Profiles folder does not name does not', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const p = await person(['tutoring/tutor'], [h2, h1])
  const tutor = await mainKey(p.seed, 'tutoring/tutor')

  // Its spare, handed 1, ended at h1 alone: h2 still holds the copy where it counts.
  await endHandedKey(tutor, (await p.handed('tutoring/tutor', 1)).id, [h1], reachOf().reach)

  const down = reachOf()
  down.down.add(h2)
  await assert.rejects(connectAt(c, p, await authorize(c, ai, pkce().challenge), p.folders, down.reach), NotAnswered)
  assert.deepEqual(entriesSent(down.sent), [], 'nothing written')

  const { connection } = await connectAt(c, p, await authorize(c, ai, pkce().challenge), p.folders, reachOf().reach, [h1, 'http://127.0.0.1:9'])
  assert.equal(connection.profiles[0]!.key, (await p.handed('tutoring/tutor', 2)).id, 'not the key ended at h1')
})

test('more than 32 profiles is refused before anything is read or written', async () => {
  const c = await startConnector()
  const p = await person(['tutoring/tutor'])
  const request = await authorize(c, await aiApp('Stand-in'), pkce().challenge)
  const many = Array.from({ length: MAX_SHARED + 1 }, (_, i) => ({ label: `p/${i}`, hosts: [h2] }))
  const { reach, sent } = reachOf()
  await assert.rejects(connectAt(c, p, request, many, reach), /at most 32/)
  assert.deepEqual(sent, [])
})

test('a request older than 10 minutes, a code after its minute, used twice, without its client or at another address, and a token made for another address are refused', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const p = await person(['tutoring/tutor'])

  // A request older than 10 minutes: the connector refuses it, so the app writes nothing; /connect and /denied refuse it too.
  const old = await authorize(c, ai, pkce().challenge)
  c.skew.ms = 10 * 60_000 + 1
  const { reach, sent } = reachOf(() => Date.now() + 10 * 60_000 + 1)
  await assert.rejects(connectAt(c, p, old, p.folders, reach), RequestExpired)
  assert.deepEqual(entriesSent(sent), [])
  const late = await postJson(c, '/connect', madeUpRow(old))
  assert.equal(late.status, 400)
  assert.equal(((await late.json()) as { error: string }).error, 'expired')
  const no = await fetch(`${c.origin}/denied?request=${encodeURIComponent(old)}`, { redirect: 'manual' })
  assert.equal(no.status, 400)
  assert.equal(no.headers.get('location'), null)
  c.skew.ms = 0

  // A code after its minute; in it, once, with its own client.
  const { verifier, challenge } = pkce()
  const { redirect } = await connectAt(c, p, await authorize(c, ai, challenge), p.folders)
  const code = new URL(redirect).searchParams.get('code')!
  c.skew.ms = 60_001
  const afterItsMinute = await redeem(c, ai, code, verifier)
  assert.equal(afterItsMinute.status, 400)
  assert.equal(((await afterItsMinute.json()) as { error: string }).error, 'invalid_grant')
  c.skew.ms = 0
  assert.equal((await redeem(c, ai, code, pkce().verifier)).status, 400, 'another verifier')
  assert.equal((await redeem(c, ai, code, verifier, { client_id: '' })).status, 400, 'no client')

  // The same code at another address, with the same key and the same table.
  const other = await startConnector(c.dataDir)
  assert.notEqual(other.origin, c.origin)
  const elsewhere = await redeem(other, ai, code, verifier, { resource: `${other.origin}/` })
  assert.equal(elsewhere.status, 400)
  assert.equal(((await elsewhere.json()) as { error: string }).error, 'invalid_grant')

  const good = await redeem(c, ai, code, verifier)
  assert.equal(good.status, 200)
  const { access_token: token } = (await good.json()) as { access_token: string }
  const twice = await redeem(c, ai, code, verifier)
  assert.equal(twice.status, 400)
  assert.equal(((await twice.json()) as { error: string }).error, 'invalid_grant')
  assert.deepEqual(await listMine(c, token), [{ label: 'tutoring/tutor', started: true, keyCounts: true }])

  // A token made at one address, shown at the other.
  const there = await rawCall(other, token)
  assert.equal(there.status, 401)
  assert.match(there.headers.get('www-authenticate')!, /error="invalid_token"/)
})

test('the sweep, on its timer and not on requests: a row no token was given for goes when its code’s minute ends, and one no call used for 90 days', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const p = await person(['tutoring/tutor'])

  // No token given: the row waits out its code's minute, and goes at the next sweep.
  const { verifier, challenge } = pkce()
  const { redirect } = await connectAt(c, p, await authorize(c, ai, challenge), p.folders)
  c.skew.ms = CODE_MS
  assert.equal((await rawCall(c)).status, 401)
  assert.equal(c.rows(), 1, 'a request sweeps nothing')
  t.mock.timers.tick(SWEEP_MS)
  assert.equal(c.rows(), 0)
  assert.equal((await redeem(c, ai, new URL(redirect).searchParams.get('code')!, verifier)).status, 400)
  c.skew.ms = 0

  // Two rows given their tokens: one used on day 50, the other not since its first; on day 91 the second goes.
  const used = await signIn(c, ai, p, p.folders)
  const idle = await signIn(c, ai, p, p.folders)
  c.skew.ms = 50 * DAY_MS
  assert.deepEqual(await listMine(c, used.token), [{ label: 'tutoring/tutor', started: true, keyCounts: true }])
  c.skew.ms = 91 * DAY_MS
  t.mock.timers.tick(SWEEP_MS)
  assert.equal(c.rows(), 1)
  assert.equal((await rawCall(c, idle.token)).status, 401)
  assert.equal((await rawCall(c, used.token)).status, 200)
})

test('a call opens no row past its 90 days, before any sweep: one in the first seconds after a start cannot bring it back', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const p = await person(['tutoring/tutor'])
  const idle = await signIn(c, ai, p, p.folders)
  // Day 91, and the timer has not run: as in the first seconds after the connector starts.
  c.skew.ms = 91 * DAY_MS
  assert.equal((await rawCall(c, idle.token)).status, 401)
  assert.equal(c.rows(), 1, 'the call deleted nothing')
  t.mock.timers.tick(SWEEP_MS)
  assert.equal(c.rows(), 0, 'and it did not count as a use: the sweep takes the row')
})

test('the person says No: the browser goes back with access_denied, and only for a request the connector signed', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const request = await authorize(c, ai, pkce().challenge)
  const no = await fetch(`${c.origin}/denied?request=${encodeURIComponent(request)}`, { redirect: 'manual' })
  assert.equal(no.status, 302)
  const back = new URL(no.headers.get('location')!)
  assert.deepEqual(
    [`${back.origin}${back.pathname}`, back.searchParams.get('error'), back.searchParams.get('state'), back.searchParams.get('iss')],
    [ai.redirect, 'access_denied', 'state-1', c.origin],
  )
  const forged = `${request.split('.')[0]}.${b64u.encode(new Uint8Array(32))}`
  const refused = await fetch(`${c.origin}/denied?request=${encodeURIComponent(forged)}`, { redirect: 'manual' })
  assert.equal(refused.status, 400)
  assert.equal(refused.headers.get('location'), null)
})

test('the connector sends no browser anywhere its AI app’s document does not list, and its pages give no network detail', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const { challenge } = pkce()
  const ask = (params: Record<string, string>) => {
    const u = new URL(`${c.origin}/authorize`)
    for (const [k, v] of Object.entries({ response_type: 'code', client_id: ai.id, redirect_uri: ai.redirect, code_challenge: challenge, code_challenge_method: 'S256', ...params })) u.searchParams.set(k, v)
    return fetch(u, { redirect: 'manual' })
  }
  const wrong: Array<Record<string, string>> = [{ redirect_uri: 'https://elsewhere.test/callback' }, { client_id: ai.id.replace('/client.json', '/none.json') }, { client_id: 'http://127.0.0.1:9/client.json' }]
  for (const params of wrong) {
    const res = await ask(params)
    assert.equal(res.status, 400)
    assert.equal(res.headers.get('location'), null)
    assert.doesNotMatch(await res.text(), /127\.0\.0\.1|ECONN|refused|404/, 'its page gives no network detail')
  }
  const plain = await ask({ code_challenge_method: 'plain' })
  assert.equal(plain.status, 302)
  assert.equal(new URL(plain.headers.get('location')!).searchParams.get('error'), 'invalid_request')
  const elsewhere = await ask({ resource: 'https://other.test/' })
  assert.equal(new URL(elsewhere.headers.get('location')!).searchParams.get('error'), 'invalid_target')
})

test('the API answers each path only its way: /request, /connect, /end and /share from the app’s origin or no browser’s, the three posts in JSON; the MCP address by POST, from no origin it does not know', async () => {
  const c = await startConnector()
  const app = new URL(APP_URL).origin
  const send = (path: string, init: RequestInit = {}) => fetch(`${c.origin}${path}`, init)
  const json = { 'content-type': 'application/json' }
  assert.equal((await send('/connect', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 415)
  assert.equal((await send('/end', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'row=1' })).status, 415)
  assert.equal((await send('/end', { method: 'POST', headers: { ...json, origin: 'https://elsewhere.test' }, body: '{}' })).status, 403)
  assert.equal((await send('/share', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 415)
  assert.equal((await send('/share', { method: 'POST', headers: { ...json, origin: 'https://elsewhere.test' }, body: '{}' })).status, 403)
  assert.equal((await send('/share')).status, 405)
  assert.equal((await send('/request', { headers: { origin: 'https://elsewhere.test' } })).status, 403)
  assert.equal((await send('/end')).status, 405)
  assert.equal((await send('/request', { method: 'POST', headers: json, body: '{}' })).status, 405)
  for (const [path, method] of [
    ['/connect', 'POST'],
    ['/end', 'POST'],
    ['/share', 'POST'],
    ['/request', 'GET'],
  ] as const) {
    const pre = await send(path, { method: 'OPTIONS', headers: { origin: app, 'access-control-request-method': method, 'access-control-request-headers': 'content-type' } })
    assert.equal(pre.status, 204, path)
    assert.equal(pre.headers.get('access-control-allow-origin'), app)
    assert.equal(pre.headers.get('access-control-allow-methods'), method)
  }
  const answered = await send('/end', { method: 'POST', headers: { ...json, origin: app }, body: '{}' })
  assert.equal(answered.status, 400)
  assert.equal(answered.headers.get('access-control-allow-origin'), app)

  assert.equal((await send('/')).status, 405)
  assert.equal((await send('/', { method: 'DELETE' })).status, 405)
  assert.equal((await send('/', { method: 'POST', headers: { ...json, origin: 'https://elsewhere.test' }, body: '{}' })).status, 403)
  assert.equal((await send('//request')).status, 400)
})

test('the settings: http only on loopback and only with the loopback setting, no user or fragment in any address, and each cap a whole number', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'forest-connector-'))
  try {
    const make = (publicUrl: string, appUrl?: string, loopback = false, verifierUrl?: string) =>
      createConnector({ dataDir, publicUrl, ...(appUrl !== undefined && { appUrl }), ...(verifierUrl !== undefined && { verifierUrl }), loopback })
    await assert.rejects(make('http://127.0.0.1:8080'), /PUBLIC_URL is https/)
    await assert.rejects(make('http://mcp.forest.test', undefined, true), /PUBLIC_URL is https/)
    await assert.rejects(make('https://mcp.forest.test/mcp'), /an origin/)
    await assert.rejects(make('https://mcp.forest.test', 'https://someone@app.forest.test/test/connect'), /APP_URL has no user/)
    await assert.rejects(make('https://mcp.forest.test', 'https://app.forest.test/test/connect#x'), /APP_URL has no user and no fragment/)
    await assert.rejects(make('https://mcp.forest.test', 'http://app.forest.test/test/connect'), /APP_URL is https/)
    await assert.rejects(make('https://mcp.forest.test', undefined, false, 'http://verifier.forest.test'), /VERIFIER_URL is https/)
    await assert.rejects(make('https://mcp.forest.test', undefined, false, 'https://verifier.forest.test/#x'), /VERIFIER_URL has no user and no fragment/)
    await assert.rejects(createConnector({ dataDir, publicUrl: 'https://mcp.forest.test', maxWaiting: 0 }), /MAX_WAITING is a whole number, 1 or more/)
    await assert.rejects(createConnector({ dataDir, publicUrl: 'https://mcp.forest.test', maxRows: Number('lots') }), /MAX_ROWS is a whole number, 1 or more/)
    const fine = await make('http://127.0.0.1:8080', 'http://localhost:5173/test/connect', true, 'http://127.0.0.1:8081')
    await fine.close()
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})
