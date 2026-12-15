// A listing's write that waits for the stock instead of failing (inside/waiting.ts), against the host
// on loopback (test/host.ts): a newcomer with only the gift posts a first listing with photos, as a
// phone takes them, with no wait; a write larger than any stock gets the wait answer, with nothing
// sent, and goes through by itself after the refill, once the quiet after that buy is over. After
// each test, every profile entry the inside sent goes through the standard's own checks
// (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { fileOf, folderIdOf } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'

import { PATHS, priceOf } from '../host/client.ts'
import { MAX_SIZE, type Reach, forSaleAt, newListingId, readListings, refillStock, sendWaiting, startFolder, startMarketProfile, stockAt, writeListingOrWait } from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { jpegOf } from './photo-bytes.ts'
import { type Log, checkEverySent, memoryKeeper, newMain, noSignatures, reachOf } from './world.ts'

/** A market whose sellers' listings hold photos. */
const SELLER = 'goods-selling/seller'
const HOUR = 3_600_000

let hosts: Hosts
let host: string
/** What a piece is worth at the host, and its rate for files, in millionths of a credit. */
let piece: number
let fileRate: number
before(async () => {
  hosts = await startHosts(1)
  host = hosts.origins[0]!
  const sells = (await forSaleAt(host))!
  piece = sells.piece
  fileRate = sells.rates.file
})
after(() => hosts.stop())
afterEach(checkEverySent)

/** A photo of 2 MB, as a phone takes it, with nothing beside its picture: a JPEG whose coded data is random, so nothing makes it smaller. */
const photo = () => ({ bytes: jpegOf(2_000_000), type: 'image/jpeg' })

/** A listing of `count` photos, its body naming each. */
function listing(count: number) {
  const files = Array.from({ length: count }, photo)
  return { body: { title: 'A coat', photos: files.map((f) => fileOf(f.bytes, f.type).sha256) }, files }
}

/** What `sent` wrote or paid: entries, files, buys and spends. */
const writes = (sent: Log) => sent.filter((r) => r.path === '/v1/entries' || r.path.startsWith('/v1/files/') || r.path === PATHS.buy || r.path === PATHS.spend)

/** A person with a gift of `credits`, their stock bought as the app buys it at opening, and the market profile SELLER started from it, each step through `reach`. */
async function newcomer(credits: number, reach: Reach = {}) {
  const seed = newSeed()
  const keeper = memoryKeeper()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), credits, [host])
  await startFolder(profiles, '', { hosts: [host] }, reach)
  await refillStock(seed, keeper, host, reach)
  await newMain(SELLER, seed)
  await startMarketProfile(seed, keeper, SELLER, [host], noSignatures([host]), reach)
  return { seed, keeper, waits: memoryKeeper() }
}

test('a newcomer with only the gift of a face signature posts a first listing with five photos as a phone takes them, 2 MB each, with no wait: the stock pays for it', async () => {
  const p = await newcomer(10)
  const { reach, sent } = reachOf()
  const id = newListingId()
  const written = await writeListingOrWait(p.seed, p.keeper, p.waits, SELLER, id, listing(5), [host], reach)
  assert.ok(!('waiting' in written), 'written, not waiting')
  assert.ok(written.funded[host]! > 0, 'its photos funded from the stock')
  assert.ok(!sent.some((r) => r.path === PATHS.buy), 'no buy beside the spend')
  const [read] = (await readListings(p.seed, SELLER, [host])).listings
  assert.deepEqual([read!.id, read!.files.length, read!.why], [id, 5, null])
})

test('a write larger than any stock gets the wait answer, with nothing sent; it goes by itself after the refill, once the quiet after that buy is over', async () => {
  // The device's clock starts an hour back and moves on to now: a host takes no entry dated more than ten minutes ahead.
  let now = Date.now() - HOUR
  const { reach, sent: all } = reachOf(() => now)
  const p = await newcomer(100, reach)
  const start = now
  const from = all.length
  /** What was sent since the person was set up. */
  const sent = () => all.slice(from)
  const big = listing(7)
  const needs = Math.ceil((7 * priceOf(2_000_000, fileRate)) / piece)
  assert.ok(needs > MAX_SIZE, `${needs} pieces: more than any stock holds`)

  const id = newListingId()
  const answer = await writeListingOrWait(p.seed, p.keeper, p.waits, SELLER, id, big, [host], reach)
  assert.ok('waiting' in answer, 'it waits')
  assert.equal(answer.waiting.id, id)
  assert.ok(answer.waiting.by > now && answer.waiting.by <= now + HOUR, 'it goes within the hour')
  assert.deepEqual(writes(sent()), [], 'nothing written, bought or spent')
  assert.deepEqual((await readListings(p.seed, SELLER, [host])).listings, [])
  const due = (await stockAt(p.seed, p.keeper, host)).refill!
  assert.ok(due >= now && due <= now + HOUR / 2, 'the refill due within the half hour')

  // Before the refill: nothing to send, and its next step is the refill.
  assert.deepEqual(await sendWaiting(p.seed, p.keeper, p.waits, reach), { sent: [], waiting: [{ id, label: SELLER, by: answer.waiting.by, short: false }], next: due })

  now = due
  const { bought } = await refillStock(p.seed, p.keeper, host, reach)
  assert.ok((await stockAt(p.seed, p.keeper, host)).pieces >= needs + 1, `the refill bought ${bought}, for its size and the listing on top`)

  // Right after the buy, it waits for the quiet to end, so the spend never sits beside the buy.
  const quiet = await sendWaiting(p.seed, p.keeper, p.waits, reach)
  assert.deepEqual(quiet.sent, [])
  assert.ok(quiet.next! > now && quiet.next! <= now + HOUR / 2)
  assert.ok(!writes(sent()).some((r) => r.path === '/v1/entries'), 'still nothing written')

  now = quiet.next!
  assert.ok(now <= answer.waiting.by && now <= start + HOUR, 'by the time it said')
  const done = await sendWaiting(p.seed, p.keeper, p.waits, reach)
  assert.deepEqual([done.sent.map((s) => [s.id, s.label]), done.waiting, done.next], [[[id, SELLER]], [], null])
  assert.ok(done.sent[0]!.written.funded[host]! >= (needs - 1) * piece, 'its photos funded from the stock')
  const [read] = (await readListings(p.seed, SELLER, [host])).listings
  assert.deepEqual([read!.id, read!.files.length, read!.why], [id, 7, null])
  const stock = await stockAt(p.seed, p.keeper, host)
  assert.equal(stock.refill, null, 'the stock is back to its size: no refill due')
  assert.deepEqual(await sendWaiting(p.seed, p.keeper, p.waits, reach), { sent: [], waiting: [], next: null }, 'nothing waits')
})
