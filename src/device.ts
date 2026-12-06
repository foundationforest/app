// What this device keeps, in localStorage, none of it secret: the id of the passkey in use and of
// every passkey this device has made or used (so Start asks for those), the person's profiles'
// labels and addresses, with when each was made as far as this device knows (made here, or as a
// label entry read before the Profiles folder stopped listing profiles said), the Profiles folder's
// address, how they are verified, of each ID stamp the kind of document
// and its own name for it, its country, when it runs out and the path of its entry (from the stamp's
// facts, a copy, so Your checks lists them with nothing unlocked; never the name, birth date or number
// on it), their AI apps (each one's name, when it connected, its connection folder's address and its
// profiles' labels), the addresses of the access keys it knows of, where they left off in each
// profile's inbox, the time of the newest review, vouch or report about each profile its Reviews has
// shown, their theme, whether setup has offered Add a backup here, and, while a verification is under
// way, its check and session, the ID check's payment and how many tries it opened, and the gift's
// buy, then an ID check's payment no stamp has used yet (flows/verify.ts); and, of each passkey it
// made or added, its maker, read from the id it sent as it was made, and the name the person gave it
// here (flows/backups.ts, Passkeys.tsx), which no entry holds; the names the person gave other
// profiles, and beside them the names proofs showed, a copy of their Profiles folder's own
// (flows/names.ts), so they show with nothing unlocked; the morning email, if it is on, the same way (flows/email.ts): the host's id for it, the
// email address and the profiles it counts; and a face deletion asked for, the day it runs, a copy of
// the Profiles folder's own the same way (flows/deletion.ts), so Your data counts its days with
// nothing unlocked; and the currency a listing's price was last posted in here, which the next
// price opens on (currency.ts); and People's address, so Credits counts its balance, though it is
// never listed among the profiles (trust.ts); and the credits the person held, the last
// time this device read them with the seed (balance.ts), so Credits shows them with nothing unlocked.
// Nothing of where a listing's place is: its centre is
// moved from the seed alone (near.ts). Never the seed, its 24 words, a key, a stamp or a message;
// but a test seed, one the config lists, whose words are no secret, so every tab of this browser is
// in until the person leaves it (test-seed.ts).
//
// The profiles are found from the seed at every unlock (flows/found.ts): what it finds takes the
// place of what the device listed, so one made on another device shows, and one deleted there goes.
//
// An access key the person's profile entries list that this device doesn't know was made
// elsewhere, by another browser with the same seed: the next unlock finds its AI app
// (elsewhere-ai.ts).
//
// What is new on a profile is what came after those two marks. A profile this device has no mark for
// yet (on a new device, or after Forget) is marked at what it holds when first read, so nothing old
// shows as new; one made here is marked at the start, so all that comes to it is.
//
// Anything else in this origin's storage is not this app's, or no longer: each start clears it
// (`cleanOld`), and what it kept before in another shape it keeps in this one.

import { hex } from '@foundationforest/folders'

import type { Pending } from '../services/host/client/client.ts'
import { PASSKEY, makerBefore } from './managers.ts'
import type { Check } from './services/verifier.ts'
import { RELOADED } from './version.ts'

export type { Check }

/** One of the person's profiles: its label and address, and when it was made, as far as this device knows: made here, or as a label entry read before said; none for one found. */
export type Profile = { label: string; address: string; made?: number }
/** The Profiles folder, as this device last opened it: its address (the wallet's). Never a key. */
export type Folder = { address: string }
/** An AI app connected: its connection folder's address, the AI app's name, when it connected, and the labels of the profiles it acts for. Never a key. */
export type Connection = { address: string; name: string; time: number; labels: string[] }
export type Theme = 'device' | 'light' | 'dark'
/**
 * A verification under way: its passkey; its check; the ID check's payment, a Stripe Checkout
 * Session's id, kept from the moment it is made, since Stripe sends the person back with none; the
 * check's session at the verifier and its page, so a tab closed midway opens the same check again; the gift's buy, with its
 * ticket once the verifier signs one; and `kept`, once the stamp is in the Profiles folder and only
 * the profiles are left to show it; and `tries`, how many sessions the ID check's payment has opened,
 * so its third that doesn't pass says it was the last.
 */
export type Under = { passkey: string; check: Check; payment?: string; tries?: number; session?: string; url?: string; gift?: { reference: string; pending: Pending; ticket?: string }; kept?: true }

const KEYS = {
  passkey: 'forest.passkey',
  passkeys: 'forest.passkeys',
  profiles: 'forest.profiles',
  theme: 'forest.theme',
  under: 'forest.setup',
  // Not forest.verified, nor forest.checks before it: each was kept while the verifier signed with
  // keys it has since replaced (both, when it began signing the standard's facts as a list; the ID
  // key before that), so it can name a check whose stamp counts for nothing. Cleared by cleanOld; until Start or a check works it out
  // again, the person's checks are what their profiles show.
  checks: 'forest.counted',
  read: 'forest.read',
  seen: 'forest.seen',
  connections: 'forest.connections',
  known: 'forest.known',
  folder: 'forest.folder',
  backups: 'forest.backups',
  ids: 'forest.ids',
  names: 'forest.names',
  // The names a People profile's name proof showed, beside the person's own (flows/names.ts).
  proven: 'forest.proven',
  email: 'forest.email',
  deletion: 'forest.deletion',
  backupAsked: 'forest.backupAsked',
  currency: 'forest.currency',
  // The credits the wallet and the profiles held together, as last read with the seed (balance.ts).
  credits: 'forest.credits',
  // People's address, once made or found (trust.ts): never one of `profiles`. Not forest.personal,
  // which held the profile People replaced, now no longer anything: cleared by cleanOld.
  people: 'forest.people',
  // A test seed in use: its id and its seed, in hex (test-seed.ts).
  test: 'forest.test',
} as const

/** The keys this app keeps in sessionStorage, for one tab: version.ts's alone. */
export const SESSION_KEYS = [RELOADED]

/** The event a change here sends, so what shows it reads it again. */
export const CHANGED = 'forest:device'

const store = () => globalThis.localStorage

function read<T>(key: string, fallback: T): T {
  try {
    const text = store().getItem(key)
    return text === null ? fallback : (JSON.parse(text) as T)
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): void {
  if (value === undefined) store().removeItem(key)
  else store().setItem(key, JSON.stringify(value))
  globalThis.dispatchEvent?.(new Event(CHANGED))
}

const isId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{16,}$/.test(v)

/** The passkey in use here, a verified person's: the one each action asks for. None before Start has verified someone, or after Forget. */
export const passkey = (): string | null => read<string | null>(KEYS.passkey, null)

/** Every passkey this device has made or used, by id: what Start asks for, and what it never makes again. */
export const passkeys = (): string[] => read<unknown[]>(KEYS.passkeys, []).filter(isId)

/** A passkey that answered here, or was made here: known for good, so Start asks for it and never makes another beside it. */
export const knowPasskey = (id: string) => write(KEYS.passkeys, [...new Set([...passkeys(), id])])

/** A passkey deleted: this device asks for it no more. */
export function unknowPasskey(id: string): void {
  const rest = passkeys().filter((p) => p !== id)
  // The last one gone: the device keeps nothing of Forest's.
  write(KEYS.passkeys, rest.length ? rest : undefined)
}

/** Whether setup has offered Add a backup on this device: it does so once. */
export const backupAsked = (): boolean => read<unknown>(KEYS.backupAsked, false) === true
export const askedBackup = () => write(KEYS.backupAsked, true)

/** The passkey of a person verified here: in use from now, so the app opens on their profiles. */
export function usePasskey(id: string): void {
  knowPasskey(id)
  write(KEYS.passkey, id)
}

/** A test seed's, in use from now, by its id (test-seed.ts): no passkey is known for it, so Start never asks for one. */
export const useTestSeed = (id: string) => write(KEYS.passkey, id)

/** A test seed, kept in this browser until the person leaves it, so every tab of it is in. Only test-seed.ts's `keepIfTest` calls it, once the config lists the seed. */
export const keepTestSeed = (id: string, seed: Uint8Array) => write(KEYS.test, { id, seed: hex.encode(seed) })

/** The seed this browser keeps for the test seed `id`, or null. */
export function testSeed(id: string): Uint8Array | null {
  try {
    const kept = read<{ id?: unknown; seed?: unknown } | null>(KEYS.test, null)
    return kept?.id === id && typeof kept.seed === 'string' ? hex.decode(kept.seed) : null
  } catch {
    return null
  }
}

const isProfile = (v: unknown): v is Profile => {
  const p = v as Profile | null
  return typeof p?.label === 'string' && typeof p.address === 'string'
}

export const profiles = (): Profile[] =>
  read<unknown[]>(KEYS.profiles, [])
    .filter(isProfile)
    .map((p) => ({ label: p.label, address: p.address, ...(Number.isSafeInteger(p.made) && { made: p.made }) }))
/** The profiles listed from now, each keeping when this device knows it was made, when given none. */
export function saveProfiles(list: Profile[]): void {
  const made = new Map(profiles().flatMap((p) => (p.made === undefined ? [] : [[p.label, p.made] as const])))
  const kept = [...new Map(list.map((p) => [p.label, p])).values()].map((p) => {
    const t = p.made ?? made.get(p.label)
    return { label: p.label, address: p.address, ...(t !== undefined && { made: t }) }
  })
  write(KEYS.profiles, kept.sort((a, b) => a.label.localeCompare(b.label)))
}
export const addProfile = (p: Profile) => saveProfiles([...profiles().filter((q) => q.label !== p.label), p])
/** A profile deleted: this device lists it no more. */
export const dropProfile = (label: string) => saveProfiles(profiles().filter((p) => p.label !== label))

/** People's address, once this device has made or found it (trust.ts), so Credits counts its balance; it is never one of the profiles listed. Else null. */
export const people = (): string | null => {
  const address = read<unknown>(KEYS.people, null)
  return typeof address === 'string' ? address : null
}
export const keepPeople = (address: string) => people() !== address && write(KEYS.people, address)

/** The Profiles folder, once this device has opened it; else null. */
export const folder = (): Folder | null => {
  const f = read<Folder | null>(KEYS.folder, null)
  return typeof f?.address === 'string' ? { address: f.address } : null
}
/** The Profiles folder at `address` opened. */
export const keepFolder = (address: string) => folder()?.address !== address && write(KEYS.folder, { address })

/** When the profile of each label was made, as far as this device knows. */
export const madeOf = (): Record<string, number> => Object.fromEntries(profiles().flatMap((p) => (p.made === undefined ? [] : [[p.label, p.made]])))

/** The credits the person held, the wallet and every profile together, as this device last read them with the seed; null before it has. */
export const credits = (): number | null => {
  const n = read<unknown>(KEYS.credits, null)
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null
}
export const keepCredits = (n: number) => write(KEYS.credits, n)

/** How the person is verified: the checks whose stamps their Profiles folder holds from the verifier's current keys, as this device last worked them out. */
export const checks = (): Check[] => {
  const kept = read<unknown[]>(KEYS.checks, [])
  return (['face', 'id'] as const).filter((c) => kept.includes(c))
}
export const saveChecks = (list: Check[]) => write(KEYS.checks, [...new Set(list)].sort())

/**
 * One ID stamp, as Your checks lists it: the kind of document and its own name for it, the country
 * that issued it and the day it runs out, as its facts say them (Didit's `document_type`,
 * `document_subtype`, `issuing_state`, `expiration_date`), none for a stamp kept without its list;
 * and the path of its entry in the Profiles folder, which its page opens. Nothing else of its facts.
 */
export type IdShown = { kind?: string; subtype?: string; country?: string; until?: string; path?: string }

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** The person's ID stamps from the verifier's current ID key, as this device last read them in the Profiles folder. */
export const ids = (): IdShown[] =>
  read<unknown[]>(KEYS.ids, [])
    .filter((v): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v))
    .map((v) => ({
      ...(isText(v.kind) && { kind: v.kind }),
      ...(isText(v.subtype) && { subtype: v.subtype }),
      ...(isText(v.country) && { country: v.country }),
      ...(isText(v.until) && { until: v.until }),
      ...(isText(v.path) && /^stamp\/[0-9a-f]+$/.test(v.path) && { path: v.path }),
    }))
/** The ID stamps as the Profiles folder holds them now, in place of what this device kept. */
export const keepIds = (list: IdShown[]) => write(KEYS.ids, list.length ? list : undefined)

const isConnection = (v: unknown): v is Connection => {
  const c = v as Connection | null
  return typeof c?.address === 'string' && typeof c.name === 'string' && Number.isSafeInteger(c.time) && Array.isArray(c.labels) && c.labels.every((l) => typeof l === 'string')
}

/** The person's AI apps, as this device last saw them, oldest first. */
export const connections = (): Connection[] => read<unknown[]>(KEYS.connections, []).filter(isConnection)
export const saveConnections = (list: Connection[]) => write(KEYS.connections, [...new Map(list.map((c) => [c.address, { ...c, labels: [...new Set(c.labels)].sort() }])).values()].sort((a, b) => a.time - b.time))
export const keepConnection = (c: Connection) => saveConnections([...connections().filter((d) => d.address !== c.address), c])
export const dropConnection = (address: string) => saveConnections(connections().filter((c) => c.address !== address))

/** The access keys this device knows of, by address: those it made, and every one the person's profile entries listed when it last found their AI apps. Addresses only, never a key. */
export const knownKeys = (): string[] => read<unknown[]>(KEYS.known, []).filter((a): a is string => typeof a === 'string')
export const saveKnownKeys = (addresses: string[]) => write(KEYS.known, [...new Set(addresses)].sort())
export const knowKeys = (addresses: string[]) => saveKnownKeys([...knownKeys(), ...addresses])

/** Where the person left off in each profile's inbox, by the profile's address: the host's cursor after the last entry they opened. */
export const cursors = (): Record<string, number> => {
  const kept = read<Record<string, unknown>>(KEYS.read, {})
  return Object.fromEntries(Object.entries(kept).filter((e): e is [string, number] => Number.isSafeInteger(e[1])))
}
export const saveCursors = (more: Record<string, number>) => write(KEYS.read, { ...cursors(), ...more })


/** The time of the newest review, vouch or report about each profile, by its address, that its Reviews has shown. */
export const seen = (): Record<string, number> => {
  const kept = read<Record<string, unknown>>(KEYS.seen, {})
  return Object.fromEntries(Object.entries(kept).filter((e): e is [string, number] => Number.isSafeInteger(e[1])))
}
export const saveSeen = (more: Record<string, number>) => write(KEYS.seen, { ...seen(), ...more })

/** A profile made on this device: marked at the start, so every message, review, vouch and report that comes to it is new. */
export function markNew(address: string): void {
  if (!(address in cursors())) saveCursors({ [address]: 0 })
  if (!(address in seen())) saveSeen({ [address]: 0 })
}

/** The first passkey, among the passkeys this device made or added: the one Start made, which no `backup/<id>` entry names. */
export const FIRST = 'first'

/** What this device knows of a passkey it made or added: its maker, from the id a new passkey sends (Apple, Google), and the name the person gave it. */
export type Made = { maker?: string; name?: string }

/**
 * What this device knows of each passkey it made, added or renamed: by the random id of its entry in
 * the Profiles folder, `backup/<id>`, or FIRST for the first passkey. A note kept before makers were
 * (a manager's full name, alone or with `here`) reads as that name's maker.
 */
export const madeHere = (): Record<string, Made> => {
  const kept = read<Record<string, unknown>>(KEYS.backups, {})
  const out: Record<string, Made> = {}
  for (const [id, v] of Object.entries(kept)) {
    const note = typeof v === 'string' ? { name: v } : typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
    const name = typeof note.name === 'string' && note.name ? note.name : undefined
    // Before makers: a name with no maker beside it may be a manager's full name.
    const before = typeof note.maker !== 'string' && name ? makerBefore(name) : undefined
    const maker = typeof note.maker === 'string' && note.maker ? note.maker : before
    const made: Made = { ...(maker && { maker }), ...(name && !before && { name }) }
    if (made.maker || made.name) out[id] = made
  }
  return out
}
/** A passkey this device made or added, noted: its maker, if its id named one. */
export function noteMade(id: string, made: Made): void {
  const note: Made = { ...(made.maker && { maker: made.maker }), ...(made.name && { name: made.name }) }
  if (note.maker || note.name) write(KEYS.backups, { ...madeHere(), [id]: note })
}
/** A passkey given a name on this device; an empty one, or its maker's, takes its own name back. */
export function nameMade(id: string, name: string): void {
  const { [id]: was, ...rest } = madeHere()
  const given = name.trim()
  const note: Made = { ...(was?.maker && { maker: was.maker }), ...(given && given !== (was?.maker ?? PASSKEY) && { name: given }) }
  write(KEYS.backups, note.maker || note.name ? { ...rest, [id]: note } : rest)
}
export function unnoteMade(id: string): void {
  const { [id]: _, ...rest } = madeHere()
  write(KEYS.backups, rest)
}

/** The names the person gave other profiles, by address, as this device last read them from the Profiles folder or saved them: shown in place of their keys. */
export const names = (): Record<string, string> => {
  const kept = read<Record<string, unknown>>(KEYS.names, {})
  return Object.fromEntries(Object.entries(kept).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length > 0))
}
/** The names as the Profiles folder holds them now, in place of what this device kept. */
export const keepNames = (all: Record<string, string>) => write(KEYS.names, Object.keys(all).length ? all : undefined)

/** The names proofs showed of People profiles the person connected with, by address, as this device last read them from the Profiles folder: the name on each one's ID, not the person's to change. */
export const proven = (): Record<string, string> => {
  const kept = read<Record<string, unknown>>(KEYS.proven, {})
  return Object.fromEntries(Object.entries(kept).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length > 0))
}
/** The names proofs showed, as the Profiles folder holds them now, in place of what this device kept. */
export const keepProven = (all: Record<string, string>) => write(KEYS.proven, Object.keys(all).length ? all : undefined)

/** The morning email turned on: the id the host made for it (it changes or stops the email), the email address, and the addresses of the profiles it counts. */
export type Email = { id: string; email: string; profiles: string[] }

const isEmail = (v: unknown): v is Email => {
  const e = v as Email | null
  return typeof e?.id === 'string' && typeof e.email === 'string' && e.email.length > 0 && Array.isArray(e.profiles) && e.profiles.every((a) => typeof a === 'string')
}

/** The morning email as the Profiles folder last said it, or none: Off. */
export const email = (): Email | null => {
  const kept = read<unknown>(KEYS.email, null)
  return isEmail(kept) ? { id: kept.id, email: kept.email, profiles: kept.profiles } : null
}
/** The morning email as the Profiles folder holds it now, in place of what this device kept; none, Off. */
export const keepEmail = (e: Email | null) => write(KEYS.email, e ?? undefined)

/** The day a face deletion asked for runs, a UTC day (2026-12-27), as the Profiles folder last said it, or none. */
export const deletion = (): string | null => {
  const kept = read<unknown>(KEYS.deletion, null)
  return typeof kept === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(kept) ? kept : null
}
/** The face deletion's day as the Profiles folder holds it now, in place of what this device kept; none, nothing waits. */
export const keepDeletion = (day: string | null) => write(KEYS.deletion, day ?? undefined)

export const theme = (): Theme => {
  const t = read<string>(KEYS.theme, 'device')
  return t === 'light' || t === 'dark' ? t : 'device'
}
export const saveTheme = (t: Theme) => write(KEYS.theme, t === 'device' ? undefined : t)

/** The currency a listing's price was last posted in on this device, by its code: what the next price opens on. */
export const lastCurrency = (): string | undefined => {
  const kept = read<unknown>(KEYS.currency, undefined)
  return typeof kept === 'string' && /^[A-Z]{3}$/.test(kept) ? kept : undefined
}
export const keepCurrency = (code: string) => write(KEYS.currency, code)

/** The verification under way, if any: one kept without its passkey or its check is none. */
export const under = (): Under | null => {
  const u = read<Under | null>(KEYS.under, null)
  return typeof u?.passkey === 'string' && (u.check === 'face' || u.check === 'id') ? u : null
}
export const keepUnder = (u: Under) => write(KEYS.under, u)
export const endUnder = () => write(KEYS.under, undefined)

/** Forget this device, or leave a test seed: the test seed, the profiles, People's address, the credits last read, and the Profiles folder, the names given others and those proofs showed, the morning email, a face deletion's day, how they are verified and their ID stamps, the AI apps and the keys it knows of, what was new on each, what it knew of the passkeys it made, the theme, the last currency used, the passkey in use and any verification under way. The ids of the passkeys it knows stay, so Start asks for them and never makes a second one. */
export function forget(): void {
  for (const key of [KEYS.test, KEYS.passkey, KEYS.profiles, KEYS.people, KEYS.credits, KEYS.ids, KEYS.folder, KEYS.names, KEYS.proven, KEYS.email, KEYS.deletion, KEYS.checks, KEYS.connections, KEYS.known, KEYS.read, KEYS.seen, KEYS.backups, KEYS.theme, KEYS.currency, KEYS.under]) store().removeItem(key)
  globalThis.dispatchEvent?.(new Event(CHANGED))
}

/**
 * Clears, at every start, any key in localStorage or sessionStorage that is not one of this app's, so
 * one it stops using goes too; and keeps in its new shape what it kept before in another: the label
 * entries it read in the Profiles folder, kept while the folder listed profiles, become when each
 * profile was made, the earliest for a label read twice, and are read no more.
 */
export function cleanOld(): void {
  const s = store()
  const was = read<{ address?: unknown; labels?: unknown; made?: unknown } | null>(KEYS.folder, null)
  if (was && typeof was === 'object' && ('labels' in was || 'made' in was)) {
    const labels = typeof was.labels === 'object' && was.labels !== null ? (was.labels as Record<string, unknown>) : {}
    const times = typeof was.made === 'object' && was.made !== null ? (was.made as Record<string, unknown>) : {}
    const made: Record<string, number> = {}
    for (const [id, label] of Object.entries(labels)) {
      const t = times[id]
      if (typeof label === 'string' && label && Number.isSafeInteger(t) && (made[label] === undefined || (t as number) < made[label]!)) made[label] = t as number
    }
    if (Object.keys(made).length) saveProfiles(profiles().map((p) => (p.made === undefined && made[p.label] !== undefined ? { ...p, made: made[p.label] } : p)))
    write(KEYS.folder, typeof was.address === 'string' ? { address: was.address } : undefined)
  }
  const known: string[] = Object.values(KEYS)
  for (const key of Object.keys(s)) if (!known.includes(key)) s.removeItem(key)
  const session = globalThis.sessionStorage
  if (session) for (const key of Object.keys(session)) if (!SESSION_KEYS.includes(key)) session.removeItem(key)
}
