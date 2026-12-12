// The connector (connector/) with the inside's connecting (inside/connections.ts), against the host
// on loopback and a stand-in AI app: a loopback server with its client document. The AI app's side
// of the sign-in is done by hand, as the MCP specification's authorization flow has it, and once by
// the MCP SDK's own client, start to end; its MCP calls go through that client, in both the
// 2026-07-28 protocol and the older one. After each test, every profile entry the inside sent goes
// through the standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf, startOf } from '@foundationforest/hosts'
import { mainKey, newSeed } from '@foundationforest/keys'
import { Client, type OAuthClientProvider, StreamableHTTPClientTransport, UnauthorizedError } from '@modelcontextprotocol/client'
import { base64urlnopad as b64u } from '@scure/base'

import { serve } from '../connector/http.ts'
import { type Connector, SWEEP_MS, TABLE_FILE, createConnector } from '../connector/server.ts'
import { Table } from '../connector/table.ts'
import { CODE_MS, keysOf, signRequest } from '../connector/tokens.ts'
import type { ProfileNow } from '../connector/tools.ts'
import {
  type Listed,
  MAX_SHARED,
  NotAnswered,
  type Reach,
  RequestExpired,
  RequestRefused,
  UntrustedConnector,
  askConnector,
  closeFolder,
  connect,
  endConnection,
  endHandedKey,
  keyOf,
  listConnections,
  startFolder,
  writeStarted,
} from '../inside/index.ts'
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

/** What each test started, stopped after it, the last first. */
const stops: Array<() => Promise<void> | void> = []
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop()
})

const APP_URL = 'https://app.forest.test/test/connect'
const DAY_MS = 86_400_000

/** A connector on loopback, its clock Date.now plus `skew.ms`, its data in `dataDir`, a new one unless given; and how many rows its table holds. */
async function startConnector(dataDir?: string) {
  const dir = dataDir ?? mkdtempSync(join(tmpdir(), 'forest-connector-'))
  const skew = { ms: 0 }
  let c: Connector | undefined
  const { server, address } = await serve(0, '127.0.0.1', () => c!.origin, (req) => c!.handle(req))
  c = await createConnector({ dataDir: dir, publicUrl: address, appUrl: APP_URL, now: () => Date.now() + skew.ms, loopback: true })
  stops.push(async () => {
    server.closeAllConnections()
    await new Promise((done) => server.close(done))
    await c!.close()
    if (!dataDir) rmSync(dir, { recursive: true, force: true })
  })
  const rows = () => {
    const table = new Table(join(dir, TABLE_FILE))
    try {
      return table.count()
    } finally {
      table.close()
    }
  }
  return { origin: c.origin, dataDir: dir, skew, rows }
}
type Started = Awaited<ReturnType<typeof startConnector>>

/** A stand-in AI app on loopback: its client document at /client.json names it and where the browser goes back to. */
async function aiApp(name: string) {
  let base = ''
  const server = createServer((req, res) => {
    if (req.url !== '/client.json') return void res.writeHead(404).end()
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ client_id: `${base}/client.json`, client_name: name, redirect_uris: [`${base}/callback`], token_endpoint_auth_method: 'none' }))
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  stops.push(async () => {
    server.closeAllConnections()
    await new Promise((done) => server.close(done))
  })
  return { id: `${base}/client.json`, redirect: `${base}/callback`, name }
}
type AiApp = Awaited<ReturnType<typeof aiApp>>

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

/** A PKCE verifier and its S256 challenge. */
function pkce() {
  const verifier = b64u.encode(randomBytes(32))
  return { verifier, challenge: b64u.encode(createHash('sha256').update(verifier).digest()) }
}

/** The AI app starts a sign-in, GET /authorize; gives the request the connector sends the browser to the app's connect page with. */
async function authorize(c: Started, ai: AiApp, challenge: string, state = 'state-1'): Promise<string> {
  const u = new URL(`${c.origin}/authorize`)
  const params = { response_type: 'code', client_id: ai.id, redirect_uri: ai.redirect, code_challenge: challenge, code_challenge_method: 'S256', state, resource: `${c.origin}/` }
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
  const res = await fetch(u, { redirect: 'manual' })
  assert.equal(res.status, 302)
  const to = new URL(res.headers.get('location')!)
  assert.equal(`${to.origin}${to.pathname}`, APP_URL)
  return to.searchParams.get('request')!
}

/** The AI app redeems a code, POST /token, at `c`; `form` changes or adds fields. */
function redeem(c: Started, ai: AiApp, code: string, verifier: string, form: Record<string, string> = {}): Promise<Response> {
  const fields = { grant_type: 'authorization_code', code, redirect_uri: ai.redirect, client_id: ai.id, code_verifier: verifier, resource: `${c.origin}/`, ...form }
  return fetch(`${c.origin}/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) })
}

/** The app connects `folders` for `request`, trusting the connector `c`, the Profiles folder at `profilesHosts`. */
const connectAt = (c: Started, p: Person, request: string, folders: readonly Listed[], reach: Reach = reachOf().reach, profilesHosts = [h1]) =>
  connect(p.seed, { request, trusted: [c.origin], folders, hosts: profilesHosts }, reach)

/** A whole sign-in: the AI app starts it, the app asks the connector what it holds, the person picks `folders`, the browser goes back, and the AI app gets its token. */
async function signIn(c: Started, ai: AiApp, p: Person, folders: readonly Listed[], reach: Reach = reachOf().reach) {
  const { verifier, challenge } = pkce()
  const request = await authorize(c, ai, challenge)
  const { until, ...asked } = await askConnector(request, [c.origin])
  assert.deepEqual(asked, { connector: c.origin, name: ai.name, redirect: ai.redirect })
  assert.ok(until > Date.now() + 9 * 60_000)
  const { redirect, connection } = await connectAt(c, p, request, folders, reach)
  const back = new URL(redirect)
  assert.equal(`${back.origin}${back.pathname}`, ai.redirect)
  assert.equal(back.searchParams.get('state'), 'state-1')
  assert.equal(back.searchParams.get('iss'), c.origin)
  const res = await redeem(c, ai, back.searchParams.get('code')!, verifier)
  assert.equal(res.status, 200)
  const t = (await res.json()) as { access_token: string; token_type: string }
  assert.equal(t.token_type, 'Bearer')
  return { token: t.access_token, connection }
}

/** An MCP client with `token`, as an AI app has one: in the 2026-07-28 protocol, or with the older `initialize` (`modern` false). */
async function mcpClient(c: Started, token: string, modern = true): Promise<Client> {
  const client = new Client({ name: 'stand-in', version: '1.0.0' }, modern ? { versionNegotiation: { mode: { pin: '2026-07-28' } } } : {})
  await client.connect(new StreamableHTTPClientTransport(new URL(`${c.origin}/`), { requestInit: { headers: { authorization: `Bearer ${token}` } } }))
  return client
}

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

  // The one tool, with its title and all four hints, in the 2026-07-28 protocol and the older one.
  const client = await mcpClient(c, token)
  const { tools } = await client.listTools()
  await client.close()
  assert.deepEqual(
    tools.map((t) => [t.name, t.title, t.annotations]),
    [['list_my_profiles', 'List my profiles', { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }]],
  )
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

test('the API answers each path only its way: /request, /connect and /end from the app’s origin or no browser’s, the two posts in JSON; the MCP address by POST, from no origin it does not know', async () => {
  const c = await startConnector()
  const app = new URL(APP_URL).origin
  const send = (path: string, init: RequestInit = {}) => fetch(`${c.origin}${path}`, init)
  const json = { 'content-type': 'application/json' }
  assert.equal((await send('/connect', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 415)
  assert.equal((await send('/end', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'row=1' })).status, 415)
  assert.equal((await send('/end', { method: 'POST', headers: { ...json, origin: 'https://elsewhere.test' }, body: '{}' })).status, 403)
  assert.equal((await send('/request', { headers: { origin: 'https://elsewhere.test' } })).status, 403)
  assert.equal((await send('/end')).status, 405)
  assert.equal((await send('/request', { method: 'POST', headers: json, body: '{}' })).status, 405)
  for (const [path, method] of [
    ['/connect', 'POST'],
    ['/end', 'POST'],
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

test('the settings: http only on loopback and only with the loopback setting, and no user or fragment in either address', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'forest-connector-'))
  stops.push(() => rmSync(dataDir, { recursive: true, force: true }))
  const make = (publicUrl: string, appUrl?: string, loopback = false) => createConnector({ dataDir, publicUrl, ...(appUrl !== undefined && { appUrl }), loopback })
  await assert.rejects(make('http://127.0.0.1:8080'), /PUBLIC_URL is https/)
  await assert.rejects(make('http://mcp.forest.test', undefined, true), /PUBLIC_URL is https/)
  await assert.rejects(make('https://mcp.forest.test/mcp'), /an origin/)
  await assert.rejects(make('https://mcp.forest.test', 'https://someone@app.forest.test/test/connect'), /APP_URL has no user/)
  await assert.rejects(make('https://mcp.forest.test', 'https://app.forest.test/test/connect#x'), /APP_URL has no user and no fragment/)
  await assert.rejects(make('https://mcp.forest.test', 'http://app.forest.test/test/connect'), /APP_URL is https/)
  const fine = await make('http://127.0.0.1:8080', 'http://localhost:5173/test/connect', true)
  await fine.close()
})
