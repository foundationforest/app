// Deleting the person's face (services' verifier/README.md, Deleting a face): asked for with their
// stamp number (POST /delete), it runs 28 days on, and until then it can be undone (POST
// /delete/undo). The day it runs is kept in the person's Profiles folder, the app's own `deletion`
// entry, `{ "runsOn": "<YYYY-MM-DD>" }`, the UTC day the verifier names, locked to the folder's own
// key alone (locked.ts), so every device they unlock on knows it waits; the device keeps a copy, so
// Your data counts its days with nothing unlocked. Undo deletes the entry.
//
// Once its day has come, a device that opens the folder (an unlock, Start) asks the verifier once
// (POST /stamp). Done, or no longer said (the verifier says done for 90 days, and the entry would
// have gone with an undo): the face badge comes off. Every profile entry is written again without
// its verification from the face key, its other fields as they were (free at the host, as stamps.ts
// adds one); each face stamp's `stamp/<id>` entry is deleted from the Profiles folder (free), so no
// device or app with the seed shows it or proves it again; and the `deletion` entry goes. An ID stamp
// stays, with its badge. Still waiting (its day, before the verifier's sweep ran): nothing yet. A
// person with no deletion waiting never asks, so the verifier doesn't learn each time they open
// Forest.

import { type Body, type View, entry, nextTime } from '@foundationforest/folders'
import { isLocked, openLocked } from '@foundationforest/folders/locked'
import { type MainKey, mainKey, openingHalf, seedNumber, stampNumberOf } from '@foundationforest/keys'

import type { Services } from '../config.ts'
import { keepDeletion } from '../device.ts'
import { readView, writeAll } from '../services/host.ts'
import { about, checkOfStamp, deleteFace, stampsBack, undoDeleteFace } from '../services/verifier.ts'
import { setLocked } from './locked.ts'

/** The entry's path in the Profiles folder: the app's own. */
export const DELETION_PATH = 'deletion'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Today, as a UTC day, as the verifier writes its days. */
export const today = (now = Date.now()): string => new Date(now).toISOString().slice(0, 10)

/** Whole days from today until `day`, both UTC days: 0 on the day itself, and after it. */
export const daysUntil = (day: string, now = Date.now()): number => Math.max(0, Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today(now)}T00:00:00Z`)) / 86_400_000))

/** The day a view of the Profiles folder says the face deletion runs, opened with its `identity`; none when it holds no entry, or one that doesn't open or names no day. */
export async function deletionIn(view: View, identity: string): Promise<string | null> {
  const body = view.current.get(DELETION_PATH)?.entry.body
  if (!body || !isLocked(body)) return null
  const opened = await openLocked(body, identity).catch(() => null)
  return typeof opened?.runsOn === 'string' && DAY.test(opened.runsOn) ? opened.runsOn : null
}

/** The seed's stamp number at this verifier. */
const stampNumber = async (s: Services, seed: Uint8Array) => stampNumberOf(seedNumber(seed), (await about(s.verifier)).name)

/** The face deletion's day set in the Profiles folder, or its entry deleted with none; then on the device. */
async function keep(s: Services, key: MainKey, day: string | null): Promise<void> {
  await setLocked(s.host, key, await readView(s.host, key.address), DELETION_PATH, day ? { runsOn: day } : null)
  keepDeletion(day)
}

/** The person's face deleted, 28 days on: asked of the verifier, its day kept in the Profiles folder and on the device. Gives back the day. */
export async function askDeletion(s: Services, seed: Uint8Array): Promise<string> {
  const day = await deleteFace(s.verifier, await stampNumber(s, seed))
  await keep(s, await mainKey(seed, ''), day)
  return day
}

/** The face deletion undone, while it waits: at the verifier, then its entry deleted. */
export async function undoDeletion(s: Services, seed: Uint8Array): Promise<void> {
  await undoDeleteFace(s.verifier, await stampNumber(s, seed))
  await keep(s, await mainKey(seed, ''), null)
}

/** The Profiles folder as it was just opened: its key, its view, the labels it lists, and each stamp with its entry's path. */
type Folder = { key: MainKey; view: View; labels: string[]; held: Array<{ stamp: string; path: string }> }

/**
 * A face deletion whose day has come, landed, with the Profiles folder just opened: the verifier
 * asked once; done, the face badge taken off every profile and the face stamps out of the folder,
 * and the entry deleted. Gives back whether the badge came off, so the caller opens the folder again.
 * Nothing asked when no deletion waits, or its day is still to come.
 */
export async function landDeletion(s: Services, seed: Uint8Array, folder: Folder, now = Date.now()): Promise<boolean> {
  const day = await deletionIn(folder.view, (await openingHalf(folder.key.secret)).identity)
  keepDeletion(day)
  if (!day || day > today(now)) return false
  const { deletion } = await stampsBack(s.verifier, await stampNumber(s, seed))
  if (deletion?.state === 'requested') {
    // Asked again elsewhere after it ran, or still waiting for the verifier's sweep: its day, as the verifier says it.
    if (deletion.runsOn !== day) await keep(s, folder.key, deletion.runsOn)
    return false
  }
  await faceOff(s, seed, folder)
  await keep(s, folder.key, null)
  return true
}

/** The face badge off every profile the folder lists, and each face stamp's entry out of the folder; an ID stamp stays. */
async function faceOff(s: Services, seed: Uint8Array, folder: Folder): Promise<void> {
  const face = (await about(s.verifier)).face.key
  for (const label of folder.labels) {
    const main = await mainKey(seed, label)
    const view = await readView(s.host, main.address)
    const body = view.current.get('profile')?.entry.body
    if (!body) continue
    const proofs = (body.proofs as Body[] | undefined) ?? []
    const kept = proofs.filter((p) => !(p.circuit === 'verification' && p.verifier === face))
    if (kept.length === proofs.length) continue
    await writeAll(s.host, [entry(main, 'profile', { ...body, proofs: kept }, nextTime(Date.now(), view, 'profile'))])
  }
  const faces = (await Promise.all(folder.held.map(async (h) => ((await checkOfStamp(s.verifier, h.stamp)) === 'face' ? h.path : null)))).filter((p): p is string => p !== null)
  const view = await readView(s.host, folder.key.address)
  const now = Date.now()
  const gone = faces.filter((path) => view.current.get(path)?.entry.body).map((path) => entry(folder.key, path, null, nextTime(now, view, path)))
  if (gone.length) await writeAll(s.host, gone)
}
