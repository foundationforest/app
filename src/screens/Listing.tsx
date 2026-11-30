// A listing, new or edited, from a profile: an offer or a request, as the profile's role names it,
// the same form in every market, read from its market file alone (form.ts), never a field by name
// but the ones the pieces page itself names: a listing's title, description and contact. At the
// top, a back arrow, New offer, New request or Edit offer, and the profile's avatar at the right.
// Then the listing's words, one white card: its title, one line, bold, then under a hairline its
// description, four lines tall, each box saying what it is. Then its photos, in a market that has
// them (Photos.tsx); then the market's own fields, in the order it asks them, contact last, each
// shown while the answers it depends on hold and dropped when they no longer do: each its label and
// one white box (Field.tsx). No question, no hint, no beta line. On a laptop, beside the form, How
// it reads: the listing as others see it, as it is filled in (ListingRead.tsx). An edit opens with
// what still fits its market today, so a listing an older market shaped is posted again in today's,
// in place of the old one: one yellow line at its top, "This market changed. Redo what is in
// yellow.", and each field whose answer no longer fit in yellow until it is answered again.
// Everything is checked before the unlock (flows/entries.ts), refused only where the markets'
// checkEntry refuses, its hours first put in the zone of the place nearest its own place's centre,
// else the device's (places/ask.ts, zoneOf); then one unlock moves each circle set on the map by up
// to a tenth of its radius (near.ts), signs it, writes it and sends its new photos, and the device
// keeps the currency its price was in, for the next one. Its path is set as the form opens, so
// posting again after a photo did not go writes the same listing, never a second. The foot stays as
// the form scrolls: Post, the whole width; an edit's Delete, a red line button asking again in its
// own place (Delete this offer?, Cancel and Delete), and Save.

import { useRef, useState } from 'react'

import type { Body } from '@foundationforest/folders'

import { Avatar } from '../avatar.tsx'
import { config } from '../config.ts'
import { deviceZone, hasHours, withZones } from '../dates.ts'
import { type Profile, keepCurrency, passkey } from '../device.ts'
import { FieldBox, given } from '../fields/Field.tsx'
import { type Picked, Photos } from '../fields/Photos.tsx'
import { newPhotos, withFiles } from '../flows/photos.ts'
import { type Posted, check, newPath, post, unpost } from '../flows/entries.ts'
import { applies, fitted, formFields, settled } from '../form.ts'
import { useProfiles } from '../hooks.ts'
import { Loader } from '../mark.tsx'
import { type Asked, kindWords, markets, pairOf } from '../markets.ts'
import { withPlacesMoved } from '../near.ts'
import { withSeed } from '../passkey.ts'
import { zoneOf } from '../places/ask.ts'
import { isPlace, isPrice } from '../show.ts'
import { AskAgain, Line, Top, UnlockIcon, useAction } from '../ui.tsx'
import { ListingRead } from './ListingRead.tsx'

type Props = { me: Profile; edit?: Posted; onDone: () => void; onBack: () => void }

/** What an edit of a listing its market outgrew says at its top. */
export const REDO = 'This market changed. Redo what is in yellow.'

/** A body with what was left out left out. */
export const clean = (body: Body): Body => Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as Body

/** The listing's own words, the names the pieces page gives them: its title and its description. */
const WORDS = ['title', 'description']

export function Listing({ me, edit, onDone, onBack }: Props) {
  const mine = useProfiles()
  const { market: name, role, offers } = pairOf(me.label)
  const market = markets.market(name)
  const fields = market ? formFields(market, role) : []
  const words = fields.filter((f) => WORDS.includes(f.name) && f.piece === 'text')
  const photoFields = fields.filter((f) => f.piece === 'photo')
  const rows = fields.filter((f) => !words.includes(f) && !photoFields.includes(f))
  // What still fits, and which answers didn't, so their fields are marked.
  const [start] = useState(() => (edit ? fitted(name, role, edit.body) : { body: {}, dropped: [] }))
  const [values, setValues] = useState<Body>(start.body)
  const [path] = useState(() => edit?.path ?? newPath('listing'))
  const picked = useRef<Picked>(new Map()).current

  const send = useAction(async () => {
    const bytes = new Map([...picked].map(([sha, p]) => [sha, p.bytes]))
    const files = withFiles(clean(values), photoFields.map((f) => f.name), bytes)
    // Its hours in its place's zone, else the device's: the place, one a listing, as the form holds it.
    const place = fields.filter((f) => f.piece === 'place').flatMap((f) => [files[f.name]].flat()).find(isPlace)
    const body = hasHours(fields, files) ? withZones(fields, files, place ? await zoneOf(place) : deviceZone()) : files
    await check(config, me, 'listing', body, mine)
    await withSeed(passkey()!, async (seed) => post(config, seed, me, 'listing', await withPlacesMoved(seed, me.label, fields, body), path, newPhotos(body, bytes)))
    for (const f of fields) if (f.piece === 'price' && isPrice(body[f.name])) keepCurrency((body[f.name] as { currency: string }).currency)
    onDone()
  })
  const remove = useAction(async () => {
    await withSeed(passkey()!, (seed) => unpost(config, seed, me, path))
    onDone()
  })
  const [asking, setAsking] = useState(false)

  // The device keeps no profile in a market the directory doesn't list (markets.ts, `listed`).
  if (!market) return null
  const set = (n: string, v: unknown) => setValues((was) => settled(fields, { ...was, [n]: v as Body[string] }))
  const changed = (f: Asked) => start.dropped.includes(f.name) && values[f.name] === undefined
  const word = kindWords('listing', me.label)
  const busy = send.busy || remove.busy
  return (
    <main className="listing-page">
      <Top onBack={onBack} right={<Avatar label={me.label} size="sm" />}>
        <h1 className="bar-title">{`${edit ? 'Edit' : 'New'} ${word.toLowerCase()}`}</h1>
      </Top>
      {start.dropped.length > 0 && <p className="redo">{REDO}</p>}
      <div className="posting">
        <form
          id="listing"
          className="form boxes-form"
          onSubmit={(e) => {
            e.preventDefault()
            void send.run()
          }}
        >
          {words.length > 0 && (
            <div className="words-card">
              {words.map((f) => {
                const text = typeof values[f.name] === 'string' ? (values[f.name] as string) : ''
                const props = { 'aria-label': f.label, placeholder: f.label, defaultValue: text, className: changed(f) ? 'changed' : undefined }
                return f.name === 'title' ? (
                  <input key={f.name} {...props} name="title" autoComplete="off" onChange={(e) => set(f.name, given(e.target.value))} />
                ) : (
                  <textarea key={f.name} {...props} name="description" rows={4} onChange={(e) => set(f.name, given(e.target.value))} />
                )
              })}
            </div>
          )}
          {photoFields
            .filter((f) => applies(f, values))
            .map((f) => (
              <div key={f.name} className={changed(f) ? 'photos-row changed' : 'photos-row'}>
                <Photos label={f.label} many={f.several === true} value={values[f.name]} onChange={(v) => set(f.name, v)} picked={picked} />
              </div>
            ))}
          {rows
            .filter((f) => applies(f, values))
            .map((f) => (
              <FieldBox key={f.name} field={f} value={values[f.name]} request={!offers} changed={changed(f)} onChange={(v) => set(f.name, v)} />
            ))}
        </form>
        <aside className="how-it-reads" aria-label="How it reads">
          <p className="xs muted">How it reads</p>
          <ListingRead label={me.label} address={me.address} body={values} />
        </aside>
      </div>
      <div className="foot">
        <Line note={send.note} />
        {edit ? (
          <div className={asking ? 'pair asking' : 'pair'}>
            <AskAgain words="Delete" ask={`Delete this ${word.toLowerCase()}?`} look="danger line" unlock busy={remove.busy} disabled={busy} note={remove.note} onAsking={setAsking} onYes={() => remove.run()} />
            {!asking && (
              <button type="submit" form="listing" className="primary" disabled={busy}>
                {send.busy ? <Loader /> : <><UnlockIcon /> Save</>}
              </button>
            )}
          </div>
        ) : (
          <button type="submit" form="listing" className="primary" disabled={busy}>
            {send.busy ? <Loader /> : <><UnlockIcon /> Post</>}
          </button>
        )}
      </div>
    </main>
  )
}
