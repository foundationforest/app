// One field of a listing in its form, as the posting page is drawn in Forest's design system: its
// label above its one white box, the label 14 px, bold, in the secondary ink; the box 52 px tall,
// radius 16, a 1 px edge. No question and no hint: the label is the market's own (`ask`), never the
// app's. The box, one per piece: text, a link and contact typed in it; a number typed, its unit after
// it (Number.tsx); a choice, its picks, its list opening in place (Choice.tsx), or for a yes or no,
// one row with a tick box instead; a price, its amount and its currency (Price.tsx); a place, its
// caption and size, opening its screen (Place.tsx); a date, a card of its times (Dates.tsx). Contact
// says beside its label that it is public. A field whose answer no longer fit its market, its label
// and box in yellow, until it is answered again.

import { useId } from 'react'

import type { Asked } from '../markets.ts'
import { Choice, YesNo, isYesNo } from './Choice.tsx'
import { DateField } from './Dates.tsx'
import { NumberField } from './Number.tsx'
import { PlaceField } from './Place.tsx'
import { Price } from './Price.tsx'

export type FieldProps = { field: Asked; value: unknown; onChange: (value: unknown) => void; changed?: boolean; request?: boolean }

/** What a contact says beside its label. */
export const PUBLIC = 'Public'

/** Text a person typed, trimmed; left out when empty. */
export const given = (text: string) => (text.trim() ? text.trim() : undefined)

/** A field: its label, its box. A yes or no, one row. */
export function FieldBox(props: FieldProps) {
  const { field, changed = false, request = false } = props
  const id = useId()
  if (isYesNo(field)) return <YesNo field={field} value={props.value} onChange={props.onChange} request={request} changed={changed} />
  return (
    <div className={changed ? 'field-box changed' : 'field-box'} data-field={field.name}>
      <label className="box-label" id={`${id}-label`} htmlFor={id}>
        {field.label}
        {field.name === 'contact' && <span className="aside"> {PUBLIC}</span>}
      </label>
      <Input {...props} id={id} labelId={`${id}-label`} />
    </div>
  )
}

/** A field's box alone, where a form draws its own label for it (a review's own fields, Review.tsx). */
export function FieldInput(props: FieldProps) {
  const id = useId()
  return <Input {...props} id={id} labelId={`${id}-label`} />
}

/** The box a field's piece takes. */
function Input({ field, value, onChange, id, labelId }: FieldProps & { id: string; labelId: string }) {
  const text = typeof value === 'string' ? value : ''
  switch (field.piece) {
    case 'text':
      return field.ask?.long ? (
        <textarea id={id} className="fbox" aria-label={field.label} rows={4} defaultValue={text} onChange={(e) => onChange(given(e.target.value))} />
      ) : (
        <input id={id} className="fbox" aria-label={field.label} autoComplete="off" defaultValue={text} onChange={(e) => onChange(given(e.target.value))} />
      )
    case 'link':
      return <input id={id} type="url" className="fbox" aria-label={field.label} autoComplete="off" defaultValue={text} onChange={(e) => onChange(given(e.target.value))} />
    case 'choice':
      return <Choice field={field} value={value} onChange={onChange} labelId={labelId} />
    case 'number':
      return <NumberField field={field} value={value} onChange={onChange} id={id} />
    case 'price':
      return <Price field={field} value={value} onChange={onChange} id={id} />
    case 'place':
      return <PlaceField field={field} value={value} onChange={onChange} labelId={labelId} />
    case 'date':
      return <DateField field={field} value={value} onChange={onChange} />
    case 'photo':
      // Photos have their own row, after the listing's words (Listing.tsx).
      return null
  }
}
