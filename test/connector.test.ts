// The connector (connector/) with the inside's connecting (inside/connections.ts), against the host
// on loopback and a stand-in AI app: a loopback server with its client document. The AI app's side
// of the sign-in is done by hand, as the MCP specification's authorization flow has it, and its MCP
// calls go through the MCP SDK's own client, in both the 2026-07-28 protocol and the older one. After
// each test, every profile entry the inside sent goes through the standard's own checks
// (test/world.ts, checkEverySent).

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
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { base64urlnopad as b64u } from '@scure/base'

import { serve } from '../connector/http.ts'
import { type Connector, TABLE_FILE, createConnector } from '../connector/server.ts'
import { Table } from '../connector/table.ts'
import type { ProfileNow } from '../connector/tools.ts'
import { type Listed, type Reach, RequestExpired, closeFolder, connect, endConnection, endHandedKey, keyOf, listConnections, readRequest, startFolder, writeStarted } from '../inside/index.ts'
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

/** A connector on loopback, its clock Date.now plus `skew.ms`, its data in `dataDir`, a new one unless given. */
async function startConnector(dataDir?: string) {
  const dir = dataDir ?? mkdtempSync(join(tmpdir(), 'forest-connector-'))
  const skew = { ms: 0 }
  let c: Connector | undefined
  const { server, address } = await serve(0, '127.0.0.1', () => c!.origin, (req) => c!.handle(req))
  c = await createConnector({ dataDir: dir, publicUrl: address, appUrl: APP_URL, now: () => Date.now() + skew.ms, loopback: true })
  stops.push(async () => {
    c!.close()
    server.closeAllConnections()
    await new Promise((done) => server.close(done))
    if (!dataDir) rmSync(dir, { recursive: true, force: true })
  })
  return { origin: c.origin, dataDir: dir, skew }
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

/** A person: their seed, their Profiles folder at h1, and `labels`, each a profile started at h2 and listed as started. */
async function person(labels = ['tutoring/tutor', 'cooking/cook']) {
  const seed = newSeed()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 100, [h1])
  await startFolder(profiles, '', { hosts: [h1] }, reachOf().reach)
  const folders: Listed[] = []
  const starts = new Map<string, number>()
  for (const label of labels) {
    const main = await newMain(label, seed)
    await hosts.gift(folderIdOf(main.publicKey), 100, [h2])
    starts.set(label, startOf((await startFolder(main, label, { hosts: [h2] }, reachOf().reach)).profile.fields.body))
    folders.push({ label, hosts: [h2] })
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

/** The AI app redeems a code, POST /token. */
function redeem(c: Started, ai: AiApp, code: string, verifier: string): Promise<Response> {
  const form = { grant_type: 'authorization_code', code, redirect_uri: ai.redirect, client_id: ai.id, code_verifier: verifier, resource: `${c.origin}/` }
  return fetch(`${c.origin}/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form) })
}

/** A whole sign-in: the AI app starts it, the person picks `folders` in the app, the browser goes back, and the AI app gets its token. */
async function signIn(c: Started, ai: AiApp, p: Person, folders: readonly Listed[], reach: Reach = reachOf().reach) {
  const { verifier, challenge } = pkce()
  const request = await authorize(c, ai, challenge)
  const { until, ...asked } = readRequest(request)
  assert.deepEqual(asked, { connector: c.origin, name: ai.name, client: ai.id, redirect: ai.redirect })
  assert.ok(until > Date.now() + 9 * 60_000)
  const { redirect, connection } = await connect(p.seed, { request, folders, hosts: [h1] }, reach)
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
    await Promise.all(p.folders.map(async (f) => ({ label: f.label, key: (await p.handed(f.label, 1)).id }))),
    'each profile handed its spare',
  )
  assert.deepEqual(await listConnections(p.seed, [h1], reachOf().reach), [connection], 'any device lists the connection')

  // The one tool, with its title and all three hints, in the 2026-07-28 protocol and the older one.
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
  })
  assert.deepEqual(await listConnections(p.seed, [h1], reachOf().reach), [])
  const after = await rawCall(c, token)
  assert.equal(after.status, 401)
  assert.equal(after.headers.get('www-authenticate'), `Bearer resource_metadata="${c.origin}/.well-known/oauth-protected-resource", error="invalid_token"`)
  await assert.rejects(listMine(c, token))
})

test('list_my_profiles reads each profile fresh from its hosts: a key ended there, a folder closed', async () => {
  const c = await startConnector()
  const p = await person()
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), p, p.folders)
  const tutor = await mainKey(p.seed, 'tutoring/tutor')
  await endHandedKey(tutor, connection.profiles[0]!.key, [h2], reachOf().reach)
  await closeFolder(await mainKey(p.seed, 'cooking/cook'), [h2], reachOf().reach)
  assert.deepEqual(await listMine(c, token), [
    { label: 'tutoring/tutor', started: true, keyCounts: false },
    { label: 'cooking/cook', started: false, keyCounts: false },
  ])
  const ended = await endConnection(p.seed, connection.id, [h1], reachOf().reach)
  assert.deepEqual(ended.profiles, [
    { label: 'tutoring/tutor', key: 'was ended' },
    { label: 'cooking/cook', key: 'was ended' },
  ])
  assert.equal(ended.removed, true)
})

test('the table’s file holds no access key, label, folder id, host or secret in the clear, is its own user’s alone, and a row ended leaves nothing of itself', async () => {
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

  const table = new Table(join(c.dataDir, TABLE_FILE))
  const locked = table.get(connection.row)!.locked
  table.close()
  assert.ok(found(locked))
  assert.equal((await endConnection(p.seed, connection.id, [h1], reachOf().reach)).connector, 'ended')
  assert.ok(!found(locked), 'secure_delete overwrote it')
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
    (await listConnections(p.seed, [h1], reachOf().reach)).map((x) => x.id),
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

test('a request older than 10 minutes, a code after its minute or used twice, and a token made for another connector’s address are refused', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const p = await person(['tutoring/tutor'])

  // A request older than 10 minutes: the app says so before it hands anything out, and the connector refuses it too.
  const old = await authorize(c, ai, pkce().challenge)
  const { reach, sent } = reachOf(() => Date.now() + 10 * 60_000 + 1)
  await assert.rejects(connect(p.seed, { request: old, folders: p.folders, hosts: [h1] }, reach), RequestExpired)
  assert.deepEqual(sent, [])
  c.skew.ms = 10 * 60_000 + 1
  const row = { request: old, row: '0'.repeat(32), secret: b64u.encode(new Uint8Array(32)), locked: b64u.encode(new Uint8Array(64)) }
  const late = await fetch(`${c.origin}/connect`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(row) })
  assert.equal(late.status, 400)
  assert.equal(((await late.json()) as { error: string }).error, 'expired')
  c.skew.ms = 0

  // A code after its minute; in it, once.
  const { verifier, challenge } = pkce()
  const { redirect } = await connect(p.seed, { request: await authorize(c, ai, challenge), folders: p.folders, hosts: [h1] }, reachOf().reach)
  const code = new URL(redirect).searchParams.get('code')!
  c.skew.ms = 60_001
  const afterItsMinute = await redeem(c, ai, code, verifier)
  assert.equal(afterItsMinute.status, 400)
  assert.equal(((await afterItsMinute.json()) as { error: string }).error, 'invalid_grant')
  c.skew.ms = 0
  assert.equal((await redeem(c, ai, code, pkce().verifier)).status, 400, 'another verifier')
  const good = await redeem(c, ai, code, verifier)
  assert.equal(good.status, 200)
  const { access_token: token } = (await good.json()) as { access_token: string }
  const twice = await redeem(c, ai, code, verifier)
  assert.equal(twice.status, 400)
  assert.equal(((await twice.json()) as { error: string }).error, 'invalid_grant')
  assert.deepEqual(await listMine(c, token), [{ label: 'tutoring/tutor', started: true, keyCounts: true }])

  // A token made for another connector's address: one with the same key and the same table, at another address.
  const other = await startConnector(c.dataDir)
  assert.notEqual(other.origin, c.origin)
  const there = await rawCall(other, token)
  assert.equal(there.status, 401)
  assert.match(there.headers.get('www-authenticate')!, /error="invalid_token"/)
})

test('a row no token was given for goes after 10 minutes', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const p = await person(['tutoring/tutor'])
  const { verifier, challenge } = pkce()
  const { redirect, connection } = await connect(p.seed, { request: await authorize(c, ai, challenge), folders: p.folders, hosts: [h1] }, reachOf().reach)
  c.skew.ms = 10 * 60_000
  assert.equal((await redeem(c, ai, new URL(redirect).searchParams.get('code')!, verifier)).status, 400)
  const ended = await endConnection(p.seed, connection.id, [h1], reachOf().reach)
  assert.deepEqual(ended, { connector: 'gone', profiles: [{ label: 'tutoring/tutor', key: 'ended' }], removed: true })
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

test('the connector sends no browser anywhere its AI app’s document does not list', async () => {
  const c = await startConnector()
  const ai = await aiApp('Stand-in')
  const { challenge } = pkce()
  const ask = (params: Record<string, string>) => {
    const u = new URL(`${c.origin}/authorize`)
    for (const [k, v] of Object.entries({ response_type: 'code', client_id: ai.id, redirect_uri: ai.redirect, code_challenge: challenge, code_challenge_method: 'S256', ...params })) u.searchParams.set(k, v)
    return fetch(u, { redirect: 'manual' })
  }
  const wrong: Array<Record<string, string>> = [{ redirect_uri: 'https://elsewhere.test/callback' }, { client_id: ai.id.replace('/client.json', '/none.json') }]
  for (const params of wrong) {
    const res = await ask(params)
    assert.equal(res.status, 400)
    assert.equal(res.headers.get('location'), null)
  }
  const plain = await ask({ code_challenge_method: 'plain' })
  assert.equal(plain.status, 302)
  assert.equal(new URL(plain.headers.get('location')!).searchParams.get('error'), 'invalid_request')
  const elsewhere = await ask({ resource: 'https://other.test/' })
  assert.equal(new URL(elsewhere.headers.get('location')!).searchParams.get('error'), 'invalid_target')
})
