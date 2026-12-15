// The person's credits as one number (inside/total.ts), against the host on loopback (test/host.ts):
// the total equals what the host holds for the three places, read in its own store: the Profiles
// folder's balance, the stock's pieces at their worth, and each started profile's balance; read one
// request at a time, never two side by side; a closed profile left out, its balance still at the
// host; and a host that does not answer named, its part left out. After each test, every profile
// entry the inside sent goes through the standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'

import { type Reach, closeFolder, creditsTotal, forSaleAt, refillStock, startFolder, startMarketProfile, stockAt, writeStarted } from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { checkEverySent, memoryKeeper, newMain, noSignatures, reachOf } from './world.ts'

let hosts: Hosts
let host: string
/** What a piece is worth at the host, in millionths of a credit. */
let piece: number
before(async () => {
  hosts = await startHosts(1)
  host = hosts.origins[0]!
  piece = (await forSaleAt(host))!.piece
})
after(() => hosts.stop())
afterEach(checkEverySent)

/** A reach that counts the requests in flight at once, and the most it saw. */
function counting(): Reach & { most: () => number } {
  let now = 0
  let most = 0
  return {
    most: () => most,
    fetch: async (input, init) => {
      most = Math.max(most, ++now)
      try {
        return await fetch(input, init)
      } finally {
        now--
      }
    },
  }
}

/** A person with a gift of 10 credits, their stock bought, and two market profiles started from it and listed as started. */
async function person() {
  const seed = newSeed()
  const keeper = memoryKeeper()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
  await startFolder(profiles, '', { hosts: [host] })
  await refillStock(seed, keeper, host)
  const labels = ['goods-selling/seller', 'tutoring/tutor']
  const mains = []
  for (const label of labels) {
    mains.push(await newMain(label, seed))
    await startMarketProfile(seed, keeper, label, [host], noSignatures([host]))
  }
  await writeStarted(seed, labels.map((label) => ({ label, hosts: [host] })), [host], reachOf().reach)
  return { seed, keeper, profiles: folderIdOf(profiles.publicKey), mains }
}

test('the total is what the host holds for the three places: the Profiles folder, the stock’s pieces at their worth, and each started profile; read one request at a time', async () => {
  const p = await person()
  const stock = (await stockAt(p.seed, p.keeper, host)).pieces
  assert.ok(stock > 0, 'the stock holds pieces')
  const profiles = hosts.holds(p.profiles)
  const each = p.mains.map((m) => hosts.holds(folderIdOf(m.publicKey)))
  assert.ok(profiles > 0 && each.every((n) => n > 0), 'each place holds credits')

  const reach = counting()
  const total = await creditsTotal(p.seed, p.keeper, [host], reach)
  assert.deepEqual(total, { millionths: profiles + stock * piece + each[0]! + each[1]!, notRead: [] })
  assert.equal(reach.most(), 1, 'never two requests side by side')
})

test('a closed profile is left out: its balance stays at the host, and no key reads it until its folder starts again', async () => {
  const p = await person()
  const [, closed] = p.mains
  await closeFolder(closed!, [host], reachOf().reach)
  assert.ok(hosts.holds(folderIdOf(closed!.publicKey)) > 0, 'its balance is still at the host')
  const stock = (await stockAt(p.seed, p.keeper, host)).pieces
  const total = await creditsTotal(p.seed, p.keeper, [host])
  assert.deepEqual(total, { millionths: hosts.holds(p.profiles) + stock * piece + hosts.holds(folderIdOf(p.mains[0]!.publicKey)), notRead: [] })
})

test('a host that does not answer is named, and its part left out: the total is at least the rest', async () => {
  const p = await person()
  const { reach, down } = reachOf()
  down.add(host)
  const total = await creditsTotal(p.seed, p.keeper, [host], reach)
  assert.equal(total.millionths, 0)
  assert.deepEqual(
    total.notRead.map((n) => [n.host, n.label]),
    [
      [host, ''],
      [host, undefined],
      [host, ''],
    ],
    'the Profiles folder’s balance, the stock’s worth, and the list of started folders',
  )
})
