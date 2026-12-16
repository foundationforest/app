// The test page's credits, at the first host in hosts.ts: the Profiles folder's balance, what the
// host sells, a pack bought for it, the stock of pieces bought and shown, and a market profile started
// under a label typed in, funded from the stock only where the host asks, with its balance after;
// then funded with FUND pieces more, so a profile shared with an AI app has credits to pay with.
// What the credits part keeps (inside/README.md, Credits) is one locked text in localStorage, under a name
// made from the seed, so a main passkey and its backup share it, and it opens with that seed alone.
// Each change to it takes its turn under navigator.locks, so tabs open on it take turns; where there
// are none, in this page's own queue. A pack's page sends the person back here, and Buy the stock
// redeems it first.

import { hkdf, mainKey } from '@foundationforest/keys'
import { base64urlnopad } from '@scure/base'

import { creditsText } from '../host/client.ts'
import { type Keeper, type ProfileStarted, balanceOf, forSaleAt, fundFolder, payForPack, redeemPacks, refillStock, startMarketProfile, stockAt, takingTurns } from '../inside/index.ts'
import { HOSTS } from './hosts.ts'
import type { Seeds } from './first-run.ts'
import { mark } from './mark.ts'
import { SETUPS } from './setups.ts'
import { $, type Steps, button } from './steps.ts'

const HOST = HOSTS[0]!
/** Pieces Fund it spends into the market profile's folder. */
const FUND = 2
const credits = (millionths: number) => `${creditsText(millionths)} credits`

/**
 * The text the name of the kept text is made with, from the seed: the test page's own. Its bytes
 * never change, whatever its words become, so the name stays the same after any update.
 */
const NAME_TEXT = 'forest-test/credits-name'

/** Turns in this page, where the browser has no navigator.locks. */
const turns = takingTurns()

/** Where the credits part's locked text is kept for `seed`: localStorage, under a name made from the seed, each change in its turn. */
export async function keeperOf(seed: Uint8Array): Promise<Keeper> {
  const at = `forest-test/credits/${base64urlnopad.encode(await hkdf(seed, NAME_TEXT, 16))}`
  const locks = globalThis.navigator?.locks
  return {
    update: async (change) => {
      const work = async () => {
        const kept = localStorage.getItem(at)
        const next = await change(kept)
        if (next !== null && next !== kept) localStorage.setItem(at, next)
      }
      await (locks ? locks.request(at, work) : turns(work))
    },
  }
}

/** What a write was funded with at the first host, as a line: People's writes and a profile's proofs. */
export const fundedLine = ({ funded }: { funded: { [host: string]: number } }) => `funded with: ${funded[HOST] === undefined ? 'nothing' : credits(funded[HOST])}`

/** A start's verification proofs as a line: how many went in it, or why they are owed. */
export const proofsLine = ({ proofs, owed }: ProfileStarted) => (owed === null ? `verification proofs in its start: ${proofs.length}` : `verification proofs owed: ${owed}`)

/** The Credits section's buttons. */
export function creditsPart({ current, withSeed }: Seeds): void {
  /** `action` with the seed of the passkey in use, read once, and its keeper. */
  const withKeeper = (action: (seed: Uint8Array, keeper: Keeper) => Promise<void>) => withSeed(current(), async (seed) => action(seed, await keeperOf(seed)))
  const step = (id: string, action: (steps: Steps) => Promise<void>) => button(id, `${id}-out`, action)

  /** The stock, as lines. */
  const showStock = async (steps: Steps, seed: Uint8Array, keeper: Keeper) => {
    const stock = await steps.time('read the stock', () => stockAt(seed, keeper, HOST))
    steps.say(`pieces at ${HOST}: ${stock.pieces}`)
    steps.say(`refill: ${stock.refill === null ? 'not due' : stock.refill <= Date.now() ? 'due now' : `due at ${new Date(stock.refill).toLocaleTimeString()}`}`)
    steps.say(`buys under way: ${stock.buying}; payments not yet redeemed: ${stock.payments}`)
  }

  step('credits-balance', (steps) =>
    withSeed(current(), async (seed) => {
      const balance = await steps.time('read the balance', async () => balanceOf(await mainKey(seed, ''), HOST))
      steps.say(`the Profiles folder's balance at ${HOST}: ${credits(balance)}`)
    }),
  )

  step('credits-sells', async (steps) => {
    const sells = await steps.time('read its directory', () => forSaleAt(HOST))
    if (!sells) return steps.say(`${HOST} sells no pieces`)
    steps.say(`one credit buys: ${sells.unit}`)
    steps.say(`a piece is worth: ${credits(sells.piece)}`)
    steps.say(`1,000 bytes of an entry cost: ${credits(sells.rates.entry)}`)
    if (!sells.packs.length) return steps.say('packs: not for sale')
    for (const pack of sells.packs) steps.say(`a pack of ${pack.credits} credits: ${pack.price ? `${pack.price.amount / 100} ${pack.price.currency}` : 'price not known yet'}`)
  })

  step('credits-pack', (steps) =>
    withKeeper(async (seed, keeper) => {
      const sells = await steps.time('read its directory', () => forSaleAt(HOST))
      const smallest = sells?.packs[0]
      if (!smallest) return steps.say(`not for sale: ${HOST} sells no packs`)
      const url = await steps.time(`open a payment for ${smallest.credits} credits`, () => payForPack(seed, keeper, HOST, smallest.credits, location.origin + location.pathname))
      steps.say('kept on this device, locked: the payment; Buy the stock redeems it once paid')
      steps.say(`going to its page at ${new URL(url).host}`)
      location.assign(url)
    }),
  )

  step('credits-stock', (steps) =>
    withKeeper(async (seed, keeper) => {
      const added = await steps.time('redeem the packs paid for', () => redeemPacks(seed, keeper))
      steps.say(`packs redeemed: ${Object.keys(added).length ? credits(Object.values(added).reduce((a, b) => a + b, 0)) : 'none kept'}`)
      const { bought } = await steps.time('refill the stock, if it is due', () => refillStock(seed, keeper, HOST))
      steps.say(`pieces bought: ${bought}`)
      await showStock(steps, seed, keeper)
    }),
  )

  step('credits-show', (steps) => withKeeper((seed, keeper) => showStock(steps, seed, keeper)))

  step('credits-start', (steps) =>
    withKeeper(async (seed, keeper) => {
      const label = $<HTMLInputElement>('credits-label').value
      const started = await steps.time(`start ${label} with its verification proofs, funded where the host asks`, () => startMarketProfile(seed, keeper, label, HOSTS, { setup: SETUPS.verification, mark, profiles: HOSTS }))
      const funded = started.funded[HOST]
      steps.say(`funded with: ${funded === undefined ? 'nothing' : credits(funded)}`)
      steps.say(proofsLine(started))
      steps.say(`its folder id: ${started.app.folder}`)
      const balance = await steps.time('read its balance', async () => balanceOf(await mainKey(seed, label), HOST))
      steps.say(`its balance at ${HOST}: ${credits(balance)}`)
      await showStock(steps, seed, keeper)
    }),
  )

  step('credits-fund', (steps) =>
    withKeeper(async (seed, keeper) => {
      const label = $<HTMLInputElement>('credits-label').value
      const added = await steps.time(`fund ${label} with ${FUND} pieces from the stock`, () => fundFolder(seed, keeper, label, { [HOST]: FUND }))
      steps.say(`added: ${credits(added[HOST] ?? 0)}`)
      const balance = await steps.time('read its balance', async () => balanceOf(await mainKey(seed, label), HOST))
      steps.say(`its balance at ${HOST}: ${credits(balance)}`)
      await showStock(steps, seed, keeper)
    }),
  )
}
