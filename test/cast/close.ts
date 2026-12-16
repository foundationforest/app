// A test person taken down: each of their folders closed with the app's own closeFolder, which ends
// every key and drops the label, so nothing in the folder counts any more and the index stops
// listing what it held. Their seed comes from the cast's secret and their id, so only a test
// person's folders can be closed here. The folders are those the Profiles folder lists, then People,
// then the Profiles folder itself, last, since its list says which the others are. A host that asks
// for credits gets one piece from the person's stock, bought again from the Profiles folder's
// balance where the stock is gone, and the close is tried once more. A profile is never deleted: a
// closed folder can be started again.

import * as keys from '@foundationforest/keys'

import { Closed, NotStarted, PEOPLE, closeFolder, fundFolder, readStarted, refillStock, refusedForCredits } from '../../inside/index.ts'
import type { Live } from './live.ts'

/** `id`'s folders closed: the labels closed now, those already closed or never started left out. */
export async function closePerson(live: Live, id: string): Promise<string[]> {
  const seed = await live.seedOf(id)
  const keeper = live.keeperOf(id)
  const { folders } = await readStarted(seed, [live.host]).catch((err: unknown) => {
    if (err instanceof NotStarted) return { folders: [] }
    throw err
  })
  const labels = [...new Set([...folders.map((f) => f.label), PEOPLE])].filter((l) => l !== '')
  const closed: string[] = []
  for (const label of [...labels, '']) {
    const main = await keys.mainKey(seed, label)
    const close = () => closeFolder(main, [live.host])
    try {
      await close().catch(async (err: unknown) => {
        if (!refusedForCredits(err) || label === '') throw err
        await refillStock(seed, keeper, live.host)
        await fundFolder(seed, keeper, label, { [live.host]: 1 })
        await close()
      })
      closed.push(label === '' ? 'Profiles' : label)
    } catch (err) {
      if (err instanceof Closed || err instanceof NotStarted) continue
      throw err
    }
  }
  return closed
}
