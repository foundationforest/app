// The names the person gives other profiles: shown in place of a profile's short key, for them alone,
// wherever it appears. The app's own entry, which the standard leaves to it ("any other" path, one
// readers ignore when they don't know it): one locked entry at `names` in the person's Profiles
// folder, holding { "names": [{ "address", "name", "proven" }] }, one for each profile named, in the
// order they were first named (a list, since an entry's keys are words, not addresses), locked to the
// folder's own open key alone, as every entry there is, so only their seed opens it and every
// device they unlock on gets them. Never in a profile's folder, so nothing public links a name to a
// profile of theirs; never sent to an index or handed to an AI app, whose access keys open profiles,
// not this folder.
//
// Each holds `name`, the person's own name for that profile, theirs to give, change or take back;
// and `proven`, beside it, never in its place, for a People profile the person connected with whose
// connect message carried a name proof that checked (name-proof.ts, people-connect.ts): the name on
// their ID, not the person's to change. Either may be missing. A connect message's typed name is only
// its sender's word: it becomes the person's own name for them where they have given none.
//
// Saving reads the entry as the host holds it now, so names given on another device stay, changes
// one, and writes it again over the last, paid from the wallet; the last name taken back deletes it,
// which is free. The device keeps a copy of both, so names show with nothing unlocked; every unlock
// that opens the Profiles folder (flows/profiles.ts) puts what the entry holds in its place.

import { type View, publicKeyFromAddress } from '@foundationforest/folders'
import { isLocked, openLocked } from '@foundationforest/folders/locked'
import { mainKey, openingHalf } from '@foundationforest/keys'

import type { Services } from '../config.ts'
import { keepNames, keepProven } from '../device.ts'
import { readView } from '../services/host.ts'
import { setLocked } from './locked.ts'

/** The entry's path in the Profiles folder: the app's own. */
export const NAMES_PATH = 'names'

/** The longest name, in characters: a name never shrinks on screen, so it stays short. */
export const NAME_MOST = 12

/** A name as it shows: one saved longer, before names were this short, cut to its first NAME_MOST characters and "…" until it is edited. */
export function nameShown(name: string): string {
  const chars = [...name]
  return chars.length > NAME_MOST ? `${chars.slice(0, NAME_MOST).join('').trimEnd()}…` : name
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** What the entry holds of one profile: the person's own name for it, and the name its proof showed. */
export type Named = { name?: string; proven?: string }

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** Everything a view of the Profiles folder's entry holds, opened with its `identity`, by address, in its order: none when it holds no entry, or one that doesn't open. */
export async function namedIn(view: View, identity: string): Promise<Map<string, Named>> {
  const body = view.current.get(NAMES_PATH)?.entry.body
  const out = new Map<string, Named>()
  if (!body || !isLocked(body)) return out
  const opened = await openLocked(body, identity).catch(() => null)
  for (const n of Array.isArray(opened?.names) ? opened.names : []) {
    if (!isObject(n) || typeof n.address !== 'string' || publicKeyFromAddress(n.address) === null) continue
    const named: Named = { ...(isText(n.name) && { name: n.name }), ...(isText(n.proven) && { proven: n.proven }) }
    if (named.name || named.proven) out.set(n.address, named)
  }
  return out
}

/** One of the two kinds of name, by address, of what the entry holds. */
const only = (all: Map<string, Named>, kind: keyof Named): Record<string, string> => Object.fromEntries([...all].flatMap(([address, n]) => (n[kind] ? [[address, n[kind]!]] : [])))

/** The person's own names a view of the Profiles folder holds, opened with its `identity`: each to a profile's address, never empty. */
export const namesIn = async (view: View, identity: string): Promise<Record<string, string>> => only(await namedIn(view, identity), 'name')

/** The names proofs showed, of what a view of the Profiles folder holds, opened with its `identity`. */
export const provenIn = async (view: View, identity: string): Promise<Record<string, string>> => only(await namedIn(view, identity), 'proven')

/** A name as it is kept: trimmed and cut to NAME_MOST characters; empty, none. */
export const nameFrom = (typed: string): string => [...typed.trim()].slice(0, NAME_MOST).join('').trim()

/**
 * The entry as the host holds it now, changed by `change`, written again, then kept on the device;
 * nothing written when it changes nothing. `before` runs before the write, when there is one: the
 * background's wait. Gives back whether it wrote.
 */
export async function changeNames(s: Services, seed: Uint8Array, change: (all: Map<string, Named>) => void, before?: () => Promise<void>): Promise<boolean> {
  const key = await mainKey(seed, '')
  const { identity } = await openingHalf(key.secret)
  const changed = async () => {
    const view = await readView(s.host, key.address)
    const all = await namedIn(view, identity)
    const was = JSON.stringify([...all])
    change(all)
    for (const [address, n] of all) if (!n.name && !n.proven) all.delete(address)
    return { view, all, changed: JSON.stringify([...all]) !== was }
  }
  let now = await changed()
  // After a wait, read again as it is then, so a name given meanwhile stays.
  if (now.changed && before) {
    await before()
    now = await changed()
  }
  const { view, all } = now
  if (now.changed) await setLocked(s.host, key, view, NAMES_PATH, all.size > 0 ? { names: [...all].map(([address, n]) => ({ address, ...n })) } : null)
  keepNames(only(all, 'name'))
  keepProven(only(all, 'proven'))
  return now.changed
}

/** The person's own name for the profile at `address` saved, or taken back with `name` empty: in their Profiles folder, then on the device. A name a proof showed stays beside it. */
export async function saveName(s: Services, seed: Uint8Array, address: string, name: string): Promise<void> {
  const given = nameFrom(name)
  await changeNames(s, seed, (all) => {
    const { name: _, ...rest } = all.get(address) ?? {}
    all.set(address, { ...(given && { name: given }), ...rest })
  })
}
