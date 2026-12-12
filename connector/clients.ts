// The AI app, as its client document says (OAuth Client ID Metadata Documents, which the MCP
// specification of 2026-07-28 prefers): its client id is the https address of a JSON document that
// names it and lists where the browser may go back to. The connector reads it at each sign-in,
// through the guard, and keeps nothing. No AI app registers by request (DCR): Claude and ChatGPT
// both read this way, and the specification deprecates the other.

import { cleanName } from '../inside/handoff.ts'

/** The most bytes a client document may have, and how long reading it may take. */
export const CLIENT_DOCUMENT = { maxBytes: 65_536, timeoutMs: 10_000 } as const

/** An AI app, as its document says: its client id, its name and where the browser may go back to. */
export type Client = { id: string; name: string; redirects: string[] }

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]']

/** Whether a client id is one: an https address with a path, no fragment, nothing more to it; http on loopback too where the guard lets loopback through (the tests). */
export function isClientId(id: string, loopback: boolean): boolean {
  let u: URL
  try {
    u = new URL(id)
  } catch {
    return false
  }
  const scheme = u.protocol === 'https:' || (loopback && u.protocol === 'http:' && LOOPBACK.includes(u.hostname))
  return scheme && u.pathname !== '/' && !u.hash && !u.username && !u.password
}

/**
 * The AI app `id` names, from its document; throws, with why, where it is not one. Why is only what
 * this connector found in the document: never what the network said, which could tell of what is
 * behind the address.
 */
export async function readClient(id: string, get: typeof fetch, loopback: boolean): Promise<Client> {
  if (!isClientId(id, loopback)) throw new Error('its client id is not the https address of a document')
  let doc: { client_id?: unknown; client_name?: unknown; redirect_uris?: unknown }
  try {
    const res = await get(id, { headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error()
    doc = await res.json()
  } catch {
    throw new Error('its client document could not be read')
  }
  if (typeof doc !== 'object' || doc === null || doc.client_id !== id) throw new Error('its client document names another client id')
  const name = cleanName(doc.client_name)
  if (!name) throw new Error('its client document gives no name')
  if (!Array.isArray(doc.redirect_uris) || !doc.redirect_uris.length || !doc.redirect_uris.every((r) => typeof r === 'string')) throw new Error('its client document lists no redirect')
  return { id, name, redirects: doc.redirect_uris as string[] }
}

/**
 * Whether the browser may go back to `redirect`: one of the document's, exactly; or, for one on
 * loopback over http, the same but for its port, which a local app picks when it starts (RFC 8252,
 * 7.3; Claude Code lists http://localhost/callback and http://127.0.0.1/callback). Only https, or
 * http on loopback, and never a fragment (OAuth 2.1).
 */
export function mayGoBackTo(client: Client, redirect: string): boolean {
  let asked: URL
  try {
    asked = new URL(redirect)
  } catch {
    return false
  }
  const loopback = asked.protocol === 'http:' && LOOPBACK.includes(asked.hostname)
  if ((asked.protocol !== 'https:' && !loopback) || asked.hash || asked.username || asked.password) return false
  return client.redirects.some((listed) => {
    if (listed === redirect) return true
    if (!loopback) return false
    try {
      const l = new URL(listed)
      return l.protocol === 'http:' && l.hostname === asked.hostname && l.pathname === asked.pathname && l.search === asked.search
    } catch {
      return false
    }
  })
}
