// A choice (the pieces page's choice): one value, or with `several` a list of them, each by the
// market's own words for it (`ask`'s choices; a field several only for some roles takes one answer
// from the others, as `ask` gives it). Its box shows what is picked, several joined by commas and cut
// with dots, with a caret at the right. Tapped, its list opens in place, under the box (PickList.tsx):
// of one answer, a check on the picked row, and it closes after a pick, the picked row tapped again
// picked no more; of several, tick boxes, and it stays open until the box is tapped again. A list
// longer than eight starts with a search row.
//
// A yes or no, a choice whose values are exactly yes and no, is one row instead: its label and a
// tick box at the right (YesNo). On an offer, ticked is yes and unticked no, so an offer always
// says which; on a request, ticked is yes and unticked leaves it out, so it matches either.

import { useEffect, useId, useState } from 'react'

import { Icon } from '../icons.tsx'
import type { Asked } from '../markets.ts'
import { TickBox } from '../ui.tsx'
import { PickList } from './PickList.tsx'

type Props = { field: Asked; value: unknown; onChange: (v: unknown) => void }

/** The values picked, as a list, whatever the field holds. */
const pickedIn = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : typeof value === 'string' ? [value] : [])

export function Choice({ field, value, onChange, labelId }: Props & { labelId: string }) {
  const choices = field.choices ?? []
  const several = field.several === true
  const picked = pickedIn(value)
  const [open, setOpen] = useState(false)
  const words = new Map(choices.map((c) => [c.value, c.label]))
  const shown = picked.map((v) => words.get(v) ?? v).join(', ')
  const valueId = useId()
  const pick = (v: string) => {
    if (several) {
      const next = picked.includes(v) ? picked.filter((p) => p !== v) : choices.map((c) => c.value).filter((c) => c === v || picked.includes(c))
      return onChange(next.length ? next : undefined)
    }
    onChange(picked.includes(v) ? undefined : v)
    setOpen(false)
  }
  return (
    <div className={open ? 'pick open' : 'pick'}>
      <button type="button" className="fbox pick-box" aria-labelledby={`${labelId} ${valueId}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="box-words" id={valueId}>
          {shown}
        </span>
        <Icon name={open ? 'caret-up' : 'caret-down'} className="car" />
      </button>
      {open && <PickList label={field.label} rows={choices.map((c) => ({ value: c.value, words: c.label }))} picked={picked} several={several} onPick={pick} />}
    </div>
  )
}

/** Whether a field is a yes or no: a choice of one answer whose values are exactly yes and no. */
export const isYesNo = (field: Pick<Asked, 'piece' | 'several' | 'choices'>): boolean => {
  const values = (field.choices ?? []).map((c) => c.value).sort()
  return field.piece === 'choice' && field.several !== true && values.length === 2 && values[0] === 'no' && values[1] === 'yes'
}

/** A yes or no, one row: its label and a tick box. On an offer an unticked box says no, so it is written no as it shows; on a request it says nothing. */
export function YesNo({ field, value, onChange, request, changed }: Props & { request: boolean; changed: boolean }) {
  const on = value === 'yes'
  useEffect(() => {
    if (!request && value !== 'yes' && value !== 'no') onChange('no')
  }, [request, value])
  return (
    <button type="button" role="checkbox" aria-checked={on} className={changed ? 'fbox yes-no changed' : 'fbox yes-no'} onClick={() => onChange(on ? (request ? undefined : 'no') : 'yes')}>
      <span>{field.label}</span>
      <TickBox ticked={on} />
    </button>
  )
}
