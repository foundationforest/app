// Profiles shared with an AI app topped up from the stock (inside/topups.ts), against the host and
// the connector on loopback (test/host.ts, test/connecting.ts): a shared profile below the floor is
// brought up to the ceiling once, a second opening the same day adds nothing, and the next day it is
// topped up again; a profile not shared is never topped up; and two shared profiles are never topped
// up side by side, the second an hour after the first. After each test, every profile entry the
// inside sent goes through the standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'

import { type Listed, TOP_UP_CEILING, TOP_UP_FLOOR, refillStock, startFolder, topUpShared, writeStarted } from '../inside/index.ts'
import { aiApp, signIn, startConnector, stopAll } from './connecting.ts'
import { type Hosts, startHosts } from './host.ts'
import { checkEverySent, memoryKeeper, newMain, reachOf } from './world.ts'

const HOUR = 3_600_000
const DAY = 24 * HOUR

let hosts: Hosts
let host: string
before(async () => {
  hosts = await startHosts(1)
  host = hosts.origins[0]!
})
after(() => hosts.stop())
afterEach(checkEverySent)
afterEach(stopAll)

/**
 * A person: their Profiles folder with 100 credits, their stock bought, the profiles `labels` started
 * and listed as started, `shared` among them shared with an AI app through the connector, and each
 * profile's balance then spent, as an AI spends it: below the floor.
 */
async function person(labels: string[], shared: string[]) {
  const seed = newSeed()
  const keeper = memoryKeeper()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 100, [host])
  await startFolder(profiles, '', { hosts: [host] })
  await refillStock(seed, keeper, host)
  const folders: Listed[] = []
  const folderOf = new Map<string, string>()
  for (const label of labels) {
    const main = await newMain(label, seed)
    folderOf.set(label, folderIdOf(main.publicKey))
    await hosts.gift(folderIdOf(main.publicKey), 1, [host])
    await startFolder(main, label, { hosts: [host] })
    folders.push({ label, hosts: [host] })
  }
  await writeStarted(seed, folders, [host], reachOf().reach)
  await signIn(await startConnector(), await aiApp('Stand-in'), seed, folders.filter((f) => shared.includes(f.label)), [host])
  for (const folder of folderOf.values()) hosts.empty(folder)
  return { seed, keeper, holds: (label: string) => hosts.holds(folderOf.get(label)!), empty: (label: string) => hosts.empty(folderOf.get(label)!) }
}

test('a shared profile below the floor is topped up to the ceiling once; a second opening the same day adds nothing, and the next day it is topped up again; one not shared never is', async () => {
  const p = await person(['tutoring/tutor', 'cooking/cook'], ['tutoring/tutor'])
  // Past the quiet after the stock's buy (stock.ts): an hour on.
  let now = Date.now() + HOUR
  const { reach } = reachOf(() => now)
  assert.ok(TOP_UP_FLOOR < TOP_UP_CEILING)

  assert.deepEqual(await topUpShared(p.seed, p.keeper, [host], reach), { topped: { label: 'tutoring/tutor', host, added: TOP_UP_CEILING } })
  assert.equal(p.holds('tutoring/tutor'), TOP_UP_CEILING, 'up to the ceiling: 1 credit')

  // The AI spends it all; the app opens again later that day.
  p.empty('tutoring/tutor')
  now += 2 * HOUR
  assert.deepEqual(await topUpShared(p.seed, p.keeper, [host], reach), { topped: null })
  assert.equal(p.holds('tutoring/tutor'), 0, 'nothing added the same day')

  now += DAY
  assert.deepEqual(await topUpShared(p.seed, p.keeper, [host], reach), { topped: { label: 'tutoring/tutor', host, added: TOP_UP_CEILING } })
  assert.equal(p.holds('cooking/cook'), 0, 'the profile not shared is never topped up')
})

test('two shared profiles are never topped up side by side: one an opening, the other no sooner than an hour after', async () => {
  const p = await person(['tutoring/tutor', 'cooking/cook'], ['tutoring/tutor', 'cooking/cook'])
  let now = Date.now() + HOUR
  const { reach } = reachOf(() => now)

  const first = (await topUpShared(p.seed, p.keeper, [host], reach)).topped
  assert.ok(first, 'one topped up')
  const other = first.label === 'tutoring/tutor' ? 'cooking/cook' : 'tutoring/tutor'
  assert.deepEqual(await topUpShared(p.seed, p.keeper, [host], reach), { topped: null }, 'the other waits')
  now += HOUR - 1
  assert.deepEqual(await topUpShared(p.seed, p.keeper, [host], reach), { topped: null }, 'still within the hour')
  assert.equal(p.holds(other), 0)

  now += 1
  assert.deepEqual(await topUpShared(p.seed, p.keeper, [host], reach), { topped: { label: other, host, added: TOP_UP_CEILING } })
  assert.deepEqual([p.holds(first.label), p.holds(other)], [TOP_UP_CEILING, TOP_UP_CEILING])
})
