// Deleting a face, against services' own verifier and host on loopback (world.ts), the verifier's
// clock moved on 28 days and its sweep run as it runs every minute: asked for with the stamp number,
// its day kept in one locked entry of the Profiles folder, which only the seed opens, with a copy on
// the device; undone, the entry gone; landed once its day has come and the verifier says it ran: the
// face verification off every profile entry, each face stamp out of the Profiles folder, and the
// entry gone; an ID stamp, and its verification, staying. Before its day nothing asks the verifier.
// Then Start: a face stamp the verifier still serves is not kept again where the folder lists
// profiles, and a person whose face was all they held goes in with their profiles, unchecked.

import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'

import { proofsOf, readFolder } from '@foundationforest/folders'
import { isLocked, openLocked } from '@foundationforest/folders/locked'
import { openingHalf } from '@foundationforest/keys'

import { DELETE_AFTER_MS } from '../services/verifier/src/server.ts'
import { doc, passedId } from '../services/verifier/test/fakes.ts'
import * as device from '../src/device.ts'
import { DELETION_PATH, askDeletion, daysUntil, landDeletion, today, undoDeletion } from '../src/flows/deletion.ts'
import { enter } from '../src/flows/start.ts'
import { findProfiles } from '../src/flows/found.ts'
import { openProfiles, walletKey } from '../src/flows/profiles.ts'
import { advance, open, pay, stampNumberAt } from '../src/flows/verify.ts'
import { readView } from '../src/services/host.ts'
import { stampsBack } from '../src/services/verifier.ts'
import { deleteLines, deletingLine } from '../src/screens/YourData.tsx'
import { OFFERS, OTHER_OFFERS } from './labels.ts'
import { type World, freshDevice, proveHere, verifiedWith, world } from './world.ts'

let w: World
beforeAll(async () => void (w = await world()))
afterAll(() => w?.close())
beforeEach(() => {
  freshDevice()
  w.decideAll('approved')
})

/** The `deletion` entry the person's Profiles folder holds now, and what it opens to with their seed. */
async function deletionEntry(seed: Uint8Array) {
  const key = await walletKey(seed)
  const body = (await readView(w.host, key.address)).current.get(DELETION_PATH)?.entry.body ?? null
  const opened = body && isLocked(body) ? await openLocked(body, (await openingHalf(key.secret)).identity) : null
  return { body, opened }
}

/** The verifier keys the verifications on a profile entry are from. */
async function shownBy(address: string): Promise<string[]> {
  const body = (await readFolder([w.host], address, Date.now())).current.get('profile')!.entry.body!
  return proofsOf(body)
    .filter((p) => p.circuit === 'verification')
    .map((p) => p.verifier as string)
    .sort()
}

/** The person's face deletion run at the verifier: its 28 days gone by, and its sweep. */
async function ran() {
  w.later(DELETE_AFTER_MS + 60_000)
  await w.sweep()
}

// First, before any test moves the verifier's clock: a payment it sees as held a day ago is not paid.
test('with an ID stamp too: the face badge comes off, the ID badge stays, and the ID stamp with it', async () => {
  const p = await verifiedWith(w, OFFERS)
  // The ID check, paid and passed, as the box takes it.
  const got = await pay(w, p.id, await stampNumberAt(w, p.seed))
  if (!('clientSecret' in got)) throw new Error('stamps already')
  w.payments!.pay(device.under()!.payment!)
  await open(w, p.id, () => stampNumberAt(w, p.seed))
  w.idCheck.set(device.under()!.session!, passedId('ada', doc(`Deleted ${crypto.randomUUID().slice(0, 8)}`)))
  await advance(w, p.id, p.seed, proveHere)
  const [x] = p.profiles
  expect(await shownBy(x!.address)).toEqual([w.keys.face, w.keys.id].sort())

  await askDeletion(w, p.seed)
  await ran()
  expect(await landDeletion(w, p.seed, await openProfiles(p.seed, w.host), w.now())).toBe(true)
  expect(await shownBy(x!.address), 'the ID badge alone').toEqual([w.keys.id])
  const folder = await openProfiles(p.seed, w.host)
  expect(folder.stamps.length, 'the ID stamp kept').toBe(1)
  freshDevice()
  expect(await enter(w, { id: p.id, seed: p.seed }, proveHere)).toEqual({ to: 'profiles' })
  expect(device.checks(), 'verified with the ID').toEqual(['id'])
})

test("asked for: its day, 28 days on, in one locked entry of the Profiles folder and on the device; Your data's words count its days; undone, the entry gone and nothing waits", async () => {
  const p = await verifiedWith(w, OFFERS)
  const day = await askDeletion(w, p.seed)
  expect(daysUntil(day, w.now())).toBe(28)
  expect((await deletionEntry(p.seed)).opened, 'locked to the folder, opened by the seed').toEqual({ runsOn: day })
  expect(device.deletion()).toBe(day)
  expect(deletingLine(day, w.now())).toBe('Deleting your face in 28 days')
  expect(deletingLine(day, Date.parse(`${day}T12:00:00Z`))).toBe('Deleting your face today')
  expect((await stampsBack(w.verifier, await stampNumberAt(w, p.seed))).deletion).toEqual({ state: 'requested', runsOn: day })

  // A new device: opening the Profiles folder brings the day with it.
  freshDevice()
  await openProfiles(p.seed, w.host)
  expect(device.deletion()).toBe(day)

  await undoDeletion(w, p.seed)
  expect((await deletionEntry(p.seed)).body, 'deleted').toBeNull()
  expect(device.deletion()).toBeNull()
  expect((await stampsBack(w.verifier, await stampNumberAt(w, p.seed))).deletion).toBeNull()
  // Undone again, elsewhere, with nothing waiting: no error.
  await undoDeletion(w, p.seed)
})

test('Delete your face? says what comes off: with an ID stamp too, the face badge alone; with the face alone, the profiles leave search', () => {
  expect(deleteLines(true)).toEqual(["It's erased in 28 days. You can undo until then.", 'Then your face badge comes off your profiles. Your ID badge stays.'])
  expect(deleteLines(false)).toEqual(["It's erased in 28 days. You can undo until then.", 'Then your profiles lose their badge, so they leave search.'])
})

test('before its day nothing is asked and nothing changes; once it ran, the face badge comes off every profile, the face stamp out of the Profiles folder, the entry gone; then Start keeps the person in with their profiles, unchecked, and never takes back the face stamp the verifier still serves', async () => {
  const p = await verifiedWith(w, OFFERS, OTHER_OFFERS)
  const face = w.keys.face
  for (const x of p.profiles) expect(await shownBy(x.address)).toEqual([face])
  await askDeletion(w, p.seed)

  // Its day not come: nothing lands.
  expect(await landDeletion(w, p.seed, await openProfiles(p.seed, w.host), w.now())).toBe(false)
  for (const x of p.profiles) expect(await shownBy(x.address)).toEqual([face])

  await ran()
  expect(await landDeletion(w, p.seed, await openProfiles(p.seed, w.host), w.now()), 'landed').toBe(true)
  for (const x of p.profiles) expect(await shownBy(x.address), 'no badge on any profile').toEqual([])
  const folder = await openProfiles(p.seed, w.host)
  expect(folder.stamps, 'no face stamp in the Profiles folder').toEqual([])
  expect((await findProfiles(w, p.seed, folder)).labels.sort()).toEqual([OFFERS, OTHER_OFFERS].sort())
  expect((await deletionEntry(p.seed)).body, 'the entry gone').toBeNull()
  expect(device.deletion()).toBeNull()
  // The verifier still serves the face stamp, and says the deletion is done.
  const back = await stampsBack(w.verifier, await stampNumberAt(w, p.seed))
  expect([back.face !== null, back.deletion?.state]).toEqual([true, 'done'])

  // Start on a new device: in, with the profiles, and no check; the face stamp not taken back.
  freshDevice()
  const entered = await enter(w, { id: p.id, seed: p.seed }, proveHere)
  expect(entered).toEqual({ to: 'profiles' })
  expect(device.profiles().map((x) => x.label).sort()).toEqual([OFFERS, OTHER_OFFERS].sort())
  expect(device.checks()).toEqual([])
  expect((await openProfiles(p.seed, w.host)).stamps, 'nothing kept again').toEqual([])
  for (const x of p.profiles) expect(await shownBy(x.address)).toEqual([])
})

test('today is the UTC day the verifier writes', () => {
  expect(today(Date.parse('2026-11-29T23:30:00Z'))).toBe('2026-11-29')
  expect(daysUntil('2026-12-27', Date.parse('2026-11-29T23:30:00Z'))).toBe(28)
  expect(daysUntil('2026-11-01', Date.parse('2026-11-29T00:00:00Z'))).toBe(0)
})
