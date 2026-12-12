// The credits part (inside/credits.ts, stock.ts, packs.ts, funding.ts), against the host on loopback
// (test/host.ts) selling packs through its own Stripe client and its own stand-in for Stripe: what a
// host sells, and a host that sells none; a pack paid for, its page closed before coming back, and
// redeemed at the next start, once, then the first stock bought; a buy whose answer was lost sent
// again and paid once; a buy refused short of credits dropped; the stock refilled only when due,
// never in the step that spends; a market profile started on pieces alone, and a second try
// finishing what the first left; pieces from the stock paying for a conversation, and its balance;
// nothing kept in the clear, and nothing kept opening with another seed; and every answer the inside
// cannot use refused as bad_answer. After each test, every profile entry the inside sent goes through
// the standard's own checks (test/world.ts, checkEverySent).

import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { folderIdOf } from '@foundationforest/hosts'
import { newSeed } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import {
  AlreadyStarted,
  BAD_ANSWER,
  HostSaid,
  NeedsPieces,
  NotOpened,
  NotStarted,
  NotTaken,
  type Reach,
  START_PIECES,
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
import { opened } from '../inside/credits.ts'
import { type Hosts, type Stripe, startHosts, startStripe } from './host.ts'
import { checkEverySent, newMain, reachOf } from './world.ts'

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

/** A keeper in memory, as a page's storage is: the text it holds, and every text it was given. */
function memoryKeeper(text: string | null = null) {
  const given: string[] = []
  return {
    given,
    get text() {
      return text
    },
    kept: () => text,
    keep: (next: string) => {
      text = next
      given.push(next)
    },
  }
}

/** A person: their seed, their Profiles folder started at the host with `credits` from a gift, and a keeper holding nothing yet. */
async function person(credits = 10) {
  const seed = newSeed()
  const main = await newMain('', seed)
  await hosts.gift(folderIdOf(main.publicKey), credits, [host])
  await startFolder(main, '', { hosts: [host] })
  return { seed, main, keeper: memoryKeeper() }
}

/** A person whose stock is bought: full. */
async function stocked() {
  const p = await person()
  assert.deepEqual(await refillStock(p.seed, p.keeper, host), { bought: 20 })
  return p
}

/** A reach whose answers to `path` are `answer`'s, given the host's own. */
const answering = (path: string, answer: (res: Response) => Response | Promise<Response>, through: Reach = {}): Reach => ({
  ...through,
  fetch: async (input, init) => {
    const res = await (through.fetch ?? fetch)(input, init)
    return new URL(String(input)).pathname === path ? answer(res) : res
  },
})

const isBad = (err: unknown) => err instanceof HostSaid && err.code === BAD_ANSWER

test('what a host sells, from its own directory: its packs and their prices, a piece’s worth; a host that sells no packs says not_for_sale, and nothing is kept', async () => {
  const sells = await forSaleAt(host)
  assert.deepEqual(sells?.packs, [
    { credits: 500, price: { amount: 500, currency: 'usd' } },
    { credits: 2500, price: { amount: 2500, currency: 'usd' } },
  ])
  assert.equal(sells?.piece, CREDIT / 20, 'twenty pieces a credit')
  assert.ok(sells?.unit)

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
  assert.deepEqual(await redeemPacks(p.seed, reopened), { [host]: 0 }, 'not paid yet')
  assert.equal((await stockAt(p.seed, reopened, host)).payments, 1, 'still kept')

  stripe.pay(payment)
  const before = await balanceOf(p.main, host)
  assert.deepEqual(await redeemPacks(p.seed, reopened), { [host]: 500 * CREDIT })
  assert.equal(await balanceOf(p.main, host), before + 500 * CREDIT)
  assert.equal((await stockAt(p.seed, reopened, host)).payments, 0)
  assert.deepEqual(await redeemPacks(p.seed, reopened), {}, 'nothing left to redeem')
  assert.deepEqual(await redeemPacks(p.seed, p.keeper), { [host]: 0 }, 'an older copy still holding it: redeemed before, it adds nothing, and is dropped')
  assert.equal((await stockAt(p.seed, p.keeper, host)).payments, 0)
  assert.equal(await balanceOf(p.main, host), before + 500 * CREDIT, 'added once')

  assert.equal((await stockAt(p.seed, reopened, host)).refill, 0, 'a stock never bought is due at once')
  assert.deepEqual(await refillStock(p.seed, reopened, host), { bought: 20 })
  assert.equal(await balanceOf(p.main, host), before + 500 * CREDIT - 20 * piece)
})

test('a buy whose answer was lost is sent again, the same buy: the pieces arrive and the Profiles folder’s balance fell once', async () => {
  const p = await person()
  const start = await balanceOf(p.main, host)
  const buys: string[] = []
  const noting = (drop: boolean): Reach => ({
    fetch: async (input, init) => {
      const buy = new URL(String(input)).pathname === '/credits/buy'
      if (buy) buys.push(JSON.parse(String(init?.body)).request)
      const res = await fetch(input, init)
      if (buy && drop) throw new TypeError('the answer was lost on the way')
      return res
    },
  })
  await assert.rejects(refillStock(p.seed, p.keeper, host, noting(true)), TypeError)
  assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: 0, refill: 0, buying: true, payments: 0 })
  assert.equal(await balanceOf(p.main, host), start - 20 * piece, 'the host was paid')

  assert.deepEqual(await refillStock(p.seed, p.keeper, host, noting(false)), { bought: 20 })
  assert.equal(buys.length, 2)
  assert.equal(buys[0], buys[1], 'the same buy')
  assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: 20, refill: null, buying: false, payments: 0 })
  assert.equal(await balanceOf(p.main, host), start - 20 * piece, 'paid once')
})

test('a buy the host refuses, short of credits, took nothing and is dropped; a buy before the Profiles folder starts sends nothing', async () => {
  const seed = newSeed()
  const main = await newMain('', seed)
  const keeper = memoryKeeper()
  await assert.rejects(refillStock(seed, keeper, host), NotStarted)
  assert.deepEqual(keeper.given, [], 'nothing kept')

  await hosts.gift(folderIdOf(main.publicKey), 1, [host])
  await startFolder(main, '', { hosts: [host] })
  const start = await balanceOf(main, host)
  assert.ok(start < 20 * piece)
  await assert.rejects(refillStock(seed, keeper, host), (err) => err instanceof HostSaid && err.code === 'not_paid')
  assert.equal((await stockAt(seed, keeper, host)).buying, false, 'dropped: the next refill makes a new one')
  assert.equal(await balanceOf(main, host), start, 'nothing taken')
})

test('the stock refills only when due, at a random time within the hour after the spend that ran it low, never in the step that spends', async () => {
  const p = await stocked()
  let now = Date.now()
  const { reach, sent } = reachOf(() => now)
  const buys = () => sent.filter((r) => r.path === '/credits/buy').length

  assert.deepEqual(await refillStock(p.seed, p.keeper, host, reach), { bought: 0 }, 'full: not due')
  await fundFolder(p.seed, p.keeper, 'shop/one', [host], 14, reach)
  assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: 6, refill: null, buying: false, payments: 0 }, 'above five: not due')

  await fundFolder(p.seed, p.keeper, 'shop/one', [host], 1, reach)
  const due = (await stockAt(p.seed, p.keeper, host)).refill!
  assert.ok(due >= now && due < now + HOUR, 'down to five: due within the hour')
  assert.ok(sent.some((r) => r.path === '/credits/spend'))
  assert.equal(buys(), 0, 'the step that ran it low bought nothing')

  now = due - 1
  assert.deepEqual(await refillStock(p.seed, p.keeper, host, reach), { bought: 0 }, 'not yet due')
  assert.equal(buys(), 0)
  now = due
  assert.deepEqual(await refillStock(p.seed, p.keeper, host, reach), { bought: 15 }, 'due: up to twenty')
  assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: 20, refill: null, buying: false, payments: 0 })
})

test('a market profile starts on pieces alone, funded before its first profile entry; a second try finishes what the first left', async () => {
  const p = await stocked()
  const label = 'market/one'
  const main = await newMain(label, p.seed)
  const { reach, sent } = reachOf()
  const started = await startMarketProfile(p.seed, p.keeper, label, [host], reach)
  assert.deepEqual(started.funded, { [host]: START_PIECES * piece })
  const firstSpend = sent.findIndex((r) => r.path === '/credits/spend')
  const firstWrite = sent.findIndex((r) => r.path === '/v1/entries' && r.method === 'POST')
  assert.ok(firstSpend >= 0 && firstSpend < firstWrite, 'funded before its first profile entry is sent')
  assert.equal((await stockAt(p.seed, p.keeper, host)).pieces, 20 - START_PIECES)

  // What its first profile entry cost, from a folder that held no credits before: START_PIECES is the fewest that pay it.
  const cost = START_PIECES * piece - (await balanceOf(main, host))
  assert.ok(cost > (START_PIECES - 1) * piece && cost <= START_PIECES * piece, `a first profile entry cost ${cost} millionths`)

  const again = await startMarketProfile(p.seed, p.keeper, label, [host], reach)
  assert.deepEqual([again.profile.id, again.app.id, again.funded], [started.profile.id, started.app.id, {}], 'started before: given back, nothing spent')
  assert.equal((await stockAt(p.seed, p.keeper, host)).pieces, 20 - START_PIECES)

  // A first try whose start never reached the host: funded, not started. The second funds again and starts.
  const second = 'market/two'
  const secondMain = await newMain(second, p.seed)
  const lost: Reach = {
    fetch: (input, init) => (new URL(String(input)).pathname === '/v1/entries' && init?.method === 'POST' ? Promise.reject(new TypeError('lost')) : fetch(input, init)),
  }
  await assert.rejects(startMarketProfile(p.seed, p.keeper, second, [host], lost), NotTaken)
  assert.equal((await stockAt(p.seed, p.keeper, host)).pieces, 20 - 2 * START_PIECES)
  const finished = await startMarketProfile(p.seed, p.keeper, second, [host], reach)
  assert.deepEqual(finished.funded, { [host]: START_PIECES * piece })
  assert.equal(await balanceOf(secondMain, host), 2 * START_PIECES * piece - cost, 'the first try’s pieces stay in its balance')

  await closeFolder(secondMain, [host], reach)
  await assert.rejects(startMarketProfile(p.seed, p.keeper, second, [host], reach), AlreadyStarted, 'a closed folder is started again, not started')
})

test('a market profile with too few pieces in the stock is not funded or started: NeedsPieces, nothing sent', async () => {
  const p = await person()
  const { reach, sent } = reachOf()
  await assert.rejects(startMarketProfile(p.seed, p.keeper, 'market/short', [host], reach), (err) => err instanceof NeedsPieces && err.missing[host] === START_PIECES)
  assert.ok(!sent.some((r) => r.path === '/credits/spend' || r.path === '/v1/entries'), 'nothing spent or written')
})

test('pieces from the stock pay for a conversation, and its balance is read by its address', async () => {
  const p = await stocked()
  const mine = await startMarketProfile(p.seed, p.keeper, 'tutoring/student', [host])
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

test('nothing the credits part keeps holds a piece, a buy or a payment in the clear, and another seed opens none of it', async () => {
  const p = await person()
  await payForPack(p.seed, p.keeper, host, 500, `${APP}/#/credits`)
  const lost = answering('/credits/buy', () => Promise.reject(new TypeError('lost')))
  await assert.rejects(refillStock(p.seed, p.keeper, host, lost), TypeError)
  const buying = (await opened(p.seed, p.keeper)).kept[host]!
  await refillStock(p.seed, p.keeper, host)
  const kept = (await opened(p.seed, p.keeper)).kept[host]!

  const secrets = [...kept.pieces, ...buying.payments!, buying.buying!.request, ...buying.buying!.blinds.flatMap((b) => [b.nonce, b.inverse])]
  assert.equal(secrets.length, 20 + 1 + 1 + 2 * 20)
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

test('an answer the inside cannot use is bad_answer: a buy’s pieces that do not check, its buy kept to send again; a directory; a spend’s or a redeem’s added; a payment’s page', async () => {
  const p = await person()
  const start = await balanceOf(p.main, host)
  const flipped = answering('/credits/buy', async (res) => {
    const bytes = new Uint8Array(await res.arrayBuffer())
    bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 1
    return new Response(bytes, { status: res.status, headers: res.headers })
  })
  await assert.rejects(refillStock(p.seed, p.keeper, host, flipped), isBad)
  assert.deepEqual(await stockAt(p.seed, p.keeper, host), { pieces: 0, refill: 0, buying: true, payments: 0 }, 'kept, to send again')
  assert.deepEqual(await refillStock(p.seed, p.keeper, host), { bought: 20 }, 'sent again, it checks')
  assert.equal(await balanceOf(p.main, host), start - 20 * piece, 'paid once')

  await assert.rejects(forSaleAt(host, answering('/.well-known/private-token-issuer-directory', () => Response.json({}))), isBad)

  const lying = answering('/credits/spend', () => Response.json({ added: 'lots' }))
  await assert.rejects(fundFolder(p.seed, p.keeper, 'shop/two', [host], 1, lying), isBad)
  assert.equal((await stockAt(p.seed, p.keeper, host)).pieces, 19, 'the host took the piece: it left the stock')

  const page = answering('/credits/payment', () => Response.json({ payment: 'cs_test_abc', url: 'http://pay.example/abc' }))
  await assert.rejects(payForPack(p.seed, p.keeper, host, 500, `${APP}/#/credits`, page), isBad)

  const url = await payForPack(p.seed, p.keeper, host, 500, `${APP}/#/credits`)
  stripe.pay(url.split('/').pop()!)
  await assert.rejects(redeemPacks(p.seed, p.keeper, answering('/credits/redeem', () => Response.json({ added: 'lots' }))), isBad)
})
