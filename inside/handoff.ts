// What the app and its connector hand each other while an AI app connects: the request, which the
// connector signs and answers for, and the row, which the app locks and the connector keeps. Both
// sides import this file, so the two never disagree on a byte.
//
// The request is the connector's: it names the connector, the AI app as its client document names
// it, and where the browser goes back to. The app reads from it only which connector to ask: what
// it shows the person, and acts on, is what that connector answers for it (connections.ts).
//
// The row holds, for each profile the person shared, its label, its folder id, its hosts, and the
// access key handed to the AI app with that key's id; where morning emails are on, also its push
// address at the notify service, with that service, so the connector clears its news (emails.ts).
// The app locks it, before it leaves the device,
// with a key made from the row's secret: 32 random bytes that only the AI app's token carries. So the
// connector stores what it cannot open, and opens it only while it answers a request carrying that
// token. The row's id is locked in with it, so a row moved under another id does not open. It is
// padded, so its size, a multiple of ROW_PAGE, does not say how many profiles it shares. Once the AI
// app calls, the connector locks the row again, with the same key, with what it keeps beside the
// profiles: where it has read up to, and each profile's pieces (connector/kept.ts).

import { MAX_HOSTS, normalizeOrigin } from '@foundationforest/hosts'
import { hkdf, lockWith, openWith } from '@foundationforest/keys'
import { base58, base64urlnopad as b64u } from '@scure/base'

/** Bytes in a row's secret. */
export const SECRET_BYTES = 32
/** Bytes in a row's id, written as lower-case hex. */
export const ROW_ID_BYTES = 16
/** The most profiles one row shares. */
export const MAX_SHARED = 32
/** A locked row's size is a multiple of this. */
export const ROW_PAGE = 4_096
/** The most bytes a locked row has: enough for 32 profiles with labels and hosts of common lengths. */
export const MAX_ROW_BYTES = 8 * ROW_PAGE
/** The most characters, as a person sees them, an AI app's name keeps. */
export const NAME_LENGTH = 64
/** What locking adds to a row: lockWith's nonce and tag. */
export const LOCK_BYTES = 28

// Texts a key is made with: their bytes never change, or no row locked before would open again.
const ROW_TEXT = 'forest-connector/row'
const END_TEXT = 'forest-connector/end'

const isHex = (text: unknown, bytes: number): text is string => typeof text === 'string' && new RegExp(`^[0-9a-f]{${bytes * 2}}$`).test(text)
/** Whether `text` is a row's id: 16 bytes in lower-case hex. */
export const isRowId = (text: unknown): text is string => isHex(text, ROW_ID_BYTES)
/** Whether a locked row has a size a row can have: a whole number of pages, at most MAX_ROW_BYTES. */
export const isRowSize = (bytes: number): boolean => bytes >= ROW_PAGE && bytes <= MAX_ROW_BYTES && bytes % ROW_PAGE === 0

/** Whether `text` is a folder id: 32 bytes in base58, in its one spelling. */
export function isFolderId(text: unknown): text is string {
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

/** Direction marks and isolates: they make text read in another order than it is stored. */
const DIRECTION = /[؜‎‏‪-‮⁦-⁩]/g

/**
 * An AI app's name as Forest shows it: one line of well-formed text, control characters and line
 * breaks made spaces, direction marks taken out, spaces run together, cut to NAME_LENGTH characters
 * as a person sees them. Null where nothing is left, or the text is not well formed.
 */
export function cleanName(text: unknown): string | null {
  if (typeof text !== 'string' || !text.isWellFormed()) return null
  const line = text.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ').replace(DIRECTION, '').replace(/\s+/g, ' ').trim()
  const seen = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(line)].slice(0, NAME_LENGTH)
  return seen.map((s) => s.segment).join('').trim() || null
}

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]']

/**
 * Whether `text` is an address the browser may be sent back to: https, or http on loopback, where an
 * app on the person's own machine listens (RFC 8252); no user in it and no fragment.
 */
export function isAddress(text: unknown): text is string {
  if (typeof text !== 'string') return false
  let u: URL
  try {
    u = new URL(text)
  } catch {
    return false
  }
  return (u.protocol === 'https:' || (u.protocol === 'http:' && LOOPBACK.includes(u.hostname))) && !u.username && !u.password && !u.hash
}

/** The request's body, as the connector writes it: the connector, the AI app's name and client id, where it goes back to, and what only the connector reads back (the PKCE challenge, the AI app's state). */
export type RequestBody = { connector: string; name: string; client: string; redirect: string; challenge: string; state?: string; until: number }

/** Why a request's body is not one, or null. */
function wrongInRequest(b: Partial<RequestBody>): string | null {
  if (typeof b.connector !== 'string' || normalizeOrigin(b.connector) !== b.connector) return 'its connector is an origin'
  if (typeof b.name !== 'string' || cleanName(b.name) !== b.name) return 'its name is one clean line'
  for (const field of ['client', 'redirect', 'challenge'] as const) if (typeof b[field] !== 'string' || !b[field]) return `it has a ${field}`
  if (!isAddress(b.client)) return 'its client is an address'
  if (!isAddress(b.redirect)) return 'it goes back to an address'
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

/** The connector a request names, read and not checked: only whom to ask about it. */
export const connectorOf = (request: string): string => requestBody(request).connector

/**
 * One profile a row shares: its label, folder id and hosts, and the access key handed out, its id and
 * its secret in base64url; and, where morning emails are on, the notify service by its origin and the
 * profile's push address there, so the connector clears its news once its tools read it.
 */
export type Shared = { label: string; folder: string; hosts: string[]; id: string; key: string; notify?: string; address?: string }

/** A profile as a row holds it: its fields, in their order, the push address only with its service. */
const sharedOf = ({ label, folder, hosts, id, key, notify, address }: Shared): Shared => ({ label, folder, hosts, id, key, ...(notify !== undefined && address !== undefined && { notify, address }) })

/** Why `s` is not a profile as a row shares it, or null. */
function wrongInShared(s: Partial<Shared>): string | null {
  if (typeof s.label !== 'string' || !s.label || !s.label.isWellFormed()) return 'a label is text, not empty'
  if (!isFolderId(s.folder)) return 'a folder id is 32 bytes in base58'
  if (!Array.isArray(s.hosts) || s.hosts.length < 1 || s.hosts.length > MAX_HOSTS || !s.hosts.every((h) => typeof h === 'string' && normalizeOrigin(h) === h)) return `a profile has 1 to ${MAX_HOSTS} hosts`
  if (!isHex(s.id, 16)) return "a key's id is 16 bytes in hex"
  if (!bytesOf(s.key, 32)) return 'a key is 32 bytes in base64url'
  if ((s.notify === undefined) !== (s.address === undefined)) return 'a push address comes with its service'
  if (s.notify !== undefined && (typeof s.notify !== 'string' || normalizeOrigin(s.notify) !== s.notify)) return 'a notify service is an origin'
  if (s.address !== undefined && !bytesOf(s.address, 32)) return 'a push address is 32 bytes in base64url'
  return null
}

/** The profiles picked do not fit in one row: share fewer at a time. */
export class TooLarge extends Error {
  constructor() {
    super(`These profiles do not fit in one connection (${MAX_ROW_BYTES / 1_024} KiB): connect fewer at a time.`)
    this.name = 'TooLarge'
  }
}

/** The key a row is locked with: from its secret, never stored. */
const rowKey = (secret: Uint8Array) => hkdf(secret, ROW_TEXT, 32)

/** What shows the connector a row's secret without opening the row: made from the secret, and kept beside the row, so ending needs the secret and opens nothing. */
export const endProof = (secret: Uint8Array) => hkdf(secret, END_TEXT, 32)

/**
 * A row's text before it is locked: its id, what it shares, and what the connector keeps beside them
 * (`kept`, its own, none when the app hands the row over), filled with spaces in `pad` so it locks to
 * a whole number of pages. TooLarge past `most` bytes locked, MAX_ROW_BYTES unless given.
 */
export function rowText(id: string, shared: readonly Shared[], kept?: unknown, most: number = MAX_ROW_BYTES): Uint8Array {
  const body = { row: id, shared: shared.map(sharedOf), ...(kept !== undefined && { kept }) }
  const size = new TextEncoder().encode(JSON.stringify({ ...body, pad: '' })).length
  const locked = Math.ceil((size + LOCK_BYTES) / ROW_PAGE) * ROW_PAGE
  if (locked > most) throw new TooLarge()
  return new TextEncoder().encode(JSON.stringify({ ...body, pad: ' '.repeat(locked - LOCK_BYTES - size) }))
}

/** A row, locked with its secret: what the connector keeps. With `kept`, what the connector keeps beside the profiles, at most `most` bytes locked (rowText). */
export async function lockRow(id: string, secret: Uint8Array, shared: readonly Shared[], kept?: unknown, most?: number): Promise<Uint8Array> {
  if (!isRowId(id)) throw new Error('A row’s id is 16 bytes in hex.')
  if (shared.length < 1 || shared.length > MAX_SHARED) throw new Error(`A row shares 1 to ${MAX_SHARED} profiles.`)
  for (const s of shared) {
    const wrong = wrongInShared(s)
    if (wrong) throw new Error(`Not a profile to share: ${wrong}.`)
  }
  return lockWith(await rowKey(secret), rowText(id, shared, kept, most))
}

/** A row opened with its secret: the profiles it shares, and what the connector keeps beside them, unread, undefined where it keeps nothing yet. Throws where the secret does not open it, or it is not a row of this id. */
export async function openRow(id: string, secret: Uint8Array, locked: Uint8Array): Promise<{ shared: Shared[]; kept: unknown }> {
  const opened: { row?: unknown; shared?: unknown; kept?: unknown } = JSON.parse(new TextDecoder().decode(await openWith(await rowKey(secret), locked)))
  if (opened.row !== id || !Array.isArray(opened.shared) || opened.shared.length < 1 || opened.shared.length > MAX_SHARED) throw new Error('This is not that row.')
  for (const s of opened.shared) if (typeof s !== 'object' || s === null || wrongInShared(s)) throw new Error('This is not that row.')
  return { shared: (opened.shared as Shared[]).map(sharedOf), kept: opened.kept }
}
