// The cast's listings written again with the words the recipe now gives them (./cast.sh refresh): each
// listing a person's folder holds at the id the recipe fixes, written there again where its body is
// not the recipe's, and left alone where it is. The id is the same, so a review that names the listing
// still finds it; the photo is the same bytes, so it is no new file. A listing the folder lacks is not
// written: `people` lists it. A write is paid as any is, and where the folder's stock is short, bought
// first. Nothing is sent where nothing changed, so a run can be played again.

import { isDeepStrictEqual } from 'node:util'

import { NeedsPieces, readListings, refillStock, writeListing } from '../../inside/index.ts'
import type { Live } from './live.ts'
import { type Person, written } from './recipe.ts'

/** What a refresh did for one person: listings written again, listings already as the recipe has them, listings the folder lacks. */
export type Refreshed = { written: number; same: number; missing: number }

/** `person`'s listings in their folders at the live host, written again where they differ from the recipe's. */
export async function refresh(live: Pick<Live, 'host' | 'seedOf' | 'keeperOf'>, person: Person): Promise<Refreshed> {
  const seed = await live.seedOf(person.id)
  const keeper = live.keeperOf(person.id)
  const done: Refreshed = { written: 0, same: 0, missing: 0 }
  for (const label of new Set(person.listings.map((l) => l.label))) {
    const held = new Map((await readListings(seed, label, [live.host])).listings.map((l) => [l.id, l.body]))
    for (const listing of person.listings.filter((l) => l.label === label)) {
      if (!held.has(listing.id)) done.missing++
      else {
        const { body, files } = written(listing)
        if (isDeepStrictEqual(held.get(listing.id), body)) done.same++
        else {
          const write = () => writeListing(seed, keeper, label, listing.id, { body, files }, [live.host])
          // A write is paid from the folder's balance, then from the stock: where that is short, the stock is bought first.
          const paid = await write().catch(async (err: unknown) => {
            if (!(err instanceof NeedsPieces)) throw err
            await refillStock(seed, keeper, live.host)
            return write()
          })
          if (!paid.sent.took.includes(live.host)) throw new Error(`The host did not take ${person.id}'s listing ${listing.id}: ${JSON.stringify(paid.sent)}`)
          done.written++
        }
      }
    }
  }
  return done
}
