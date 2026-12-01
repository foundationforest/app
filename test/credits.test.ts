// What the person holds in credits, against services' own host on loopback (world.ts): the wallet and
// every profile's folder, each read with its own main key, which the host answers alone, summed; and
// kept on the device, which shows it with nothing unlocked and asks the host for no balance; said as a whole
// number, or one decimal under 10; and what it buys at the host's own prices, from its directory,
// a typical post (1,500 bytes of an entry) and a typical photo (400 KB of a file), each to two
// leading digits, rounded down: at the host's defaults, 10 credits are about 2,200 posts or 80 photos.

import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'

import { mainKey } from '@foundationforest/keys'

import { balanceAt } from '../services/host/client/client.ts'
import { buys, buysText, countedKeys, creditsText, heldCredits, readHeld, twoDigits } from '../src/balance.ts'
import * as device from '../src/device.ts'
import { walletKey } from '../src/flows/profiles.ts'
import { PERSONAL } from '../src/markets.ts'
import { pricesOf } from '../src/services/credits.ts'
import { OFFERS, OTHER_OFFERS } from './labels.ts'
import { type World, freshDevice, verifiedWith, world } from './world.ts'

let w: World
beforeAll(async () => void (w = await world()))
afterAll(() => w?.close())
beforeEach(freshDevice)

test('the wallet and every profile folder, summed, as the host holds them, each read with its own key', async () => {
  const p = await verifiedWith(w, OFFERS, OTHER_OFFERS)
  const keys = [await walletKey(p.seed), ...(await Promise.all(p.profiles.map((x) => mainKey(p.seed, x.label))))]
  const each = await Promise.all(keys.map((k) => w.balance(k)))
  expect(await heldCredits(w.host, keys)).toBeCloseTo(each.reduce((a, b) => a + b, 0), 6)
  expect(each.every((n) => n > 0), 'the gift in the wallet, a credit in each profile').toBe(true)
})

test('the folders Credits counts: the wallet, every profile the device lists, and the personal profile once the device knows it; the total kept on the device', async () => {
  const p = await verifiedWith(w, OFFERS, OTHER_OFFERS)
  const addresses = async () => (await countedKeys(p.seed)).map((k) => k.address)
  const wallet = (await walletKey(p.seed)).address
  expect(await addresses()).toEqual([wallet, ...device.profiles().map((x) => x.address)])
  const personal = await mainKey(p.seed, PERSONAL)
  device.keepPersonal(personal.address)
  expect(await addresses()).toEqual([wallet, ...device.profiles().map((x) => x.address), personal.address])
  expect(device.credits(), 'none read on this device yet').toBeNull()
  const n = await readHeld(w, p.seed)
  const each = await Promise.all((await countedKeys(p.seed)).map((k) => w.balance(k)))
  expect(n).toBeCloseTo(each.reduce((a, b) => a + b, 0), 6)
  expect(device.credits(), 'kept for Credits').toBe(n)
})

test("a balance is answered only to its folder's own keys: by its address alone, or signed by another folder's key, the host refuses it", async () => {
  const p = await verifiedWith(w, OFFERS)
  const wallet = await walletKey(p.seed)
  const profile = await mainKey(p.seed, OFFERS)
  expect((await fetch(`${w.host}/credits/balance/${wallet.address}`)).ok, 'no balance by address alone').toBe(false)
  await expect(balanceAt(w.host, { profile: wallet.address, key: profile }), "the wallet's, signed by a profile's key").rejects.toThrow(/not_signed/)
})

test("the host's prices, from its directory: what 1,000 bytes of an entry and of a file cost; at its defaults, 10 credits buy about 2,200 posts or 80 photos", async () => {
  const prices = await pricesOf(w.host)
  expect(prices).toEqual({ entry: 0.003, file: 0.00031 })
  expect(buysText(buys(10, prices))).toBe('About 2,200 posts or 80 photos')
})

test('credits said as a whole number, or one decimal under 10, never more than held; counts to two leading digits, rounded down', () => {
  expect([creditsText(10), creditsText(10.97), creditsText(9.96), creditsText(9), creditsText(1), creditsText(0.25), creditsText(1234.5)]).toEqual(['10 credits', '10 credits', '9.9 credits', '9 credits', '1 credit', '0.2 credits', '1,234 credits'])
  expect([twoDigits(2222.2), twoDigits(80.6), twoDigits(2571), twoDigits(99.9), twoDigits(123456), twoDigits(0)]).toEqual([2200, 80, 2500, 99, 120000, 0])
  expect(buysText({ posts: 1, photos: 0 })).toBe('About 1 post or 0 photos')
})
