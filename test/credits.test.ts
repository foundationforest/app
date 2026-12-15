// The credits part (inside/credits.ts, stock.ts, packs.ts, funding.ts), against the host on loopback
// (test/host.ts) selling packs through its own Stripe client and its own stand-in for Stripe: what a
// host sells, and a host that sells none; a pack paid for, its page closed before coming back, and
// redeemed at the next start, once, then the first stock bought; a paid payment kept through every
// answer but the host's word that it is done; a payment's id and page checked; a buy whose answer was
// lost sent again and paid once; a low balance buying fewer pieces, then none, and buying again once
// credits come in; the stock sized from what the Profiles folder holds, half of it, from 20 pieces to
// 100, and refilled only when due, once down to half its size, never in the step that spends; a market profile
// tried first, funded only when its host asks, from the host's rates, and a second try funding nothing
// twice; pieces from the stock paying for a conversation, and its balance; two changes at once, both
// kept; nothing kept in the clear, and nothing kept opening with another seed; and only an answer the
// host gave with 200 in the wrong form refused as bad_answer. After each test, every profile entry the
// inside sent goes through the standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import { priceOf } from '../host/client.ts'
import {
  AlreadyStarted,
  BAD_ANSWER,
  HostSaid,
  MAX_SIZE,
  MIN_SIZE,
  NeedsPieces,
  NotOpened,
  NotStarted,
  NotTaken,
  type Reach,
  balanceOf,
  closeFolder,
  conversationBalance,
  forSaleAt,
  fundFolder,
  payForPack,
  redeemPacks,
  refillStock,
  startConversation,
  startFolder,
  startMarketProfile,
  stockAt,
  withStock,
} from '../inside/index.ts'
import { atHost, changeKept, readKept } from '../inside/credits.ts'
import { sizeFor } from '../inside/stock.ts'
import { type Hosts, type Stripe, startHosts, startStripe } from './host.ts'
import { checkEverySent, memoryKeeper, newMain, noSignatures, reachOf } from './world.ts'

/** A credit, in the millionths a balance counts. */
const CREDIT = 1_000_000
const HOUR = 3_600_000
/** The app origin a payment's page sends the person back to. */
const APP = 'https://app.example'

let stripe: Stripe
let hosts: Hosts
let plain: Hosts
let host: string
/** What a piece is worth at the host, in millionths of a credit. */
let piece: number
before(async () => {
  stripe = await startStripe()
  hosts = await startHosts(1, [], [], { stripe, app: APP })
  plain = await startHosts(1)
  host = hosts.origins[0]!
  piece = (await forSaleAt(host))!.piece
})
after(async () => {
  await hosts.stop()
  await plain.stop()
  await stripe.close()
})
afterEach(checkEverySent)

/** A person: their seed, their Profiles folder started at the host with `credits` from a gift, and a keeper holding nothing yet. */
async function person(credits = 10) {
  const seed = newSeed()
  const main = await newMain('', seed)
  await hosts.gift(folderIdOf(main.publicKey), credits, [host])
  await startFolder(main, '', { hosts: [host] })
  return { seed, main, keeper: memoryKeeper() }
}

/** What the next refill buys, from the Profiles folder's balance and the stock as they are now: up to the stock's size, half of the two together (sizeFor), as many as the balance pays for. */
async function nextBuy(p: { seed: Uint8Array; main: Awaited<ReturnType<typeof newMain>>; keeper: ReturnType<typeof memoryKeeper> }): Promise<number> {
  const pays = Math.floor((await balanceOf(p.main, host)) / piece)
  const pieces = (await stockAt(p.seed, p.keeper, host)).pieces
  return Math.max(0, Math.min(pays, sizeFor(pays, pieces) - pieces))
}

/** A person whose first stock is bought: `size` pieces, half of what their gift left once their Profiles folder started. */
async function stocked() {
  const p = await person()
  const size = await nextBuy(p)
  assert.ok(size > MIN_SIZE && size < MAX_SIZE, `a gift of 10 credits: a first stock of ${size}`)
  assert.deepEqual(await refillStock(p.seed, p.keeper, host), { bought: size })
  return { ...p, size }
}

const pathOf = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : String(input)).pathname

/** A reach whose answers to `path` are `answer`'s, given the host's own. */
const answering = (path: string, answer: (res: Response) => Response | Promise<Response>, through: Reach = {}): Reach => ({
  ...through,
  fetch: async (input, init) => {
    const res = await (through.fetch ?? fetch)(input, init)
    return pathOf(input) === path ? answer(res) : res
  },
})

/** A reach that answers `path` itself, with `answer`, the host never asked. */
const instead = (path: string, answer: () => Response): Reach => ({
  fetch: (input, init) => (pathOf(input) === path ? Promise.resolve(answer()) : fetch(input, init)),
})

/** A reach whose `nth` POST to `path`, from 1, fails on the way: before the host gets it, or once it answered. */
const losing = (path: string, nth: number, when: 'before' | 'after'): Reach => {
  let seen = 0
  return {
    fetch: async (input, init) => {
      const lost = pathOf(input) === path && init?.method === 'POST' && ++seen === nth
      if (lost && when === 'before') throw new TypeError('lost on the way')
      const res = await fetch(input, init)
      if (lost) throw new TypeError('the answer was lost on the way')
      return res
    },
  }
}

const isBad = (err: unknown) => err instanceof HostSaid && err.code === BAD_ANSWER

test('what a host sells, from its own directory: its packs and their prices, a piece’s worth, its rates; a host that sells no packs says not_for_sale, and nothing is kept', async () => {
  const sells = await forSaleAt(host)
  assert.deepEqual(sells?.packs, [
    { credits: 500, price: { amount: 500, currency: 'usd' } },
    { credits: 2500, price: { amount: 2500, currency: 'usd' } },
  ])
  assert.equal(sells?.piece, CREDIT / 20, 'twenty pieces a credit')
  assert.ok(sells?.unit)
  assert.ok(sells!.rates.entry > 0 && sells!.rates.item > 0 && sells!.rates.file > 0, 'each write charged by its size')

  const at = plain.origins[0]!
  assert.deepEqual((await forSaleAt(at))?.packs, [], 'pieces, but no packs')
  const keeper = memoryKeeper()
  await assert.rejects(payForPack(newSeed(), keeper, at, 500, `${APP}/#/credits`), (err) => err instanceof HostSaid && err.code === 'not_for_sale')
  assert.deepEqual(keeper.given, [], 'nothing kept')
})

test('a pack: its payment kept before Stripe’s page opens, the page closed before coming back, redeemed at the next start, once; then the first stock is bought', async () => {
  const p = await person()
  const url = await payForPack(p.seed, p.keeper, host, 500, `${APP}/#/credits`)
  const payment = url.split('/').pop()!
  const session = stripe.sessions.get(payment)!
  assert.equal(session.url, url)
  assert.equal(session.metadata.folder, folderIdOf(p.main.publicKey), 'for the Profiles folder')
  assert.equal((await stockAt(p.seed, p.keeper, host)).payments, 1, 'kept before the page is given')

  // The page closed: only the locked text survives, and the next start opens it.
  const reopened = memoryKeeper(p.keeper.text)
  assert.deepEqual(await redeemPacks(p.seed, reopened), {}, 'not paid yet')
  assert.equal((await stockAt(p.seed, reopened, host)).payments, 1, 'still kept')

  stripe.pay(payment)
  const before = await balanceOf(p.main, host)
  assert.deepEqual(await redeemPacks(p.seed, reopened), { [host]: 500 * CREDIT })
  assert.equal(await balanceOf(p.main, host), before + 500 * CREDIT)
  assert.equal((await stockAt(p.seed, reopened, host)).payments, 0)
  assert.deepEqual(await redeemPacks(p.seed, reopened), {}, 'nothing left to redeem')
  assert.deepEqual(await redeemPacks(p.seed, p.keeper), {}, 'an older copy still holding it: redeemed before, it adds nothing, and is dropped')
  assert.equal((await stockAt(p.seed, p.keeper, host)).payments, 0)
  assert.equal(await balanceOf(p.main, host), before + 500 * CREDIT, 'added once')

  assert.equal((await stockAt(p.seed, reopened, host)).refill, 0, 'a stock never bought is due at once')
  assert.deepEqual(await refillStock(p.seed, reopened, host), { bought: MAX_SIZE }, 'half of 510 credits is more than the largest stock')
  assert.equal(await balanceOf(p.main, host), before + 500 * CREDIT - MAX_SIZE * piece)
})

test('a paid payment stays kept through any answer but the host’s word: a wrong answer, a request that failed, a host or Stripe failing; one whose page expired unpaid is dropped', async () => {
  const p = await person()
  const url = await payForPack(p.seed, p.keeper, host, 500, `${APP}/#/credits`)
  stripe.pay(url.split('/').pop()!)
  const before = await balanceOf(p.main, host)
  const payments = async () => (await stockAt(p.seed, p.keeper, host)).payments

  await assert.rejects(redeemPacks(p.seed, p.keeper, instead('/credits/redeem', () => Response.json({ added: 0 }))), isBad)
  assert.equal(await payments(), 1, 'a wrong answer: still kept')
  await assert.rejects(redeemPacks(p.seed, p.keeper, losing('/credits/redeem', 1, 'before')), TypeError)
  assert.equal(await payments(), 1, 'a request that failed on the way: still kept, given as it is')
  await assert.rejects(redeemPacks(p.seed, p.keeper, instead('/credits/redeem', () => new Response('busy', { status: 503 }))), (err) => err instanceof HostSaid && err.status === 503)
  assert.equal(await payments(), 1, 'a host that failed: still kept, given as it is, never as 0 credits')
  stripe.fail(true)
  try {
    await assert.rejects(redeemPacks(p.seed, p.keeper), (err) => err instanceof HostSaid && err.code === 'payment_unavailable')
  } finally {
    stripe.fail(false)
  }
  assert.equal(await payments(), 1, 'Stripe failing: still kept')
  assert.equal(await balanceOf(p.main, host), before, 'nothing added yet')

  assert.deepEqual(await redeemPacks(p.seed, p.keeper), { [host]: 500 * CREDIT })
  assert.equal(await payments(), 0)

  const expired = await payForPack(p.seed, p.keeper, host, 500, `${APP}/#/credits`)
  stripe.expire(expired.split('/').pop()!)
  assert.deepEqual(await redeemPacks(p.seed, p.keeper), {})
  assert.equal(await payments(), 0, 'its page expired unpaid: dropped')
})

test('a payment’s id is kept only in Stripe’s form, and taken back out when its page is no https page', async () => {
  const p = await person()
  const wrongId = answering('/credits/payment', () => Response.json({ payment: 'not-a-payment', url: 'https://checkout.stripe.com/c/pay/x' }))
  await assert.rejects(payForPack(p.seed, p.keeper, host, 500, `${APP}/#/credits`, wrongId), isBad)
  assert.deepEqual(p.keeper.given, [], 'nothing kept')

  const plainPage = answering('/credits/payment', async (res) => Response.json({ ...((await res.json()) as object), url: 'http://pay.example/abc' }))
  await assert.rejects(payForPack(p.seed, p.keeper, host, 500, `${APP}/#/credits`, plainPage), isBad)
  assert.equal(p.keeper.given.length, 2, 'kept, then taken back out')
  assert.equal((await stockAt(p.seed, p.keeper, host)).payments, 0)
})

test('a buy whose answer was lost is sent again, the same buy: the pieces arrive and the Profiles folder’s balance fell once', async () => {
  const p = await person()
  const start = await balanceOf(p.main, host)
  const size = await nextBuy(p)
  const buys: string[] = []
  const noting = (drop: boolean): Reach => ({
    fetch: async (input, init) => {
      const buy = pathOf(input) === '/credits/buy'
      if (buy) buys.push(JSON.parse(String(init?.body)).request)
      const res = await fetch(input, init)
      if (buy && drop) throw new TypeError('the answer was lost on the way')
      return res
    },
  })
  await assert.rejects(refillStock(p.seed, p.keeper, host, noting(true)), TypeError)
  assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: 0, size, refill: 0, buying: 1, payments: 0 })
  assert.equal(await balanceOf(p.main, host), start - size * piece, 'the host was paid')

  assert.deepEqual(await refillStock(p.seed, p.keeper, host, noting(false)), { bought: size })
  assert.equal(buys.length, 2)
  assert.equal(buys[0], buys[1], 'the same buy')
  assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: size, size, refill: null, buying: 0, payments: 0 }, 'at its size: no new buy beside the one sent again')
  assert.equal(await balanceOf(p.main, host), start - size * piece, 'paid once')
})

test('a buy the host was paid for stays kept through a 4xx that is not the host’s word, a gateway’s 429, 404 or 403 page, even one in JSON; sent again, its pieces arrive, paid once', async () => {
  const p = await person()
  const start = await balanceOf(p.main, host)
  const size = await nextBuy(p)
  await assert.rejects(refillStock(p.seed, p.keeper, host, losing('/credits/buy', 1, 'after')), TypeError)
  assert.equal(await balanceOf(p.main, host), start - size * piece, 'the host was paid, and its answer lost')

  const pages = [new Response('Too many requests', { status: 429 }), new Response('<h1>Not found</h1>', { status: 404, headers: { 'content-type': 'text/html' } }), Response.json({ message: 'Forbidden' }, { status: 403 })]
  for (const page of pages) {
    await assert.rejects(refillStock(p.seed, p.keeper, host, instead('/credits/buy', () => page)), (err) => err instanceof HostSaid && err.status === page.status && err.code === undefined)
    assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: 0, size, refill: 0, buying: 1, payments: 0 }, `${page.status} with no code of the host's: the buy stays kept`)
  }

  assert.deepEqual(await refillStock(p.seed, p.keeper, host), { bought: size }, 'the same buy, sent again: the host gives its pieces')
  assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: size, size, refill: null, buying: 0, payments: 0 })
  assert.equal(await balanceOf(p.main, host), start - size * piece, 'paid once')
})

test('a low balance buys fewer pieces, then none while it pays for none, and buying goes on once credits come in; a buy the host refuses took nothing and is dropped', async () => {
  const seed = newSeed()
  const main = await newMain('', seed)
  const keeper = memoryKeeper()
  await assert.rejects(refillStock(seed, keeper, host), NotStarted)
  assert.deepEqual(keeper.given, [], 'a buy before the Profiles folder starts: nothing kept')

  await hosts.gift(folderIdOf(main.publicKey), 1, [host])
  await startFolder(main, '', { hosts: [host] })
  let now = Date.now()
  const { reach } = reachOf(() => now)
  const affords = Math.floor((await balanceOf(main, host)) / piece)
  assert.ok(affords > 5 && affords < MIN_SIZE, `the balance pays for ${affords}`)
  assert.deepEqual(await refillStock(seed, keeper, host, reach), { bought: affords }, 'fewer than the smallest stock: what the balance pays for')
  assert.equal((await stockAt(seed, keeper, host)).size, MIN_SIZE)
  assert.ok((await balanceOf(main, host)) < piece)

  await fundFolder(seed, keeper, 'shop/low', { [host]: affords - 5 }, reach)
  now = (await stockAt(seed, keeper, host)).refill!
  assert.deepEqual(await refillStock(seed, keeper, host, reach), { bought: 0 }, 'none: the balance pays for none')
  assert.equal((await stockAt(seed, keeper, host)).refill, now, 'still due, to try again')

  const start = await balanceOf(main, host)
  const lying = answering('/credits/balance', () => Response.json({ balance: 100 * CREDIT }), reach)
  await assert.rejects(refillStock(seed, keeper, host, lying), (err) => err instanceof HostSaid && err.code === 'not_paid')
  assert.equal((await stockAt(seed, keeper, host)).buying, 0, 'refused: dropped, the next refill makes a new one')
  assert.equal(await balanceOf(main, host), start, 'nothing taken')

  await hosts.gift(folderIdOf(main.publicKey), 1, [host])
  assert.deepEqual(await refillStock(seed, keeper, host, reach), { bought: MIN_SIZE - 5 }, 'credits came in: buying goes on, up to the smallest stock')
})

test('the stock refills only when due, once down to half its size, at a random time within the hour after the spend that ran it low, never in the step that spends; a refill sets its size again from what the Profiles folder holds; a host’s address in any form is the same stock', async () => {
  const p = await stocked()
  let now = Date.now()
  const { reach, sent } = reachOf(() => now)
  const buys = () => sent.filter((r) => r.path === '/credits/buy').length
  const half = Math.floor(p.size / 2)

  assert.deepEqual(await refillStock(p.seed, p.keeper, host, reach), { bought: 0 }, 'above half its size: not due')
  await fundFolder(p.seed, p.keeper, 'shop/one', { [host]: p.size - half - 1 }, reach)
  assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: half + 1, size: p.size, refill: null, buying: 0, payments: 0 }, 'above half its size: not due')

  await fundFolder(p.seed, p.keeper, 'shop/one', { [`${host}/`]: 1 }, reach)
  const due = (await stockAt(p.seed, p.keeper, host)).refill!
  assert.ok(due >= now && due < now + HOUR, 'down to half its size: due within the hour')
  assert.ok(sent.some((r) => r.path === '/credits/spend'))
  assert.equal(buys(), 0, 'the step that ran it low bought nothing')

  now = due - 1
  assert.deepEqual(await refillStock(p.seed, p.keeper, host, reach), { bought: 0 }, 'not yet due')
  assert.equal(buys(), 0)
  now = due
  const size = sizeFor(Math.floor((await balanceOf(p.main, host)) / piece), half)
  assert.ok(size < p.size, `the Profiles folder holds less now: a stock of ${size}`)
  assert.deepEqual(await refillStock(p.seed, p.keeper, `${host.toUpperCase()}/`, reach), { bought: size - half }, 'due: back up to its size')
  assert.deepEqual(await stockAt(p.seed, p.keeper, `${host}/`), { pieces: size, size, refill: null, buying: 0, payments: 0 })
  assert.deepEqual(Object.keys(await readKept(p.seed, p.keeper)), [host], 'kept under its one form')
})

test('a market profile is tried first, and funded only when its host refuses it for lack of credits, with the pieces its price needs at the host’s rates; a second try funds nothing twice', async () => {
  const p = await stocked()
  const label = 'market/one'
  const main = await newMain(label, p.seed)
  const { reach, sent } = reachOf()
  const started = await startMarketProfile(p.seed, p.keeper, label, [host], noSignatures([host]), reach)
  const writes = sent.flatMap((r, i) => (r.path === '/v1/entries' && r.method === 'POST' ? [i] : []))
  const spends = sent.flatMap((r, i) => (r.path === '/credits/spend' ? [i] : []))
  assert.equal(writes.length, 2, 'tried, then started')
  assert.ok(spends.length > 0 && writes[0]! < spends[0]! && spends.at(-1)! < writes[1]!, 'funded between the try and the start')

  // What the host's rates say its first profile entry costs, in pieces, rounded up: the fewest that pay it.
  const size = sent[writes[0]!]!.body!.length
  const needs = Math.ceil(priceOf(size, (await forSaleAt(host))!.rates.entry) / piece)
  assert.deepEqual(started.funded, { [host]: needs * piece })
  assert.equal(spends.length, needs, 'one piece a request')
  assert.equal((await stockAt(p.seed, p.keeper, host)).pieces, p.size - needs)
  const cost = needs * piece - (await balanceOf(main, host))
  assert.ok(cost > (needs - 1) * piece && cost <= needs * piece, `a first profile entry cost ${cost} millionths, ${needs} pieces`)

  const again = await startMarketProfile(p.seed, p.keeper, label, [host], noSignatures([host]), reach)
  assert.deepEqual([again.profile.id, again.app.id, again.funded], [started.profile.id, started.app.id, {}], 'started before: given back, nothing spent')
  assert.equal((await stockAt(p.seed, p.keeper, host)).pieces, p.size - needs)

  // The start after the funding, its answer lost though the host took it: the second try finds it started.
  await assert.rejects(startMarketProfile(p.seed, p.keeper, 'market/two', [host], noSignatures([host]), losing('/v1/entries', 2, 'after')), NotTaken)
  assert.deepEqual((await startMarketProfile(p.seed, p.keeper, 'market/two', [host], noSignatures([host]), reach)).funded, {}, 'funded once')
  assert.equal((await stockAt(p.seed, p.keeper, host)).pieces, p.size - 2 * needs)

  // The start after the funding never reached the host: the second try starts it from what the first funded.
  const third = await newMain('market/three', p.seed)
  await assert.rejects(startMarketProfile(p.seed, p.keeper, 'market/three', [host], noSignatures([host]), losing('/v1/entries', 2, 'before')), NotTaken)
  assert.deepEqual((await startMarketProfile(p.seed, p.keeper, 'market/three', [host], noSignatures([host]), reach)).funded, {}, 'funded once')
  const left = await balanceOf(third, host)
  assert.ok(left >= 0 && left < piece, `its funding, less its first profile entry: ${left}`)
  assert.equal((await stockAt(p.seed, p.keeper, host)).pieces, p.size - 3 * needs)

  // A folder whose balance pays its start already: taken as it is, nothing spent.
  const fourth = await newMain('market/four', p.seed)
  await hosts.gift(folderIdOf(fourth.publicKey), 1, [host])
  const spent = sent.filter((r) => r.path === '/credits/spend').length
  assert.deepEqual((await startMarketProfile(p.seed, p.keeper, 'market/four', [host], noSignatures([host]), reach)).funded, {})
  assert.equal(sent.filter((r) => r.path === '/credits/spend').length, spent)

  await closeFolder(third, [host], reach)
  await assert.rejects(startMarketProfile(p.seed, p.keeper, 'market/three', [host], noSignatures([host]), reach), AlreadyStarted, 'a closed folder is started again, not started')
})

test('a market profile’s label and hosts are checked before anything is sent; with too few pieces in the stock it is not funded or started: NeedsPieces, nothing spent', async () => {
  const p = await person()
  const { reach, sent } = reachOf()
  for (const [label, at] of [
    ['', [host]],
    ['market/\uD800', [host]],
    ['market/ok', []],
    ['market/ok', ['not a host']],
    ['market/ok', Array.from({ length: 9 }, (_, i) => `https://h${i}.example`)],
  ] as const) {
    assert.throws(() => startMarketProfile(p.seed, p.keeper, label, at, noSignatures([host]), reach), Error, `${JSON.stringify(label)} at ${at.length} hosts`)
  }
  assert.equal(sent.length, 0, 'nothing sent')

  await newMain('market/short', p.seed)
  await assert.rejects(startMarketProfile(p.seed, p.keeper, 'market/short', [host], noSignatures([host]), reach), (err) => err instanceof NeedsPieces && err.missing[host]! > 0)
  assert.ok(!sent.some((r) => r.path === '/credits/spend'), 'nothing spent')
  assert.equal(sent.filter((r) => r.path === '/v1/entries').length, 1, 'the try, refused')
})

test('pieces from the stock pay for a conversation, and its balance is read by its address', async () => {
  const p = await stocked()
  const mine = await startMarketProfile(p.seed, p.keeper, 'tutoring/student', [host], noSignatures([host]))
  const tutorMain = await newMain('tutoring/tutor')
  await hosts.gift(folderIdOf(tutorMain.publicKey), 10, [host])
  const tutor = await startFolder(tutorMain, 'tutoring/tutor', { hosts: [host] })

  const before = (await stockAt(p.seed, p.keeper, host)).pieces
  const { conversation } = await withStock(p.seed, p.keeper, (pieces, reach) =>
    startConversation({ ...mine.app, hosts: [host] }, { folder: tutor.app.folder, hosts: [host] }, { text: 'Thursday at 5?' }, pieces, reach),
  )
  assert.equal((await stockAt(p.seed, p.keeper, host)).pieces, before - 3, 'one for its balance, one for each knock')

  const balance = await conversationBalance(conversation)
  assert.ok(Number.isSafeInteger(balance) && balance >= 0 && balance < piece)
  for (const lie of [undefined, -1, 1.5, 'lots']) {
    const lying = answering('/credits/balance', () => Response.json(lie === undefined ? {} : { balance: lie }))
    await assert.rejects(conversationBalance(conversation, lying), isBad, `a balance of ${JSON.stringify(lie)}`)
  }
})

test('two changes at once lose nothing: both kept; and a step that spends takes out only its own pieces, keeping what another page kept meanwhile', async () => {
  const p = await stocked()
  await Promise.all(
    ['cs_test_one', 'cs_test_two'].map((payment) =>
      changeKept(p.seed, p.keeper, (k) => {
        const h = atHost(k, host)
        h.payments = [...(h.payments ?? []), payment]
      }),
    ),
  )
  assert.deepEqual((await readKept(p.seed, p.keeper))[host]!.payments, ['cs_test_one', 'cs_test_two'])

  await withStock(p.seed, p.keeper, async (pieces) => {
    pieces[host]!.shift()
    // Another page, meanwhile: a payment kept, and a piece bought.
    await changeKept(p.seed, p.keeper, (k) => {
      const h = atHost(k, host)
      h.payments = [...h.payments!, 'cs_test_three']
      h.pieces = [...h.pieces, 'another-page-piece']
    })
  })
  const kept = (await readKept(p.seed, p.keeper))[host]!
  assert.deepEqual(kept.payments, ['cs_test_one', 'cs_test_two', 'cs_test_three'])
  assert.equal(kept.pieces.length, p.size, 'one taken by the step, one kept by the other page')
  assert.ok(kept.pieces.includes('another-page-piece'))
})

test('nothing the credits part keeps holds a piece, a buy or a payment in the clear, and another seed opens none of it', async () => {
  const p = await person()
  const size = await nextBuy(p)
  await payForPack(p.seed, p.keeper, host, 500, `${APP}/#/credits`)
  await assert.rejects(refillStock(p.seed, p.keeper, host, losing('/credits/buy', 1, 'after')), TypeError)
  const buying = (await readKept(p.seed, p.keeper))[host]!
  await refillStock(p.seed, p.keeper, host)
  const kept = (await readKept(p.seed, p.keeper))[host]!

  const pending = buying.buying![0]!
  const secrets = [...kept.pieces, ...buying.payments!, pending.request, ...pending.blinds.flatMap((b) => [b.nonce, b.inverse])]
  assert.equal(secrets.length, size + 1 + 1 + 2 * size)
  assert.ok(p.keeper.given.length >= 3, 'kept at each change')
  for (const text of p.keeper.given) {
    const bytes = new TextDecoder('latin1').decode(base64urlnopad.decode(text))
    for (const secret of secrets) assert.ok(!text.includes(secret) && !bytes.includes(secret), 'nothing in the clear')
  }
  await assert.rejects(stockAt(newSeed(), p.keeper, host), NotOpened)
  const text = p.keeper.text!
  const middle = text.length >> 1
  const changed = text.slice(0, middle) + (text[middle] === 'A' ? 'B' : 'A') + text.slice(middle + 1)
  await assert.rejects(stockAt(p.seed, memoryKeeper(changed), host), NotOpened)
})

test('only an answer the host gave with 200 in the wrong form is bad_answer: a buy’s pieces that do not check, or none, the buy dropped; a directory; a spend’s added; any other failure is given as it is', async () => {
  const p = await person()
  const start = await balanceOf(p.main, host)
  const first = await nextBuy(p)
  const flipped = answering('/credits/buy', async (res) => {
    const bytes = new Uint8Array(await res.arrayBuffer())
    bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 1
    return new Response(bytes, { status: res.status, headers: res.headers })
  })
  await assert.rejects(refillStock(p.seed, p.keeper, host, flipped), isBad)
  assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: 0, size: first, refill: 0, buying: 0, payments: 0 }, 'dropped: the same buy gets the same answer')
  const second = await nextBuy(p)
  const empty = answering('/credits/buy', () => new Response(new Uint8Array(0)))
  await assert.rejects(refillStock(p.seed, p.keeper, host, empty), isBad)
  assert.equal((await stockAt(p.seed, p.keeper, host)).buying, 0, 'an answer with no pieces: dropped, never sent again')
  const third = await nextBuy(p)
  assert.deepEqual(await refillStock(p.seed, p.keeper, host), { bought: third }, 'a new buy')
  assert.equal(await balanceOf(p.main, host), start - (first + second + third) * piece, 'each buy the host answered was paid')

  const directory = '/.well-known/private-token-issuer-directory'
  await assert.rejects(forSaleAt(host, answering(directory, () => Response.json({}))), isBad)
  await assert.rejects(forSaleAt(host, answering(directory, () => new Response('down', { status: 500 }))), (err) => err instanceof Error && !isBad(err), 'a host that failed')
  const cut = answering(directory, (res) => new Response(new ReadableStream({ start: (c) => c.error(new TypeError('cut off')) }), { status: res.status, headers: res.headers }))
  await assert.rejects(forSaleAt(host, cut), (err) => err instanceof TypeError, 'an answer cut off on the way')

  const lying = answering('/credits/spend', () => Response.json({ added: 'lots' }))
  await assert.rejects(fundFolder(p.seed, p.keeper, 'shop/two', { [host]: 1 }, lying), isBad)
  assert.equal((await stockAt(p.seed, p.keeper, host)).pieces, third - 1, 'the host took the piece: it left the stock')
})
