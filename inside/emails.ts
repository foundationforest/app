// Morning emails: at most one email a morning saying there is news in Forest, sent by a notify
// service (services' notify/README.md) that a host pings when a folder has news (its README, Pushes).
// The service API is notify.ts; this is what the app does with it.
//
// What morning emails need is kept in one locked entry in the person's Profiles folder, at `emails`,
// as the list of started folders is kept (started.ts), so any device holding the seed finds them and
// none keeps them: the service, the email, the email's secret (32 random bytes, of which the service
// keeps only the SHA-256), and each profile's push address, by label, with the hosts it is registered
// at. The body is padded to a multiple of EMAILS_BYTES, so its size does not say how many profiles
// there are.
//
// Each started profile has a push address of its own: the service makes it, and it is registered at
// each of the folder's hosts with the host client's registerPush, under the app's own key of the
// folder's present life, so the host pings it when a knock for that folder is taken or a flag on one
// of its knocks rises. One a profile, never one for several: one endpoint registered for several
// folders tells a host they belong together. The service never learns a folder id, and the host never
// learns the email: the address is all they share.

import { type Body, MAX_HOSTS, canonical, folderIdOf, isDelete, normalizeOrigin } from '@foundationforest/hosts'
import { type MainKey, mainKey } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import { registerPush } from '../host/client.ts'
import { writerAt } from './balance.ts'
import { Closed, NotStarted, NotTaken, openLocked, writeEntries } from './folders.ts'
import { type EmailView, SECRET_BYTES, askEmail, deletePushAddress, isPushAddress, newPushAddress, readEmail, removeEmail, seenAt } from './notify.ts'
import { type Failed, NotAnswered, type Read, readFolderAt, whyNot } from './read.ts'
import { type Reach, oneAtATime } from './send.ts'
import type { Listed } from './started.ts'
import { NoHosts } from './unlock.ts'

/** Where morning emails are kept in the Profiles folder. */
export const EMAILS_PATH = 'emails'
/** The size the entry's canonical text is padded to, or to a multiple of. */
export const EMAILS_BYTES = 4_096

/** One profile's push address, and the hosts of its folder it was registered at. */
export type Pushed = { label: string; address: string; hosts: string[] }

/** Morning emails as the Profiles folder keeps them: the service by its origin, the email, its secret in base64url, and each profile's push address, sorted by label. */
export type Emails = { service: string; email: string; secret: string; addresses: Pushed[] }

/** Where morning emails stand: off (nothing kept, or the service holds no such secret: stopped by its link, or never asked); waiting for the link to be pressed; or on. */
export type EmailsState = { state: 'off'; emails: Emails | null } | { state: 'waiting' | 'on'; emails: Emails }

/** The entry at `emails` is not one this app reads, or, to write over, has fields it does not know, perhaps from a newer version. */
export class UnknownEmails extends Error {
  constructor() {
    super('Morning emails are kept in a form this app does not read. Update the app.')
    this.name = 'UnknownEmails'
  }
}

/** Morning emails are on already, or waiting for the link: turn them off first. */
export class EmailsOn extends Error {
  constructor() {
    super('Morning emails are on already for this Forest: turn them off first.')
    this.name = 'EmailsOn'
  }
}

/**
 * The service holds no secret for the email just asked for: it sent no link now. It sends one at most
 * once a day to an email, and none past its cap for the day, or to an email it holds for another
 * secret, though then a link may still come from an ask before.
 */
export class NotAsked extends Error {
  constructor() {
    super('No link went to this email just now: Forest sends one at most once a day to an email. If a link comes, press it; otherwise try again tomorrow.')
    this.name = 'NotAsked'
  }
}

const isText = (v: unknown): v is string => typeof v === 'string'
const isOrigin = (v: unknown): v is string => isText(v) && normalizeOrigin(v) === v
const isHosts = (v: unknown): v is string[] => Array.isArray(v) && v.length >= 1 && v.length <= MAX_HOSTS && v.every(isOrigin) && new Set(v).size === v.length
const isSecret = (v: unknown): v is string => isPushAddress(v)
const byLabel = (list: readonly Pushed[]): Pushed[] => [...list].sort((a, b) => (a.label < b.label ? -1 : 1))

/** The emails a body holds; with `exact`, nothing but its fields and `pad`. UnknownEmails where it is not one. */
function emailsOf(body: Body, exact: boolean): Emails {
  const { service, email, secret, addresses, pad, ...rest } = body
  if (!isOrigin(service) || !isText(email) || !email || !isSecret(secret) || !Array.isArray(addresses)) throw new UnknownEmails()
  if (exact && (Object.keys(rest).length || typeof pad !== 'string')) throw new UnknownEmails()
  const pushed = addresses.map((a): Pushed => {
    if (typeof a !== 'object' || a === null || Array.isArray(a)) throw new UnknownEmails()
    const { label, address, hosts, ...more } = a as { [k: string]: unknown }
    if (!isText(label) || !label || !label.isWellFormed() || !isPushAddress(address) || !isHosts(hosts) || (exact && Object.keys(more).length)) throw new UnknownEmails()
    return { label, address, hosts: [...hosts].sort() }
  })
  if (new Set(pushed.map((p) => p.label)).size !== pushed.length) throw new UnknownEmails()
  return { service, email, secret, addresses: byLabel(pushed) }
}

/** The entry's body: the emails, each push address sorted by label, its canonical text padded with spaces to a multiple of EMAILS_BYTES. */
export function emailsBody(e: Emails): Body {
  const body = { service: e.service, email: e.email, secret: e.secret, addresses: byLabel(e.addresses).map(({ label, address, hosts }) => ({ label, address, hosts: [...hosts].sort() })) }
  const size = new TextEncoder().encode(canonical({ ...body, pad: '' })).length
  return { ...body, pad: ' '.repeat(Math.ceil(size / EMAILS_BYTES) * EMAILS_BYTES - size) }
}

/**
 * The emails a read of the Profiles folder holds, read with EMAILS_PATH among its paths: null where
 * there is none, or it was deleted. UnknownEmails where it is plain, does not open, or is not one;
 * with `exact`, also where it has fields this app does not know.
 */
export async function emailsIn(main: MainKey, read: Read, exact = false): Promise<Emails | null> {
  const held = read.current.get(EMAILS_PATH)
  if (!held || isDelete(held)) return null
  if (held.fields.locked === undefined) throw new UnknownEmails()
  let body: Body
  try {
    body = await openLocked(main, held)
  } catch {
    throw new UnknownEmails()
  }
  return emailsOf(body, exact)
}

/** The Profiles folder, its profile entry and `emails`: NotAnswered when no host that holds it answered, NotStarted when every host answered and none holds it. */
async function readProfiles(main: MainKey, hosts: readonly string[], reach: Reach): Promise<Read> {
  if (!hosts.length) throw new NoHosts()
  const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [EMAILS_PATH])
  if (!read.profile || isDelete(read.profile)) throw read.failed.length ? new NotAnswered(read.failed) : new NotStarted()
  return read
}

/** The emails kept, read for a change: every host the Profiles folder names must answer, since one that did not could hold a newer entry. */
async function keptForChange(main: MainKey, hosts: readonly string[], reach: Reach): Promise<Emails | null> {
  const read = await readProfiles(main, hosts, reach)
  const unread = read.failed.filter((f) => read.hosts.includes(f.host))
  if (unread.length) throw new NotAnswered(unread)
  return emailsIn(main, read, true)
}

/** The emails written into the Profiles folder, or, with null, the entry deleted. */
async function keep(main: MainKey, emails: Emails | null, hosts: readonly string[], reach: Reach): Promise<void> {
  await writeEntries(main, [emails ? { path: EMAILS_PATH, body: emailsBody(emails), locked: true } : { path: EMAILS_PATH, body: null }], hosts, reach)
}

/**
 * Morning emails as the person's Profiles folder keeps them, read from `hosts` and every host it
 * names, with the hosts that did not answer; null where none are kept. Nothing is asked of the
 * service. NotAnswered when no host that holds the Profiles folder answered.
 */
export async function readEmails(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<{ emails: Emails | null; unread: Failed[] }> {
  const main = await mainKey(seed, '')
  const read = await readProfiles(main, hosts, reach)
  return { emails: await emailsIn(main, read), unread: read.failed }
}

/** Where kept emails stand at their service: off where it holds no such secret, else waiting or on by whether the link was pressed. */
export async function stateOf(emails: Emails | null, reach: Reach = {}): Promise<EmailsState> {
  if (!emails) return { state: 'off', emails: null }
  const view: EmailView | null = await readEmail(emails.service, emails.secret, reach)
  if (!view) return { state: 'off', emails }
  return { state: view.confirmed ? 'on' : 'waiting', emails }
}

/** Where morning emails stand: what the Profiles folder keeps (readEmails), then asked of their service (stateOf). */
export async function emailsState(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<EmailsState> {
  return stateOf((await readEmails(seed, hosts, reach)).emails, reach)
}

/** What giving push addresses came to: the labels that got one now, and those that did not, with why. */
export type Given = { given: string[]; failed: Array<{ label: string; error: string }> }

/**
 * A push address made at the service and registered at each host of `folder`, under the app's key of
 * the folder's present life there. Null where the folder is closed, or no host holds it: the address
 * is deleted again. A host that did not take it is left out of the hosts given back; none taking it is
 * an error, after the address is deleted again.
 */
async function pushFolder(seed: Uint8Array, emails: Emails, folder: Listed, reach: Reach): Promise<Pushed | null> {
  const main = await mainKey(seed, folder.label)
  const made = await newPushAddress(emails.service, emails.secret, reach)
  if (!made) throw new Error('The notify service holds no such secret: turn morning emails on again.')
  const took: string[] = []
  const failed: Failed[] = []
  for (const host of folder.hosts) {
    try {
      await registerPush(host, await writerAt(main, host, reach), { endpoint: made.endpoint }, reach.fetch ?? fetch)
      took.push(host)
    } catch (err) {
      if (err instanceof Closed) break
      if (!(err instanceof NotStarted)) failed.push({ host, error: (err as Error).message })
    }
  }
  if (took.length) return { label: folder.label, address: made.address, hosts: took }
  await deletePushAddress(emails.service, emails.secret, made.address, reach).catch(() => false)
  if (failed.length) throw new NotAnswered(failed)
  return null
}

/**
 * A push address for each of `folders` (from the list of started folders) that has none, while
 * morning emails are kept: each made, registered at its folder's hosts (pushFolder), then all written
 * into the Profiles folder in one change. A closed folder, or one no host holds, gets none. Nothing is
 * done where no emails are kept. What a folder's address could not be made or registered for is given
 * back, not thrown, so one host does not stop the others. Where that change is not taken, the new
 * addresses are deleted at the service again, unless a host that was sent it did not answer
 * (NotTaken, not `known`): it may hold them, so they stay, and reading the emails again says.
 */
export function givePushAddresses(seed: Uint8Array, folders: readonly Listed[], hosts: readonly string[], reach: Reach = {}): Promise<Given> {
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, '')
    const emails = await keptForChange(main, hosts, reach)
    const done: Given = { given: [], failed: [] }
    if (!emails) return done
    const has = new Set(emails.addresses.map((a) => a.label))
    const added: Pushed[] = []
    for (const folder of folders) {
      if (!folder.label || has.has(folder.label)) continue
      try {
        const pushed = await pushFolder(seed, emails, folder, reach)
        if (pushed) added.push(pushed)
      } catch (err) {
        done.failed.push({ label: folder.label, error: whyNot(err) })
      }
    }
    if (!added.length) return done
    try {
      await keep(main, { ...emails, addresses: [...emails.addresses, ...added] }, hosts, reach)
    } catch (err) {
      // Where no host holds the entry that lists them, they are not kept, so never cleared: deleted
      // at the service, and the next step makes them again. Where a host that was sent it did not
      // answer, it may hold it, and deleting them would leave the profile an address that reaches no
      // email: they stay. One the entry does not list after all is spare there, and harms nothing.
      if (!(err instanceof NotTaken) || err.known) for (const a of added) await deletePushAddress(emails.service, emails.secret, a.address, reach).catch(() => false)
      throw err
    }
    done.given = added.map((a) => a.label)
    return done
  })
}

/** What turning morning emails on takes: the service's origin, the email, the device's time zone (IANA) and language tag, and the folders started, from the list of started folders. */
export type TurnOn = { service: string; email: string; zone: string; lang: string; folders: readonly Listed[] }

/**
 * Morning emails turned on: a new secret made, the emails kept in the Profiles folder, the email asked
 * for at the service with the secret's hash, then a push address given to each folder started
 * (givePushAddresses). Nothing goes to the email but one message with a link until its button is
 * pressed. EmailsOn where emails are on or waiting for the link already; NotAsked, with the emails
 * kept, where the service holds no secret for the ask: no link went now. Once the emails are kept and
 * the service says it waits for the link, nothing is thrown: where giving the push addresses fails as
 * a whole, each folder is given back in `given.failed` with why, and gets its address when
 * givePushAddresses runs next.
 */
export function turnOnEmails(seed: Uint8Array, how: TurnOn, hosts: readonly string[], reach: Reach = {}): Promise<{ state: EmailsState; given: Given }> {
  if (!isOrigin(how.service)) return Promise.reject(new Error('A notify service is an origin: https, with no path.'))
  const email = how.email.trim()
  if (!email) return Promise.reject(new Error('Give an email.'))
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, '')
    const was = await keptForChange(main, hosts, reach)
    if ((await stateOf(was, reach)).state !== 'off') throw new EmailsOn()
    const secret = crypto.getRandomValues(new Uint8Array(SECRET_BYTES))
    // Kept before it is asked for, so the service never holds a secret the Profiles folder does not,
    // and a device lost from here on leaves it where turning off finds it.
    const emails: Emails = { service: how.service, email, secret: b64u.encode(secret), addresses: [] }
    await keep(main, emails, hosts, reach)
    await askEmail(how.service, { email, zone: how.zone, lang: how.lang, secret }, reach)
    const state = await stateOf(emails, reach)
    if (state.state === 'off') throw new NotAsked()
    // From here the emails are kept and the service waits for the link: a failure is given back,
    // never thrown as if nothing had been written.
    const given = await givePushAddresses(seed, how.folders, hosts, reach).catch(
      (err: unknown): Given => ({ given: [], failed: how.folders.filter((f) => f.label).map((f) => ({ label: f.label, error: whyNot(err) })) }),
    )
    return { state, given }
  })
}

/** What turning morning emails off came to: whether the service held the email, and each host that did not drop a push address, which pings it until the service answers that it holds none. */
export type TurnedOff = { removed: boolean; kept: Array<{ label: string; host: string; error: string }> }

/**
 * Morning emails turned off: the email and its push addresses removed at the service
 * (`DELETE /v1/emails`), then each push address removed at each host it was registered at, then the
 * entry deleted from the Profiles folder. The entry stays while the service does not answer, since
 * its secret is the only way to remove the email there. Nothing is done where none are kept.
 */
export function turnOffEmails(seed: Uint8Array, hosts: readonly string[], reach: Reach = {}): Promise<TurnedOff> {
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, '')
    const emails = await keptForChange(main, hosts, reach)
    if (!emails) return { removed: false, kept: [] }
    const removed = await removeEmail(emails.service, emails.secret, reach)
    const kept: TurnedOff['kept'] = []
    for (const a of emails.addresses) {
      const folder = await mainKey(seed, a.label)
      for (const host of a.hosts) {
        try {
          await registerPush(host, await writerAt(folder, host, reach), null, reach.fetch ?? fetch)
        } catch (err) {
          // Closed or no longer there: the host dropped it with the profile entry that ended the key.
          if (!(err instanceof Closed) && !(err instanceof NotStarted)) kept.push({ label: a.label, host, error: (err as Error).message })
        }
      }
    }
    await keep(main, null, hosts, reach)
    return { removed, kept }
  })
}

/**
 * A closed folder's push address deleted at the service, and dropped from the emails kept. The host
 * dropped its registration with the profile entry that closed the folder, as it keeps only those of
 * keys still listed. Nothing is done where none is kept for `label`. Whether one was.
 */
export function emailsClosed(seed: Uint8Array, label: string, hosts: readonly string[], reach: Reach = {}): Promise<boolean> {
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, '')
    const emails = await keptForChange(main, hosts, reach)
    const a = emails?.addresses.find((p) => p.label === label)
    if (!emails || !a) return false
    await deletePushAddress(emails.service, emails.secret, a.address, reach)
    await keep(main, { ...emails, addresses: emails.addresses.filter((p) => p !== a) }, hosts, reach)
    return true
  })
}

/** The news of `label`'s push address cleared at its service, once its messages are read: nothing where none is kept for it. */
export async function seenBy(emails: Emails | null, label: string, reach: Reach = {}): Promise<void> {
  const a = emails?.addresses.find((p) => p.label === label)
  if (emails && a) await seenAt(emails.service, [a.address], reach)
}

/** The push address kept for `label`, with its service, as a row hands it to a connector: null where none is. */
export function pushedFor(emails: Emails | null, label: string): { notify: string; address: string } | null {
  const a = emails?.addresses.find((p) => p.label === label)
  return emails && a ? { notify: emails.service, address: a.address } : null
}
