// What the connector's tests share: a connector on loopback, a stand-in AI app, and the AI app's side
// of a sign-in, done by hand as the MCP specification's authorization flow has it, with the inside's
// connecting (inside/connections.ts) as the app's side; then an MCP client with the token. What a
// test starts is stopped after it, by `stopAll`, which each test file runs after each test.

import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { base64urlnopad as b64u } from '@scure/base'

import { serve } from '../connector/http.ts'
import { type Connector, type Settings, TABLE_FILE, createConnector } from '../connector/server.ts'
import { Table } from '../connector/table.ts'
import { type Listed, type Reach, askConnector, connect } from '../inside/index.ts'
import { reachOf } from './world.ts'

export const APP_URL = 'https://app.forest.test/test/connect'

/** What each test started, stopped after it, the last first. */
const stops: Array<() => Promise<void> | void> = []
/** What `stops` holds stopped: each test file runs it after each test. */
export async function stopAll(): Promise<void> {
  for (const stop of stops.splice(0).reverse()) await stop()
}

/**
 * A connector on loopback, its clock Date.now plus `skew.ms`, its data in `dataDir`, a new one unless
 * given, and any other setting in `more`; and how many rows its table holds.
 */
export async function startConnector(dataDir?: string, more: Partial<Settings> = {}) {
  const dir = dataDir ?? mkdtempSync(join(tmpdir(), 'forest-connector-'))
  const skew = { ms: 0 }
  let c: Connector | undefined
  const { server, address } = await serve(0, '127.0.0.1', () => c!.origin, (req) => c!.handle(req))
  c = await createConnector({ dataDir: dir, publicUrl: address, appUrl: APP_URL, now: () => Date.now() + skew.ms, loopback: true, ...more })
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
export type Started = Awaited<ReturnType<typeof startConnector>>

/** A stand-in AI app on loopback: its client document at /client.json names it and where the browser goes back to. */
export async function aiApp(name: string) {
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
export type AiApp = Awaited<ReturnType<typeof aiApp>>

/** A PKCE verifier and its S256 challenge. */
export function pkce() {
  const verifier = b64u.encode(randomBytes(32))
  return { verifier, challenge: b64u.encode(createHash('sha256').update(verifier).digest()) }
}

/** The AI app starts a sign-in, GET /authorize; gives the request the connector sends the browser to the app's connect page with. */
export async function authorize(c: Started, ai: AiApp, challenge: string, state = 'state-1'): Promise<string> {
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
export function redeem(c: Started, ai: AiApp, code: string, verifier: string, form: Record<string, string> = {}): Promise<Response> {
  const fields = { grant_type: 'authorization_code', code, redirect_uri: ai.redirect, client_id: ai.id, code_verifier: verifier, resource: `${c.origin}/`, ...form }
  return fetch(`${c.origin}/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) })
}

/**
 * A whole sign-in: the AI app starts it, the app asks the connector what it holds, the person with
 * `seed`, their Profiles folder at `profilesHosts`, picks `folders`, the browser goes back, and the AI
 * app gets its token.
 */
export async function signIn(c: Started, ai: AiApp, seed: Uint8Array, folders: readonly Listed[], profilesHosts: readonly string[], reach: Reach = reachOf().reach) {
  const { verifier, challenge } = pkce()
  const request = await authorize(c, ai, challenge)
  const { until, ...asked } = await askConnector(request, [c.origin])
  assert.deepEqual(asked, { connector: c.origin, name: ai.name, redirect: ai.redirect })
  assert.ok(until > Date.now() + 9 * 60_000)
  const { redirect, connection } = await connect(seed, { request, trusted: [c.origin], folders, hosts: profilesHosts }, reach)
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
export async function mcpClient(c: Started, token: string, modern = true): Promise<Client> {
  const client = new Client({ name: 'stand-in', version: '1.0.0' }, modern ? { versionNegotiation: { mode: { pin: '2026-07-28' } } } : {})
  await client.connect(new StreamableHTTPClientTransport(new URL(`${c.origin}/`), { requestInit: { headers: { authorization: `Bearer ${token}` } } }))
  return client
}
