// Listings in the inside (inside/listings.ts, markets.ts, and the files and funding they share with
// folders.ts and funding.ts), against the host on loopback (test/host.ts): what a role is asked, as
// the format's ask gives it; a listing that fits, written and read back, and one that does not,
// given with why; one with a field its market does not ask, refused before anything is sent, in the
// format's words; a photo, a file beside the body, read back by its hash; a profile with an empty
// balance funded for exactly what the write needs, once, also when an answer was lost; a change that
// replaces and a delete that removes; and no listing in the Profiles folder, People, a label the
// shapes do not name, or a folder not started. After each test, every profile entry the inside sent
// goes through the standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { after, afterEach, before, test } from 'node:test'
import { entry, folderIdOf } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'

import { priceOf } from '../host/client.ts'
import {
  type Keeper,
  ListingRefused,
  NotStarted,
  NotTaken,
  type Reach,
  balanceOf,
  fileOf,
  forSaleAt,
  listingFields,
  listingFile,
  marketLabels,
  newListingId,
  readListings,
  refillStock,
  removeListing,
  startFolder,
  startMarketProfile,
  stockAt,
  takingTurns,
  writeEntries,
  writeListing,
} from '../inside/index.ts'
import { shapes } from '../inside/markets.ts'
import { type Hosts, startHosts } from './host.ts'
import { checkEverySent, newMain, reachOf } from './world.ts'

/** A market whose sellers' listings hold photos. */
const SELLER = 'goods-selling/seller'

let hosts: Hosts
let host: string
/** What a piece is worth at the host, and its rates, in millionths of a credit. */
let piece: number
let rates: { entry: number; file: number }
before(async () => {
  hosts = await startHosts(1)
  host = hosts.origins[0]!
  const sells = (await forSaleAt(host))!
  piece = sells.piece
  rates = sells.rates
})
after(() => hosts.stop())
afterEach(checkEverySent)

/** A keeper in memory, as a page's storage is, each change in its turn. */
function memoryKeeper(): Keeper {
  let text: string | null = null
  const turn = takingTurns()
  return { update: (change) => turn(async () => void (text = (await change(text)) ?? text)) }
}

/** A person with their stock bought, and the market profile `label` started, funded from it, its balance then emptied unless `left`. */
async function seller(label = SELLER, left = false) {
  const seed = newSeed()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
  await startFolder(profiles, '', { hosts: [host] })
  const keeper = memoryKeeper()
  await refillStock(seed, keeper, host)
  const main = await newMain(label, seed)
  await startMarketProfile(seed, keeper, label, [host])
  if (!left) hosts.empty(folderIdOf(main.publicKey))
  return { seed, keeper, main, label, pieces: async () => (await stockAt(seed, keeper, host)).pieces }
}

const pathOf = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : String(input)).pathname

/** A reach whose `nth` POST to `path`, from 1, is answered by the host and the answer lost on the way; with the bodies of the entries it sent. */
const losing = (path: string, nth: number): Reach & { entries: Uint8Array[] } => {
  let seen = 0
  const entries: Uint8Array[] = []
  return {
    entries,
    fetch: async (input, init) => {
      const lost = pathOf(input) === path && init?.method === 'POST' && ++seen === nth
      if (pathOf(input) === '/v1/entries' && init?.body instanceof Blob) entries.push(new Uint8Array(await init.body.arrayBuffer()))
      const res = await fetch(input, init)
      if (lost) throw new TypeError('the answer was lost on the way')
      return res
    },
  }
}

/** Bytes standing in for a photo: `size` of them, random. */
const photo = (size = 20_000) => ({ bytes: new Uint8Array(randomBytes(size)), type: 'image/jpeg' })

test('what a role is asked is the format’s ask, in its order and words; a listing that fits is written and read back, and one in its folder that does not fit is given with why', async () => {
  assert.deepEqual(listingFields('tutoring/tutor'), shapes.ask('tutoring/tutor'), 'the format’s own, as it gives them')
  const names = listingFields(SELLER).map((f) => f.name)
  assert.deepEqual([names[0], names[1], names.at(-1)], ['title', 'description', 'contact'])
  assert.ok(marketLabels().includes(SELLER) && !marketLabels().includes('people'))

  const p = await seller('tutoring/tutor', true)
  const id = newListingId()
  assert.match(id, /^[0-9a-f]{32}$/)
  const body = { title: 'Maths for secondary school', subjects: ['maths'], levels: ['secondary'], mode: ['online'], price: { amount: '30', currency: 'EUR', per: 'hour' } }
  const written = await writeListing(p.seed, p.keeper, p.label, id, { body }, [host])
  assert.deepEqual(written.funded, {}, 'its balance paid it: nothing funded')
  assert.equal(written.entries[0]!.fields.path, `listing/${id}`)

  // One that does not fit, written past the check, as another app might.
  await writeEntries(p.main, [{ path: 'listing/old', body: { title: 'Chess', colour: 'red' } }], [host])

  const { listings, hosts: at } = await readListings(p.seed, p.label, [host])
  assert.deepEqual(at, [host])
  assert.deepEqual(
    listings.map((l) => [l.id, l.body, l.why]),
    [
      ['old', { title: 'Chess', colour: 'red' }, 'a listing in tutoring has no field colour'],
      [id, body, null],
    ],
    'the newest first, each checked',
  )
})

test('a listing with a field its market does not ask is refused before anything is sent, in the format’s words; so is a photo that names no file given', async () => {
  const p = await seller(SELLER, true)
  const { reach, sent } = reachOf()
  const colour = { title: 'A coat', colour: 'red' }
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, newListingId(), { body: colour }, [host], reach), (err) => err instanceof ListingRefused && err.why === shapes.checkEntry(SELLER, 'listing', colour, []) && err.why === 'a listing in goods-selling has no field colour')
  const named = fileOf(photo().bytes, 'image/jpeg').sha256
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, newListingId(), { body: { title: 'A coat', photos: [named] } }, [host], reach), (err) => err instanceof ListingRefused && err.why === 'photos names a file the entry does not name')
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, newListingId(), { body: { title: 'A coat' }, files: [{ bytes: new Uint8Array(3), type: 'JPEG' }] }, [host], reach), ListingRefused, 'a file whose type is no media type')
  assert.deepEqual(sent, [], 'nothing sent')
})

test('a photo travels as a file beside the body, uploaded once the entry names it, and is read back by its hash', async () => {
  const p = await seller(SELLER, true)
  await hosts.gift(folderIdOf(p.main.publicKey), 1, [host])
  const { reach, sent } = reachOf()
  const picture = photo()
  const name = fileOf(picture.bytes, picture.type)
  const id = newListingId()
  await writeListing(p.seed, p.keeper, p.label, id, { body: { title: 'A coat', photos: [name.sha256], condition: 'good' }, files: [picture] }, [host], reach)
  const writes = sent.filter((r) => r.method !== 'GET' && !r.path.startsWith('/v1/folder')).map((r) => `${r.method} ${r.path}`)
  assert.deepEqual(writes, ['POST /v1/entries', `PUT /v1/files/${name.sha256}`], 'the entry first, then its file')

  const [read] = (await readListings(p.seed, p.label, [host])).listings
  assert.deepEqual([read!.id, read!.files, read!.why], [id, [name], null])
  const file = await listingFile([host], name.sha256)
  assert.deepEqual([file?.bytes, file?.type], [picture.bytes, 'image/jpeg'], 'its bytes, checked against the hash')
})

test('a profile with an empty balance is funded for exactly what the write needs, once: also when the funded write’s answer was lost, or the first try’s; one whose balance pays the entry and not its photo, for the photo alone', async () => {
  const p = await seller()
  const stocked = await p.pieces()
  const picture = photo(300_000)
  const name = fileOf(picture.bytes, picture.type)
  const listing = { body: { title: 'A coat', photos: [name.sha256] }, files: [picture] }
  const id = newListingId()

  // Refused for lack of credits, funded, sent again: that answer lost, though the host took it.
  const lost = losing('/v1/entries', 2)
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, id, listing, [host], lost), NotTaken)
  assert.equal(lost.entries.length, 2, 'tried, then sent again')
  const price = priceOf(lost.entries[0]!.length, rates.entry) + priceOf(name.size, rates.file)
  const needs = Math.ceil(price / piece)
  assert.ok(needs >= 2, `the entry and its file cost ${price} millionths, ${needs} pieces`)
  assert.equal(stocked - (await p.pieces()), needs, 'funded with the pieces the write needs at the host’s rates')

  // Tried again: the host holds the entry, so it is not sent again; the file goes up, paid from the funding.
  const again = await writeListing(p.seed, p.keeper, p.label, id, listing, [host])
  assert.deepEqual([again.entries, again.funded], [[], {}], 'funded once')
  assert.equal(stocked - (await p.pieces()), needs)
  assert.equal(await balanceOf(p.main, host), needs * piece - price, 'what the funding left after the entry and its file')
  assert.deepEqual((await listingFile([host], name.sha256))?.bytes, picture.bytes)

  // The first try's answer lost: nothing funded; tried again, funded once.
  hosts.empty(folderIdOf(p.main.publicKey))
  const other = newListingId()
  const second = { body: { title: 'A coat', description: 'Warm.' } }
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, other, second, [host], losing('/v1/entries', 1)), NotTaken)
  assert.equal(stocked - (await p.pieces()), needs, 'nothing funded on an answer lost')
  const funded = await writeListing(p.seed, p.keeper, p.label, other, second, [host])
  const cost = priceOf(funded.entries[0]!.bytes.length, rates.entry)
  assert.deepEqual(funded.funded, { [host]: Math.ceil(cost / piece) * piece })
  assert.equal(stocked - (await p.pieces()), needs + Math.ceil(cost / piece))

  // A balance that pays the entry but not its photo: the entry is taken, the photo refused, and funded alone.
  const big = photo(300_000)
  const bigName = fileOf(big.bytes, big.type)
  const { reach, sent } = reachOf()
  const third = await writeListing(p.seed, p.keeper, p.label, newListingId(), { body: { title: 'A hat', photos: [bigName.sha256] }, files: [big] }, [host], reach)
  assert.deepEqual(third.funded, { [host]: Math.ceil(priceOf(bigName.size, rates.file) / piece) * piece })
  assert.deepEqual(
    sent.filter((r) => r.method === 'PUT' || r.path === '/v1/entries').map((r) => `${r.method} ${r.path}`),
    ['POST /v1/entries', `PUT /v1/files/${bigName.sha256}`, `PUT /v1/files/${bigName.sha256}`],
    'the entry sent once, the photo refused, then funded and sent again',
  )
})

test('a change writes the same id again and replaces it; a delete removes it, free over a live listing, and removing it again writes nothing', async () => {
  const p = await seller(SELLER, true)
  const id = newListingId()
  await writeListing(p.seed, p.keeper, p.label, id, { body: { title: 'A coat', condition: 'good' } }, [host])
  await writeListing(p.seed, p.keeper, p.label, id, { body: { title: 'A warm coat', condition: 'like-new' } }, [host])
  assert.deepEqual(
    (await readListings(p.seed, p.label, [host])).listings.map((l) => [l.id, l.body]),
    [[id, { title: 'A warm coat', condition: 'like-new' }]],
  )
  const balance = await balanceOf(p.main, host)
  await removeListing(p.seed, p.keeper, p.label, id, [host])
  assert.deepEqual((await readListings(p.seed, p.label, [host])).listings, [])
  assert.equal(await balanceOf(p.main, host), balance, 'a delete over a live entry costs nothing')
  const { reach, sent } = reachOf()
  const again = await removeListing(p.seed, p.keeper, p.label, id, [host], reach)
  assert.deepEqual(again.entries, [])
  assert.ok(!sent.some((r) => r.path === '/v1/entries'), 'nothing sent')
})

test('no listing in the Profiles folder, in People, under a label the shapes do not name, or in a folder not started', async () => {
  const p = await seller(SELLER, true)
  const { reach, sent } = reachOf()
  const listing = { body: { title: 'A coat' } }
  await assert.rejects(writeListing(p.seed, p.keeper, '', newListingId(), listing, [host], reach), (err) => err instanceof ListingRefused && /Profiles folder/.test(err.why))
  await assert.rejects(removeListing(p.seed, p.keeper, '', 'x', [host], reach), ListingRefused)
  await assert.rejects(readListings(p.seed, '', [host], reach), ListingRefused)
  await assert.rejects(writeListing(p.seed, p.keeper, 'people', newListingId(), listing, [host], reach), (err) => err instanceof ListingRefused && err.why === shapes.checkEntry('people', 'listing', {}))
  await assert.rejects(writeListing(p.seed, p.keeper, 'market/one', newListingId(), listing, [host], reach), (err) => err instanceof ListingRefused && err.why === 'market is not a market in the directory')
  assert.throws(() => listingFields('people'), /fits only in a market profile/)
  assert.equal(sent.length, 0, 'nothing sent')
  await newMain('goods-selling/buyer', p.seed)
  await assert.rejects(writeListing(p.seed, p.keeper, 'goods-selling/buyer', newListingId(), listing, [host], reach), NotStarted)
  assert.ok(!sent.some((r) => r.method !== 'GET' && r.path !== '/v1/folder'), 'only read')
})
