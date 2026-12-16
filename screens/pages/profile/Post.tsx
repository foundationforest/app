// A new offer, or one opened to edit (a request where the role asks): the market's own questions for
// this role (listingFields), each shown only while it applies (its `when`), its title and words in a
// card at the top, its photos under them, then each field with its label above it (Fields.tsx). Post
// writes it under a new id, Save under its own (writeListingOrWait), paid from the stock; where the
// stock cannot pay for it yet it waits on the device and its profile says when it goes up. Under Save,
// Remove takes it down, on a second tap.

import { useEffect, useMemo, useState } from 'react'

import { type AskedField, type ListingRead, checkAnswer, fileOf, listingFields, readyPhoto } from '../../../inside/index.ts'
import { colourOf, paintOf } from '../../colours.ts'
import { HOSTS } from '../../config.ts'
import { lastMine, listingWord, readMine, removeMine, writeMine } from '../../flows/listings.ts'
import { named } from '../../flows/profiles.ts'
import { Icon } from '../../icons.tsx'
import { go } from '../../router.ts'
import { Said } from '../../said.ts'
import { ifHeld, withSeed } from '../../session.ts'
import { Act, Back, Note, useAction, useTwoTap } from '../../ui.tsx'
import { type Answers, Field, applies, isSeveral } from './Fields.tsx'
import { type Photo, Photos } from './Photos.tsx'

/** A photo picked, made ready to post; one the browser cannot open says so. */
const madeReady = (file: File) =>
  readyPhoto(file).catch(() => {
    throw new Said(`${file.name} could not be opened as a photo. Pick another one.`)
  })

/** The fields named for the card at the top. */
const WORDS = ['title', 'description']

/** What an edited listing's body answers, its photos left to Photos. */
function answersOf(l: ListingRead, fields: AskedField[]): Answers {
  const body = (l.body ?? {}) as Answers
  return Object.fromEntries(fields.filter((f) => f.type !== 'photo' && body[f.name] !== undefined).map((f) => [f.name, body[f.name]]))
}

/** An edited listing's photos, in its body's order, by their names at the hosts. */
function photosOf(l: ListingRead, fields: AskedField[]): Photo[] {
  const field = fields.find((f) => f.type === 'photo')
  const named = field ? (l.body as Answers | null)?.[field.name] : undefined
  const list = Array.isArray(named) ? named : named === undefined ? [] : [named]
  return list.flatMap((sha) => l.files.filter((f) => f.sha256 === sha).map((kept): Photo => ({ kept })))
}

export function Post({ label, id }: { label: string; id: string | null }) {
  const n = named(label)
  const role = label.split('/')[1] ?? ''
  const word = listingWord(label)
  const back = `/p/${encodeURIComponent(label)}`
  const fields = useMemo(() => listingFields(label).filter((f) => !f.roles || f.roles.includes(role)), [label, role])
  const [answers, setAnswers] = useState<Answers>({})
  const [photos, setPhotos] = useState<Photo[]>([])
  const [hosts, setHosts] = useState<readonly string[]>(HOSTS)
  /** Whether the form holds what it edits: a new one at once, one to edit once its listing is read. */
  const [ready, setReady] = useState(id === null)

  const fill = (read: { listings: ListingRead[]; hosts: string[] } | undefined) => {
    const l = read?.listings.find((x) => x.id === id)
    if (!read || !l) return false
    setAnswers(answersOf(l, fields))
    setPhotos(photosOf(l, fields))
    setHosts(read.hosts)
    setReady(true)
    return true
  }
  useEffect(() => {
    if (id === null || fill(lastMine(label))) return
    void ifHeld((seed) => readMine(seed, label)).then(fill, () => undefined)
    // Once, for the listing this screen opened on.
  }, [label, id])
  const open = useAction(async () => {
    if (!fill(await withSeed((seed) => readMine(seed, label)))) throw new Said(`This ${word} is not in your profile any more.`)
  })

  const shown = fields.filter((f) => applies(f, answers))
  const set = (name: string, value: unknown) =>
    setAnswers((a) => {
      const next = { ...a }
      if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) delete next[name]
      else next[name] = value
      return next
    })

  const save = useAction(async () => {
    const body: Answers = {}
    for (const f of shown) {
      if (f.type === 'photo' || answers[f.name] === undefined) continue
      for (const a of isSeveral(f, role) && Array.isArray(answers[f.name]) ? (answers[f.name] as unknown[]) : [answers[f.name]]) {
        const wrong = checkAnswer(f, a)
        if (wrong) throw new Said(`${f.label}: ${wrong}`)
      }
      body[f.name] = answers[f.name]
    }
    const photo = shown.find((f) => f.type === 'photo')
    const kept = photo ? photos.flatMap((p) => ('kept' in p ? [p.kept] : [])) : []
    const files = photo ? await Promise.all(photos.flatMap((p) => ('picked' in p ? [madeReady(p.picked)] : []))) : []
    if (photo && kept.length + files.length) {
      const names = [...kept.map((k) => k.sha256), ...files.map((f) => fileOf(f.bytes, f.type).sha256)]
      body[photo.name] = isSeveral(photo, role) ? names : names[0]
    }
    await withSeed((seed) => writeMine(seed, label, id, { body: body as Parameters<typeof writeMine>[3]['body'], ...(kept.length && { kept }), ...(files.length && { files }) }))
    go(back, true)
  })
  const sure = useTwoTap()
  const remove = useAction(async () => {
    if (!sure.tap('remove')) return
    await withSeed((seed) => removeMine(seed, label, id!))
    go(back, true)
  })

  const words = WORDS.map((name) => shown.find((f) => f.name === name)).filter((f): f is AskedField => f !== undefined)
  const rest = shown.filter((f) => !words.includes(f))

  return (
    <main className={`screen post-screen ${colourOf(label.split('/')[0] ?? label)}`}>
      <div className="title-row">
        <Back to={back} />
        <h1>{id ? `Edit ${word}` : `New ${word}`}</h1>
        <span className={`mini-tile ${paintOf(label)}`} aria-hidden="true">
          <Icon name={n.icon} size={20} fill />
        </span>
      </div>
      {!ready ? (
        <>
          <p className="sub">Your {word} shows here once Forest opens.</p>
          <Note text={open.note} />
          <Act kind="outline" busy={open.busy} onClick={() => open.run()}>
            Open this {word}
          </Act>
        </>
      ) : (
        <>
          <form
            className="listing-form"
            onSubmit={(e) => {
              e.preventDefault()
              void save.run()
            }}
          >
            {words.length > 0 && (
              <section className="card words-card">
                {words.map((f) =>
                  f.ask?.long ? (
                    <textarea key={f.name} aria-label={f.label} placeholder={f.question} rows={4} value={(answers[f.name] as string) ?? ''} onChange={(e) => set(f.name, e.target.value)} />
                  ) : (
                    <input key={f.name} className="title-in" aria-label={f.label} placeholder={f.question} value={(answers[f.name] as string) ?? ''} onChange={(e) => set(f.name, e.target.value)} />
                  ),
                )}
              </section>
            )}
            {rest.map((f) =>
              f.type === 'photo' ? (
                <Photos key={f.name} label={f.label} several={isSeveral(f, role)} photos={photos} hosts={hosts} onChange={setPhotos} />
              ) : (
                <Field key={f.name} field={f} several={isSeveral(f, role)} value={answers[f.name]} onChange={(v) => set(f.name, v)} />
              ),
            )}
          </form>
          <div className="form-foot">
            <Note text={save.note ?? remove.note} />
            <Act busy={save.busy} disabled={remove.busy} onClick={() => save.run()}>
              {id ? 'Save' : 'Post'}
            </Act>
            {id && (
              <button type="button" className="text-link danger" disabled={remove.busy || save.busy} onClick={() => void remove.run()}>
                {sure.armed === 'remove' ? 'Tap again to remove' : `Remove ${word}`}
              </button>
            )}
          </div>
        </>
      )}
    </main>
  )
}
