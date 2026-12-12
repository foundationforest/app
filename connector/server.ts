// The connector: its routes (README.md, Its API), each request answered in full, with nothing about
// it logged or kept but the row the app hands over. The app's connect page reaches /connect and /end
// from its own origin, so those two answer it, and only it, across origins.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { normalizeOrigin } from '@foundationforest/hosts'

import { json } from './answers.ts'
import { CLIENT_DOCUMENT } from './clients.ts'
import { guarded } from './guard.ts'
import { connectorKey } from './key.ts'
import { type Ctx, authorize, connect, denied, end, opened, resourceMetadata, serverMetadata, token } from './signin.ts'
import { Table } from './table.ts'
import { keysOf } from './tokens.ts'
import { mcpHandler } from './tools.ts'

/** What a host's answer may be, and how long it may take: a folder's profile entry is the most read. */
export const HOST_READS = { maxBytes: 4_194_304, timeoutMs: 10_000 } as const
/** The table's file in DATA_DIR. */
export const TABLE_FILE = 'connector.sqlite'

export type Settings = {
  /** Where the key and the table are kept. */
  dataDir: string
  /** The connector's origin, as AI apps reach it: the resource, the authorization server and every token's audience. */
  publicUrl: string
  /** The app's connect page; none, and sign-ins wait. */
  appUrl?: string
  /** The clock, Date.now unless given. */
  now?: () => number
  /** For tests alone: lets loopback through the guard. */
  loopback?: boolean
}

export type Connector = { origin: string; handle(req: Request): Promise<Response>; close(): void }

/** An address as an https URL, or http on loopback; throws, naming `what`, where it is not one. */
function addressOf(what: string, address: string): URL {
  const u = new URL(address)
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))) throw new Error(`${what} is https, or http on loopback.`)
  return u
}

export async function createConnector(settings: Settings): Promise<Connector> {
  const origin = normalizeOrigin(settings.publicUrl)
  if (!origin) throw new Error('PUBLIC_URL is an origin: https://host[:port], with no path.')
  const appOrigin = settings.appUrl === undefined ? undefined : addressOf('APP_URL', settings.appUrl).origin
  mkdirSync(settings.dataDir, { recursive: true, mode: 0o700 })
  const table = new Table(join(settings.dataDir, TABLE_FILE))
  const loopback = settings.loopback === true
  const ctx: Ctx = {
    origin,
    ...(settings.appUrl !== undefined && { appUrl: settings.appUrl }),
    keys: await keysOf(connectorKey(settings.dataDir)),
    table,
    now: settings.now ?? Date.now,
    loopback,
    get: { client: guarded({ ...CLIENT_DOCUMENT, loopback }), hosts: guarded({ ...HOST_READS, loopback }) },
  }
  const mcp = mcpHandler(ctx.get.hosts)
  const sweeper = setInterval(() => table.sweep(ctx.now()), 60_000)
  sweeper.unref()
  const fromApp = { ...(appOrigin && { 'access-control-allow-origin': appOrigin }), vary: 'origin' }
  const withHeaders = (res: Response, headers: Record<string, string>) => {
    const all = new Headers(res.headers)
    for (const [k, v] of Object.entries(headers)) all.set(k, v)
    return new Response(res.body, { status: res.status, headers: all })
  }

  async function route(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname
    const at = (method: string, p: string) => req.method === method && path === p
    if (req.method === 'OPTIONS' && (path === '/connect' || path === '/end')) {
      return new Response(null, { status: 204, headers: { ...fromApp, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' } })
    }
    if (at('GET', '/.well-known/oauth-protected-resource')) return resourceMetadata(ctx)
    if (at('GET', '/.well-known/oauth-authorization-server')) return serverMetadata(ctx)
    if (at('GET', '/authorize')) return authorize(ctx, req)
    if (at('GET', '/denied')) return denied(ctx, req)
    if (at('POST', '/connect')) return withHeaders(await connect(ctx, req), fromApp)
    if (at('POST', '/end')) return withHeaders(await end(ctx, req), fromApp)
    if (at('POST', '/token')) return token(ctx, req)
    if (path === '/') {
      const shared = await opened(ctx, req)
      if (shared instanceof Response) return shared
      return mcp.fetch(req, { authInfo: { token: '', clientId: '', scopes: [], extra: { shared } } })
    }
    return json(404, { error: 'not_found', message: 'Nothing is here.' })
  }

  return {
    origin,
    async handle(req) {
      table.sweep(ctx.now())
      try {
        return await route(req)
      } catch {
        return json(500, { error: 'internal', message: 'Something went wrong here.' })
      }
    },
    close() {
      clearInterval(sweeper)
      void mcp.close()
      table.close()
    },
  }
}
