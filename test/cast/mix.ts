// The order `./cast.sh refresh --mix` writes the cast's listings again in, so the index's Newest,
// which shows the listings written last first, mixes the markets and the cities on each side.
//
// Each person goes in the group of their first listing: its market and side. A round takes the next
// person of each group, the groups in the markets' order; each group starts at its own share of its
// list, which runs city by city, so one round's people are in cities far apart. Written from the last
// round to the first: the first rounds, where every group has someone, are written last, so they are
// the newest. A person with no listing writes nothing and is left out.

import { shapes } from '../../inside/markets.ts'
import type { Person } from './recipe.ts'

/** A listing's market and side, from its label: `tutoring offers`. */
function groupOf(label: string): string {
  const [market = '', role = ''] = label.split('/')
  const side = shapes.directory.markets.find((m) => m.name === market)?.roles.find((r) => r.role === role)?.listings ?? ''
  return `${market} ${side}`
}

/** `people` in the order to write them again: see the head of this file. */
export function mixed(people: readonly Person[]): Person[] {
  const groups = new Map<string, Person[]>()
  for (const person of people) {
    const listing = person.listings[0]
    if (!listing) continue
    const group = groupOf(listing.label)
    groups.set(group, [...(groups.get(group) ?? []), person])
  }
  const lists = [...groups.keys()].sort().map((group, j, all) => {
    const list = groups.get(group)!
    const start = Math.floor((j * list.length) / all.length)
    return [...list.slice(start), ...list.slice(0, start)]
  })
  const rounds: Person[] = []
  for (let r = 0; r < Math.max(...lists.map((l) => l.length)); r++) for (const list of lists) if (r < list.length) rounds.push(list[r]!)
  return rounds.reverse()
}
