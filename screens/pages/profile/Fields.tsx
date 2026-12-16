// One field of a listing's form as the boards draw it: its label small above a 52px field. A choice
// is the browser's own list with its caret, its question as the empty choice; one that takes several
// shows the picked ones under it, each removed with a tap. A price is its amount beside its currency;
// a place, where the device is now, asked when pressed; a date, one day or from one day to another,
// as the market starts it; then a number, a link or words. The words are the market's own (the
// shapes' ask), its labels included.

import { type ChangeEvent, type ReactNode, useId, useState } from 'react'

import type { AskedField } from '../../../inside/index.ts'
import { Icon } from '../../icons.tsx'

export type Answers = Record<string, unknown>

/** Whether `f` takes a list of answers from `role`: from every role, or from the roles it names. */
export const isSeveral = (f: AskedField, role: string): boolean => f.several === true || (Array.isArray(f.several) && f.several.includes(role))

/** Whether `f` applies, given the answers so far: every field its `when` names holds one of the values it lists. */
export function applies(f: AskedField, answers: Answers): boolean {
  if (!f.when) return true
  return Object.entries(f.when).every(([name, values]) => {
    const a = answers[name]
    return Array.isArray(a) ? a.some((v) => values.includes(v as string)) : values.includes(a as string)
  })
}

/** Every currency the browser knows, by its code. */
const CURRENCIES: string[] = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('currency') : ['EUR', 'GBP', 'USD']

/** The label above, then the field. */
function Labelled({ text, wide = true, children }: { text: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={wide ? 'field-box' : 'field-box narrow'}>
      <span className="field-label">{text}</span>
      {children}
    </label>
  )
}

/** The browser's own list, drawn as a field with its caret. */
function Select({ value, onChange, children, label }: { value: string; onChange: (v: string) => void; children: ReactNode; label?: string }) {
  return (
    <span className="input select">
      <select value={value} aria-label={label} onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange(e.target.value)}>
        {children}
      </select>
      <Icon name="caret-down" size={16} bold />
    </span>
  )
}

type Props = { field: AskedField; several: boolean; value: unknown; onChange: (v: unknown) => void }

export function Field({ field: f, several, value, onChange }: Props) {
  if (f.type === 'choice' && f.choices) return <Choice field={f} several={several} value={value} onChange={onChange} />
  if (f.type === 'price') return <Price field={f} value={value} onChange={onChange} />
  if (f.type === 'place') return <Place field={f} value={value} onChange={onChange} />
  if (f.type === 'date') return <DateField field={f} several={several} value={value} onChange={onChange} />
  const long = f.type === 'text' && f.ask?.long
  return (
    <Labelled text={f.label}>
      {long ? (
        <textarea className="input" rows={4} placeholder={f.question} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input
          className="input"
          type={f.type === 'link' ? 'url' : 'text'}
          inputMode={f.type === 'number' ? 'decimal' : f.type === 'link' ? 'url' : 'text'}
          placeholder={f.question}
          value={(value as string) ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Labelled>
  )
}

function Choice({ field: f, several, value, onChange }: Props) {
  const choices = f.choices!
  const label = (v: string) => choices.find((c) => c.value === v)?.label ?? v
  if (!several) {
    return (
      <Labelled text={f.label}>
        <Select value={(value as string) ?? ''} onChange={(v) => onChange(v || undefined)}>
          <option value="">{f.question}</option>
          {choices.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Select>
      </Labelled>
    )
  }
  const list = (value as string[] | undefined) ?? []
  return (
    <div className="field-box">
      <Labelled text={f.label}>
        <Select value="" onChange={(v) => v && onChange([...list, v])}>
          <option value="">{list.length ? 'Add another' : f.question}</option>
          {choices
            .filter((c) => !list.includes(c.value))
            .map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
        </Select>
      </Labelled>
      {list.length > 0 && (
        <span className="picked">
          {list.map((v) => (
            <button key={v} type="button" className="chip-x" aria-label={`Remove ${label(v)}`} onClick={() => onChange(list.filter((x) => x !== v))}>
              {label(v)} <Icon name="x" size={13} bold />
            </button>
          ))}
        </span>
      )}
    </div>
  )
}

function Price({ field: f, value, onChange }: Omit<Props, 'several'>) {
  const p = (value as { amount?: string; currency?: string; per?: string } | undefined) ?? {}
  const currency = p.currency ?? 'USD'
  const set = (next: { amount?: string; currency?: string; per?: string }) => {
    const v = { ...p, currency, ...next }
    onChange(v.amount ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)) : undefined)
  }
  return (
    <div className="field-box">
      <div className="pair">
        <Labelled text={f.label}>
          <input className="input" inputMode="decimal" placeholder="0" value={p.amount ?? ''} onChange={(e) => set({ amount: e.target.value })} />
        </Labelled>
        <Labelled text="" wide={false}>
          <Select label="Currency" value={currency} onChange={(c) => set({ currency: c })}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Labelled>
      </div>
      {f.hourly && (
        <label className="toggle-row">
          <span>
            <strong>An hour</strong>
          </span>
          <input type="checkbox" className="toggle" checked={p.per === 'hour'} onChange={(e) => set({ per: e.target.checked ? 'hour' : undefined })} />
        </label>
      )}
    </div>
  )
}

function Place({ field: f, value, onChange }: Omit<Props, 'several'>) {
  const [note, setNote] = useState<string | null>(null)
  const id = useId()
  const radius = (value as { radiusKm?: number } | undefined)?.radiusKm ?? f.start?.radiusKm ?? 5
  const ask = () =>
    navigator.geolocation.getCurrentPosition(
      (at) => {
        setNote(null)
        onChange({ lat: at.coords.latitude.toFixed(3), lon: at.coords.longitude.toFixed(3), radiusKm: radius })
      },
      () => setNote('Forest could not tell where you are. Allow your location for this page, then try again.'),
    )
  return (
    <div className="field-box">
      <span className="field-label" id={id}>
        {f.label}
      </span>
      <button type="button" className="input" aria-labelledby={id} aria-describedby={`${id}-v`} onClick={ask}>
        <span id={`${id}-v`}>{value ? `Where you are now · ${radius} km` : f.question}</span>
        <Icon name="map-pin" size={18} />
      </button>
      {note && <p className="note">{note}</p>}
    </div>
  )
}

function DateField({ field: f, several, value, onChange }: Props) {
  const one = (several ? (value as unknown[] | undefined)?.[0] : value) as { on?: string; from?: string; to?: string } | undefined
  const put = (v: { on?: string; from?: string; to?: string } | undefined) => onChange(v === undefined ? undefined : several ? [v] : v)
  if (f.start?.way === 'from-to') {
    const set = (part: 'from' | 'to', day: string) => {
      const next = { from: one?.from ?? '', to: one?.to ?? '', [part]: day }
      put(next.from || next.to ? next : undefined)
    }
    return (
      <div className="pair">
        <Labelled text={`${f.label}, from`}>
          <input className="input" type="date" value={one?.from ?? ''} onChange={(e) => set('from', e.target.value)} />
        </Labelled>
        <Labelled text="to">
          <input className="input" type="date" value={one?.to ?? ''} onChange={(e) => set('to', e.target.value)} />
        </Labelled>
      </div>
    )
  }
  return (
    <Labelled text={f.label}>
      <input className="input" type="date" value={one?.on ?? ''} onChange={(e) => put(e.target.value ? { on: e.target.value } : undefined)} />
    </Labelled>
  )
}
