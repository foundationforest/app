// The notify service's API, as its README says (services' notify/README.md, Its API), and nothing
// else: an email asked for, read and removed with its secret, a push address made and deleted, and
// news cleared. A service is passed in by its origin; the inside names none. Every request goes
// through the caller's fetch (`reach`), with no referrer, and a secret only in its header.
//
// The service answers an ask the same whether or not it holds the email, and a secret it never held
// as it answers a wrong one, `401 unknown_secret`: so the inside reads that answer as "holds no such
// secret", never as an error, and says nothing it cannot know.

import { base64urlnopad as b64u } from '@scure/base'

import { type Failed, NotAnswered } from './read.ts'
import type { Reach } from './send.ts'

/** Bytes in an email's secret, and in a push address. */
export const SECRET_BYTES = 32

/** An email as the service holds it for a secret: whether it is confirmed, its time zone and language, and how many push addresses it has. */
export type EmailView = { confirmed: boolean; zone: string; lang: string; addresses: number }

/** A push address the service made: the address, 32 bytes in base64url, and the endpoint a host pings for it. */
export type PushAddress = { address: string; endpoint: string }

/** The service refused, or answered other than its API says: its status and its code, `bad_answer` for an answer that is not one. */
export class NotifySaid extends Error {
  readonly status: number
  readonly code: string
  constructor(service: string, status: number, code: string) {
    super(`${service} said ${status} ${code}.`)
    this.name = 'NotifySaid'
    this.status = status
    this.code = code
  }
}

const isText = (v: unknown): v is string => typeof v === 'string'
/** Whether `v` is 32 bytes in base64url, in its one spelling. */
export const isPushAddress = (v: unknown): v is string => isText(v) && /^[A-Za-z0-9_-]{43}$/.test(v) && b64u.encode(b64u.decode(v)) === v

/** A request to the service: JSON in and out, the secret as a bearer token where given. NotAnswered where it does not answer. */
async function call(service: string, path: string, init: { method?: string; body?: unknown; secret?: string }, reach: Reach): Promise<{ status: number; body: { [k: string]: unknown } | null }> {
  let res: Response
  try {
    res = await (reach.fetch ?? fetch)(`${service}${path}`, {
      method: init.method ?? 'GET',
      headers: { ...(init.body !== undefined && { 'content-type': 'application/json' }), ...(init.secret && { authorization: `Bearer ${init.secret}` }) },
      ...(init.body !== undefined && { body: JSON.stringify(init.body) }),
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
  } catch (err) {
    throw new NotAnswered([{ host: service, error: (err as Error).message } satisfies Failed])
  }
  const body = (await res.json().catch(() => null)) as { [k: string]: unknown } | null
  return { status: res.status, body: body !== null && typeof body === 'object' && !Array.isArray(body) ? body : null }
}

/** The refusal an answer is, by its code where it gives one. */
const refusal = (service: string, a: { status: number; body: { [k: string]: unknown } | null }) => new NotifySaid(service, a.status, isText(a.body?.error) ? a.body.error : 'bad_answer')

/** The SHA-256 of a secret in base64url: what the service keeps of it, and what an ask sends as `id`. */
export async function secretHash(secret: Uint8Array): Promise<string> {
  return b64u.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(secret))))
}

/** An email asked for: `POST /v1/emails` with the email, a time zone, a language and the secret's hash. The service answers the same whatever the email. */
export async function askEmail(service: string, ask: { email: string; zone: string; lang: string; secret: Uint8Array }, reach: Reach = {}): Promise<void> {
  const a = await call(service, '/v1/emails', { method: 'POST', body: { email: ask.email, zone: ask.zone, lang: ask.lang, id: await secretHash(ask.secret) } }, reach)
  if (a.status !== 202) throw refusal(service, a)
}

/** The email a secret is the secret of, as the service holds it: `GET /v1/emails`. Null where it holds no such secret. */
export async function readEmail(service: string, secret: string, reach: Reach = {}): Promise<EmailView | null> {
  const a = await call(service, '/v1/emails', { secret }, reach)
  if (a.status === 401) return null
  const v = a.body
  if (a.status !== 200 || typeof v?.confirmed !== 'boolean' || !isText(v.zone) || !isText(v.lang) || !Number.isSafeInteger(v.addresses)) throw refusal(service, a)
  return { confirmed: v.confirmed, zone: v.zone, lang: v.lang, addresses: v.addresses as number }
}

/** The email a secret is the secret of, removed with its push addresses: `DELETE /v1/emails`. False where the service held no such secret: nothing left to remove. */
export async function removeEmail(service: string, secret: string, reach: Reach = {}): Promise<boolean> {
  const a = await call(service, '/v1/emails', { method: 'DELETE', secret }, reach)
  if (a.status === 401) return false
  if (a.status !== 200) throw refusal(service, a)
  return true
}

/** A new push address for the email a secret is the secret of: `POST /v1/addresses`. Null where the service holds no such secret; NotifySaid `too_many` past its cap. */
export async function newPushAddress(service: string, secret: string, reach: Reach = {}): Promise<PushAddress | null> {
  const a = await call(service, '/v1/addresses', { method: 'POST', secret }, reach)
  if (a.status === 401) return null
  const v = a.body
  if (a.status !== 201 || !isPushAddress(v?.address) || !isText(v.endpoint)) throw refusal(service, a)
  return { address: v.address, endpoint: v.endpoint }
}

/** A push address deleted: `DELETE /v1/addresses/<address>`. Whether the service held it for that secret. */
export async function deletePushAddress(service: string, secret: string, address: string, reach: Reach = {}): Promise<boolean> {
  if (!isPushAddress(address)) throw new Error('A push address is 32 bytes in base64url.')
  const a = await call(service, `/v1/addresses/${address}`, { method: 'DELETE', secret }, reach)
  if (a.status === 401 || a.status === 404) return false
  if (a.status !== 200) throw refusal(service, a)
  return true
}

/** The news of these push addresses cleared: `POST /v1/seen`, which takes no secret. */
export async function seenAt(service: string, addresses: readonly string[], reach: Reach = {}): Promise<void> {
  if (!addresses.length) return
  const a = await call(service, '/v1/seen', { method: 'POST', body: { addresses } }, reach)
  if (a.status !== 200) throw refusal(service, a)
}

/**
 * An email asked onto the waitlist for free face checks: `POST /v1/waitlist`, with no secret. True
 * once asked: the service answers the same whatever the email, before anything is done, so true says
 * it was asked, never that it is on the list. False where the service has no waitlist (`404`): the
 * offer has nowhere to go. NotifySaid `bad_request` for what the service takes for no email.
 */
export async function joinWaitlist(service: string, email: string, reach: Reach = {}): Promise<boolean> {
  const a = await call(service, '/v1/waitlist', { method: 'POST', body: { email } }, reach)
  if (a.status === 404) return false
  if (a.status !== 202) throw refusal(service, a)
  return true
}
