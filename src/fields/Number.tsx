// A number (the pieces page's number), as decimal text, typed in its box on the number keys, its unit
// after it in grey, one or many as the number says (1 hour, 3 hours). Where the market opens the
// field as a range (`ask`'s start), two boxes, From and To, either left empty for no limit that way.
// A range held opens as one, a number as one. A decimal comma is read as the point the markets write.

import { useState } from 'react'

import type { Asked } from '../markets.ts'
import { unitWords } from '../units.ts'

type Props = { field: Asked; value: unknown; onChange: (v: unknown) => void; id: string }

/** A number as typed, as the markets write it: trimmed, a lone decimal comma as a point; left out when empty. */
export function typedNumber(text: string): string | undefined {
  const t = text.trim()
  if (!t) return undefined
  return /^[0-9]+,[0-9]+$/.test(t) ? t.replace(',', '.') : t
}

/** One answer as typed: a number, or a range's two ends. */
type Typed = { one: string } | { from: string; to: string }

const isRange = (v: unknown): v is { from?: unknown; to?: unknown } => !!v && typeof v === 'object' && !Array.isArray(v)

/** A typed answer as a listing holds it, or nothing. */
function held(t: Typed): unknown {
  if ('one' in t) return typedNumber(t.one)
  const [from, to] = [typedNumber(t.from), typedNumber(t.to)]
  return from || to ? { ...(from && { from }), ...(to && { to }) } : undefined
}

export function NumberField({ field, value, onChange, id }: Props) {
  const first = Array.isArray(value) ? value[0] : value
  const [typed, setTyped] = useState<Typed>(() =>
    isRange(first) ? { from: String(first.from ?? ''), to: String(first.to ?? '') } : first === undefined && field.start?.range === true ? { from: '', to: '' } : { one: typeof first === 'string' ? first : '' },
  )
  const set = (next: Typed) => {
    setTyped(next)
    const answer = held(next)
    onChange(field.several && answer !== undefined ? [answer] : answer)
  }
  if ('one' in typed) return <Box id={id} label={field.label} unit={field.unit} text={typed.one} onText={(one) => set({ one })} />
  return (
    <div className="box-pair" role="group" aria-label={field.label}>
      <Box id={id} label="From" placeholder="From" unit={field.unit} text={typed.from} onText={(from) => set({ ...typed, from })} />
      <Box label="To" placeholder="To" unit={field.unit} text={typed.to} onText={(to) => set({ ...typed, to })} />
    </div>
  )
}

/** One number's box: the number, its unit after it in grey. */
function Box({ id, label, placeholder, unit, text, onText }: { id?: string; label: string; placeholder?: string; unit?: string | undefined; text: string; onText: (t: string) => void }) {
  return (
    <span className="fbox with-unit">
      <input id={id} aria-label={label} placeholder={placeholder} inputMode="decimal" autoComplete="off" value={text} onChange={(e) => onText(e.target.value)} />
      {unit && <span className="unit">{unitWords(unit, text)}</span>}
    </span>
  )
}
