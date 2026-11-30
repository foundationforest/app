// A list that opens in place, under the box that opened it, in the same card (Choice.tsx, Price.tsx):
// one row a value, by its words, a quiet aside after them where it has one (a currency's name). Of
// one answer, a check on the picked row; of several, a tick box on each. A list longer than eight
// starts with a search row, over the rows' words and asides.

import { useState } from 'react'

import { Icon } from '../icons.tsx'
import { TickBox } from '../ui.tsx'

/** A list with more rows than this starts with a search row. */
export const SEARCH_OVER = 8

/** One row: the value it picks, its words, and an aside after them. */
export type PickRow = { value: string; words: string; aside?: string }

type Props = { label: string; rows: PickRow[]; picked: readonly string[]; several: boolean; onPick: (value: string) => void }

export function PickList({ label, rows, picked, several, onPick }: Props) {
  const [search, setSearch] = useState('')
  const searched = rows.length > SEARCH_OVER
  const typed = search.trim().toLowerCase()
  const shown = typed ? rows.filter((r) => `${r.words} ${r.aside ?? ''}`.toLowerCase().includes(typed)) : rows
  return (
    <div className="pick-list" role={several ? 'group' : 'radiogroup'} aria-label={label}>
      {searched && (
        <label className="pick-search">
          <Icon name="magnifying-glass" />
          <input type="search" aria-label={`Search ${label.toLowerCase()}`} placeholder="Search" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      )}
      <div className="pick-rows">
        {shown.map((r) => {
          const on = picked.includes(r.value)
          return (
            <button key={r.value} type="button" role={several ? 'checkbox' : 'radio'} aria-checked={on} className={on ? 'pick-row on' : 'pick-row'} onClick={() => onPick(r.value)}>
              <span className="pick-words">
                {r.words}
                {r.aside && <span className="aside"> {r.aside}</span>}
              </span>
              {several ? <TickBox ticked={on} /> : on && <Icon name="check" bold className="mark" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
