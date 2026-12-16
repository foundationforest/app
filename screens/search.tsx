// Search Forest: a pill beside the mark, its magnifying glass and its words, one link with nothing to
// type, opening the index's front (INDEX) in a new tab, where the person searches. A new tab, since
// leaving the app's own tab would drop the seed it holds. The app asks the index nothing here.

import { INDEX } from './config.ts'
import { Icon } from './icons.tsx'

/** The index's front, where Search Forest goes. */
export const SEARCH_AT = `${INDEX}/`

export function Search() {
  return (
    <a className="search" href={SEARCH_AT} target="_blank" rel="noopener">
      <Icon name="magnifying-glass" size={20} bold />
      <span>Search Forest</span>
    </a>
  )
}
