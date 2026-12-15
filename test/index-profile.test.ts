// What an index says of one profile, read by the inside (inside/index-profile.ts), against the host
// and the index on loopback (test/host.ts, test/index.ts), the index reached through a proxy that can
// change its answers (test/proxy.ts), and a verifier key of the test's own, listed at the index. Bea
// sells a coat, her market profile verified; Eve and Fay, verified too, each deal with her, are
// given her handshake and review her and the coat: the index lists a review only from a writer whose
// folder counts. The inside reads Bea's numbers by her profile id,
// and the reviews about her and those naming the coat, one a page as this index gives them, each as
// the index gives it, picked. A profile id the index holds no proof for reads as null. An answer
// naming another profile or listing than asked, or with a number out of its range, is refused, as is
// a cursor the index refuses, in its words; an id not in its form is refused before any request.
// After each test, every entry the inside sent goes through the standard's checks.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, afterEach, before, test } from 'node:test'
import { type Body, folderIdOf } from '@foundationforest/hosts'
import { mainKey, newSeed, profileId, verifierNumber } from '@foundationforest/keys'
import { signPerson, signaturePath, verifierKey } from '@foundationforest/verifiers'

import {
  IndexNotAnswered,
  IndexRefused,
  type Speaker,
  giveHandshake,
  makeVerificationProofs,
  newListingId,
  profileAt,
  readConversations,
  reviewsAbout,
  reviewsNaming,
  startConversation,
  startFolder,
  writeEntries,
  writeReview,
  writerAt,
} from '../inside/index.ts'
import { type Hosts, startHosts } from './host.ts'
import { type TestIndex, startIndex } from './index.ts'
import { type Proxy, startProxy } from './proxy.ts'
import { checkEverySent, memoryKeeper, newMain, reachOf } from './world.ts'

const SELLER = 'goods-selling/seller'
const BUYER = 'goods-selling/buyer'
/** A verifier key of the test's own, listed at the index. */
const ID = { name: 'Test ID verifier', key: verifierKey(crypto.getRandomValues(new Uint8Array(32))) }
const SETUP = new URL('../standard/verifiers/proof/verification/setup/', import.meta.url)
const FILES: Record<string, Uint8Array> = { '/verification.wasm': readFileSync(new URL('verification.wasm', SETUP)), '/verification.zkey': readFileSync(new URL('verification.zkey', SETUP)) }

let hosts: Hosts
let host: string
let index: TestIndex
/** In front of the index, as the inside asks it. */
let proxy: Proxy
let files: Server
let setupAt: string

/** Bea's profile id and her coat, and her two reviewers' profile ids. */
let bea: string
let coat: { folder: string; id: string }
let eve: string
let fay: string

/** A person and their market profile `label` started at the host, with 10 credits, and with `verified`, its verification proof under ID: their seed and how they speak in it. */
async function someone(label: string, verified: boolean): Promise<{ seed: Uint8Array; me: Speaker }> {
  const seed = newSeed()
  const { reach } = reachOf()
  const profiles = await newMain('', seed)
  await hosts.gift(folderIdOf(profiles.publicKey), 10, [host])
  await startFolder(profiles, '', { hosts: [host] }, reach)
  const main = await newMain(label, seed)
  await hosts.gift(folderIdOf(main.publicKey), 10, [host])
  await startFolder(main, label, { hosts: [host] }, reach)
  if (verified) {
    const signature = signPerson(ID.key, { name: ID.name, number: await verifierNumber(seed, ID.name), facts: 0n })
    await writeEntries(profiles, [{ path: signaturePath(), body: signature as unknown as Body, locked: true }], [host], reach)
    const mark = { isSet: () => false, set: () => {} }
    const made = await makeVerificationProofs(seed, memoryKeeper(), label, [host], { setup: { wasm: `${setupAt}/verification.wasm`, zkey: `${setupAt}/verification.zkey` }, mark, profiles: [host] }, reach)
    assert.deepEqual(made.made, [ID.key.key])
  }
  return { seed, me: { ...(await writerAt(main, host)), hosts: [host] } }
}

/** `buyer` deals with Bea over her coat, is given her handshake, and reviews her with `review`. */
async function dealt(seller: { seed: Uint8Array; me: Speaker }, buyer: { seed: Uint8Array; me: Speaker }, review: { score: string; text: string }) {
  const { reach } = reachOf()
  const { conversation } = await startConversation(buyer.me, { folder: seller.me.folder, hosts: [host] }, { text: 'Is it still here?', listing: coat }, { [host]: await hosts.pieces(host, 4) }, reach)
  const atBea = (await readConversations(seller.me, {}, reach)).conversations.find((c) => c.address === conversation.address)!
  await giveHandshake(seller.me, await mainKey(seller.seed, SELLER), atBea, { text: 'Deal.' }, { [host]: await hosts.pieces(host, 3) }, reach)
  await writeReview({ seed: buyer.seed, label: BUYER, me: buyer.me, credits: memoryKeeper(), trusted: [{ key: ID.key.key, name: ID.name }] }, conversation, { ...review, listing: coat }, reach)
}

before(async () => {
  hosts = await startHosts(1)
  host = hosts.origins[0]!
  index = await startIndex([host], [{ key: ID.key.key, name: ID.name }], { feedbackPage: 1 })
  proxy = await startProxy()
  proxy.to(index.url)
  files = createServer((req, res) => {
    const body = FILES[req.url ?? '']
    if (body) res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(body)
    else res.writeHead(404).end()
  })
  await new Promise<void>((done) => files.listen(0, '127.0.0.1', done))
  setupAt = `http://127.0.0.1:${(files.address() as AddressInfo).port}`

  const seller = await someone(SELLER, true)
  coat = { folder: seller.me.folder, id: newListingId() }
  const body = { title: 'Wool coat', category: 'clothing', kind: 'clothes', condition: 'good', size: 'm', wearer: ['women'], price: { amount: '40', currency: 'GBP' }, delivery: ['in-person'], area: { lat: '51.5072', lon: '-0.1276', radiusKm: 20 } }
  await writeEntries(await mainKey(seller.seed, SELLER), [{ path: `listing/${coat.id}`, body: body as never }], [host], reachOf().reach)
  const [e, f] = [await someone(BUYER, true), await someone(BUYER, true)]
  await dealt(seller, e, { score: '9', text: 'Warm and as described.' })
  await dealt(seller, f, { score: '7.5', text: 'A little worn.' })
  await index.pass()
  bea = await profileId(seller.seed, SELLER)
  eve = await profileId(e.seed, BUYER)
  fay = await profileId(f.seed, BUYER)
})
after(async () => {
  // Checking a proof builds snarkjs's curve, and its threads: ended here, so the process can end.
  await (globalThis as { curve_bn128?: { terminate(): Promise<void> } | null }).curve_bn128?.terminate()
  await index.stop()
  await hosts.stop()
  await proxy.stop()
  files.closeAllConnections()
  await new Promise((done) => files.close(done))
})
afterEach(checkEverySent)
afterEach(() => void (proxy.tamper.now = null))

/** What the index answers at `path`, as anyone reads it. */
async function atIndex(path: string): Promise<any> {
  return (await fetch(new URL(path, index.url))).json()
}

/** A review as the inside gives it, from the index's. */
const picked = (r: any) => ({ writer: r.writer, about: r.about, time: r.time, counts: r.counts, why: r.why, says: r.says, score: r.body?.score ?? null, text: r.body?.text ?? null, listing: r.listing })

test('a profile’s numbers by its profile id, as the index gives them, the folders that show it left out; one it holds no proof for is null', async () => {
  const { reach } = reachOf()
  const got = await profileAt(proxy.origin, bea, reach)
  const its = await atIndex(`/v1/profiles/${bea}`)
  assert.ok(Array.isArray(its.folders) && its.folders.length === 1, 'the index lists the folder that shows it')
  assert.deepEqual(got, { profileId: bea, counts: true, confidence: its.confidence, trust: its.trust, voice: its.voice, tag: its.tag, rating: its.rating })
  assert.equal(got!.confidence, 75, 'the confidence the index’s list gives its one verifier')
  assert.equal(await profileAt(proxy.origin, await profileId(newSeed(), SELLER), reach), null)
})

test('the reviews about a profile, and those naming a listing, a page at a time, newest first, each picked from the index’s', async () => {
  const { reach } = reachOf()
  for (const [read, path] of [
    [(after?: string) => reviewsAbout(proxy.origin, bea, after, reach), `/v1/profiles/${bea}/reviews`],
    [(after?: string) => reviewsNaming(proxy.origin, coat, after, reach), `/v1/listings/${coat.folder}/${coat.id}/reviews`],
  ] as const) {
    const first = await read()
    const its = await atIndex(path)
    assert.deepEqual(first.reviews, its.reviews.map(picked), 'the index’s page, each review picked')
    assert.equal(first.reviews.length, 1, 'one a page, as this index gives them')
    assert.ok(first.cursor)
    const second = await read(first.cursor!)
    assert.deepEqual(second.reviews, (await atIndex(`${path}?after=${first.cursor}`)).reviews.map(picked))
    assert.equal(second.cursor, null, 'two reviews, the end')
    const both = [...first.reviews, ...second.reviews]
    assert.deepEqual(both.map((r) => [r.writer, r.about, r.score, r.text, r.listing, r.counts]), [[fay, bea, '7.5', 'A little worn.', coat, true], [eve, bea, '9', 'Warm and as described.', coat, true]], 'Fay’s, the newest, first')
    assert.ok(both[0]!.time >= both[1]!.time, 'newest first')
  }
  const about = await reviewsAbout(proxy.origin, bea, undefined, reach)
  assert.deepEqual([about.profileId, about.reports], [bea, 0], 'and how many reports about her count')
  const naming = await reviewsNaming(proxy.origin, coat, undefined, reach)
  assert.deepEqual([naming.folder, naming.id], [coat.folder, coat.id])
})

test('an answer naming another profile or listing than asked, or a number out of its range, is refused; a cursor the index refuses, in its words; an id not in its form, before any request', async () => {
  const { reach } = reachOf()
  const other = await profileId(newSeed(), SELLER)
  const otherListing = newListingId()
  /** The index's answers at `path` with `from` written as `to`. */
  const swap = (path: string, from: string, to: string) => {
    proxy.tamper.now = { match: (method, url) => method === 'GET' && url.split('?')[0] === path, how: ({ status, body }) => ({ status, body: body.replaceAll(from, to) }) }
  }
  swap(`/v1/profiles/${bea}`, bea, other)
  await assert.rejects(profileAt(proxy.origin, bea, reach), IndexNotAnswered, 'for another profile')
  swap(`/v1/profiles/${bea}`, '"confidence":75', '"confidence":750')
  await assert.rejects(profileAt(proxy.origin, bea, reach), IndexNotAnswered, 'a confidence past 100')
  swap(`/v1/profiles/${bea}/reviews`, `"about":"${bea}"`, `"about":"${other}"`)
  await assert.rejects(reviewsAbout(proxy.origin, bea, undefined, reach), IndexNotAnswered, 'a review about another profile')
  swap(`/v1/listings/${coat.folder}/${coat.id}/reviews`, `"id":"${coat.id}"}`, `"id":"${otherListing}"}`)
  await assert.rejects(reviewsNaming(proxy.origin, coat, undefined, reach), IndexNotAnswered, 'a review naming another listing')
  proxy.tamper.now = null

  await assert.rejects(reviewsAbout(proxy.origin, bea, 'not-a-cursor', reach), (err: unknown) => err instanceof IndexRefused && err.why === 'bad_request')
  proxy.tamper.now = { match: () => true, how: 'fail' }
  const hits = proxy.tamper.hits
  await assert.rejects(profileAt(proxy.origin, 'not-a-profile-id', reach), RangeError)
  await assert.rejects(reviewsAbout(proxy.origin, `${bea}1`, undefined, reach), RangeError)
  await assert.rejects(reviewsNaming(proxy.origin, { folder: coat.folder, id: '../x' }, undefined, reach), RangeError)
  await assert.rejects(reviewsNaming(proxy.origin, { folder: 'x', id: coat.id }, undefined, reach), RangeError)
  assert.equal(proxy.tamper.hits, hits, 'nothing asked')
  proxy.tamper.now = null
  assert.equal((await profileAt(proxy.origin, bea, reach))!.profileId, bea, 'and it reads again')
})
