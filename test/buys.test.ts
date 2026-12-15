// What credits buy (inside/buys.ts): the listing size it assumes, held against a usual listing
// written at a host on loopback and measured as the host prices it; the estimate at the host's own
// rates; and no line where the rates can't price one.

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf, splitEntries } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'

import { priceOf } from '../host/client.ts'
import { LISTING_BYTES, PHOTO_BYTES, whatCreditsBuy } from '../inside/buys.ts'
import { type Keeper, type Reach, fileOf, forSaleAt, newListingId, refillStock, startFolder, startMarketProfile, takingTurns, writeListing } from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { jpegOf } from './photo-bytes.ts'
import { checkEverySent, newMain, noSignatures } from './world.ts'

let hosts: Hosts
let host: string
before(async () => {
  hosts = await startHosts(1)
  host = hosts.origins[0]!
})
after(() => hosts.stop())
afterEach(checkEverySent)

function memoryKeeper(): Keeper {
  let text: string | null = null
  const turn = takingTurns()
  return { update: (change) => turn(async () => void (text = await change(text))) }
}

test('a usual listing’s entry, as the host prices it, is within the size the estimate assumes, and not far below it', async () => {
  const seed = newSeed()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
  await startFolder(profiles, '', { hosts: [host] })
  const keeper = memoryKeeper()
  await refillStock(seed, keeper, host)
  const label = 'goods-selling/seller'
  const market = await newMain(label, seed)
  await startMarketProfile(seed, keeper, label, [host], noSignatures([host]))
  await hosts.gift(folderIdOf(market.publicKey), 10, [host])

  const photos = [1, 2, 3, 4].map((n) => ({ bytes: jpegOf(1_000 + n), type: 'image/jpeg' }))
  const body = {
    title: 'Trek Marlin 5 mountain bike, 2022',
    description:
      'Ridden for two summers on trails and to work. New chain and brake pads in May, tyres have plenty of tread left. ' +
      'Frame size M, fits riders from about 1.65 to 1.80 m. A few scratches on the top tube, shown in the photos. ' +
      'Comes with the original reflectors and a bottle cage. Happy to show it before you buy.',
    photos: photos.map((p) => fileOf(p.bytes, p.type).sha256),
    category: 'sports',
    condition: 'good',
    price: { amount: '320', currency: 'EUR' },
    delivery: ['in-person'],
    area: { lat: '25.6866', lon: '-100.3161', radiusKm: 2 },
    contact: '+52 81 1234 5678',
  }
  const sizes: number[] = []
  const reach: Reach = {
    fetch: async (input, init) => {
      if (new URL(String(input)).pathname === '/v1/entries' && init?.body instanceof Blob) sizes.push(...splitEntries(new Uint8Array(await init.body.arrayBuffer())).map((e) => e.length))
      return fetch(input, init)
    },
  }
  await writeListing(seed, keeper, label, newListingId(), { body, files: photos }, [host], reach)
  const measured = Math.max(...sizes)
  assert.ok(measured <= LISTING_BYTES, `a usual listing is ${measured} bytes, within the ${LISTING_BYTES} assumed`)
  assert.ok(measured > LISTING_BYTES * 0.6, `a usual listing is ${measured} bytes, not far below the ${LISTING_BYTES} assumed`)
})

test('at the host’s own rates: about how many listings or photos, rounded down', async () => {
  const { rates } = (await forSaleAt(host))!
  const ten = 10_000_000
  assert.deepEqual(whatCreditsBuy(ten, rates), { listings: Math.floor(ten / priceOf(LISTING_BYTES, rates.entry)), photos: Math.floor(ten / priceOf(PHOTO_BYTES, rates.file)) })
  assert.deepEqual(whatCreditsBuy(0, rates), { listings: 0, photos: 0 })
})

test('rates that price nothing, or an amount that is none, give no line', () => {
  for (const rates of [{ entry: 0, file: 370 }, { entry: 3_600, file: 0 }, { entry: 1.5, file: 370 }, { entry: Number.NaN, file: 370 }]) assert.equal(whatCreditsBuy(10_000_000, rates), null)
  assert.equal(whatCreditsBuy(-1, { entry: 3_600, file: 370 }), null)
  assert.equal(whatCreditsBuy(Number.NaN, { entry: 3_600, file: 370 }), null)
})
