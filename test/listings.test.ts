// Listings in the inside (inside/listings.ts, markets.ts, and the files and funding they share with
// folders.ts and funding.ts), against the host on loopback (test/host.ts): what a role is asked, as
// the format's ask gives it; a listing that fits, written and read back, and one that does not,
// given with why; one with a field its market does not ask, refused before anything is sent, in the
// format's words, as are more answers than a field takes and a key set to undefined, while one answer
// is checked as a form types it, and a file no photo names; a photo, a file beside the body, read back
// by its hash; a photo that says where it was taken, or that is no JPEG or PNG, refused before
// anything is sent or paid, and the same picture alone written and read back untouched; a profile with an empty balance funded for what the host refused, its entry alone and
// then its photo, once each, also when an answer was lost; a change over a photo the host holds,
// funded for its entry alone; a photo's upload whose answer was lost, said as written and not, paid
// once when tried again; a change that replaces, written from the copy taken when it was asked, and a
// delete that removes; and no listing in the Profiles folder, People, a label the
// shapes do not name, or a folder not started. After each test, every profile entry the inside sent
// goes through the standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { entry, folderIdOf } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'

import { priceOf } from '../host/client.ts'
import {
  FileNotTaken,
  type Keeper,
  type Listing,
  ListingRefused,
  NeedsPieces,
  NotStarted,
  NotTaken,
  PhotoRefused,
  type Reach,
  balanceOf,
  checkAnswer,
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
import { withoutDetails } from '../inside/photo-details.ts'
import { type Hosts, startHosts } from './host.ts'
import { exifWithPlace, jpegOf, withBlocks, xmp } from './photo-bytes.ts'
import { checkEverySent, newMain, noSignatures, reachOf } from './world.ts'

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
  await startMarketProfile(seed, keeper, label, [host], noSignatures([host]))
  if (!left) hosts.empty(folderIdOf(main.publicKey))
  return { seed, keeper, main, label, pieces: async () => (await stockAt(seed, keeper, host)).pieces }
}

const pathOf = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : String(input)).pathname

/** A reach whose `nth` `method` request to `path`, from 1, is answered by the host and the answer lost on the way; with the bodies of the entries it sent. */
const losing = (path: string, nth: number, method = 'POST'): Reach & { entries: Uint8Array[] } => {
  let seen = 0
  const entries: Uint8Array[] = []
  return {
    entries,
    fetch: async (input, init) => {
      const lost = pathOf(input) === path && init?.method === method && ++seen === nth
      if (pathOf(input) === '/v1/entries' && init?.body instanceof Blob) entries.push(new Uint8Array(await init.body.arrayBuffer()))
      const res = await fetch(input, init)
      if (lost) throw new TypeError('the answer was lost on the way')
      return res
    },
  }
}

/** A photo of `size` bytes: a JPEG with nothing beside its picture, its coded data random. */
const photo = (size = 20_000) => ({ bytes: jpegOf(size), type: 'image/jpeg' })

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
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, newListingId(), { body: { title: 'A coat' }, files: [{ bytes: [1, 2, 3] as unknown as Uint8Array, type: 'image/jpeg' }] }, [host], reach), (err) => err instanceof ListingRefused && /^expected Uint8Array/.test(err.why), 'a file that is no bytes, in the standard’s words')
  const loose = photo(100)
  const looseName = fileOf(loose.bytes, loose.type).sha256
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, newListingId(), { body: { title: 'A coat' }, files: [loose] }, [host], reach), (err) => err instanceof ListingRefused && err.why === `no photo names the file ${looseName}`)
  assert.deepEqual(sent, [], 'nothing sent')
})

test('one answer is checked as a form types it, in the format’s words; a field takes at most 50 answers, and a key set to undefined does not fit: refused before anything is sent', async () => {
  const fields = listingFields(SELLER)
  const title = fields.find((f) => f.name === 'title')!
  const long = 'A coat '.repeat(10)
  assert.equal(checkAnswer(title, 'A coat'), null)
  assert.ok(checkAnswer(title, long), 'too long for a title')
  assert.equal(checkAnswer(title, long), shapes.checkAnswer(title, long), 'the format’s own words')
  const shipTo = fields.find((f) => f.name === 'shipTo')!
  assert.equal(checkAnswer(shipTo, 'PT'), null, 'one answer of a field that takes several')

  const p = await seller(SELLER, true)
  const { reach, sent } = reachOf()
  // A choice may hold each of its values, every country a seller ships to; any other field, 50 answers at most.
  const countries = Object.keys(shapes.lists.countries)
  assert.ok(countries.length > 50)
  assert.equal(shapes.checkEntry(SELLER, 'listing', { title: 'A coat', delivery: ['shipped'], shipTo: countries }, []), null, 'every country')
  const files = Array.from({ length: 51 }, (_, i) => ({ bytes: new Uint8Array([i, 1, 2, 3]), type: 'image/jpeg' }))
  const names = files.map((f) => fileOf(f.bytes, f.type))
  const photos = names.map((n) => n.sha256)
  assert.equal(shapes.checkEntry(SELLER, 'listing', { title: 'A coat', photos: photos.slice(0, 50) }, names.slice(0, 50)), null, '50 photos fit')
  const many = { title: 'A coat', photos }
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, newListingId(), { body: many, files }, [host], reach), (err) => err instanceof ListingRefused && err.why === shapes.checkEntry(SELLER, 'listing', many, names) && /50/.test(err.why))
  const loose = { title: 'A coat', description: undefined } as unknown as Listing['body']
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, newListingId(), { body: loose }, [host], reach), (err) => err instanceof ListingRefused && err.why === shapes.checkEntry(SELLER, 'listing', loose, []))
  assert.equal(sent.length, 0, 'nothing sent')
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

test('a photo that still says where it was taken is refused by the write as picked, in words of its own, with nothing sent or paid; the same picture alone, as the shrinker leaves it, goes and is read back untouched', async () => {
  const p = await seller()
  const { reach, sent } = reachOf()
  const picture = jpegOf(20_000)
  const picked = { bytes: withBlocks(picture, exifWithPlace(), xmp()), type: 'image/jpeg' }
  const pickedName = fileOf(picked.bytes, picked.type).sha256
  const body = (sha256: string) => ({ title: 'A coat', photos: [sha256], condition: 'good' })
  const stocked = await p.pieces()
  await assert.rejects(
    writeListing(p.seed, p.keeper, p.label, newListingId(), { body: body(pickedName), files: [picked] }, [host], reach),
    (err) =>
      err instanceof PhotoRefused &&
      err instanceof ListingRefused &&
      err.sha256 === pickedName &&
      err.message === 'This photo cannot go in a public listing: it still carries more than the picture: Exif, with where it was taken, XMP. Nothing was sent or paid.',
  )
  const webp = { bytes: picture, type: 'image/webp' }
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, newListingId(), { body: body(fileOf(webp.bytes, webp.type).sha256), files: [webp] }, [host], reach), (err) => err instanceof PhotoRefused && err.why === 'it is image/webp, and a listing’s photo is a JPEG or a PNG')
  assert.deepEqual(sent, [], 'nothing sent')
  assert.deepEqual([await p.pieces(), await balanceOf(p.main, host)], [stocked, 0], 'nothing paid')

  const ready = { bytes: withoutDetails(picked.bytes, picked.type), type: 'image/jpeg' }
  assert.deepEqual(ready.bytes, picture, 'the picture alone')
  const name = fileOf(ready.bytes, ready.type)
  await writeListing(p.seed, p.keeper, p.label, newListingId(), { body: body(name.sha256), files: [ready] }, [host], reach)
  const file = await listingFile([host], name.sha256)
  assert.deepEqual([file?.bytes, file?.type], [picture, 'image/jpeg'], 'untouched: the same bytes')
})

test('a profile with an empty balance is funded for what the host refused: the entry alone, then its photo once refused; once each, also when the funded write’s answer was lost, or the first try’s; one whose balance pays the entry and not its photo, for the photo alone', async () => {
  const p = await seller()
  const stocked = await p.pieces()
  const picture = photo(300_000)
  const name = fileOf(picture.bytes, picture.type)
  const listing = { body: { title: 'A coat', photos: [name.sha256] }, files: [picture] }
  const id = newListingId()

  // The entry refused for lack of credits, funded alone, sent again: that answer lost, though the host took it.
  const lost = losing('/v1/entries', 2)
  await assert.rejects(writeListing(p.seed, p.keeper, p.label, id, listing, [host], lost), NotTaken)
  assert.equal(lost.entries.length, 2, 'tried, then sent again')
  const entryPrice = priceOf(lost.entries[0]!.length, rates.entry)
  const filePrice = priceOf(name.size, rates.file)
  const forEntry = Math.ceil(entryPrice / piece)
  const forFile = Math.ceil(filePrice / piece)
  assert.ok(forFile >= 2, `its file costs ${filePrice} millionths, ${forFile} pieces`)
  assert.equal(stocked - (await p.pieces()), forEntry, 'the entry alone funded, with the pieces it needs at the host’s rates')

  // Tried again: the host holds the entry, so it is not sent again; the file, refused, is funded alone and goes up.
  const again = await writeListing(p.seed, p.keeper, p.label, id, listing, [host])
  assert.deepEqual([again.entries, again.funded], [[], { [host]: forFile * piece }], 'the file funded once')
  assert.equal(stocked - (await p.pieces()), forEntry + forFile)
  assert.equal(await balanceOf(p.main, host), (forEntry + forFile) * piece - entryPrice - filePrice, 'what the funding left after the entry and its file')
  assert.deepEqual((await listingFile([host], name.sha256))?.bytes, picture.bytes)
  const needs = forEntry + forFile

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

test('a change to a listing whose photo the host holds funds its entry alone, not the photo again', async () => {
  const p = await seller(SELLER, true)
  await hosts.gift(folderIdOf(p.main.publicKey), 1, [host])
  const picture = photo(300_000)
  const name = fileOf(picture.bytes, picture.type)
  const id = newListingId()
  await writeListing(p.seed, p.keeper, p.label, id, { body: { title: 'A coat', photos: [name.sha256] }, files: [picture] }, [host])
  hosts.empty(folderIdOf(p.main.publicKey))
  const stocked = await p.pieces()

  const { reach, sent } = reachOf()
  const changed = await writeListing(p.seed, p.keeper, p.label, id, { body: { title: 'A warm coat', photos: [name.sha256] }, files: [picture] }, [host], reach)
  const entryPrice = priceOf(changed.entries[0]!.bytes.length, rates.entry)
  assert.ok(priceOf(name.size, rates.file) > piece, 'its photo alone costs more than a piece')
  assert.deepEqual(changed.funded, { [host]: Math.ceil(entryPrice / piece) * piece }, 'the entry alone funded')
  assert.equal(stocked - (await p.pieces()), Math.ceil(entryPrice / piece))
  assert.deepEqual(
    sent.filter((r) => r.method === 'PUT' || r.path === '/v1/entries').map((r) => `${r.method} ${r.path}`),
    ['POST /v1/entries', 'POST /v1/entries', `PUT /v1/files/${name.sha256}`],
    'the entry refused, funded and sent again; the photo offered again, which the host has',
  )
  assert.equal(await balanceOf(p.main, host), Math.ceil(entryPrice / piece) * piece - entryPrice, 'the photo not paid again')
})

test('a lost answer to a photo’s upload: the listing is written and whether the photo is too is not known, says the error; tried again, the photo is paid once', async () => {
  const p = await seller(SELLER, true)
  await hosts.gift(folderIdOf(p.main.publicKey), 1, [host])
  const picture = photo(100_000)
  const name = fileOf(picture.bytes, picture.type)
  const id = newListingId()
  const listing = { body: { title: 'A coat', photos: [name.sha256] }, files: [picture] }
  const before = await balanceOf(p.main, host)

  const lost = losing(`/v1/files/${name.sha256}`, 1, 'PUT')
  await assert.rejects(
    writeListing(p.seed, p.keeper, p.label, id, listing, [host], lost),
    (err) =>
      err instanceof FileNotTaken &&
      !err.known &&
      err.message === `listing/${id} is written; whether its file ${name.sha256} is too is not known: ${host} did not answer. Try again: the write offers it again.`,
  )
  assert.deepEqual((await readListings(p.seed, p.label, [host])).listings.map((l) => l.id), [id], 'the listing is written')
  const again = await writeListing(p.seed, p.keeper, p.label, id, listing, [host])
  assert.deepEqual([again.entries, again.funded], [[], {}], 'the entry not sent again, nothing funded')
  assert.equal(before - (await balanceOf(p.main, host)), priceOf(lost.entries[0]!.length, rates.entry) + priceOf(name.size, rates.file), 'the entry once and the photo once')
  assert.deepEqual((await listingFile([host], name.sha256))?.bytes, picture.bytes)
})

test('a photo the host refuses for lack of credits, the stock too short to fund it: the error says the listing is written and the photo is not, the stock’s shortfall its cause', async () => {
  const p = await seller(SELLER, true)
  // A photo one piece dearer than the whole stock, and the stock never buys within a write.
  const picture = photo(Math.ceil((((await p.pieces()) + 1) * piece * 1000) / rates.file))
  const name = fileOf(picture.bytes, picture.type)
  const id = newListingId()
  await assert.rejects(
    writeListing(p.seed, p.keeper, p.label, id, { body: { title: 'A coat', photos: [name.sha256] }, files: [picture] }, [host]),
    (err) =>
      err instanceof FileNotTaken &&
      err.known &&
      err.cause instanceof NeedsPieces &&
      err.message.startsWith(`listing/${id} is written; its file ${name.sha256} is not: ${host} refused.`) &&
      err.message.endsWith(` Trying again failed: ${err.cause.message}`),
  )
  assert.deepEqual((await readListings(p.seed, p.label, [host])).listings.map((l) => l.id), [id], 'the listing is public')
  assert.equal(await listingFile([host], name.sha256), null)
})

test('a change writes the same id again and replaces it, from the copy taken when it was asked, a photo’s bytes too; a delete removes it, free over a live listing, and removing it again writes nothing', async () => {
  const p = await seller(SELLER, true)
  const id = newListingId()
  await writeListing(p.seed, p.keeper, p.label, id, { body: { title: 'A coat', condition: 'good' } }, [host])
  // What is checked and written is a copy, taken when the write is asked: a change made to the body after it is not written.
  const body: Record<string, unknown> = { title: 'A warm coat', condition: 'like-new' }
  const writing = writeListing(p.seed, p.keeper, p.label, id, { body: body as Listing['body'] }, [host])
  body.colour = 'red'
  await writing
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
  // One never posted is not there either: no delete names it.
  const never = await removeListing(p.seed, p.keeper, p.label, newListingId(), [host], reach)
  assert.deepEqual([never.entries, never.funded], [[], {}])
  assert.ok(!sent.some((r) => r.path === '/v1/entries'), 'nothing sent')

  // A photo's bytes, like the body, even in memory shared with something else: they are copied when the write is asked.
  const shared = new Uint8Array(new SharedArrayBuffer(20_000))
  shared.set(jpegOf(20_000))
  const original = shared.slice()
  const sha256 = fileOf(original, 'image/jpeg').sha256
  const withPhoto = writeListing(p.seed, p.keeper, p.label, newListingId(), { body: { title: 'A coat', photos: [sha256] }, files: [{ bytes: shared, type: 'image/jpeg' }] }, [host])
  shared[0] = shared[0]! ^ 1
  await withPhoto
  assert.deepEqual((await listingFile([host], sha256))?.bytes, original)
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
