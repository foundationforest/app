// A profile: its market and role at the top, its credits and Add (ProfileCredits.tsx), then its listings, read from its folder with the seed,
// each its title and its first lines, then Post, which opens the posting form. Tell Forest at the
// foot of the profile and of each listing. Its messages are on Messages.

import { useEffect, useState } from 'react'

import { type ListingRead, readListings, removeListing } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { keeper, named } from '../flows/profiles.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { ifHeld, withSeed } from '../session.ts'
import { Act, Note, TellForest, Top, priceWords, useAction, useTwoTap } from '../ui.tsx'
import { ProfileCredits } from './ProfileCredits.tsx'

/** A listing's body as a screen reads it: its title, its words, its price. */
export function shown(body: unknown): { title: string; text: string; price: string } {
  const b = (body ?? {}) as Record<string, unknown>
  const title = typeof b.title === 'string' ? b.title : 'A listing'
  const text = typeof b.description === 'string' ? b.description : ''
  const price = priceWords(b.price as { amount?: string; currency?: string; per?: string } | undefined)
  return { title, text, price }
}

export function Profile({ label }: { label: string }) {
  const n = named(label)
  const [listings, setListings] = useState<ListingRead[] | null>(null)
  const read = async (seed: Uint8Array) => setListings((await readListings(seed, label, HOSTS)).listings)
  useEffect(() => void ifHeld(read).catch(() => undefined), [label])
  const load = useAction(async () => withSeed(read))
  const sure = useTwoTap()
  const remove = useAction(async (id: string) =>
    withSeed(async (seed) => {
      await removeListing(seed, await keeper(seed), label, id, HOSTS)
      await read(seed)
    }),
  )

  return (
    <main className="page">
      <Top back="/" />
      <header className="profile-head">
        <span className="check-icon big">
          <Icon name={n.icon} size={32} />
        </span>
        <span className="two">
          <h1>{n.market}</h1>
          <span className="soft">{n.role}</span>
        </span>
      </header>

      <ProfileCredits label={label} market={n.market} />

      <div className="section-head">
        <h2>{n.offers ? 'Offers' : 'Requests'}</h2>
        <button type="button" className="pill new" onClick={() => go(`/p/${encodeURIComponent(label)}/post`)}>
          <Icon name="plus" bold size={16} /> Post
        </button>
      </div>

      {listings === null ? (
        <section className="panel">
          <Note text={load.note} />
          <Act kind="outline" busy={load.busy} onClick={() => load.run()}>
            Show listings
          </Act>
        </section>
      ) : listings.length === 0 ? (
        <p className="soft">Nothing posted yet. Your AI can post for you, or tap Post.</p>
      ) : (
        <ul className="listings">
          {listings.map((l) => {
            const s = shown(l.body)
            return (
              <li key={l.id} className="card listing">
                <div className="listing-head">
                  <strong>{s.title}</strong>
                  {s.price && <span className="chip">{s.price}</span>}
                </div>
                {s.text && <p className="clip">{s.text}</p>}
                <div className="listing-foot">
                  <TellForest about={`the listing ${s.title}`} />
                  <button type="button" className={sure.armed === l.id ? 'quiet confirm' : 'quiet'} disabled={remove.busy} onClick={() => sure.tap(l.id) && void remove.run(l.id)}>
                    {sure.armed === l.id ? 'Tap again to remove' : 'Remove'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <Note text={remove.note} />
      <div className="fill" />
      <div className="foot center">
        <TellForest about={`the profile ${n.market}, ${n.role}`} />
      </div>
    </main>
  )
}
