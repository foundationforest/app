// The connector: its routes (README.md, Its API), each request answered in full, with nothing about
// it logged or kept but the row the app hands over and the request it came with. The app reaches
// /request, /connect, /end and /share from its own origin, so those answer it, and only it,
// across origins; a browser's request from any other origin is refused, there and at the MCP address.

import { chmodSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { json } from './answers.ts'
import { CLIENT_DOCUMENT } from './clients.ts'
import { guarded } from './guard.ts'
import { RowKept } from './kept.ts'
import { connectorKey } from './key.ts'
import { type Ctx, authorize, challenge, connect, denied, end, opened, request, resourceMetadata, serverMetadata, share, token, tokenOf } from './signin.ts'
import { MAX_ROWS, MAX_WAITING, Table } from './table.ts'
import { keysOf } from './tokens.ts'
import { INDEX_URL } from './index-api.ts'
import { TEST_NETWORK } from './test-network.ts'
import { type Call, TOOL_CALL_MS, forCall, mcpHandler } from './tools.ts'
import { inTurnOf } from './turns.ts'

/** What a host's answer, or the index's, may be: a folder's profile entry is the most read. Its time is a whole tool call's (tools.ts). */
export const HOST_READS = { maxBytes: 4_194_304, timeoutMs: TOOL_CALL_MS } as const
/** The table's file in DATA_DIR. */
export const TABLE_FILE = 'connector.sqlite'
/** How often the table is swept: a row waiting for its token goes within this of its code's minute. */
export const SWEEP_MS = 5_000
/** The verifier whose checks count, unless VERIFIER_URL says another. */
export const VERIFIER_URL = 'https://verifier.forest.foundation'

export type Settings = {
  /** Where the key and the table are kept. */
  dataDir: string
  /** The connector's origin, as AI apps reach it: the resource, the authorization server, and what its keys are made with. */
  publicUrl: string
  /** The app's connect page; none, and sign-ins wait. */
  appUrl?: string
  /** The verifier whose checks count: an origin, its keys read as the app reads them. VERIFIER_URL unless given. */
  verifierUrl?: string
  /** Rows waiting for their token at most: MAX_WAITING unless given. */
  maxWaiting?: number
  /** Rows in all at most: MAX_ROWS unless given. */
  maxRows?: number
  /** For tests alone, never from the environment: the name the verifier answers with, where it is not its address's host. */
  verifierName?: string
  /** The index whose listings the AI finds: an origin. INDEX_URL unless given. */
  indexUrl?: string
  /** The clock, Date.now unless given. */
  now?: () => number
  /** For tests alone, never from the environment: lets loopback through the guard, and http on loopback in the two addresses. */
  loopback?: boolean
  /** For tests alone, never from the environment: whether Forest is a test network, TEST_NETWORK unless given (test-network.ts). */
  testNetwork?: boolean
}

export type Connector = { origin: string; handle(req: Request): Promise<Response>; close(): Promise<void> }

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]']

/** A cap: a whole number, 1 or more. Throws, naming `what`, where it is not one. */
function capOf(what: string, value: number): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${what} is a whole number, 1 or more.`)
  return value
}

/** An address as an https URL, or, with `loopback`, http on loopback; no user in it and no fragment. Throws, naming `what`, where it is not one. */
function addressOf(what: string, address: string, loopback: boolean): URL {
  let u: URL
  try {
    u = new URL(address)
  } catch {
    throw new Error(`${what} is not an address.`)
  }
  if (u.protocol !== 'https:' && !(loopback && u.protocol === 'http:' && LOOPBACK.includes(u.hostname))) throw new Error(`${what} is https.`)
  if (u.username || u.password || u.hash) throw new Error(`${what} has no user and no fragment.`)
  return u
}

export async function createConnector(settings: Settings): Promise<Connector> {
  const loopback = settings.loopback === true
  const publicUrl = addressOf('PUBLIC_URL', settings.publicUrl, loopback)
  if (publicUrl.pathname !== '/' || publicUrl.search) throw new Error('PUBLIC_URL is an origin: https://host[:port], with no path.')
  const origin = publicUrl.origin
  const appOrigin = settings.appUrl === undefined ? undefined : addressOf('APP_URL', settings.appUrl, loopback).origin
  const verifier = { address: addressOf('VERIFIER_URL', settings.verifierUrl ?? VERIFIER_URL, loopback).origin, ...(settings.verifierName !== undefined && { name: settings.verifierName }) }
  const index = addressOf('INDEX_URL', settings.indexUrl ?? INDEX_URL, loopback).origin
  const testNetwork = settings.testNetwork ?? TEST_NETWORK
  const caps = { waiting: capOf('MAX_WAITING', settings.maxWaiting ?? MAX_WAITING), rows: capOf('MAX_ROWS', settings.maxRows ?? MAX_ROWS) }
  mkdirSync(settings.dataDir, { recursive: true, mode: 0o700 })
  chmodSync(settings.dataDir, 0o700)
  const table = new Table(join(settings.dataDir, TABLE_FILE), caps)
  const ctx: Ctx = {
    origin,
    ...(settings.appUrl !== undefined && { appUrl: settings.appUrl }),
    keys: await keysOf(connectorKey(settings.dataDir), origin),
    table,
    now: settings.now ?? Date.now,
    loopback,
    get: { client: guarded({ ...CLIENT_DOCUMENT, loopback }), hosts: guarded({ ...HOST_READS, loopback }) },
  }
  const mcp = mcpHandler()
  const sweeper = setInterval(() => table.sweep(ctx.now()), SWEEP_MS)
  sweeper.unref()
  const fromApp: Record<string, string> = appOrigin ? { 'access-control-allow-origin': appOrigin, vary: 'origin' } : { vary: 'origin' }
  const withHeaders = (res: Response, headers: Record<string, string>) => {
    const all = new Headers(res.headers)
    for (const [k, v] of Object.entries(headers)) all.set(k, v)
    return new Response(res.body, { status: res.status, headers: all })
  }
  const refused = (status: number, error: string, message: string, headers: Record<string, string> = {}) => json(status, { error, message }, headers)

  async function route(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname
    const from = req.headers.get('origin')
    const at = (method: string, p: string) => req.method === method && path === p
    if (path === '/request' || path === '/connect' || path === '/end' || path === '/share') {
      // A browser's request from anywhere but the app is refused; one with no Origin is not a browser's.
      if (from !== null && from !== appOrigin) return refused(403, 'not_the_app', 'Only the Forest app asks this.')
      if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: { ...fromApp, 'access-control-allow-methods': path === '/request' ? 'GET' : 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' } })
      }
      if (at('GET', '/request')) return withHeaders(request(ctx, req), fromApp)
      if (req.method !== 'POST' || path === '/request') return refused(405, 'method', 'Not answered with this method.', { allow: path === '/request' ? 'GET' : 'POST', ...fromApp })
      if (!/^application\/json\s*(;|$)/i.test(req.headers.get('content-type') ?? '')) return withHeaders(refused(415, 'json_only', 'The body is application/json.'), fromApp)
      return withHeaders(await ({ '/connect': connect, '/end': end, '/share': share } as const)[path](ctx, req), fromApp)
    }
    if (at('GET', '/.well-known/oauth-protected-resource')) return resourceMetadata(ctx)
    if (at('GET', '/.well-known/oauth-authorization-server')) return serverMetadata(ctx)
    if (at('GET', '/authorize')) return authorize(ctx, req)
    if (at('GET', '/denied')) return denied(ctx, req)
    if (at('POST', '/token')) return token(ctx, req)
    if (path === '/') {
      if (from !== null && from !== origin && from !== appOrigin) return refused(403, 'origin', 'This origin is not one the connector knows.')
      if (req.method !== 'POST') return refused(405, 'method', 'The MCP address takes POST only.', { allow: 'POST' })
      const t = await tokenOf(ctx, req)
      if (t instanceof Response) return t
      // One request of a connection at a time, whole (turns.ts), its row opened in its turn; its time limit starts with its turn.
      return inTurnOf(t.row, async () => {
        const got = await opened(ctx, t)
        if (got instanceof Response) return got
        const call: Call = { shared: got.shared, row: new RowKept(table, got.row, got.secret, got.shared), get: forCall(ctx.get.hosts, req.signal), verifier, index, testNetwork, found: { noKeyCounts: false } }
        const answer = await mcp.fetch(req, { authInfo: { token: '', clientId: '', scopes: [], extra: { call } } })
        // No key it shares counts any more, every host having answered: the row goes, and the AI app is asked to connect again.
        if (call.found.noKeyCounts) {
          await answer.body?.cancel()
          table.remove(got.row)
          return challenge(ctx, 'invalid_token')
        }
        return answer
      })
    }
    return refused(404, 'not_found', 'Nothing is here.')
  }

  const running = new Set<Promise<unknown>>()
  let closing = false
  return {
    origin,
    async handle(req) {
      if (closing) return refused(503, 'closing', 'The connector is stopping.')
      const answered = route(req).catch(() => refused(500, 'internal', 'Something went wrong here.'))
      running.add(answered)
      try {
        return await answered
      } finally {
        running.delete(answered)
      }
    },
    /** Stops taking requests, finishes those it has, then closes the table. */
    async close() {
      closing = true
      clearInterval(sweeper)
      await Promise.allSettled([...running])
      await mcp.close()
      table.close()
    },
  }
}
