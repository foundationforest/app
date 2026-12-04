// Handshakes, between two market profiles that dealt (the markets' handshake): each taps the other,
// and the two taps, dated within a day of each other, are a handshake, which a review or a report
// carries so the index counts it (services' index/README.md). A tap is a message as the standard
// signs one, from the person's market profile to the other's, by the profile's own main key, its
// body the markets' TAP_BODY alone, and nothing else; its time is its sender's own word. Anyone
// taps any time: before a deal, after it, after a review.
//
// Tapping leaves the tap in the other's inbox, paid from the profile's folder, topped up from the
// wallet when the host refuses for price (paid.ts), as a message goes (inbox.ts); then the profile's
// folder keeps it, so any device with the seed finds it, outliving the inbox, which a host keeps for
// a few days only. Their tap is kept the same way, but only once it makes a handshake with one of
// the person's: until then it is in the inbox, and the app reads it there. A tap that pairs with
// nothing is never written: a write costs the person credits, and a stranger must not cause one.
//
// Each kept tap is a locked entry at sent/<id>, a random id, holding { tap }, locked to the keys that
// read the folder (lockKeysOf), the place and the lock the copy of a sent message has: from outside,
// it is a profile writing a locked entry, as it does for each message, and marks no deal. It holds no
// `to`, so no thread shows it, here or in services' MCP server, which each read sent/ for messages.
// A tap is always the same size, in the inbox and in the folder (README.md, Limits).
//
// Once a handshake is made, the app adds it to each review and report of the person's about that
// profile that carries none: at once when the person's own tap makes it, and after each unlock, in
// the background (../trust.ts), for one their tap made, or a review written since, by an AI app
// among others. One handshake serves every review and report between the two, whichever way; a
// review written again keeps the one it carries (entries.ts, post).

import { type Body, type SignedMessage, type View, checkMessage, checkMessageShape, entry, liveContent, lockKeysOf, nextTime, signMessage } from '@foundationforest/folders'
import { inboxEntryOf, isLocked, lock, openInbox, openLocked } from '@foundationforest/folders/locked'
import { type MainKey, mainKey, openingHalf } from '@foundationforest/keys'

import { inboxPayment } from '../../services/host/client/client.ts'
import type { Services } from '../config.ts'
import type { Profile } from '../device.ts'
import { HANDSHAKE, TAP_BODY, type Tap, markets, pairOf } from '../markets.ts'
import { leaveAll, readAllInbox, readView, writeAll } from '../services/host.ts'
import { Said, hostSays } from '../words.ts'
import type { Subject } from './entries.ts'
import { paid } from './paid.ts'
import { randomId, walletKey } from './profiles.ts'
import { pairIn } from './shape.ts'

/** How far apart a handshake's two taps may be dated: one day, the markets' own (checkEntry). */
export const DAY_MS = 86_400_000

/** Where a handshake with another profile stands: no tap either way; the person's only; theirs only; both, but dated more than a day apart; or made. */
export type Standing = 'none' | 'mine' | 'theirs' | 'apart' | 'made'

/** Where it stands, and when made, its two taps: the person's, then theirs, as a review or a report carries them. */
export type Handshake = { standing: Standing; taps?: [Tap, Tap] }

/** Whether `m` is a tap from `from` to `to`: a message in the markets' shape, signed by from's own main key, naming no access key and no files, its body TAP_BODY alone, its signature holding. */
export function isTap(m: unknown, from: string, to: string): m is Tap {
  try {
    checkMessageShape(m)
  } catch {
    return false
  }
  const t = m as SignedMessage
  const body = t.body as Record<string, unknown>
  return t.from === from && t.to === to && !('key' in t) && !('files' in t) && Object.keys(body).length === 1 && body.handshake === TAP_BODY.handshake && checkMessage(t)
}

/** Whether `value` is a handshake between `me` and `them`: two taps, one each way, within a day. */
export function isHandshake(value: unknown, me: string, them: string): value is [Tap, Tap] {
  if (!Array.isArray(value) || value.length !== 2) return false
  const [a, b] = value as unknown[]
  const pair = (x: unknown, y: unknown) => isTap(x, me, them) && isTap(y, them, me) && Math.abs(x.time - y.time) <= DAY_MS
  return pair(a, b) || pair(b, a)
}

/** The taps one market profile holds: those its folder keeps, and those its inbox holds to it, from anyone. */
export type Taps = { main: MainKey; view: View; kept: Tap[]; inbox: Tap[] }

/** The taps of the person's market profile `label`, read now: its folder's sent/ entries holding one, opened with its main key, and its inbox's. */
export async function readTaps(s: Services, seed: Uint8Array, label: string): Promise<Taps> {
  const main = await mainKey(seed, label)
  const { identity } = await openingHalf(main.secret)
  const [view, { entries }] = await Promise.all([readView(s.host, main.address), readAllInbox(s.host, main.address)])
  const kept: Tap[] = []
  for (const [path, { entry: e }] of liveContent(view)) {
    if (!path.startsWith('sent/') || !isLocked(e.body)) continue
    const t = (await openLocked(e.body, identity).catch(() => null))?.tap as Record<string, unknown> | undefined
    if (typeof t !== 'object' || t === null) continue
    if (isTap(t, main.address, String(t.to)) || isTap(t, String(t.from), main.address)) kept.push(t)
  }
  const inbox: Tap[] = []
  for (const { entry: e } of entries) {
    const opened = await openInbox(e, identity).catch(() => null)
    if (opened && isTap(opened.message, opened.message.from, main.address)) inbox.push(opened.message as Tap)
  }
  return { main, view, kept, inbox }
}

/** Where the handshake between the profile `taps` are read from and `them` stands, of those taps. When several pairs make one, the one whose second tap is kept already, then the newest. */
export function standingOf(taps: Pick<Taps, 'main' | 'kept' | 'inbox'>, them: string): Handshake & { theirsKept: boolean } {
  const me = taps.main.address
  const mine = taps.kept.filter((t) => t.from === me && t.to === them)
  const keptSigs = new Set(taps.kept.filter((t) => t.from === them).map((t) => t.sig))
  const theirs = [...taps.kept.filter((t) => t.from === them && t.to === me), ...taps.inbox.filter((t) => t.from === them && !keptSigs.has(t.sig))]
  let best: { taps: [Tap, Tap]; kept: boolean; time: number } | null = null
  for (const m of mine) {
    for (const t of theirs) {
      if (Math.abs(m.time - t.time) > DAY_MS) continue
      const at = { taps: [m, t] as [Tap, Tap], kept: keptSigs.has(t.sig), time: Math.max(m.time, t.time) }
      if (!best || (at.kept && !best.kept) || (at.kept === best.kept && at.time > best.time)) best = at
    }
  }
  if (best) return { standing: 'made', taps: best.taps, theirsKept: best.kept }
  const standing: Standing = mine.length && theirs.length ? 'apart' : mine.length ? 'mine' : theirs.length ? 'theirs' : 'none'
  return { standing, theirsKept: false }
}

/** Where the handshake between the person's market profile `me` and the profile at `them` stands, read now. */
export async function handshakeWith(s: Services, seed: Uint8Array, me: Profile, them: string): Promise<Handshake> {
  const { standing, taps } = standingOf(await readTaps(s, seed, me.label), them)
  return taps ? { standing, taps } : { standing }
}

/** `tap` kept in `main`'s folder, at a new sent/<id>, locked as a sent message's copy is; paid from the folder. */
async function keep(s: Services, main: MainKey, wallet: MainKey, tap: Tap): Promise<void> {
  const view = await readView(s.host, main.address)
  const path = `sent/${randomId()}`
  const copy = await lock({ tap }, lockKeysOf(view.current.get('profile')?.entry.body))
  await paid(s.host, main.address, wallet, () => writeAll(s.host, [entry(main, path, copy, nextTime(Date.now(), view, path))]))
}

/** The kinds of entry that carry a handshake: the markets' own. */
const CARRY = ['review', 'report']

/**
 * `body`, a review or a report by the market profile `label`, with the handshake `taps` beside
 * its fields, when it fits its market so (checkEntry, with the role of the profile it is about when
 * that one is in the same market, as the index checks it); else null.
 */
export function carrying(label: string, kind: string, body: Body, taps: [Tap, Tap], theirs: Body | null | undefined): Body | null {
  const { market, role } = pairOf(label)
  const pair = pairIn(theirs)
  const about = pair?.market === market && markets.market(market)?.roles.some((r) => r.role === pair.role) ? pair.role : undefined
  const next = { ...body, [HANDSHAKE]: taps }
  return markets.checkEntry(market, role, kind, next, about) ? null : next
}

/**
 * The handshake `taps`, made between `main`'s profile `label` and `them`, added to each of its
 * reviews and reports about them that carries none, each written again at its path by the main key,
 * paid from the folder; `before` runs before each write. Gives back how many it wrote.
 */
async function carryAll(s: Services, main: MainKey, wallet: MainKey, label: string, them: string, taps: [Tap, Tap], before: () => Promise<void>): Promise<number> {
  const theirs = (await readView(s.host, them)).current.get('profile')?.entry.body
  let wrote = 0
  for (const [path, { entry: e }] of liveContent(await readView(s.host, main.address))) {
    const [kind, id, ...rest] = path.split('/')
    if (!CARRY.includes(kind!) || !id || rest.length || !e.body || e.body.subject !== them || Object.hasOwn(e.body, HANDSHAKE)) continue
    const next = carrying(label, kind!, e.body, taps, theirs)
    if (!next) continue
    await before()
    const view = await readView(s.host, main.address)
    await paid(s.host, main.address, wallet, () => writeAll(s.host, [entry(main, path, next, nextTime(Date.now(), view, path))]))
    wrote++
  }
  return wrote
}

/**
 * A handshake made between `label`'s profile and `them`, finished: their tap kept, unless it is, and
 * added to each review and report about them that carries none. Gives back where it stands, and how
 * many entries it wrote. `before` runs before each write: the background's wait (../trust.ts).
 */
async function finish(s: Services, seed: Uint8Array, label: string, them: string, before: () => Promise<void>): Promise<Handshake & { wrote: number }> {
  const read = await readTaps(s, seed, label)
  const { standing, taps, theirsKept } = standingOf(read, them)
  if (!taps) return { standing, wrote: 0 }
  const wallet = await walletKey(seed)
  let wrote = 0
  if (!theirsKept) {
    await before()
    await keep(s, read.main, wallet, taps[1])
    wrote++
  }
  wrote += await carryAll(s, read.main, wallet, label, them, taps, before)
  return { standing, taps, wrote }
}

const now = async () => undefined

/**
 * A tap from the person's market profile `me` to `them`, a subject checked (entries.ts, subjectOf):
 * left in their inbox, then kept in `me`'s folder. When it makes a handshake with a tap of theirs
 * in the inbox, theirs is kept too, and the handshake added to each review and report of `me`'s about
 * them that carries none. Gives back where the handshake stands now.
 */
export async function tap(s: Services, seed: Uint8Array, me: Profile, them: Subject): Promise<Handshake> {
  const theirs = (await readView(s.host, them.address)).current.get('profile')?.entry.body
  if (!theirs) throw new Said('No profile is at this address.', true)
  if (!(theirs.hosts as unknown[] | undefined)?.includes(s.host)) throw new Said("This profile is on another host, which Forest can't reach yet.")
  if (typeof theirs.openKey !== 'string') throw hostSays('no_inbox')
  const [main, wallet] = await Promise.all([mainKey(seed, me.label), walletKey(seed)])
  const t = signMessage(main, them.address, { ...TAP_BODY }, Date.now()) as Tap
  const left = await inboxEntryOf(t, theirs)
  await paid(s.host, main.address, wallet, () => leaveAll(s.host, [left], inboxPayment(main)))
  await keep(s, main, wallet, t)
  const { standing, taps } = await finish(s, seed, me.label, them.address, now)
  return taps ? { standing, taps } : { standing }
}

/**
 * Every handshake the person's market profile `label` holds a part of, finished: each tap in its
 * inbox that makes one with a tap of its own kept, and each made one added to its reviews and
 * reports that carry none. `before` runs before each write. Gives back how many entries it wrote.
 */
export async function keepHandshakes(s: Services, seed: Uint8Array, label: string, before: () => Promise<void> = now): Promise<number> {
  const read = await readTaps(s, seed, label)
  const me = read.main.address
  const others = new Set([...read.kept.map((t) => (t.from === me ? t.to : t.from)), ...read.inbox.map((t) => t.from)])
  let wrote = 0
  for (const them of others) {
    if (standingOf(read, them).standing !== 'made') continue
    wrote += (await finish(s, seed, label, them, before)).wrote
  }
  return wrote
}

/**
 * `body`, a review or a report by `me` about its subject, as it is to be written at a path that holds
 * `was` now (or nothing): with the handshake it carries, else the one `was` carries, else the one
 * `me` holds with its subject, made; else as it is. One handshake serves every review and report
 * between the two, and writing one again keeps it.
 */
export async function withHandshake(s: Services, seed: Uint8Array, me: Profile, kind: string, body: Body, was?: Body | null): Promise<Body> {
  const them = body.subject
  if (!CARRY.includes(kind) || typeof them !== 'string' || Object.hasOwn(body, HANDSHAKE)) return body
  if (was && isHandshake(was[HANDSHAKE], me.address, them)) return { ...body, [HANDSHAKE]: was[HANDSHAKE] }
  const { taps } = await handshakeWith(s, seed, me, them)
  return taps ? { ...body, [HANDSHAKE]: taps } : body
}
