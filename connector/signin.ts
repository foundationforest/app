// The sign-in: the MCP specification's authorization flow, version 2026-07-28 (OAuth 2.1 with PKCE,
// resource metadata, server metadata, client documents, RFC 9207's iss), the connector being both
// the resource and its own authorization server. Nothing about a sign-in is stored but the row the
// app hands over and the request it came with: each piece is signed or locked by the connector's
// key (tokens.ts).
//
// 1. An MCP request with no token, or one that does not open a row, answers 401 with the challenge.
// 2. GET /authorize reads the AI app's client document through the guard, checks where the browser
//    goes back to, an S256 challenge and the resource, then sends the browser to the app's connect
//    page with a signed request, good for 10 minutes.
// 3. The connect page asks GET /request what the request holds, and shows the person only that: the
//    AI app's name, where the browser goes back to, and until when.
// 4. The person picks profiles in the app. The app asks GET /request again, then POSTs the row to
//    /connect with the request, once, and the connector answers where the browser goes: back to the
//    AI app with a code, good for 60 seconds, and the state and iss. A No goes through GET /denied,
//    which sends access_denied back.
// 5. POST /token checks the code, the client, the redirect and the PKCE verifier, marks the row as
//    given its token, once, and answers the token.
// 6. POST /end deletes a row, for whoever shows its secret; POST /share replaces the profiles it
//    shares, for whoever shows its secret, with a list the app locked as it locks a row.

import { createHash, timingSafeEqual } from 'node:crypto'
import { base64urlnopad as b64u } from '@scure/base'

import { SECRET_BYTES, type Shared, TooLarge, bytesOf, endProof, isRowId, isRowSize, openRow } from '../inside/handoff.ts'
import { json, page, redirect } from './answers.ts'
import { mayGoBackTo, readClient } from './clients.ts'
import { reshare } from './kept.ts'
import { type Table, isIdle } from './table.ts'
import { CODE_MS, type Keys, REQUEST_MS, checkRequest, lockCode, lockToken, openCode, openToken, requestId, signRequest } from './tokens.ts'
import { inTurnOf } from './turns.ts'

/** What the sign-in works with: the connector's origin, the app's connect page, its keys and its table, its clock, and its two guarded fetches. */
export type Ctx = {
  origin: string
  appUrl?: string
  keys: Keys
  table: Table
  now: () => number
  /** For tests alone: lets loopback through (guard.ts, clients.ts). */
  loopback: boolean
  get: { client: typeof fetch; hosts: typeof fetch }
}

/** An address with these parameters added, those undefined left out. */
function withParams(address: string, params: Record<string, string | undefined>): string {
  const u = new URL(address)
  for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v)
  return u.href
}

/** Where the resource's metadata is: what the challenge names. */
export const metadataAt = (ctx: Ctx) => `${ctx.origin}/.well-known/oauth-protected-resource`

/** RFC 9728: this connector is the resource, and its own authorization server. */
export function resourceMetadata(ctx: Ctx): Response {
  return json(200, { resource: ctx.origin, authorization_servers: [ctx.origin], bearer_methods_supported: ['header'], resource_name: 'Forest' }, { 'access-control-allow-origin': '*' })
}

/**
 * RFC 8414: code with S256 only, no client secret, client documents, iss in every answer, and no
 * registration by request. Claude takes client documents only where `none` is listed beside them.
 */
export function serverMetadata(ctx: Ctx): Response {
  return json(
    200,
    {
      issuer: ctx.origin,
      authorization_endpoint: `${ctx.origin}/authorize`,
      token_endpoint: `${ctx.origin}/token`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    },
    { 'access-control-allow-origin': '*' },
  )
}

/** Whether `resource` names this connector: its origin, with or without the slash, and nothing more. */
export function isOurs(ctx: Ctx, resource: string): boolean {
  try {
    const u = new URL(resource)
    return u.origin === ctx.origin && u.pathname === '/' && !u.search && !u.hash && !u.username && !u.password
  } catch {
    return false
  }
}

/** GET /authorize: on to the app's connect page with a signed request; a page, never a redirect, while the AI app or where it goes back to is not checked. */
export async function authorize(ctx: Ctx, req: Request): Promise<Response> {
  if (!ctx.appUrl) return page(503, 'Sign-ins wait', 'This connector has no connect page set, so no AI app can sign in here.')
  const q = new URL(req.url).searchParams
  const goBack = q.get('redirect_uri') ?? ''
  let client
  try {
    client = await readClient(q.get('client_id') ?? '', ctx.get.client, ctx.loopback)
  } catch (err) {
    return page(400, 'This AI app could not be checked', `Forest could not read who is asking: ${(err as Error).message}.`)
  }
  if (!mayGoBackTo(client, goBack)) return page(400, 'This AI app could not be checked', 'It asks to go back to an address its own document does not list.')
  const state = q.get('state') ?? undefined
  const back = (error: string, description: string) => redirect(withParams(goBack, { error, error_description: description, state, iss: ctx.origin }))
  if (q.get('response_type') !== 'code') return back('unsupported_response_type', 'Only code is answered.')
  const challenge = q.get('code_challenge') ?? ''
  if (q.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) return back('invalid_request', 'An S256 code challenge is needed.')
  const resource = q.get('resource')
  if (resource !== null && !isOurs(ctx, resource)) return back('invalid_target', 'This is not that resource.')
  const request = signRequest(ctx.keys, {
    connector: ctx.origin,
    name: client.name,
    client: client.id,
    redirect: goBack,
    challenge,
    ...(state !== undefined && { state }),
    until: ctx.now() + REQUEST_MS,
  })
  return redirect(withParams(ctx.appUrl, { request }))
}

/** A request this connector signed and still good, its body; or the answer that refuses it. */
function goodRequest(ctx: Ctx, request: unknown) {
  const asked = checkRequest(ctx.keys, request)
  if (!asked || asked.connector !== ctx.origin) return json(400, { error: 'not_ours', message: 'This request is not this connector’s.' })
  if (ctx.now() >= asked.until) return json(400, { error: 'expired', message: 'This sign-in is too old. Start it again from the AI app.' })
  return asked
}

/** GET /request: what a request this connector signed holds, for the app to show: the AI app's name, where the browser goes back to, and until when. Refused once it made its connection. */
export function request(ctx: Ctx, req: Request): Response {
  const text = new URL(req.url).searchParams.get('request')
  const asked = goodRequest(ctx, text)
  if (asked instanceof Response) return asked
  if (ctx.table.isUsed(requestId(text!))) return usedAnswer()
  return json(200, { name: asked.name, redirect: asked.redirect, until: asked.until })
}

const usedAnswer = () => json(409, { error: 'used', message: 'This request made its connection already. Start again from the AI app.' })

/** A JSON object from a request's body of at most `max` bytes, or null. */
async function jsonBody(req: Request, max: number): Promise<Record<string, unknown> | null> {
  const text = await req.text()
  if (new TextEncoder().encode(text).length > max) return null
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** POST /connect: the row the app hands over, one for each request, kept as it came, locked; and where the browser goes now, back to the AI app with a code. Past a cap of the table, 503 busy, and nothing is kept. */
export async function connect(ctx: Ctx, req: Request): Promise<Response> {
  const body = await jsonBody(req, 65_536)
  const asked = goodRequest(ctx, body?.request)
  if (asked instanceof Response) return asked
  const secret = bytesOf(body!.secret, SECRET_BYTES)
  let locked: Uint8Array | null = null
  try {
    locked = typeof body!.locked === 'string' ? b64u.decode(body!.locked) : null
  } catch {}
  if (!isRowId(body!.row) || !secret || !locked || !isRowSize(locked.length)) return json(400, { error: 'bad_row', message: 'This is not a row.' })
  const now = ctx.now()
  const until = now + CODE_MS
  const put = ctx.table.put(requestId(body!.request as string), asked.until, body!.row, now, until, await endProof(secret), locked)
  if (put === 'used') return usedAnswer()
  if (put === 'full') return json(503, { error: 'busy', message: 'This connector takes no more sign-ins right now: try again later.' }, { 'retry-after': '60' })
  if (put === 'taken') return json(409, { error: 'taken', message: 'A row of this id is here already.' })
  const code = await lockCode(ctx.keys, { row: body!.row, secret: body!.secret as string, client: asked.client, redirect: asked.redirect, challenge: asked.challenge, until })
  return json(200, { redirect: withParams(asked.redirect, { code, state: asked.state, iss: ctx.origin }) })
}

/** GET /denied: the person said No; the browser goes back to the AI app with access_denied. Only for a request this connector signed, and still good, so no one sends a browser anywhere through it. */
export function denied(ctx: Ctx, req: Request): Response {
  const asked = goodRequest(ctx, new URL(req.url).searchParams.get('request'))
  if (asked instanceof Response) return page(400, 'Not this connector’s, or too old', 'This request is not this connector’s, or is past its time.')
  return redirect(withParams(asked.redirect, { error: 'access_denied', error_description: 'The person said no.', state: asked.state, iss: ctx.origin }))
}

const oauthError = (error: string, description: string) => json(400, { error, error_description: description })

/** POST /token: the code for a token, once. */
export async function token(ctx: Ctx, req: Request): Promise<Response> {
  if (!/^application\/x-www-form-urlencoded\b/i.test(req.headers.get('content-type') ?? '')) return oauthError('invalid_request', 'The body is form-urlencoded.')
  const text = await req.text()
  if (text.length > 65_536) return oauthError('invalid_request', 'The body is too large.')
  const form = new URLSearchParams(text)
  if (form.get('grant_type') !== 'authorization_code') return oauthError('unsupported_grant_type', 'Only authorization_code.')
  const code = await openCode(ctx.keys, form.get('code'))
  if (!code || ctx.now() >= code.until) return oauthError('invalid_grant', 'This code is not good, or not any more.')
  if (form.get('client_id') !== code.client || form.get('redirect_uri') !== code.redirect) return oauthError('invalid_grant', 'This code was given to another client, or for another redirect.')
  const verifier = form.get('code_verifier') ?? ''
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || b64u.encode(createHash('sha256').update(verifier).digest()) !== code.challenge) return oauthError('invalid_grant', 'The code verifier does not match.')
  const resource = form.get('resource')
  if (resource !== null && !isOurs(ctx, resource)) return oauthError('invalid_target', 'This is not that resource.')
  if (!ctx.table.claim(code.row, ctx.now())) return oauthError('invalid_grant', 'This code was used, or its connection is gone.')
  return json(200, { access_token: await lockToken(ctx.keys, { row: code.row, secret: code.secret }), token_type: 'Bearer' }, { pragma: 'no-cache' })
}

const goneAnswer = () => json(404, { error: 'gone', message: 'No row of this id is here.' })

/** The row of `id` where `secret` is its secret, or the answer that refuses it: none here, or another secret. */
async function rowFor(ctx: Ctx, id: string, secret: Uint8Array) {
  const row = ctx.table.get(id)
  if (!row) return goneAnswer()
  if (!timingSafeEqual(await endProof(secret), row.proof)) return json(403, { error: 'not_yours', message: 'This is not that row’s secret.' })
  return row
}

/** POST /end: a row deleted, for whoever shows its secret, in the body. */
export async function end(ctx: Ctx, req: Request): Promise<Response> {
  const body = await jsonBody(req, 4_096)
  const secret = bytesOf(body?.secret, SECRET_BYTES)
  if (!body || !isRowId(body.row) || !secret) return json(400, { error: 'bad_request', message: 'A row’s id and its secret are needed.' })
  const row = await rowFor(ctx, body.row, secret)
  if (row instanceof Response) return row
  ctx.table.remove(body.row)
  return json(200, { ended: true })
}

/**
 * POST /share: the profiles a row shares replaced, for whoever shows its secret, in the body, with
 * the list the app locked as it locks a row for /connect, at most as large, 1 to 32 profiles, each
 * label and folder once. In the row's turn (turns.ts), so a call running finishes first and none
 * writes the old list back; what the row kept for a profile taken off goes (kept.ts, reshare). A row
 * still waiting for its token is not changed: the app tries again.
 */
export async function share(ctx: Ctx, req: Request): Promise<Response> {
  const body = await jsonBody(req, 65_536)
  const secret = bytesOf(body?.secret, SECRET_BYTES)
  let locked: Uint8Array | null = null
  try {
    locked = typeof body?.locked === 'string' ? b64u.decode(body.locked) : null
  } catch {}
  if (!body || !isRowId(body.row) || !secret || !locked || !isRowSize(locked.length)) return json(400, { error: 'bad_row', message: 'A row’s id, its secret and its profiles, locked, are needed.' })
  const id = body.row
  const first = await rowFor(ctx, id, secret)
  if (first instanceof Response) return first
  return inTurnOf(id, async () => {
    const row = await rowFor(ctx, id, secret)
    if (row instanceof Response) return row
    if (row.until !== null) return json(409, { error: 'waiting', message: 'This connection has not been given its token yet: try again in a minute.' })
    let shared: Shared[]
    try {
      ;({ shared } = await openRow(id, secret, locked))
    } catch {
      return json(400, { error: 'bad_row', message: 'These are not this row’s profiles.' })
    }
    if (new Set(shared.map((s) => s.label)).size !== shared.length || new Set(shared.map((s) => s.folder)).size !== shared.length) {
      return json(400, { error: 'bad_row', message: 'Each profile is shared once.' })
    }
    try {
      if (!(await reshare(ctx.table, id, secret, shared))) return goneAnswer()
    } catch (err) {
      if (err instanceof TooLarge) return json(413, { error: 'too_large', message: 'These profiles and what this connection keeps do not fit one row.' })
      throw err
    }
    return json(200, { shared: true })
  })
}

/** The 401 that sends the AI app to sign in, naming the resource metadata; with `invalid_token` where a token came but opens nothing. */
export function challenge(ctx: Ctx, error?: 'invalid_token'): Response {
  const said = [`resource_metadata="${metadataAt(ctx)}"`, ...(error ? [`error="${error}"`] : [])]
  return json(401, { error: error ?? 'unauthorized', message: 'Connect Forest again.' }, { 'www-authenticate': `Bearer ${said.join(', ')}` })
}

/** The row's id and secret a request's token carries; or the 401 with the challenge: no token, or one this connector did not lock. Nothing is read from the table yet. */
export async function tokenOf(ctx: Ctx, req: Request): Promise<{ row: string; secret: Uint8Array } | Response> {
  const header = req.headers.get('authorization')
  if (header === null) return challenge(ctx)
  const t = await openToken(ctx.keys, /^Bearer ([A-Za-z0-9_-]+)$/i.exec(header)?.[1])
  const secret = bytesOf(t?.secret, SECRET_BYTES)
  if (!t || !isRowId(t.row) || !secret) return challenge(ctx, 'invalid_token')
  return { row: t.row, secret }
}

/**
 * The row a token names, opened with its secret, and the profiles it shares, read for this request
 * alone, the row marked as used today; or the 401 with the challenge: a row that is gone, was never
 * given a token, or does not open with its secret. Read in the request's turn (turns.ts), so a change
 * to the profiles it shares (/share) is never written back over by a call that read them before it.
 */
export async function opened(ctx: Ctx, t: { row: string; secret: Uint8Array }): Promise<{ row: string; secret: Uint8Array; shared: Shared[] } | Response> {
  const row = ctx.table.get(t.row)
  // The sweep deletes a row no call used for 90 days, on a timer: one it has not reached yet, as just after a start, opens for no call either.
  if (!row || row.until !== null || isIdle(row, ctx.now())) return challenge(ctx, 'invalid_token')
  let shared: Shared[]
  try {
    ;({ shared } = await openRow(row.id, t.secret, row.locked))
  } catch {
    return challenge(ctx, 'invalid_token')
  }
  ctx.table.used(row.id, ctx.now())
  return { row: row.id, secret: t.secret, shared }
}
