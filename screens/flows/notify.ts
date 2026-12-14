// Morning emails, through the notify service (services' notify/, its API as its README says): the
// app makes a secret for one email and keeps it on this device; the service keeps only its hash,
// with the email, its time zone and language. Nothing is sent but one confirmation message until its
// link's button is pressed. Registering each folder's push address at its hosts (the host client's
// registerPush, under an access key of the app's own) is the inside's to add: until then the service
// holds the email confirmed, with no address to ping it.

import { base64urlnopad } from '@scure/base'

import { NOTIFY } from '../config.ts'
import { Said } from '../said.ts'

const AT = 'forest/app/notify'

type Kept = { email: string; secret: string }

const kept = (): Kept | null => {
  try {
    return JSON.parse(localStorage.getItem(AT) ?? 'null') as Kept | null
  } catch {
    return null
  }
}

export const keptEmail = () => kept()?.email ?? null

async function call(path: string, init: RequestInit = {}, secret?: string): Promise<Response> {
  if (!NOTIFY) throw new Said('Morning emails are not available yet.')
  const res = await fetch(`${NOTIFY}${path}`, {
    ...init,
    headers: { ...(init.body && { 'content-type': 'application/json' }), ...(secret && { authorization: `Bearer ${secret}` }) },
    referrerPolicy: 'no-referrer',
  })
  if (!res.ok && res.status !== 202) throw new Said(res.status === 401 ? 'This device no longer holds these emails. Turn them on again.' : 'Forest could not be reached. Try again.')
  return res
}

/** Turn on morning emails for `email`: a secret made and kept here, its hash sent with the time zone and language. */
export async function turnOn(email: string): Promise<void> {
  const secret = crypto.getRandomValues(new Uint8Array(32))
  const id = base64urlnopad.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', secret)))
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const lang = navigator.language || 'en'
  await call('/v1/emails', { method: 'POST', body: JSON.stringify({ email, zone, lang, id }) })
  localStorage.setItem(AT, JSON.stringify({ email, secret: base64urlnopad.encode(secret) } satisfies Kept))
}

/** Whether the email kept here is confirmed. */
export async function confirmed(): Promise<boolean> {
  const k = kept()
  if (!k) return false
  const body = (await (await call('/v1/emails', {}, k.secret)).json()) as { confirmed?: unknown }
  return !!body.confirmed
}

/** Stop morning emails: the email and its addresses removed at the service, and the secret here. */
export async function turnOff(): Promise<void> {
  const k = kept()
  if (k) await call('/v1/emails', { method: 'DELETE' }, k.secret)
  localStorage.removeItem(AT)
}
