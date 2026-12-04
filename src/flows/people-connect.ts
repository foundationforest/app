// Connections between two People profiles (the markets' connect message), which the index counts in
// place of vouches: two people who each say they know the other. Not an AI app's connection to this
// app's connector, which connect.ts and connections.ts make: those share only the word.
//
// Connecting sends one connect message, from the person's People to the other's, signed by People's
// own main key, its body the markets' CONNECT_BODY and beside it the person's name proof when they
// hold an ID stamp with a name (name-proof.ts), else the name they type, if any, only their word. It
// is left in the other's inbox, paid from People's folder, topped up from the wallet when the host
// refuses for price (paid.ts). Once each has sent the other one, the app writes the person's own
// `connection/<id>` in People, a random id, holding { subject }, by People's main key: nothing
// public before both. Removing one deletes the person's own entry, at any time, free at the host.
//
// What the person sent is kept in their Profiles folder, never in People: the app's own entry at
// `connects`, holding { "connects": [{ "address", "sent" }] }, each People profile they sent a connect
// message to and when, dates only, never a message or a proof, locked to the folder's own open key
// alone, as names are (locked.ts). In People, an entry written as a connect message leaves would
// tie the person's People to the other's inbox by its time before the other ever answered.
//
// A connect message received is read from People's inbox, opened with its main key, and counts when
// it checks: by the markets' checkConnect; its signature, which openInbox checks; that its sender is
// a People profile showing a check from this app's verifier, as a message's sender must (inbox.ts);
// and its proof, if it carries one, by the standard's checkFacts (name-proof.ts). One that does not
// check counts for nothing. One from someone the person has not sent theirs to stays in the inbox,
// never written, so a stranger causes no write; it is read there until the host's keep days end.
//
// After each unlock, in the background (../trust.ts), each connect message received from someone
// the person sent theirs to is finished: their connection written, if it is not, and the names
// taken: the name a proof showed, kept beside the person's own name for them (names.ts), and a typed
// name as the person's own, where they gave none.

import { type Body, entry, liveContent, nextTime, publicKeyFromAddress, signMessage } from '@foundationforest/folders'
import { inboxEntryOf, isLocked, openInbox, openLocked } from '@foundationforest/folders/locked'
import { type MainKey, mainKey, openingHalf } from '@foundationforest/keys'

import { inboxPayment } from '../../services/host/client/client.ts'
import type { Services } from '../config.ts'
import { CONNECT_BODY, type ConnectMessage, PEOPLE, checkConnect, markets } from '../markets.ts'
import { leaveAll, readAllInbox, readView, writeAll } from '../services/host.ts'
import { Said, hostSays } from '../words.ts'
import { setLocked } from './locked.ts'
import { type CheckProofs, checksOf } from './inbox.ts'
import { type CheckName, type ProveName, checkedName, makeNameProof } from './name-proof.ts'
import { changeNames, nameFrom } from './names.ts'
import { paid } from './paid.ts'
import { opened, randomId, walletKey } from './profiles.ts'

/** The Profiles folder's entry for the connect messages the person sent: the app's own path. */
export const CONNECTS_PATH = 'connects'

/** Where a connection with another People profile stands: nothing either way; the person's connect message sent; theirs received; or the person's connection written. */
export type PeopleStanding = 'none' | 'sent' | 'received' | 'connected'

/** A connect message received that checked: who sent it, when, the name its proof showed, and the name they typed. */
export type Received = { from: string; time: number; proven?: string; typed?: string }

/** What checking a connect message takes: verifications (inbox.ts), and name proofs. */
export type Checks = { check: CheckProofs; checkName: CheckName }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The connect messages the person sent, by People address, when each was dated: what the Profiles folder's entry holds, opened with its identity. */
async function sentIn(seed: Uint8Array, host: string): Promise<{ key: MainKey; view: Awaited<ReturnType<typeof readView>>; sent: Map<string, number> }> {
  const key = await walletKey(seed)
  const view = await readView(host, key.address)
  const sent = new Map<string, number>()
  const body = view.current.get(CONNECTS_PATH)?.entry.body
  const got = body && isLocked(body) ? await openLocked(body, (await openingHalf(key.secret)).identity).catch(() => null) : null
  for (const c of Array.isArray(got?.connects) ? got.connects : []) if (isObject(c) && publicKeyFromAddress(c.address) && Number.isSafeInteger(c.sent)) sent.set(c.address as string, c.sent as number)
  return { key, view, sent }
}

/** The entry written again holding `sent`, or deleted with none: paid from the wallet; a delete is free. */
async function saveSent(host: string, key: MainKey, view: Awaited<ReturnType<typeof readView>>, sent: Map<string, number>): Promise<void> {
  await setLocked(host, key, view, CONNECTS_PATH, sent.size ? { connects: [...sent].map(([address, time]) => ({ address, sent: time })) } : null)
}

/** The person's own connections in People: the path of each, by the People address it is about. */
function connectionsIn(view: Awaited<ReturnType<typeof readView>>): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const [path, { entry: e }] of liveContent(view)) {
    const [kind, id, ...rest] = path.split('/')
    if (kind !== 'connection' || !id || rest.length || typeof e.body?.subject !== 'string') continue
    out.set(e.body.subject, [...(out.get(e.body.subject) ?? []), path])
  }
  return out
}

/**
 * Each connect message People's inbox holds that checks, the newest from each sender, by their
 * address: its sender a People profile showing a check from this app's verifier, its proof, if any,
 * checked.
 */
export async function receivedConnects(s: Services, seed: Uint8Array, checks: Checks): Promise<Map<string, Received>> {
  const people = await mainKey(seed, PEOPLE)
  const { identity } = await openingHalf(people.secret)
  const out = new Map<string, Received>()
  const senders = new Map<string, Promise<boolean>>()
  const counts = (address: string) => {
    let got = senders.get(address)
    if (!got) {
      got = readView(s.host, address).then(async (view) => {
        const body = view.current.get('profile')?.entry.body
        return body?.label === PEOPLE && (await checksOf(s, address, body, checks.check)).length > 0
      })
      senders.set(address, got.catch(() => false))
    }
    return got.catch(() => false)
  }
  for (const { entry: e } of (await readAllInbox(s.host, people.address)).entries) {
    const message = (await openInbox(e, identity).catch(() => null))?.message as ConnectMessage | undefined
    if (!message || checkConnect(message) !== null || message.to !== people.address) continue
    if ((out.get(message.from)?.time ?? -1) >= message.time || !(await counts(message.from))) continue
    const { name, proof } = message.body
    const proven = proof === undefined ? undefined : await checkedName(s, proof, message, checks.checkName)
    if (proven === null) continue
    out.set(message.from, { from: message.from, time: message.time, ...(proven && { proven }), ...(name && { typed: name }) })
  }
  return out
}

/** People's main key and its view, its profile entry there: People is made in the background once the person is verified (trust.ts). */
async function ownPeople(s: Services, seed: Uint8Array) {
  const main = await mainKey(seed, PEOPLE)
  const view = await readView(s.host, main.address)
  if (!view.current.get('profile')?.entry.body) throw new Said("Your People profile isn't there yet. Try again in a few minutes.")
  return { main, view }
}

/**
 * The names connect messages received give, for People profiles the person connected with: the
 * name each proof showed, beside theirs; and, as each connection is written (`typed`), the name typed
 * in it, as theirs where they gave none, never again after, so one they took back stays taken back.
 * `before` runs before the write, when there is one. Gives back whether it wrote.
 */
const takeNames = (s: Services, seed: Uint8Array, got: Array<Received & { typed?: string | undefined }>, before?: () => Promise<void>) =>
  changeNames(
    s,
    seed,
    (all) => {
      for (const r of got) {
        const was = all.get(r.from) ?? {}
        const name = was.name ?? (r.typed ? nameFrom(r.typed) : '')
        const proven = r.proven ?? was.proven
        all.set(r.from, { ...(name && { name }), ...(proven && { proven }) })
      }
    },
    before,
  )

/** The person's connection about `them`, written in People by its main key, paid from People's folder. */
async function writeConnection(s: Services, main: MainKey, wallet: MainKey, them: string): Promise<void> {
  const view = await readView(s.host, main.address)
  const path = `connection/${randomId()}`
  const body: Body = { subject: them }
  // Checked as the index checks it, so the app never writes what counts for nothing.
  const why = markets.checkEntry(PEOPLE, 'connection', body)
  if (why) throw new Error(why)
  await paid(s.host, main.address, wallet, () => writeAll(s.host, [entry(main, path, body, nextTime(Date.now(), view, path))]))
}

/**
 * A connect message from the person's People to the People profile at `them`, with their name proof
 * when they hold an ID stamp with a name, else `typed`, if any; left in their inbox, its date kept in
 * the Profiles folder. When theirs is in People's inbox, the person's connection is written at once,
 * and their names taken. Gives back where it stands now.
 */
export async function connectPeople(s: Services, seed: Uint8Array, them: string, o: Checks & { prove: ProveName; typed?: string }): Promise<PeopleStanding> {
  const { main } = await ownPeople(s, seed)
  if (!publicKeyFromAddress(them)) throw new Said("That isn't a profile's address.", true)
  if (them === main.address) throw new Said("That's your own People profile.", true)
  const theirs = (await readView(s.host, them)).current.get('profile')?.entry.body
  if (!theirs) throw new Said('No profile is at this address.', true)
  if (theirs.label !== PEOPLE) throw new Said("That isn't a People profile.", true)
  if (!(theirs.hosts as unknown[] | undefined)?.includes(s.host)) throw new Said("This profile is on another host, which Forest can't reach yet.")
  if (typeof theirs.openKey !== 'string') throw hostSays('no_inbox')

  const wallet = await walletKey(seed)
  const folder = await readView(s.host, wallet.address)
  const stamps = (await opened(folder, 'stamp', (await openingHalf(wallet.secret)).identity)).flatMap((held) => (typeof held.body.stamp === 'string' ? [held.body.stamp] : []))
  const time = Date.now()
  const proof = await makeNameProof(s, seed, stamps, them, time, o.prove)
  const typed = o.typed?.trim()
  const body: Body = { ...CONNECT_BODY, ...(proof ? { proof } : typed ? { name: typed } : {}) }
  const message = signMessage(main, them, body, time)
  const why = checkConnect(message)
  if (why) throw new Said(why.startsWith('name') ? 'A name is one line of 60 characters at most.' : why, true)
  const left = await inboxEntryOf(message, theirs)
  await paid(s.host, main.address, wallet, () => leaveAll(s.host, [left], inboxPayment(main)))

  const { key, view, sent } = await sentIn(seed, s.host)
  sent.set(them, time)
  await saveSent(s.host, key, view, sent)
  const got = (await receivedConnects(s, seed, o)).get(them)
  if (!got) return 'sent'
  const first = !connectionsIn(await readView(s.host, main.address)).has(them)
  if (first) await writeConnection(s, main, wallet, them)
  await takeNames(s, seed, [first ? got : { ...got, typed: undefined }])
  return 'connected'
}

/** Where the connection between the person's People and the People profile at `them` stands, read now. */
export async function peopleStanding(s: Services, seed: Uint8Array, them: string, checks: Checks): Promise<PeopleStanding> {
  const main = await mainKey(seed, PEOPLE)
  if (connectionsIn(await readView(s.host, main.address)).has(them)) return 'connected'
  if ((await sentIn(seed, s.host)).sent.has(them)) return 'sent'
  return (await receivedConnects(s, seed, checks)).has(them) ? 'received' : 'none'
}

/** The person's connection about the People profile at `them` removed: each of their entries about them deleted, free at the host, and what they sent forgotten. Any time, before both or after. */
export async function removePeopleConnection(s: Services, seed: Uint8Array, them: string): Promise<void> {
  const main = await mainKey(seed, PEOPLE)
  const view = await readView(s.host, main.address)
  const paths = connectionsIn(view).get(them) ?? []
  if (paths.length) await writeAll(s.host, paths.map((path) => entry(main, path, null, nextTime(Date.now(), view, path))))
  const { key, view: folder, sent } = await sentIn(seed, s.host)
  if (sent.delete(them)) await saveSent(s.host, key, folder, sent)
}

/**
 * Every connect message People's inbox holds from someone the person sent theirs to, finished: the
 * person's connection about them written, where it is not, and their names taken. `before` runs
 * before each write: the background's wait (../trust.ts). Nothing for a person with no People yet.
 * Gives back how many entries it wrote.
 */
export async function keepPeopleConnections(s: Services, seed: Uint8Array, checks: Checks, before: () => Promise<void> = async () => undefined): Promise<number> {
  const main = await mainKey(seed, PEOPLE)
  const view = await readView(s.host, main.address)
  if (!view.current.get('profile')?.entry.body) return 0
  const { sent } = await sentIn(seed, s.host)
  if (!sent.size) return 0
  const answered = [...(await receivedConnects(s, seed, checks)).values()].filter((r) => sent.has(r.from))
  const held = connectionsIn(view)
  const wallet = await walletKey(seed)
  let wrote = 0
  for (const r of answered) {
    if (held.has(r.from)) continue
    await before()
    await writeConnection(s, main, wallet, r.from)
    wrote++
  }
  if (answered.length && (await takeNames(s, seed, answered.map((r) => (held.has(r.from) ? { ...r, typed: undefined } : r)), before))) wrote++
  return wrote
}
