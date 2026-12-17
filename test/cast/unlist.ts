// The cast's listings in some markets taken down (./cast.sh unlist): each listing of the recipe in
// those markets removed from its writer's folder (removeListing), nothing else. No folder is closed,
// so the profiles and their reviews stay; the index shows a market only while it lists something, so
// a market with nothing left listed is gone from it. Removing a listing that is not there writes
// nothing, so a run can be played again to finish what a stop left undone. Playing `people` again
// lists them again, but in a market the cast no longer plays (DROPPED, recipe.ts).

import { NeedsPieces, refillStock, removeListing } from '../../inside/index.ts'
import type { Live } from './live.ts'
import type { Person } from './recipe.ts'

/** `person`'s listings in `markets` removed at the live host: how many were there to remove. */
export async function unlist(live: Pick<Live, 'host' | 'seedOf' | 'keeperOf'>, person: Person, markets: readonly string[]): Promise<number> {
  const seed = await live.seedOf(person.id)
  const keeper = live.keeperOf(person.id)
  let removed = 0
  for (const listing of person.listings.filter((l) => markets.includes(l.label.split('/')[0]!))) {
    const remove = () => removeListing(seed, keeper, listing.label, listing.id, [live.host])
    // A delete is paid as a write is: where the folder's balance is short, from the stock, bought first.
    const done = await remove().catch(async (err: unknown) => {
      if (!(err instanceof NeedsPieces)) throw err
      await refillStock(seed, keeper, live.host)
      return remove()
    })
    if (done.entries.length) removed++
  }
  return removed
}
