// A folder funded with pieces from the stock, and a market profile started funded first: a host takes
// no start it is not paid for, and only the Profiles folder's credits buy pieces. See README.md,
// Credits.

import { type Entry, type Writer, folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'

import { HostSaid, spendInto } from '../host/client.ts'
import { BAD_ANSWER } from './checks.ts'
import type { Keeper } from './credits.ts'
import { AlreadyStarted, appWriter, isClosed, startFolder } from './folders.ts'
import { enough, withPiece } from './pieces.ts'
import { NotAnswered, readFolderAt } from './read.ts'
import { type Reach, oneAtATime } from './send.ts'
import { withStock } from './stock.ts'

/**
 * The pieces a market profile's folder is funded with at each host before its first profile entry:
 * 0.1 credits at our host's prices. Its first profile entry costs about 0.095 there (the test
 * measures it), a little more with a longer label: two pieces pay up to a label of about 1,400
 * characters. The host publishes no rate for writes, so this is our host's price, not one read from it.
 */
export const START_PIECES = 2

/**
 * The folder of `label` funded with `count` pieces at each of `hosts`, one piece a request, from the
 * stock: the millionths each host added. NeedsPieces before anything is spent when the stock is short
 * at a host. A piece a host refuses as a piece (spent before, or not one it sold) leaves the stock,
 * and the next one goes. The Profiles folder is not funded: credits come in there.
 */
export function fundFolder(seed: Uint8Array, keeper: Keeper, label: string, hosts: readonly string[], count: number, reach: Reach = {}): Promise<{ [host: string]: number }> {
  if (label === '') throw new Error('The Profiles folder is not funded with pieces: credits come in to it.')
  if (!Number.isSafeInteger(count) || count < 1) throw new Error('A folder is funded with one piece or more.')
  const each = [...new Set(hosts)]
  return withStock(
    seed,
    keeper,
    async (pieces) => {
      enough(pieces, each.flatMap((host) => Array<string>(count).fill(host)))
      const folder = folderIdOf((await mainKey(seed, label)).publicKey)
      const added: { [host: string]: number } = {}
      for (const host of each) {
        for (let i = 0; i < count; i++) {
          const got = await withPiece(pieces, host, async (piece) => {
            try {
              return { piece: 'taken' as const, value: (await spendInto(host, { folder }, [piece], reach.fetch ?? fetch)) as unknown }
            } catch (err) {
              if (err instanceof HostSaid && (err.code === 'spent' || err.code === 'piece')) return { piece: 'refused' as const, value: 0 as unknown }
              throw err
            }
          })
          // The host took the piece: it is out of the stock, whatever it said it added.
          if (typeof got !== 'number' || !Number.isSafeInteger(got) || got < 0) throw new HostSaid(200, BAD_ANSWER, `${host} took a piece and said no whole number of millionths from zero up`)
          added[host] = (added[host] ?? 0) + got
        }
      }
      return added
    },
    reach,
  )
}

/** A market profile started, funded first: its profile entry, the app's key as a writer, and the millionths the funding added at each host, none when it was started before. */
export type MarketStarted = { profile: Entry; app: Writer; funded: { [host: string]: number } }

/**
 * The folder of `label` started at `hosts`, funded first with START_PIECES at each from the stock. A
 * second try finishes what the first left: a folder some host holds started is given back as it is;
 * one not yet started is funded again and started, the pieces of the first try staying in its
 * balance. A closed folder is AlreadyStarted: it is started again, not started.
 */
export function startMarketProfile(seed: Uint8Array, keeper: Keeper, label: string, hosts: readonly string[], reach: Reach = {}): Promise<MarketStarted> {
  if (label === '') throw new Error('The Profiles folder is no market profile.')
  return oneAtATime(reach, async (reach) => {
    const main = await mainKey(seed, label)
    const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [])
    if (read.failed.length) throw new NotAnswered(read.failed)
    if (read.profile) {
      if (isDelete(read.profile) || isClosed(read.profile.fields.body)) throw new AlreadyStarted()
      return { profile: read.profile, app: await appWriter(main, read), funded: {} }
    }
    const funded = await fundFolder(seed, keeper, label, hosts, START_PIECES, reach)
    const { profile, app } = await startFolder(main, label, { hosts }, reach)
    return { profile, app, funded }
  })
}
