// The cast's listings written again with the words the recipe now gives them (./cast.sh refresh): each
// listing a person's folder holds at the id the recipe fixes, written there again where its body is
// not the recipe's, and left alone where it is; with `all` (./cast.sh refresh --mix), written again
// either way, so it is newer at the index. The app sends no change a host already holds as it is
// (writeEntries), so a listing already as the recipe has it is removed first and then written: two
// paid writes, a few seconds apart, and an index that reads the folder between them misses it for
// one pass. A stop between the two leaves it removed, and `people` lists it again. The id is the
// same, so a review that names the listing
// still finds it; the photo is the same bytes, so it is no new file. A listing the folder lacks is not
// written: `people` lists it. A write is paid as any is, and where the folder's stock is short, bought
// first. Without `all`, nothing is sent where nothing changed, so a run can be played again.

import { isDeepStrictEqual } from 'node:util'

import { NeedsPieces, readListings, refillStock, removeListing, writeListing } from '../../inside/index.ts'
import type { Live } from './live.ts'
import { type Person, written } from './recipe.ts'

/** What a refresh did for one person: listings written again, listings already as the recipe has them, listings the folder lacks. */
export type Refreshed = { written: number; same: number; missing: number }

/** `person`'s listings in their folders at the live host, written again where they differ from the recipe's, or every one with `all`. */
export async function refresh(live: Pick<Live, 'host' | 'seedOf' | 'keeperOf'>, person: Person, all = false): Promise<Refreshed> {
  const seed = await live.seedOf(person.id)
  const keeper = live.keeperOf(person.id)
  const done: Refreshed = { written: 0, same: 0, missing: 0 }
  for (const label of new Set(person.listings.map((l) => l.label))) {
    const held = new Map((await readListings(seed, label, [live.host])).listings.map((l) => [l.id, l.body]))
    for (const listing of person.listings.filter((l) => l.label === label)) {
      if (!held.has(listing.id)) done.missing++
      else {
        const { body, files } = written(listing)
        const same = isDeepStrictEqual(held.get(listing.id), body)
        if (same && !all) done.same++
        else {
          // A write is paid from the folder's balance, then from the stock: where that is short, the stock is bought first.
          const paying = <T>(write: () => Promise<T>): Promise<T> =>
            write().catch(async (err: unknown) => {
              if (!(err instanceof NeedsPieces)) throw err
              await refillStock(seed, keeper, live.host)
              return write()
            })
          if (same) await paying(() => removeListing(seed, keeper, label, listing.id, [live.host]))
          const paid = await paying(() => writeListing(seed, keeper, label, listing.id, { body, files }, [live.host]))
          if (!paid.sent.took.includes(live.host)) throw new Error(`The host did not take ${person.id}'s listing ${listing.id}: ${JSON.stringify(paid.sent)}`)
          done.written++
        }
      }
    }
  }
  return done
}
