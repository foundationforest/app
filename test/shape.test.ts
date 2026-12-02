// A profile entry's shape (src/flows/shape.ts): its label in one field, `label`, and no pay address,
// as the reference app writes it. Every profile entry the app writes again is put in shape; one an
// earlier version wrote, `market` and `role` in place of `label` and both pay addresses, is written
// again in shape by `reshape`, its other fields as they were, and one in shape is not written. And
// what the app reads of someone else's: the market and role its label states, nothing from an entry
// that states none. Against services' own host (world.ts).

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'

import { type Body, entry, nextTime } from '@foundationforest/folders'
import { mainKey, payAddresses } from '@foundationforest/keys'

import { subjectOf } from '../src/flows/entries.ts'
import { whoIs } from '../src/flows/inbox.ts'
import { reshape } from '../src/flows/profile-entry.ts'
import { outOfShape, pairIn, shaped } from '../src/flows/shape.ts'
import { showProof } from '../src/flows/trust.ts'
import { readView, writeAll } from '../src/services/host.ts'
import { OFFERS, REQUESTS, split } from './labels.ts'
import { type World, checkHere, freshDevice, verifiedWith, world } from './world.ts'

test('in shape: the label in `label`, first, and no market, role or pay; the rest as it was', () => {
  const old = { market: 'tutoring', role: 'tutor', hosts: ['https://host.example'], openKey: 'K', pay: { solana: 'S', evm: '0xE' }, proofs: [{ circuit: 'verification' }], keys: [] }
  const now = shaped(old, 'tutoring/tutor')
  expect(now).toEqual({ label: 'tutoring/tutor', hosts: old.hosts, openKey: 'K', proofs: old.proofs, keys: [] })
  expect(Object.keys(now)[0]).toBe('label')
  expect(shaped({ label: 'other/label', hosts: [] }, 'tutoring/tutor'), 'the label its key was made from, whatever it said').toEqual({ label: 'tutoring/tutor', hosts: [] })
  expect(outOfShape(old, 'tutoring/tutor')).toBe(true)
  expect(outOfShape(now, 'tutoring/tutor')).toBe(false)
  expect(outOfShape({ label: 'people', hosts: [], pay: {} }, 'people'), 'a pay address alone').toBe(true)
  expect(outOfShape({ hosts: [] }, 'people'), 'no label').toBe(true)
})

test("a market and role read from a label alone: none from an entry that states no label, People's, or one that is no market profile's", () => {
  expect(pairIn({ label: 'tutoring/tutor' })).toEqual({ market: 'tutoring', role: 'tutor' })
  expect(pairIn({ market: 'tutoring', role: 'tutor' }), 'the old shape states no label').toBeNull()
  expect(pairIn({ label: 'people' })).toBeNull()
  expect(pairIn({ label: 'a/b/c' })).toBeNull()
  expect(pairIn(null)).toBeNull()
})

describe("against services' own host", () => {
  let w: World
  beforeAll(async () => {
    w = await world()
  }, 60_000)
  afterAll(async () => w?.close())
  beforeEach(freshDevice)

  /** `label`'s current profile entry. */
  const current = async (seed: Uint8Array, label: string) => (await readView(w.host, (await mainKey(seed, label)).address)).current.get('profile')!.entry

  /** `label`'s profile entry written again as the app wrote it before: `market` and `role` in place of `label`, and both pay addresses. Gives it back. */
  async function asBefore(seed: Uint8Array, label: string): Promise<Body> {
    const main = await mainKey(seed, label)
    const view = await readView(w.host, main.address)
    const { label: _, ...rest } = view.current.get('profile')!.entry.body!
    const old = { ...split(label), ...rest, pay: { ...(await payAddresses(seed, label)) } }
    await writeAll(w.host, [entry(main, 'profile', old, nextTime(Date.now(), view, 'profile'))])
    return old
  }

  test('one written before, in the old shape: written again with its label in one field, no market, role or pay, its other fields as they were; once in shape, written no more', async () => {
    const p = await verifiedWith(w, OFFERS)
    const old = await asBefore(p.seed, OFFERS)
    const main = await mainKey(p.seed, OFFERS)
    expect(await reshape(w.host, main)).toBe(true)
    const now = await current(p.seed, OFFERS)
    expect(now.body).toEqual({ label: OFFERS, hosts: old.hosts, openKey: old.openKey, proofs: old.proofs })
    expect(await reshape(w.host, main), 'in shape: nothing written').toBe(false)
    expect((await current(p.seed, OFFERS)).time).toBe(now.time)
  })

  test('any profile entry written again is put in shape: a proof shown on one in the old shape drops its pay address and states its label', async () => {
    const p = await verifiedWith(w, OFFERS)
    await asBefore(p.seed, OFFERS)
    expect(await showProof(w, p.seed, OFFERS, { circuit: 'trust', index: 'IDX' })).toBe(true)
    const body = (await current(p.seed, OFFERS)).body!
    expect(Object.keys(body).sort()).toEqual(['hosts', 'label', 'openKey', 'proofs'])
    expect(body.label).toBe(OFFERS)
    expect((body.proofs as Body[]).map((x) => x.circuit)).toEqual(['verification', 'trust'])
  })

  test("someone else's profile: the market and role its label states; one still in the old shape states none here, no sender and no one to review, until it is written again", async () => {
    const them = await verifiedWith(w, OFFERS)
    const me = await verifiedWith(w, REQUESTS)
    const address = them.profiles[0]!.address
    const mine = me.profiles[0]!
    expect((await whoIs(w, address, checkHere)).who).toEqual({ ...split(OFFERS), checks: ['face'] })
    expect((await subjectOf(w, mine, address, me.profiles)).role).toBe(split(OFFERS).role)
    await asBefore(them.seed, OFFERS)
    expect((await whoIs(w, address, checkHere)).who).toBeNull()
    await expect(subjectOf(w, mine, address, me.profiles)).rejects.toThrow("This profile isn't in this market.")
    await reshape(w.host, await mainKey(them.seed, OFFERS))
    expect((await whoIs(w, address, checkHere)).who).toEqual({ ...split(OFFERS), checks: ['face'] })
  })
})
