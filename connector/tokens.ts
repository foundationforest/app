// What the connector hands out during a sign-in, each signed or locked with its own key, so nothing
// about a sign-in is stored but the row and the requests used, and each piece checks itself:
//
// - the request, signed: base64url of its JSON, a dot, then an HMAC-SHA256 of that text. The app
//   asks the connector what it holds (GET /request) and hands it back with the row; it holds no
//   secret. Good for 10 minutes, and makes one row (table.ts).
// - the code, locked: it carries the row's secret through the browser to the AI app, so it is never
//   in an address in the clear. Good for 60 seconds, and redeemed once (the table marks the row).
// - the token, locked: it carries the row's id and secret. It has no end: the person ends the
//   connection in the app, and a row no call uses for 90 days goes.
//
// Each kind has its own key, made from the connector's key with its own text and the connector's
// own address, so one kind is never read as another, and none made at one address works at another.
// Locking is the standards' lockWith: AES-256-GCM with a random nonce.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { hkdf, lockWith, openWith } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import { type RequestBody, requestBody } from '../inside/handoff.ts'

/** How long a request is good for: unlocking the device and choosing. */
export const REQUEST_MS = 10 * 60_000
/** How long a code is good for: the AI app redeems it at once. */
export const CODE_MS = 60_000

/** What a code carries: the row and its secret, and what the token request must match. */
export type CodeBody = { row: string; secret: string; client: string; redirect: string; challenge: string; until: number }
/** What a token carries: the row and its secret. */
export type TokenBody = { row: string; secret: string }

// Texts the connector's keys are made with, each followed by a space and the connector's origin:
// their bytes never change, or every token given out before would stop opening.
const TEXTS = { request: 'forest-connector/request', code: 'forest-connector/code', token: 'forest-connector/token' } as const

/** The connector's own keys, one for each kind, made from its key and its address. */
export type Keys = Record<keyof typeof TEXTS, Uint8Array>

/** The keys of each kind, from the connector's key and its origin. */
export async function keysOf(key: Uint8Array, origin: string): Promise<Keys> {
  const made = async (text: string) => hkdf(key, `${text} ${origin}`, 32)
  return { request: await made(TEXTS.request), code: await made(TEXTS.code), token: await made(TEXTS.token) }
}

const mac = (key: Uint8Array, text: string) => createHmac('sha256', key).update(text).digest()
const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))

/** A request, signed. */
export function signRequest(keys: Keys, body: RequestBody): string {
  const text = b64u.encode(json(body))
  return `${text}.${b64u.encode(mac(keys.request, text))}`
}

/** What the table knows a used request by: the SHA-256 of its text. */
export const requestId = (request: string): Uint8Array => new Uint8Array(createHash('sha256').update(request).digest())

/** A request this connector signed, its body; null where it did not sign it. Its time is the caller's to check. */
export function checkRequest(keys: Keys, request: unknown): RequestBody | null {
  if (typeof request !== 'string' || request.length > 8_192) return null
  const [text, signature] = request.split('.')
  if (!text || !signature) return null
  let given: Uint8Array
  try {
    given = b64u.decode(signature)
  } catch {
    return null
  }
  const expected = mac(keys.request, text)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    return requestBody(request)
  } catch {
    return null
  }
}

/** Something locked with a kind's key, as text. */
async function lockText(key: Uint8Array, value: unknown): Promise<string> {
  return b64u.encode(await lockWith(key, json(value)))
}

/** What a text locked with a kind's key holds; null where it does not open. */
async function openText(key: Uint8Array, text: unknown): Promise<Record<string, unknown> | null> {
  if (typeof text !== 'string' || text.length > 8_192) return null
  try {
    const opened: unknown = JSON.parse(new TextDecoder().decode(await openWith(key, b64u.decode(text))))
    return typeof opened === 'object' && opened !== null ? (opened as Record<string, unknown>) : null
  } catch {
    return null
  }
}

const isText = (v: unknown): v is string => typeof v === 'string'

export const lockCode = (keys: Keys, body: CodeBody) => lockText(keys.code, body)

/** A code this connector locked, opened; null where it is not one. Its time is the caller's to check. */
export async function openCode(keys: Keys, code: unknown): Promise<CodeBody | null> {
  const b = await openText(keys.code, code)
  if (!b || ![b.row, b.secret, b.client, b.redirect, b.challenge].every(isText) || !Number.isSafeInteger(b.until)) return null
  return b as CodeBody
}

export const lockToken = (keys: Keys, body: TokenBody) => lockText(keys.token, body)

/** A token this connector locked, opened; null where it is not one. */
export async function openToken(keys: Keys, token: unknown): Promise<TokenBody | null> {
  const b = await openText(keys.token, token)
  return b && [b.row, b.secret].every(isText) ? (b as TokenBody) : null
}
