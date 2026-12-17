// Messages' filter: All, or one profile's chip. It lives in the address as `?p=<label>`, only where
// the person picked that chip, and every page opened from the list carries it on: a conversation,
// the other person's page, a review. So Back comes to the filter the person was on, All unless they
// picked a chip, and never to a chip they did not pick.

import { useQuery } from '../../router.ts'

/** The filter picked, as a query to carry on: `?p=<label>`, or nothing for All. */
export const filterQuery = (picked: string | null): string => (picked ? `?p=${encodeURIComponent(picked)}` : '')

/** A conversation's address, with `rest` after it (`/person`, `/review`), the filter carried on. */
export const threadAt = (label: string, knock: string, picked: string | null, rest = ''): string =>
  `/messages/${encodeURIComponent(label)}/${encodeURIComponent(knock)}${rest}${filterQuery(picked)}`

/** The filter in the address now: the label of the chip picked, or null for All. */
export const usePicked = (): string | null => useQuery('p')
