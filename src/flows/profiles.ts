// The person's Profiles folder (folders/README.md, The Profiles folder), exactly as the reference app
// keeps it (services' mcp/test/app.ts): the empty label's folder, its profile entry holding only its
// hosts, and a `stamp/<id>` entry for each stamp, at a random id and locked to the folder's own open
// key alone; and, as the standard's example keeps them, a `backup/<id>` entry for each backup passkey
// (flows/backups.ts); and the app's own `names` entry, the names the person gave others
// (flows/names.ts), and `email` entry, the morning email if it is on (flows/email.ts), and `deletion`
// entry, the day a face deletion asked for runs (flows/deletion.ts). It holds no entry for a
// profile: hosts show anyone when each folder is written, so one beside each new profile would tie
// them all together. The person's profiles are found from the seed (flows/found.ts); a `label/<id>`
// entry an app wrote here before is never read, and nothing deletes it. Its balance at the host is
// the wallet, where the gift lands and which funds every new folder; its own writes are paid from it.
// Each time it is opened, the device keeps the folder's address, the names it holds, whether the
// morning email is on, and the day a face deletion waits for.

import { type Body, type View, entry, hex, liveContent } from '@foundationforest/folders'
import { isLocked, lock, openLocked } from '@foundationforest/folders/locked'
import { type MainKey, mainKey, openingHalf } from '@foundationforest/keys'

import { keepDeletion, keepEmail, keepFolder, keepNames, keepProven } from '../device.ts'
import { NoCredits } from '../services/credits.ts'
import { NotWritten, readView, writeAll } from '../services/host.ts'
import { deletionIn } from './deletion.ts'
import { emailIn } from './email.ts'
import { namedIn } from './names.ts'

/** The Profiles folder as the host serves it, opened: its main key, its view, and its stamps, alone (`stamps`) and with the path of each one's entry (`held`). */
export type Opened = { key: MainKey; view: View; stamps: string[]; held: Array<{ stamp: string; path: string }> }

/** A random id, which names nothing: 16 random bytes, in lowercase hex. */
export const randomId = () => hex.encode(crypto.getRandomValues(new Uint8Array(16)))

/** The Profiles folder's main key, the empty label's: its address is the wallet's. */
export const walletKey = (seed: Uint8Array) => mainKey(seed, '')

/** Each locked entry under `kind/`, opened with `identity`: its path, and what it holds. One that does not open is not the person's, and counts for nothing. */
export async function opened(view: View, kind: string, identity: string): Promise<Array<{ path: string; body: Body }>> {
  const out: Array<{ path: string; body: Body }> = []
  for (const [path, { entry: e }] of liveContent(view)) {
    if (!path.startsWith(`${kind}/`) || !isLocked(e.body)) continue
    const body = await openLocked(e.body, identity).catch(() => null)
    if (body) out.push({ path, body })
  }
  return out
}

/** The Profiles folder, read from the host and opened with the seed: the person's stamps. The device keeps its address, and the names (the person's own, and those proofs showed), the morning email and the face deletion it holds. */
export async function openProfiles(seed: Uint8Array, host: string): Promise<Opened> {
  const key = await walletKey(seed)
  const view = await readView(host, key.address)
  const { identity } = await openingHalf(key.secret)
  const held = (await opened(view, 'stamp', identity)).flatMap((o) => (typeof o.body.stamp === 'string' ? [{ stamp: o.body.stamp, path: o.path }] : []))
  keepFolder(key.address)
  const named = await namedIn(view, identity)
  keepNames(Object.fromEntries([...named].flatMap(([address, n]) => (n.name ? [[address, n.name]] : []))))
  keepProven(Object.fromEntries([...named].flatMap(([address, n]) => (n.proven ? [[address, n.proven]] : []))))
  keepEmail(await emailIn(view, identity))
  keepDeletion(await deletionIn(view, identity))
  return { key, view, stamps: held.map((h) => h.stamp), held }
}

/** One entry more, at `<kind>/<id>`, locked to the folder's own open key alone; its profile entry first, when it has none. Paid from the wallet. Gives back the id. */
export async function addTo(folder: Pick<Opened, 'key' | 'view'>, host: string, kind: 'stamp' | 'backup', body: Body): Promise<string> {
  const now = Date.now()
  const first = folder.view.current.has('profile') ? [] : [entry(folder.key, 'profile', { hosts: [host] }, now)]
  const locked = await lock(body, [(await openingHalf(folder.key.secret)).openKey])
  const id = randomId()
  await writeAll(host, [...first, entry(folder.key, `${kind}/${id}`, locked, now)]).catch((err: unknown) => {
    throw err instanceof NotWritten && err.code === 'refused' ? new NoCredits() : err
  })
  return id
}
