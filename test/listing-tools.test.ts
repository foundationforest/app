// The connector's listing tools (connector/listings.ts, connector/starting.ts), against the host, the
// verifier and the index, all on loopback: the index reads the host and counts a folder by a proof
// under the verifier's face key (test/index.ts). Bea and Ana each hold a face check, and their market
// profiles a verification proof, made once here, so the index lists what they post. Cal holds none,
// so his listing is held and not listed. Ana connects an AI app to her buyer's and seller's profiles:
// it finds Bea's listings, posts and keeps Ana's own, and writes first to Bea, paid from Ana's
// profile's own credits. It reads what the index says of Bea, her numbers beside each listing and
// the reviews two buyers wrote about her, a page at a time, since the index here gives one review a
// page; and it finds a listing by a place's name, from the index's small place file.
//
// The host and the index are each named by a proxy in front of it (proxy.ts), so a test can lose an
// answer, fail a request, or change what comes back.
//
// Every answer a tool gives is kept, and the last test checks that none holds a key, or a folder id
// or a host of Ana's own. What the index publishes, Bea's and Cal's folder ids among it, is the
// index's to show.

import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, afterEach, before, test } from 'node:test'
import { fetchFile, fileOf, folderIdOf } from '@foundationforest/hosts'
import { mainKey, newSeed, profileId, verifierNumber } from '@foundationforest/keys'
import { signPerson } from '@foundationforest/verifiers'

import { shapes } from '../inside/markets.ts'
import {
  type Offer,
  type Speaker,
  balanceOf,
  giveHandshake,
  keepSignatures,
  listingFields,
  listingWrong,
  makeVerificationProofs,
  newListingId,
  readConversations,
  readEmails,
  readListings,
  readVerifier,
  shareProfiles,
  startConversation,
  startFolder,
  turnOnEmails,
  writeEntries,
  writeReview,
  writeStarted,
  writerAt,
} from '../inside/index.ts'
import { aiApp, mcpClient, signIn, startConnector, stopAll } from './connecting.ts'
import { type Hosts, startHosts } from './host.ts'
import { type TestIndex, startIndex } from './index.ts'
import { type NotifyRun, ZONE, startNotify } from './notify.ts'
import { type Proxy, startProxy } from './proxy.ts'
import { VERIFIER_NAME, startVerifier, type Verifier, verifierSecret } from './verifier.ts'
import { checkEverySent, memoryKeeper, newMain, reachOf } from './world.ts'

const SETUP = new URL('../standard/verifiers/proof/verification/setup/', import.meta.url)
const FILES: Record<string, Uint8Array> = { '/verification.wasm': readFileSync(new URL('verification.wasm', SETUP)), '/verification.zkey': readFileSync(new URL('verification.zkey', SETUP)) }

/** A piece at the test host, in millionths. */
const PIECE = 50_000
const SELLER = 'goods-selling/seller'
const BUYER = 'goods-selling/buyer'
/** What the AI is told where the index holds no listing at a folder and id. */
const NO_LISTING = 'The index holds no listing with this folder and id now. It may be removed or not read yet; one changed a moment ago is back within a second.'
/** London, as a place's answer. */
const LONDON = { lat: '51.5072', lon: '-0.1276', radiusKm: 20 }
/** Madrid, as a place's answer: within the town of that name in the index's place file. */
const MADRID = { lat: '40.4168', lon: '-3.7038', radiusKm: 5 }

let hosts: Hosts
let host: string
let verifier: Verifier
let offer: Offer
let files: Server
let index: TestIndex
/** The notify service the host pings, for a person with morning emails on. */
let notify: NotifyRun
/** In front of the host, and of the index as the connector asks it. */
let hostProxy: Proxy
let indexProxy: Proxy
/** Makes a person's face signature and their market profile's proof from it. */
let verified: (seed: Uint8Array, label: string) => Promise<void>

/** Every answer a tool gave, as its text. */
const answers: string[] = []
/** Every folder id, key id and key of Ana's that must never show in an answer. */
const secrets: string[] = []

/** A person, their Profiles folder and their market profiles `labels` started at the host, each with 10 credits there, and with `proof`, the first verified. */
async function someone(labels: string[], proof: boolean) {
  const seed = newSeed()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
  await startFolder(profiles, '', { hosts: [host] }, reachOf().reach)
  const folders: Array<{ label: string; folder: string; me: Speaker }> = []
  for (const label of labels) {
    const main = await newMain(label, seed)
    await hosts.gift(folderIdOf(main.publicKey), 10, [host])
    await startFolder(main, label, { hosts: [host] }, reachOf().reach)
    folders.push({ label, folder: folderIdOf(main.publicKey), me: { ...(await writerAt(main, host)), hosts: [host] } })
  }
  if (proof) await verified(seed, labels[0]!)
  return { seed, profiles: folderIdOf(profiles.publicKey), folders }
}

/** Listings written into the market profile `label` of `seed`, as its app writes them: their ids, in order. */
async function posted(seed: Uint8Array, label: string, bodies: Array<{ [name: string]: unknown }>): Promise<string[]> {
  const ids = bodies.map(() => newListingId())
  for (const body of bodies) assert.equal(listingWrong(label, body, []), null, 'each fits')
  await writeEntries(await mainKey(seed, label), bodies.map((body, i) => ({ path: `listing/${ids[i]}`, body: body as never })), [host], reachOf().reach)
  return ids
}

let bea: Awaited<ReturnType<typeof someone>>
let cal: Awaited<ReturnType<typeof someone>>
/** Bea's listings: a coat, a lamp, and one more coat. */
let beas: string[]
let cals: string[]

before(async () => {
  const secret = await verifierSecret()
  hostProxy = await startProxy()
  notify = await startNotify()
  hosts = await startHosts(1, [secret.sponsor], [hostProxy.origin], undefined, notify.pushes)
  hostProxy.to(hosts.urls[0]!)
  host = hostProxy.origin
  verifier = await startVerifier(secret, host)
  offer = await readVerifier(verifier.address, { name: VERIFIER_NAME })
  index = await startIndex([host], [{ key: secret.faceKey.key, name: VERIFIER_NAME }], { feedbackPage: 1 })
  indexProxy = await startProxy()
  indexProxy.to(index.url)
  files = createServer((req, res) => {
    const body = FILES[req.url ?? '']
    if (body) res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
    else res.writeHead(404).end()
  })
  await new Promise<void>((done) => files.listen(0, '127.0.0.1', done))
  const setupAt = `http://127.0.0.1:${(files.address() as AddressInfo).port}`
  verified = async (seed, label) => {
    const signature = signPerson(secret.faceKey, { name: VERIFIER_NAME, number: await verifierNumber(seed, VERIFIER_NAME), facts: 0n })
    await keepSignatures(seed, offer, [signature], [host], reachOf().reach)
    const mark = { isSet: () => false, set: () => {} }
    const made = await makeVerificationProofs(seed, memoryKeeper(), label, [host], { setup: { wasm: `${setupAt}/verification.wasm`, zkey: `${setupAt}/verification.zkey` }, mark, profiles: [host] }, reachOf().reach)
    assert.deepEqual(made.made, [offer.face.key])
  }

  bea = await someone([SELLER], true)
  beas = await posted(bea.seed, SELLER, [
    { title: 'Wool coat', category: 'clothing', kind: 'clothes', condition: 'good', size: 'm', wearer: ['women'], price: { amount: '40', currency: 'GBP' }, delivery: ['in-person'], area: LONDON },
    { title: 'Desk lamp', category: 'home', condition: 'like-new', price: { amount: '15', currency: 'GBP' }, delivery: ['shipped'], shipTo: ['GB'] },
  ])
  beas.push(...(await posted(bea.seed, SELLER, [{ title: 'Rain coat', category: 'clothing', kind: 'clothes', condition: 'new', size: 'l', wearer: ['men'], delivery: ['in-person'], area: LONDON }])))
  cal = await someone([SELLER], false)
  cals = await posted(cal.seed, SELLER, [{ title: 'Bicycle', category: 'sports', condition: 'fair', delivery: ['in-person'], area: LONDON }])
  await index.pass()
})
after(async () => {
  // Checking a proof builds snarkjs's curve, and its threads: ended here, so the process can end.
  await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
  await index.stop()
  await verifier.stop()
  await hosts.stop()
  await notify.stop()
  files.closeAllConnections()
  await new Promise((done) => files.close(done))
  await hostProxy.stop()
  await indexProxy.stop()
})
afterEach(checkEverySent)
afterEach(stopAll)
afterEach(() => void (hostProxy.tamper.now = indexProxy.tamper.now = null))

/** What the index answers at `path`, as anyone reads it. */
async function atIndex(path: string): Promise<{ status: number; body: any }> {
  const res = await fetch(new URL(path, index.url))
  return { status: res.status, body: await res.json() }
}

/**
 * Ana: her buyer's profile, verified, and her seller's, both shared with an AI app unless `shared`
 * names fewer; what it calls with. With `email`, morning emails on to it, its link pressed, before she
 * connects. The connector as at the real launch, unless `testNetwork` (connector/test-network.ts).
 */
let ana: Awaited<ReturnType<typeof connected>>
async function connected({ email, shared = [BUYER, SELLER], testNetwork = false }: { email?: string; shared?: string[]; testNetwork?: boolean } = {}) {
  const p = await someone([BUYER, SELLER], true)
  const folders = p.folders.map((f) => ({ label: f.label, hosts: [host] }))
  await writeStarted(p.seed, folders, [host], reachOf().reach)
  if (email) {
    await turnOnEmails(p.seed, { service: notify.url, email, zone: ZONE, lang: 'en', folders }, [host], reachOf().reach)
    assert.equal(await notify.press(email), 200)
  }
  const c = await startConnector(undefined, { verifierUrl: verifier.address, verifierName: VERIFIER_NAME, indexUrl: indexProxy.origin, testNetwork })
  const { token, connection } = await signIn(c, await aiApp('Stand-in'), p.seed, folders.filter((f) => shared.includes(f.label)), [host])
  secrets.push(p.profiles, ...p.folders.flatMap((f) => [f.folder, f.me.id]), ...connection.profiles.map((s) => s.key))

  /** One tool call, as the AI app makes it: its answer kept for the last test. */
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const client = await mcpClient(c, token)
    try {
      const got = await client.callTool({ name, arguments: args })
      const text = (got.content as Array<{ type: string; text: string }>).map((b) => b.text).join('\n')
      answers.push(text)
      return { got, text }
    } finally {
      await client.close()
    }
  }
  return {
    ...p,
    /** Her market profiles as the list of started folders names them, and the connection. */
    listed: folders,
    connection,
    origin: c.origin,
    buyer: p.folders[0]!,
    seller: p.folders[1]!,
    balance: async (label = BUYER) => balanceOf(await mainKey(p.seed, label), host),
    /** A tool's answer, which must not be an error. */
    ok: async (name: string, args: Record<string, unknown> = {}): Promise<any> => {
      const { got, text } = await call(name, args)
      assert.equal(got.isError, undefined, text)
      return got.structuredContent
    },
    /** A tool's error, in its words. */
    refused: async (name: string, args: Record<string, unknown>): Promise<string> => {
      const { got, text } = await call(name, args)
      assert.equal(got.isError, true, text)
      return text
    },
  }
}
// The connector is stopped after each test (stopAll): each test connects a new Ana's app.
const connect = async (shared?: string[]) => (ana = await connected({ shared }))

test('list_markets gives the index’s markets as it gives them; with a market, what each role is asked, as the format asks it', async () => {
  await connect()
  const all = await ana.ok('list_markets')
  assert.deepEqual(all, (await atIndex('/v1/markets')).body, 'the index’s answer, as it is')
  const goods = all.markets.find((m: { name: string }) => m.name === 'goods-selling')
  assert.equal(goods.offers, 3, 'Bea’s three listed; Cal’s is held, not listed')

  const one = await ana.ok('list_markets', { market: 'goods-selling' })
  assert.deepEqual(one.market, goods)
  assert.deepEqual(one.fields, JSON.parse(JSON.stringify({ seller: listingFields(SELLER), buyer: listingFields(BUYER) })), 'the format’s ask, from the shapes this connection is built with')
  assert.equal(await ana.refused('list_markets', { market: 'goods-trading' }), 'The index holds no market named "goods-trading": list_markets without market names them.')
})

test('a search passes its filters through untouched and gives the index’s page back, its cursor with it', async () => {
  await connect()
  const where = JSON.stringify(LONDON)
  // A cursor past every listing: the walk starts from the newest, as with none.
  const after = String(Number.MAX_SAFE_INTEGER)
  const page = await ana.ok('search_listings', { market: 'goods-selling', side: 'offers', q: 'coat', where, fields: { size: '["m","l"]', wearer: '"women"' }, after })
  const query = new URLSearchParams({ market: 'goods-selling', side: 'offers', q: 'coat', where, 'f.size': '["m","l"]', 'f.wearer': '"women"', after })
  assert.deepEqual(page, (await atIndex(`/v1/listings?${query}`)).body, 'the index’s page, as it is')
  assert.deepEqual(
    page.listings.map((l: { id: string; folder: string }) => [l.folder, l.id]),
    [[bea.folders[0]!.folder, beas[0]]],
    'the wool coat for women in size m; the rain coat is for men',
  )
  assert.equal(page.cursor, null)

  const beasOwn = await ana.ok('search_listings', { folder: bea.folders[0]!.folder, order: 'newest' })
  assert.deepEqual(beasOwn, (await atIndex(`/v1/listings?folder=${bea.folders[0]!.folder}&order=newest`)).body, 'folder and order passed through too')
  assert.equal(beasOwn.listings.length, 3)

  // A profile id shows once a page: Bea's newest listing of the two coats.
  const coats = await ana.ok('search_listings', { q: 'coat' })
  assert.deepEqual(coats, (await atIndex('/v1/listings?q=coat')).body)
  assert.deepEqual(coats.listings.map((l: { id: string }) => l.id), [beas[2]])
})

test('a filter the index refuses comes back in the index’s words', async () => {
  await connect()
  for (const [filters, query] of [
    [{ market: 'goods-selling', fields: { colour: '"red"' } }, 'market=goods-selling&f.colour=%22red%22'],
    [{ fields: { size: '"m"' } }, 'f.size=%22m%22'],
    [{ where: '{"lat":51}' }, 'where=%7B%22lat%22%3A51%7D'],
    [{ after: 'the start' }, 'after=the+start'],
  ] as const) {
    const index = await atIndex(`/v1/listings?${query}`)
    assert.equal(index.status, 400)
    assert.equal(await ana.refused('search_listings', filters), `The index refused this search: ${index.body.why}`)
  }
})

test('read_listing gives one listing whole, listed or not, with why not; one the index does not hold is said so', async () => {
  await connect()
  const coat = await ana.ok('read_listing', { folder: bea.folders[0]!.folder, id: beas[0] })
  assert.deepEqual(coat, (await atIndex(`/v1/listings/${bea.folders[0]!.folder}/${beas[0]}`)).body)
  assert.equal(coat.listed, true)
  const bicycle = await ana.ok('read_listing', { folder: cal.folders[0]!.folder, id: cals[0] })
  assert.equal(bicycle.listed, false)
  assert.equal(typeof bicycle.why, 'string', 'why it is not listed, in the index’s words')
  assert.equal(await ana.refused('read_listing', { folder: bea.folders[0]!.folder, id: newListingId() }), NO_LISTING)

  // Ids not in their form never reach the index: `..` for both would ask for its front page.
  const hits = indexProxy.tamper.hits
  indexProxy.tamper.now = { match: () => true, how: 'fail' }
  assert.equal(await ana.refused('read_listing', { folder: '..', id: '..' }), 'This is not a folder id: give the folder as search_listings or read_listing gave it.')
  assert.equal(await ana.refused('read_listing', { folder: bea.folders[0]!.folder, id: '..' }), 'This is not a listing id: give the id as search_listings or read_listing gave it.')
  assert.equal(await ana.refused('start_conversation', { profile: BUYER, folder: '..', id: '..', text: 'Hello' }), 'This is not a folder id: give the folder as search_listings or read_listing gave it.')
  assert.equal(indexProxy.tamper.hits, hits, 'nothing asked of the index')
})

/** The index's numbers for a profile with a face check alone: its confidence, 75 here, and none of the rest. */
const FACE_ONLY = { confidence: 75, trust: null, voice: null, tag: null, rating: null }

test('a search answer carries by, the index’s numbers for the profile behind each listing, and captions; read_listing too; an absent by reads as every number null', async () => {
  await connect()
  const where = JSON.stringify(LONDON)
  const page = await ana.ok('search_listings', { market: 'goods-selling', where })
  assert.deepEqual(page, (await atIndex(`/v1/listings?${new URLSearchParams({ market: 'goods-selling', where })}`)).body, 'the index’s page, as it is')
  // A profile id shows once a page: Bea's newest coat.
  const coat = page.listings.find((l: { folder: string }) => l.folder === bea.folders[0]!.folder)
  assert.equal(coat.id, beas[2])
  assert.deepEqual(coat.by, FACE_ONLY, 'Bea’s face check; no trust proof, so no trust, voice or rating')
  assert.equal(typeof coat.captions.area, 'string', 'a name for the place it answers')
  assert.deepEqual(page.where, { ...LONDON, caption: coat.captions.area }, 'the place searched, with its caption')

  const one = await ana.ok('read_listing', { folder: bea.folders[0]!.folder, id: beas[0] })
  assert.deepEqual([one.by, one.captions], [FACE_ONLY, coat.captions], 'the wool coat, in London too')

  // The best rated first, in one market: none is rated here, so the newest first.
  const top = await ana.ok('search_listings', { market: 'goods-selling', order: 'top' })
  assert.deepEqual(top, (await atIndex('/v1/listings?market=goods-selling&order=top')).body)
  assert.equal(top.order, 'top')
  const newest = await ana.ok('search_listings', { market: 'goods-selling' })
  const ids = (page: { listings: Array<{ folder: string; id: string }> }) => page.listings.map((l) => [l.folder, l.id])
  assert.deepEqual(ids(top), ids(newest), 'equal, as none is rated: newest first')
  assert.match(await ana.refused('search_listings', { order: 'top' }), /^The index refused this search: /, 'top needs a market')

  // An index that gives no numbers: every one null.
  indexProxy.tamper.now = {
    match: (method, url) => method === 'GET' && url === `/v1/listings/${bea.folders[0]!.folder}/${beas[0]}`,
    how: ({ status, body }) => {
      const { by: _, ...rest } = JSON.parse(body)
      return { status, body: JSON.stringify(rest) }
    },
  }
  assert.deepEqual((await ana.ok('read_listing', { folder: bea.folders[0]!.folder, id: beas[0] })).by, { confidence: null, trust: null, voice: null, tag: null, rating: null })
})

test('a search by a place’s name finds a listing there; find_places gives that place, whose circle finds it too', async () => {
  await connect()
  const dee = await someone([SELLER], true)
  const [racket] = await posted(dee.seed, SELLER, [{ title: 'Tennis racket', category: 'sports', condition: 'good', delivery: ['in-person'], area: MADRID }])
  await index.pass()

  const byName = await ana.ok('search_listings', { where: 'Madrid' })
  assert.deepEqual(byName, (await atIndex('/v1/listings?where=Madrid')).body, 'the index’s page, as it is')
  assert.deepEqual(byName.listings.map((l: { folder: string; id: string }) => [l.folder, l.id]), [[dee.folders[0]!.folder, racket]], 'the racket in Madrid; the coats in London are not')
  assert.equal(byName.where.caption.startsWith('Madrid'), true, `the place found for the name, with its caption: ${JSON.stringify(byName.where)}`)

  const { places } = await ana.ok('find_places', { words: 'madrid' })
  assert.deepEqual({ places }, (await atIndex('/v1/places?q=madrid')).body, 'the index’s places, as it gives them')
  const [first] = places
  assert.deepEqual([first.name, first.country], ['Madrid', 'ES'], 'the biggest first')
  const circle = { lat: first.lat, lon: first.lon, radiusKm: first.radiusKm }
  const byCircle = await ana.ok('search_listings', { where: JSON.stringify(circle) })
  assert.deepEqual(byCircle.listings.map((l: { id: string }) => l.id), [racket])
  assert.deepEqual(byCircle.where, byName.where, 'the same place')
  assert.deepEqual((await ana.ok('find_places', { words: 'm' })).places, [], 'too few letters: none')
})

/** What the review tests share: Bea's profile id, and the two buyers who reviewed her. */
let reviewed: { bea: string; writers: string[] } | undefined

/** A deal with Bea: `buyer` writes to her about her listing `id`, she gives a handshake, and `buyer` reviews her, naming the listing. */
async function dealt(buyer: Awaited<ReturnType<typeof someone>>, id: string, review: { score: string; text: string }) {
  const b = buyer.folders[0]!
  const s = bea.folders[0]!
  const { conversation } = await startConversation(b.me, { folder: s.folder, hosts: [host] }, { text: 'Is it still here?', listing: { folder: s.folder, id } }, { [host]: await hosts.pieces(host, 4) }, reachOf().reach)
  const atBea = (await readConversations(s.me, {}, reachOf().reach)).conversations.find((c) => c.address === conversation.address)!
  await giveHandshake(s.me, await mainKey(bea.seed, SELLER), atBea, { text: 'Deal.' }, { [host]: await hosts.pieces(host, 3) }, reachOf().reach)
  await writeReview({ seed: buyer.seed, label: BUYER, me: b.me, credits: memoryKeeper(), trusted: [{ key: offer.face.key, name: VERIFIER_NAME }] }, conversation, { ...review, listing: { folder: s.folder, id } })
}

test('reviews about a profile and about a listing come back a page at a time; read_profile gives the profile’s numbers', async () => {
  await connect()
  const eve = await someone([BUYER], true)
  const fay = await someone([BUYER], true)
  await dealt(eve, beas[0]!, { score: '9', text: 'Warm and as described.' })
  await dealt(fay, beas[0]!, { score: '7.5', text: 'A little worn.' })
  await index.pass()
  const beaId = await profileId(bea.seed, SELLER)
  const writers = await Promise.all([fay, eve].map((p) => profileId(p.seed, BUYER)))
  reviewed = { bea: beaId, writers }
  const listing = { folder: bea.folders[0]!.folder, id: beas[0]! }

  /** A review as the AI sees it, from what the index gives. */
  const seen = (r: any) => ({ writer: r.writer, about: r.about, time: new Date(r.time).toISOString(), counts: r.counts, why: r.why, says: r.says, score: r.body?.score ?? null, text: r.body?.text ?? null, listing: r.listing })
  for (const [args, path] of [
    [{ profileId: beaId }, `/v1/profiles/${beaId}/reviews`],
    [listing, `/v1/listings/${listing.folder}/${listing.id}/reviews`],
  ] as const) {
    const first = await ana.ok('read_reviews', args)
    const index = (await atIndex(path)).body
    assert.deepEqual(first.reviews, index.reviews.map(seen), 'the index’s page, each review as the AI sees it')
    assert.equal(first.reviews.length, 1, 'one a page, as this index gives them')
    assert.equal(typeof first.cursor, 'string')
    const second = await ana.ok('read_reviews', { ...args, after: first.cursor })
    assert.equal(second.cursor, null, 'the end')
    const both = [...first.reviews, ...second.reviews]
    assert.deepEqual(both.map((r: { writer: string }) => r.writer), writers, 'Fay’s, the newest, then Eve’s')
    assert.deepEqual(both.map((r: { score: string; text: string }) => [r.score, r.text]), [['7.5', 'A little worn.'], ['9', 'Warm and as described.']])
    for (const r of both) {
      assert.deepEqual([r.about, r.listing], [beaId, listing])
      assert.deepEqual([r.counts, r.why], [true, null], `it counts: ${JSON.stringify(r)}`)
    }
    if ('profileId' in args) assert.deepEqual([first.profileId, first.reports], [beaId, 0], 'no report about Bea counts')
    else assert.deepEqual([first.folder, first.id], [listing.folder, listing.id])
  }

  const profile = await ana.ok('read_profile', { profileId: beaId })
  assert.deepEqual(profile, { profileId: beaId, counts: true, ...FACE_ONLY }, 'Bea’s numbers: her reviewers have no voice yet, so no rating')
  assert.equal(await ana.refused('read_profile', { profileId: await profileId(newSeed(), SELLER) }), 'The index knows no profile by this profile id: no folder it reads shows a verification proof that gives it.')
  assert.match(await ana.refused('read_reviews', { profileId: beaId, ...listing }), /^Give either profileId/)
  assert.match(await ana.refused('read_reviews', {}), /^Give either profileId/)

  // Ids not in their form never reach the index.
  const hits = indexProxy.tamper.hits
  indexProxy.tamper.now = { match: () => true, how: 'fail' }
  for (const [tool, args] of [
    ['read_profile', { profileId: '..' }],
    ['read_reviews', { profileId: '../../v1/folders' }],
    ['read_reviews', { folder: '..', id: beas[0] }],
    ['read_reviews', { folder: listing.folder, id: '..' }],
  ] as const)
    assert.match(await ana.refused(tool, args), /^This is not a (profile|folder|listing) id: give/)
  assert.equal(indexProxy.tamper.hits, hits, 'nothing asked of the index')
})

test('an index answer naming another profile or listing than asked is refused', async () => {
  assert.ok(reviewed, 'the reviews test ran first')
  await connect()
  const { bea: beaId, writers } = reviewed
  const other = writers[0]!
  const folder = bea.folders[0]!.folder
  const wrong = 'The index did not answer as it should: try again later.'
  const swapped = (path: string, from: string, to: string) => {
    indexProxy.tamper.now = { match: (method, url) => method === 'GET' && url.split('?')[0] === path, how: ({ status, body }) => ({ status, body: body.replaceAll(from, to) }) }
  }
  swapped(`/v1/profiles/${beaId}`, beaId, other)
  assert.equal(await ana.refused('read_profile', { profileId: beaId }), wrong, 'another profile')
  swapped(`/v1/profiles/${beaId}/reviews`, `"about":"${beaId}"`, `"about":"${other}"`)
  assert.equal(await ana.refused('read_reviews', { profileId: beaId }), wrong, 'a review about another profile')
  swapped(`/v1/listings/${folder}/${beas[0]}/reviews`, `"id":"${beas[0]}"`, `"id":"${beas[1]}"`)
  assert.equal(await ana.refused('read_reviews', { folder, id: beas[0] }), wrong, 'a review naming another listing')
  swapped('/v1/listings', folder, cal.folders[0]!.folder)
  assert.equal(await ana.refused('search_listings', { folder }), wrong, 'a listing of another folder')
  swapped('/v1/listings', '"market":"goods-selling"', '"market":"goods-trading"')
  assert.equal(await ana.refused('search_listings', { market: 'goods-selling' }), wrong, 'a listing of another market')
  swapped('/v1/listings', '"radiusKm":20,"caption"', '"radiusKm":21,"caption"')
  assert.equal(await ana.refused('search_listings', { where: JSON.stringify(LONDON) }), wrong, 'another place than the one asked')
  swapped(`/v1/listings/${folder}/${beas[0]}`, '"confidence":75', '"confidence":750')
  assert.equal(await ana.refused('read_listing', { folder, id: beas[0] }), wrong, 'a number out of its range')
  indexProxy.tamper.now = null
  assert.equal((await ana.ok('read_profile', { profileId: beaId })).profileId, beaId, 'as it should, it answers')
})

test('on the test network read_reviews gives no count of reports, and read_profile no connected voices, reports or Judgment; at the real launch both do', async () => {
  assert.ok(reviewed, 'the reviews test ran first')
  const { bea: beaId } = reviewed
  // As the index gives a People profile's: Bea's answer with them added.
  const people = { connections: 12.5, reports: 1, judgment: 80 }
  const asPeople = () => {
    indexProxy.tamper.now = {
      match: (method, url) => method === 'GET' && url === `/v1/profiles/${beaId}`,
      how: ({ status, body }) => ({ status, body: JSON.stringify({ ...JSON.parse(body), ...people }) }),
    }
  }
  for (const testNetwork of [true, false]) {
    ana = await connected({ testNetwork })
    const page = await ana.ok('read_reviews', { profileId: beaId })
    assert.equal(page.profileId, beaId)
    assert.equal(page.reports, testNetwork ? undefined : 0, 'the count of reports only at the real launch')
    assert.ok(page.reviews.length > 0, 'the reviews either way')
    asPeople()
    const profile = await ana.ok('read_profile', { profileId: beaId })
    indexProxy.tamper.now = null
    assert.deepEqual(profile, { profileId: beaId, counts: true, ...FACE_ONLY, ...(testNetwork ? {} : people) }, testNetwork ? 'the numbers alone' : 'the numbers, and People’s')
    await stopAll()
  }
})

test('a listing posted by the AI is read back from the folder and found by the index; changed, the rest stays; removed, it goes', async () => {
  await connect()
  const before = await ana.balance()
  const answersGiven = { title: 'Winter coat wanted', category: 'clothing', kind: 'clothes', condition: ['new', 'like-new'], size: ['m'], wearer: ['women'], delivery: ['in-person'], area: LONDON }
  const { posted: done, profile, id } = await ana.ok('post_listing', { profile: BUYER, answers: answersGiven })
  assert.deepEqual([done, profile], [true, BUYER])
  assert.ok((await ana.balance()) < before, 'paid from the profile’s own balance')

  const mine = await ana.ok('my_listings', { profile: BUYER })
  assert.deepEqual(mine.listings, [{ id, time: mine.listings[0].time, answers: answersGiven, photos: 0, fits: true }])
  assert.equal(mine.more, 0)
  const { listings } = await readListings(ana.seed, BUYER, [host], reachOf().reach)
  assert.deepEqual(listings.map((l) => [l.id, l.body, l.why]), [[id, answersGiven, null]], 'the app reads it from the folder as it reads its own')

  await index.pass()
  const found = await atIndex(`/v1/listings?folder=${ana.buyer.folder}`)
  assert.deepEqual(found.body.listings.map((l: { id: string; listed: boolean; body: unknown }) => [l.id, l.listed, l.body]), [[id, true, answersGiven]], 'the index found it, and lists it')

  await ana.ok('change_listing', { profile: BUYER, id, answers: { title: 'Warm winter coat wanted', size: null } })
  const { size: _, ...kept } = answersGiven
  assert.deepEqual((await ana.ok('my_listings', { profile: BUYER })).listings.map((l: { id: string; answers: unknown }) => [l.id, l.answers]), [[id, { ...kept, title: 'Warm winter coat wanted' }]])
  assert.equal(await ana.refused('change_listing', { profile: BUYER, id: 'nothing-here', answers: { title: 'x' } }), 'This profile has no listing "nothing-here": my_listings names them.')

  await ana.ok('remove_listing', { profile: BUYER, id })
  assert.deepEqual((await ana.ok('my_listings', { profile: BUYER })).listings, [])
  await index.pass()
  assert.deepEqual((await atIndex(`/v1/listings?folder=${ana.buyer.folder}`)).body.listings, [], 'the index no longer lists it')
})

test('a profile added to the connection: the AI app’s next call lists it and posts from it, with no connecting again', async () => {
  await connect([SELLER])
  assert.deepEqual((await ana.ok('list_my_profiles')).profiles.map((p: { label: string }) => p.label), [SELLER])
  const answersGiven = { title: 'Desk wanted', category: 'home', condition: ['good', 'like-new'], delivery: ['in-person'], area: LONDON }
  assert.equal(await ana.refused('post_listing', { profile: BUYER, answers: answersGiven }), `No profile shared with this connection is labelled ${JSON.stringify(BUYER)}: list_my_profiles names them.`)

  const changed = await shareProfiles(ana.seed, ana.connection.id, ana.listed, [host], reachOf().reach)
  assert.ok('changed' in changed)
  assert.deepEqual([changed.changed.connector, changed.changed.finished, changed.changed.takenOff], ['shared', true, []])
  assert.deepEqual(changed.changed.connection.profiles.map((p) => p.label), [BUYER, SELLER])
  assert.equal(changed.changed.connection.profiles[1]!.key, ana.connection.profiles[0]!.key, 'the seller’s profile keeps its key')
  secrets.push(changed.changed.connection.profiles[0]!.key)

  assert.deepEqual((await ana.ok('list_my_profiles')).profiles.map((p: { label: string }) => p.label), [BUYER, SELLER])
  const { posted: done, profile, id } = await ana.ok('post_listing', { profile: BUYER, answers: answersGiven })
  assert.deepEqual([done, profile], [true, BUYER])
  assert.deepEqual((await ana.ok('my_listings', { profile: BUYER })).listings.map((l: { id: string; answers: unknown }) => [l.id, l.answers]), [[id, answersGiven]])
})

test('a change keeps the photos the app added: named again, and the listing still fits', async () => {
  await connect()
  const picture = { bytes: new Uint8Array(randomBytes(2_000)), type: 'image/jpeg' }
  const name = fileOf(picture.bytes, picture.type)
  const id = newListingId()
  const body = { title: 'Leather boots', photos: [name.sha256], category: 'clothing', kind: 'shoes' }
  await writeEntries(await mainKey(ana.seed, SELLER), [{ path: `listing/${id}`, body, files: [picture] }], [host], reachOf().reach)

  await ana.ok('change_listing', { profile: SELLER, id, answers: { title: 'Brown leather boots' } })
  const [read] = (await readListings(ana.seed, SELLER, [host], reachOf().reach)).listings
  assert.deepEqual([read!.id, read!.body, read!.files, read!.why], [id, { ...body, title: 'Brown leather boots' }, [name], null])
  const fetched = await fetchFile([host], name.sha256)
  assert.deepEqual([fetched?.bytes, fetched?.type], [picture.bytes, picture.type], 'the photo itself, fetched from the host, not only named')
  assert.deepEqual((await ana.ok('my_listings', { profile: SELLER })).listings.map((l: { photos: number; fits: boolean }) => [l.photos, l.fits]), [[1, true]])
  await ana.ok('remove_listing', { profile: SELLER, id })
})

test('an answer that does not fit is refused in the format’s words, every answer that does not at once, with nothing sent', async () => {
  await connect()
  const balance = await ana.balance()
  const field = (name: string) => listingFields(BUYER).find((f) => f.name === name)!
  const two = { title: 'A coat for the long walk to school in the deep snow of winter', price: { amount: 'forty', currency: 'GBP' }, category: 'clothing' }
  const words = [shapes.checkAnswer(field('title'), two.title), shapes.checkAnswer(field('price'), two.price)]
  assert.ok(words.every((w) => typeof w === 'string'))
  assert.equal(await ana.refused('post_listing', { profile: BUYER, answers: two }), `This listing does not fit: ${words.join('; ')}. Nothing was posted.`)

  const asked = { title: 'A coat', colour: 'red' }
  assert.equal(await ana.refused('post_listing', { profile: BUYER, answers: asked }), `This listing does not fit: ${shapes.checkEntry(BUYER, 'listing', asked, [])}. Nothing was posted.`)
  const several = { title: 'A coat', size: ['m', 'huge'] }
  assert.equal(await ana.refused('post_listing', { profile: BUYER, answers: several }), `This listing does not fit: ${shapes.checkAnswer(field('size'), 'huge')}. Nothing was posted.`, 'each answer of a list on its own')

  const photo = 'ab'.repeat(32)
  assert.equal(await ana.refused('post_listing', { profile: SELLER, answers: { title: 'A coat', photos: [photo] } }), 'A listing’s photos are added and removed in the Forest app: leave out photos. Nothing was sent.')

  assert.deepEqual((await ana.ok('my_listings', { profile: BUYER })).listings, [])
  assert.deepEqual((await ana.ok('my_listings', { profile: SELLER })).listings, [])
  assert.equal(await ana.balance(), balance, 'nothing sent, nothing paid')
})

test('a profile with no balance gets the plain refusal, and nothing is posted; with credits added, the same listing posts', async () => {
  await connect()
  hosts.empty(ana.buyer.folder)
  const listing = { title: 'Wellington boots wanted', category: 'clothing', kind: 'shoes' }
  // Which profile to add credits to, and what the post costs, in the host's own words in its refusal's payment field.
  assert.match(
    await ana.refused('post_listing', { profile: BUYER, answers: listing }),
    /^The profile goods-selling\/buyer has too few credits of its own for this: this costs \d+(\.\d+)? credits\. Ask the person to add credits to goods-selling\/buyer in the Forest app, then try again\. Nothing was posted\.$/,
  )
  assert.deepEqual((await ana.ok('my_listings', { profile: BUYER })).listings, [])

  await hosts.gift(ana.buyer.folder, 1, [host])
  const { id } = await ana.ok('post_listing', { profile: BUYER, answers: listing })
  assert.deepEqual((await ana.ok('my_listings', { profile: BUYER })).listings.map((l: { id: string }) => l.id), [id])
  await ana.ok('remove_listing', { profile: BUYER, id })
})

test('start_conversation reaches the lister, who reads the text and the listing it names; three pieces, from the profile’s own balance', async () => {
  await connect()
  const before = await ana.balance()
  const coat = { folder: bea.folders[0]!.folder, id: beas[0]! }
  const { started, conversation } = await ana.ok('start_conversation', { profile: BUYER, ...coat, text: 'Is the wool coat still for sale?' })
  assert.equal(started, true)
  assert.equal(await ana.balance(), before - 3 * PIECE, 'three pieces bought, one for each knock and one for the conversation')

  const { conversations } = await readConversations(bea.folders[0]!.me, {}, reachOf().reach)
  const at = conversations.find((c) => c.members.includes(ana.buyer.folder))!
  assert.ok(at, 'Bea’s app finds it')
  assert.deepEqual(at.messages.map((m) => [m.folder, m.shown.text, m.shown.listing]), [[ana.buyer.folder, 'Is the wool coat still for sale?', coat]])

  const read = await ana.ok('read_conversation', { profile: BUYER, conversation })
  assert.deepEqual(read.messages.map((m: { from: string; text: string; also: string }) => [m.from, m.text, m.also]), [['this profile', 'Is the wool coat still for sale?', 'a listing: open the Forest app to see it']])
})

test('with morning emails on, the AI app’s start brings no morning email: the host’s ping for the person’s own knock lands in the quiet after its news is cleared', async () => {
  const email = 'ana-starts-with-ai@example.com'
  ana = await connected({ email })
  const address = (await readEmails(ana.seed, [host])).emails!.addresses.find((a) => a.label === BUYER)!.address
  await ana.ok('start_conversation', { profile: BUYER, folder: bea.folders[0]!.folder, id: beas[0]!, text: 'Is the wool coat still for sale?' })
  await notify.pinged(address, 1)
  await notify.morning()
  assert.deepEqual(notify.news(email), [], 'the ping for her own start marks no news')

  // Past the quiet time, a ping to the same address is news again: the morning email comes.
  assert.equal(await notify.ping(address), 201)
  await notify.morning()
  assert.equal(notify.news(email).length, 1)
})

test('for a moment the index lists a listing no more, waiting to be worked out again, or holds it no more, just changed: read_listing gives it so, start_conversation says why, and nothing is sent', async () => {
  await connect()
  const before = await ana.balance()
  const coat = { folder: bea.folders[0]!.folder, id: beas[0]! }
  const path = `/v1/listings/${coat.folder}/${coat.id}`
  const listed = (await atIndex(path)).body
  assert.equal(listed.listed, true)

  // As the index answers a listing waiting to be worked out again after its folder changed.
  const waiting = { ...listed, listed: false, why: 'folder', says: null, market: null, role: null, side: null }
  indexProxy.tamper.now = {
    match: (method, url) => method === 'GET' && url === path,
    how: ({ status, body }) => ({ status, body: JSON.stringify({ ...JSON.parse(body), listed: false, why: 'folder', says: null, market: null, role: null, side: null }) }),
  }
  assert.deepEqual(await ana.ok('read_listing', coat), waiting, 'given as the index gives it')
  assert.equal(
    await ana.refused('start_conversation', { profile: BUYER, ...coat, text: 'Hello' }),
    'The index does not list this listing (folder: the profile behind it does not count at the index now, or the index is working the listing out again, for about a second): a conversation starts from a listed one. Nothing was sent.',
  )

  // As the index answers a listing whose entry it no longer holds: a 404, as for one it never held.
  indexProxy.tamper.now = { match: (method, url) => method === 'GET' && url === path, how: () => ({ status: 404, body: '{"error":"unknown"}' }) }
  assert.equal(await ana.refused('read_listing', coat), NO_LISTING)
  assert.equal(await ana.refused('start_conversation', { profile: BUYER, ...coat, text: 'Hello' }), `${NO_LISTING} Nothing was sent.`)

  indexProxy.tamper.now = null
  assert.deepEqual(await ana.ok('read_listing', coat), listed, 'listed again')
  assert.equal(await ana.balance(), before, 'nothing bought')
  assert.deepEqual((await readConversations(bea.folders[0]!.me, {}, reachOf().reach)).conversations.filter((c) => c.members.includes(ana.buyer.folder)), [], 'nothing reached Bea')
})

test('start_conversation refuses a listing the index does not list, one it does not hold, and one in a profile the person shared; nothing is sent', async () => {
  await connect()
  const before = await ana.balance()
  const bicycle = (await atIndex(`/v1/listings/${cal.folders[0]!.folder}/${cals[0]}`)).body
  assert.deepEqual([bicycle.listed, bicycle.why], [false, 'folder'], 'Cal’s folder does not count')
  assert.equal(
    await ana.refused('start_conversation', { profile: BUYER, folder: cal.folders[0]!.folder, id: cals[0], text: 'Hello' }),
    'The index does not list this listing (folder: the profile behind it does not count at the index now, or the index is working the listing out again, for about a second): a conversation starts from a listed one. Nothing was sent.',
  )
  assert.equal(await ana.refused('start_conversation', { profile: BUYER, folder: bea.folders[0]!.folder, id: newListingId(), text: 'Hello' }), `${NO_LISTING} Nothing was sent.`)
  assert.equal(
    await ana.refused('start_conversation', { profile: BUYER, folder: ana.seller.folder, id: newListingId(), text: 'Hello' }),
    'This listing is in a profile the person shared with this connection: a conversation is with someone else. Nothing was sent.',
  )
  assert.equal(await ana.balance(), before, 'nothing bought')
})

test('a listing write the host may have stored is never said not posted: after an empty 200 or a 502, my_listings shows whether', async () => {
  await connect()
  const ids: string[] = []
  for (const [answer, title] of [
    [{ status: 200, body: '' }, 'Snow boots wanted'],
    [{ status: 502, body: 'bad gateway' }, 'Rain boots wanted'],
  ] as const) {
    hostProxy.tamper.now = { match: (method, url) => method === 'POST' && url === '/v1/entries', how: () => answer, once: true }
    const said = await ana.refused('post_listing', { profile: BUYER, answers: { title, category: 'clothing', kind: 'shoes' } })
    assert.match(said, /^The listing may have been posted: a host did not answer as it should\. my_listings shows whether listing [0-9a-f]{32} was, before trying again\.$/)
    ids.push(said.match(/listing ([0-9a-f]{32})/)![1]!)
  }
  const mine = await ana.ok('my_listings', { profile: BUYER })
  assert.deepEqual(mine.listings.map((l: { id: string }) => l.id).sort(), [...ids].sort(), 'the host took both: the answers were what went wrong')
  for (const id of ids) await ana.ok('remove_listing', { profile: BUYER, id })
})

test('change_listing refuses a listing it cannot read: a locked one stays as it was', async () => {
  await connect()
  const id = newListingId()
  const body = { title: 'Boots, kept private', category: 'clothing', kind: 'shoes' }
  await writeEntries(await mainKey(ana.seed, SELLER), [{ path: `listing/${id}`, body, locked: true }], [host], reachOf().reach)
  assert.deepEqual((await ana.ok('my_listings', { profile: SELLER })).listings.map((l: { id: string; answers: unknown; fits: boolean }) => [l.id, l.answers, l.fits]), [[id, null, false]])
  assert.equal(await ana.refused('change_listing', { profile: SELLER, id, answers: { title: 'Boots' } }), `Listing ${id} cannot be read here, so it is changed only in the Forest app. Nothing was changed.`)
  const [read] = (await readListings(ana.seed, SELLER, [host], reachOf().reach)).listings
  assert.deepEqual([read!.id, read!.why], [id, 'it is locked, and a listing is public'], 'still the locked entry')
})

test('an index answer that names another listing, or another folder, is refused, and nothing is spent', async () => {
  await connect()
  const before = await ana.balance()
  const folder = bea.folders[0]!.folder
  const wrong = 'The index did not answer as it should: try again later.'
  indexProxy.tamper.now = { match: (method, url) => method === 'GET' && url === `/v1/listings/${folder}/${beas[0]}`, how: ({ status, body }) => ({ status, body: body.replaceAll(beas[0]!, beas[1]!) }) }
  assert.equal(await ana.refused('read_listing', { folder, id: beas[0] }), wrong)
  assert.equal(await ana.refused('start_conversation', { profile: BUYER, folder, id: beas[0], text: 'Hello' }), wrong)
  indexProxy.tamper.now = { match: (method, url) => method === 'GET' && url === `/v1/folders/${folder}`, how: ({ status, body }) => ({ status, body: body.replaceAll(folder, cal.folders[0]!.folder) }) }
  assert.equal(await ana.refused('start_conversation', { profile: BUYER, folder, id: beas[0], text: 'Hello' }), wrong)
  assert.equal(await ana.balance(), before, 'nothing bought')
})

/** The conversations Bea's app finds with Ana's buyer's profile: each with its messages' texts. */
async function withAna(): Promise<string[][]> {
  const { conversations } = await readConversations(bea.folders[0]!.me, {}, reachOf().reach)
  return conversations.filter((c) => c.members.includes(ana.buyer.folder)).map((c) => c.messages.map((m) => m.shown.text ?? ''))
}

test('a knock that fails once the conversation is there is not answered as started; the next call finishes the same conversation', async () => {
  await connect()
  const lamp = { folder: bea.folders[0]!.folder, id: beas[1]! }
  const hits = hostProxy.tamper.hits
  hostProxy.tamper.now = { match: (method, url) => method === 'POST' && url === '/v1/knocks', how: 'fail', once: true }
  const first = await ana.refused('start_conversation', { profile: BUYER, ...lamp, text: 'Is the lamp still here?' })
  assert.equal(hostProxy.tamper.hits, hits + 1, 'one knock failed')
  assert.match(first, /^The conversation and its first message are at its host, but not every knock was left: .+\. The conversation is not started yet, or only part way\. This start is kept/)
  const { started, conversation } = await ana.ok('start_conversation', { profile: BUYER, ...lamp, text: 'Is the lamp still here? I wrote before.' })
  assert.equal(started, true)
  assert.deepEqual(await withAna(), [['Is the lamp still here?']], 'one conversation, its first message sent once')
  assert.deepEqual((await ana.ok('read_conversation', { profile: BUYER, conversation })).messages.map((m: { text: string }) => m.text), ['Is the lamp still here?'])
})

test('a lost answer to the first piece: one conversation in the end, and that piece not spent again', async () => {
  await connect()
  const before = await ana.balance()
  const coat = { folder: bea.folders[0]!.folder, id: beas[2]! }
  const hits = hostProxy.tamper.hits
  hostProxy.tamper.now = { match: (method, url) => method === 'POST' && url === '/credits/spend', how: 'lose', once: true }
  const first = await ana.refused('start_conversation', { profile: BUYER, ...coat, text: 'Is the rain coat waterproof?' })
  assert.equal(hostProxy.tamper.hits, hits + 1, 'the host took the piece; its answer never came')
  assert.match(first, /This start is kept/)
  assert.doesNotMatch(first, /nothing was lost|Nothing was sent/i)
  assert.deepEqual((await ana.ok('start_conversation', { profile: BUYER, ...coat, text: 'Is the rain coat waterproof?' })).started, true)
  assert.deepEqual(await withAna(), [['Is the rain coat waterproof?']])
  assert.equal(await ana.balance(), before - 3 * PIECE, 'three pieces bought, once: the one whose answer was lost paid for the conversation, and no other went in')
})

test('a first message of 16,000 characters is paid for in the same start: one conversation', async () => {
  await connect()
  const long = `${'A long question about the coat. '.repeat(500)}`
  assert.equal(long.length, 16_000)
  const { started } = await ana.ok('start_conversation', { profile: BUYER, folder: bea.folders[0]!.folder, id: beas[0], text: long })
  assert.equal(started, true)
  assert.deepEqual(await withAna(), [[long]])
})

test('no tool answer holds a key, or a folder id or host of the person’s own', () => {
  assert.ok(answers.length > 25, `answers kept: ${answers.length}`)
  assert.ok(secrets.length > 6)
  for (const text of answers) {
    for (const secret of secrets) assert.ok(!text.includes(secret), `${secret} in ${text}`)
    assert.ok(!text.includes(host) && !text.includes(new URL(host).host), `the host in ${text}`)
  }
})
