// What the app and its connector hand each other while an AI app connects: the request, which the
// connector signs and the app only reads, and the row, which the app locks and the connector keeps.
// Both sides import this file, so the two never disagree on a byte.
//
// The request is the connector's: it names the connector, the AI app as its client document names
// it, and where the browser goes back to. The app reads it to show the person who asks, and hands it
// back with the row; only the connector checks its signature and its time.
//
// The row holds, for each profile the person shared, its label, its folder id, its hosts, and the
// access key handed to the AI app with that key's id. The app locks it, before it leaves the device,
// with a key made from the row's secret: 32 random bytes that only the AI app's token carries. So the
// connector stores what it cannot open, and opens it only while it answers a request carrying that
// token. The row's id is locked in with it, so a row moved under another id does not open.

import { MAX_HOSTS, normalizeOrigin } from '@foundationforest/hosts'
import { hkdf, lockWith, openWith } from '@foundationforest/keys'
import { base58, base64urlnopad as b64u } from '@scure/base'

/** Bytes in a row's secret. */
export const SECRET_BYTES = 32
/** Bytes in a row's id, written as lower-case hex. */
export const ROW_ID_BYTES = 16
/** The most profiles one row shares. */
export const MAX_SHARED = 32

// Texts a key is made with: their bytes never change, or no row locked before would open again.
const ROW_TEXT = 'forest-connector/row'
const END_TEXT = 'forest-connector/end'

const isHex = (text: unknown, bytes: number): text is string => typeof text === 'string' && new RegExp(`^[0-9a-f]{${bytes * 2}}$`).test(text)
/** Whether `text` is a row's id: 16 bytes in lower-case hex. */
export const isRowId = (text: unknown): text is string => isHex(text, ROW_ID_BYTES)

/** Whether `text` is a folder id: 32 bytes in base58, in its one spelling. */
function isFolderId(text: unknown): boolean {
  if (typeof text !== 'string') return false
  try {
    const bytes = base58.decode(text)
    return bytes.length === 32 && base58.encode(bytes) === text
  } catch {
    return false
  }
}

/** Bytes from base64url without padding, of exactly `length`, or null. */
export function bytesOf(text: unknown, length: number): Uint8Array | null {
  if (typeof text !== 'string') return null
  try {
    const bytes = b64u.decode(text)
    return bytes.length === length && b64u.encode(bytes) === text ? bytes : null
  } catch {
    return null
  }
}

/** What the connector asks, as the app reads it. */
export type Asked = {
  /** The connector's origin: where the row goes, and the issuer the AI app checks. */
  connector: string
  /** The AI app's name, from its client document. */
  name: string
  /** Its client id: the address of that document. */
  client: string
  /** Where the browser goes back to. */
  redirect: string
  /** Until when the request is good, in ms since 1970. */
  until: number
}

/** The request's body, as the connector writes it: what the app reads, and what only the connector reads back (the PKCE challenge, the AI app's state, the resource). */
export type RequestBody = { connector: string; name: string; client: string; redirect: string; challenge: string; state?: string; resource: string; until: number }

/** Why a request's body is not one, or null. */
function wrongInRequest(b: Partial<RequestBody>): string | null {
  if (typeof b.connector !== 'string' || normalizeOrigin(b.connector) !== b.connector) return 'its connector is an origin'
  if (typeof b.name !== 'string' || !b.name || b.name.length > 100) return 'its name is 1 to 100 characters'
  for (const field of ['client', 'redirect', 'challenge', 'resource'] as const) if (typeof b[field] !== 'string' || !b[field]) return `it has a ${field}`
  if (b.state !== undefined && typeof b.state !== 'string') return 'its state is text'
  if (!Number.isSafeInteger(b.until)) return 'it says until when'
  return null
}

/** A request's body, from its text: base64url of its JSON, a dot, then the connector's signature. The signature is not checked here: only the connector can. */
export function requestBody(request: string): RequestBody {
  const [body, signature, ...more] = request.split('.')
  if (!body || !signature || more.length) throw new Error('This is not a connector’s request.')
  let parsed: Partial<RequestBody>
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b64u.decode(body)))
  } catch {
    throw new Error('This is not a connector’s request.')
  }
  const wrong = typeof parsed === 'object' && parsed !== null ? wrongInRequest(parsed) : 'it is an object'
  if (wrong) throw new Error(`This is not a connector’s request: ${wrong}.`)
  return parsed as RequestBody
}

/** What the person is asked, from the request: who asks, the connector it goes through, and where the browser goes back to. */
export function readRequest(request: string): Asked {
  const { connector, name, client, redirect, until } = requestBody(request)
  return { connector, name, client, redirect, until }
}

/** One profile a row shares: its label, folder id and hosts, and the access key handed out, its id and its secret in base64url. */
export type Shared = { label: string; folder: string; hosts: string[]; id: string; key: string }

/** Why `s` is not a profile as a row shares it, or null. */
function wrongInShared(s: Partial<Shared>): string | null {
  if (typeof s.label !== 'string' || !s.label || !s.label.isWellFormed()) return 'a label is text, not empty'
  if (!isFolderId(s.folder)) return 'a folder id is 32 bytes in base58'
  if (!Array.isArray(s.hosts) || s.hosts.length < 1 || s.hosts.length > MAX_HOSTS || !s.hosts.every((h) => typeof h === 'string' && normalizeOrigin(h) === h)) return `a profile has 1 to ${MAX_HOSTS} hosts`
  if (!isHex(s.id, 16)) return "a key's id is 16 bytes in hex"
  if (!bytesOf(s.key, 32)) return 'a key is 32 bytes in base64url'
  return null
}

/** The key a row is locked with: from its secret, never stored. */
const rowKey = (secret: Uint8Array) => hkdf(secret, ROW_TEXT, 32)

/** What shows the connector a row's secret without opening the row: made from the secret, and kept beside the row, so ending needs the secret and opens nothing. */
export const endProof = (secret: Uint8Array) => hkdf(secret, END_TEXT, 32)

/** A row, locked with its secret: what the connector keeps. */
export async function lockRow(id: string, secret: Uint8Array, shared: readonly Shared[]): Promise<Uint8Array> {
  if (!isRowId(id)) throw new Error('A row’s id is 16 bytes in hex.')
  if (shared.length < 1 || shared.length > MAX_SHARED) throw new Error(`A row shares 1 to ${MAX_SHARED} profiles.`)
  for (const s of shared) {
    const wrong = wrongInShared(s)
    if (wrong) throw new Error(`Not a profile to share: ${wrong}.`)
  }
  const text = JSON.stringify({ row: id, shared: shared.map(({ label, folder, hosts, id, key }) => ({ label, folder, hosts, id, key })) })
  return lockWith(await rowKey(secret), new TextEncoder().encode(text))
}

/** A row opened with its secret: the profiles it shares. Throws where the secret does not open it, or it is not a row of this id. */
export async function openRow(id: string, secret: Uint8Array, locked: Uint8Array): Promise<Shared[]> {
  const opened: { row?: unknown; shared?: unknown } = JSON.parse(new TextDecoder().decode(await openWith(await rowKey(secret), locked)))
  if (opened.row !== id || !Array.isArray(opened.shared) || opened.shared.length < 1 || opened.shared.length > MAX_SHARED) throw new Error('This is not that row.')
  for (const s of opened.shared) if (typeof s !== 'object' || s === null || wrongInShared(s)) throw new Error('This is not that row.')
  return opened.shared as Shared[]
}
