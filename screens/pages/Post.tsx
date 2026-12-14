// Posting: the market's own questions for this role (the shapes' ask, through listingFields), one
// field after another, each shown only while it applies (its `when`), each said in the market's own
// words with its hint, and checked as it is answered (checkAnswer). Photos are picked from the
// device, made smaller there (flows/photos.ts), and go with the listing as files. Post writes it,
// paid from the profile's credits; where the stock cannot pay for it yet, it waits, kept on the
// device, and says by when it goes up by itself (inside/waiting.ts).

import { useMemo, useState } from 'react'

import { type AskedField, type Listing, checkAnswer, fileOf, listingFields, newListingId, writeListingOrWait } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { smallerPhoto } from '../flows/photos.ts'
import { keeper, named } from '../flows/profiles.ts'
import { waitsKeeper } from '../flows/waits.ts'
import { go } from '../router.ts'
import { Said } from '../said.ts'
import { withSeed } from '../session.ts'
import { Act, Note, Top, useAction } from '../ui.tsx'

type Answers = Record<string, unknown>

/** Whether `f` takes a list of answers from `role`: from every role, or from the roles it names. */
const isSeveral = (f: AskedField, role: string) => f.several === true || (Array.isArray(f.several) && f.several.includes(role))

/** Whether `f` applies, given the answers so far: every field its `when` names holds one of the values it lists. */
function applies(f: AskedField, answers: Answers): boolean {
  if (!f.when) return true
  return Object.entries(f.when).every(([name, values]) => {
    const a = answers[name]
    return Array.isArray(a) ? a.some((v) => values.includes(v as string)) : values.includes(a as string)
  })
}

export function Post({ label }: { label: string }) {
  const n = named(label)
  const role = label.split('/')[1] ?? ''
  const fields = useMemo(() => listingFields(label), [label])
  const [answers, setAnswers] = useState<Answers>({})
  const [photos, setPhotos] = useState<File[]>([])
  /** When a listing that waits goes up by, once Post gave that answer. */
  const [waitsBy, setWaitsBy] = useState<number | null>(null)
  const shownFields = fields.filter((f) => (!f.roles || f.roles.includes(role)) && applies(f, answers))
  const set = (name: string, value: unknown) =>
    setAnswers((a) => {
      const next = { ...a }
      if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) delete next[name]
      else next[name] = value
      return next
    })

  const post = useAction(async () => {
    const files = await Promise.all(photos.map(smallerPhoto))
    const body: Answers = {}
    for (const f of shownFields) {
      if (f.type === 'photo') continue
      if (answers[f.name] !== undefined) body[f.name] = answers[f.name]
    }
    const photo = shownFields.find((f) => f.type === 'photo')
    if (photo && files.length) {
      const names = files.map((file) => fileOf(file.bytes, file.type).sha256)
      body[photo.name] = isSeveral(photo, role) ? names : names[0]
    }
    for (const f of shownFields) {
      if (body[f.name] === undefined || f.type === 'photo') continue
      const answers = isSeveral(f, role) && Array.isArray(body[f.name]) ? (body[f.name] as unknown[]) : [body[f.name]]
      for (const a of answers) {
        const wrong = checkAnswer(f, a)
        if (wrong) throw new Said(`${f.label}: ${wrong}`)
      }
    }
    const listing: Listing = { body: body as Listing['body'], ...(files.length && { files }) }
    const answer = await withSeed(async (seed) => writeListingOrWait(seed, await keeper(seed), await waitsKeeper(seed), label, newListingId(), listing, HOSTS))
    if ('waiting' in answer) return setWaitsBy(answer.waiting.by)
    go(`/p/${encodeURIComponent(label)}`, true)
  })

  if (waitsBy !== null) {
    return (
      <main className="page">
        <Top title={`Post in ${n.market}`} back={`/p/${encodeURIComponent(label)}`} />
        <section className="panel">
          <h2>Going up soon</h2>
          <p className="soft">
            Your credits are being made ready. Your listing goes up by itself by {new Date(waitsBy).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} if Forest is open then, or the next time you open it.
          </p>
          <Act onClick={() => go(`/p/${encodeURIComponent(label)}`, true)}>Done</Act>
        </section>
      </main>
    )
  }

  return (
    <main className="page">
      <Top title={`Post in ${n.market}`} back={`/p/${encodeURIComponent(label)}`} />
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          void post.run()
        }}
      >
        {shownFields.map((f) => (
          <FieldInput key={f.name} field={f} several={isSeveral(f, role)} value={answers[f.name]} onChange={(v) => set(f.name, v)} photos={photos} onPhotos={setPhotos} />
        ))}
        <div className="foot">
          <Note text={post.note} />
          <Act busy={post.busy} onClick={() => post.run()}>
            Post
          </Act>
        </div>
      </form>
    </main>
  )
}

type InputProps = { field: AskedField; several: boolean; value: unknown; onChange: (v: unknown) => void; photos: File[]; onPhotos: (p: File[]) => void }

function FieldInput({ field: f, several, value, onChange, photos, onPhotos }: InputProps) {
  const head = (
    <>
      <span className="q">{f.question}</span>
      {f.hint && <span className="soft small">{f.hint}</span>}
    </>
  )
  if (f.type === 'choice' && f.choices) {
    const picked = several ? ((value as string[] | undefined) ?? []) : value
    if (several && f.choices.length > 16) {
      const list = picked as string[]
      const label = (v: string) => f.choices!.find((c) => c.value === v)?.label ?? v
      return (
        <label className="field">
          {head}
          {list.length > 0 && (
            <span className="picked">
              {list.map((v) => (
                <button key={v} type="button" className="chip pick on" aria-label={`Remove ${label(v)}`} onClick={() => onChange(list.filter((x) => x !== v))}>
                  {label(v)} ×
                </button>
              ))}
            </span>
          )}
          <select value="" onChange={(e) => e.target.value && onChange([...list, e.target.value])}>
            <option value="">{list.length ? 'Add another' : 'Pick one or more'}</option>
            {[...f.choices]
              .filter((c) => !list.includes(c.value))
              .sort((a, b) => a.label.localeCompare(b.label))
              .map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
          </select>
        </label>
      )
    }
    if (!several && f.choices.length > 8) {
      return (
        <label className="field">
          {head}
          <select value={(picked as string) ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
            <option value="">Pick one</option>
            {f.choices.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      )
    }
    return (
      <fieldset className="field">
        <legend>{head}</legend>
        <div className="chips">
          {f.choices.map((c) => {
            const on = several ? (picked as string[]).includes(c.value) : picked === c.value
            return (
              <button
                key={c.value}
                type="button"
                className={on ? 'chip pick on' : 'chip pick'}
                aria-pressed={on}
                onClick={() => {
                  if (!several) return onChange(on ? undefined : c.value)
                  const list = picked as string[]
                  onChange(on ? list.filter((v) => v !== c.value) : [...list, c.value])
                }}
              >
                {c.label}
              </button>
            )
          })}
        </div>
      </fieldset>
    )
  }
  if (f.type === 'photo') {
    return (
      <label className="field">
        {head}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple={several} onChange={(e) => onPhotos([...(e.target.files ?? [])])} />
        {photos.length > 0 && <span className="soft small">{photos.length === 1 ? 'One photo' : `${photos.length} photos`}</span>}
      </label>
    )
  }
  if (f.type === 'price') {
    const p = (value as { amount?: string; currency?: string; per?: string } | undefined) ?? {}
    const currency = p.currency ?? 'USD'
    return (
      <label className="field">
        {head}
        <span className="pair">
          <input inputMode="decimal" placeholder="0" value={p.amount ?? ''} onChange={(e) => onChange(e.target.value ? { ...p, amount: e.target.value, currency } : undefined)} />
          <input aria-label="Currency" className="short" value={currency} maxLength={3} onChange={(e) => onChange({ ...p, amount: p.amount ?? '', currency: e.target.value.toUpperCase() })} />
        </span>
        {f.hourly && (
          <span className="switch">
            <input
              type="checkbox"
              aria-label="An hour"
              checked={p.per === 'hour'}
              onChange={(e) => onChange({ ...p, amount: p.amount ?? '', currency, ...(e.target.checked ? { per: 'hour' } : { per: undefined }) })}
            />
            <span>An hour</span>
          </span>
        )}
      </label>
    )
  }
  if (f.type === 'place') {
    return (
      <div className="field">
        {head}
        <Act
          kind="outline"
          onClick={() => navigator.geolocation.getCurrentPosition((at) => onChange({ lat: at.coords.latitude.toFixed(3), lon: at.coords.longitude.toFixed(3), radiusKm: f.start?.radiusKm ?? 10 }))}
        >
          {value ? 'Near you' : 'Use where I am'}
        </Act>
      </div>
    )
  }
  if (f.type === 'date') {
    const on = (value as { on?: string } | undefined)?.on ?? ''
    return (
      <label className="field">
        {head}
        <input type="date" value={on} onChange={(e) => onChange(e.target.value ? { on: e.target.value } : undefined)} />
      </label>
    )
  }
  const long = f.type === 'text' && f.ask?.long
  return (
    <label className="field">
      {head}
      {long ? (
        <textarea rows={4} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input inputMode={f.type === 'number' ? 'decimal' : f.type === 'link' ? 'url' : 'text'} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  )
}
