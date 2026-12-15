// A profile's own page: its market's head, with back, its messages (and how many have news not
// opened here) and its market and role; the rating an index gives it, which opens its Reviews, asked
// for this one profile alone (flows/standing.ts); then its listings, read with the seed, each its
// first photo, title and price, a "!" on one that does not fit its market, and the ones still
// waiting for the stock (inside/waiting.ts); then New offer, or New request where the role asks.
// Pressing a listing opens it to edit (Post.tsx).

import { useEffect, useState } from 'react'

import type { FileName, IndexProfile } from '../../../inside/index.ts'
import { colourOf, paintOf } from '../../colours.ts'
import { type Mine, goingUp, lastMine, listingWord, photoUrl, readMine, shownOf } from '../../flows/listings.ts'
import { named } from '../../flows/profiles.ts'
import { myStanding, ratingWords, reviewsWords } from '../../flows/standing.ts'
import { useUnread } from '../../flows/unread.ts'
import { Icon } from '../../icons.tsx'
import { go } from '../../router.ts'
import { ifHeld, withSeed } from '../../session.ts'
import { Act, Link, Note, useAction } from '../../ui.tsx'

/** A listing's first photo, from its folder's hosts; the market's light tile until it comes, or where it has none. */
function Thumb({ hosts, photo, dim = false }: { hosts: readonly string[]; photo: FileName | null; dim?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    if (photo) void photoUrl(hosts, photo).then((u) => live && setUrl(u))
    return () => void (live = false)
  }, [hosts, photo])
  return <span className={dim ? 'thumb dim' : 'thumb'}>{url && <img src={url} alt="" />}</span>
}

export function Profile({ label }: { label: string }) {
  const n = named(label)
  const word = listingWord(label)
  const at = `/p/${encodeURIComponent(label)}`
  const unread = useUnread()[label] ?? 0
  const [mine, setMine] = useState<Mine | undefined>(() => lastMine(label))
  const [standing, setStanding] = useState<IndexProfile | null>(null)
  const read = async (seed: Uint8Array) => {
    setMine(await readMine(seed, label))
    setStanding(await myStanding(seed, label).catch(() => null))
  }
  useEffect(() => {
    setMine(lastMine(label))
    setStanding(null)
    void ifHeld(read).catch(() => undefined)
  }, [label])
  const load = useAction(async () => void (await withSeed(read)))
  const rating = standing?.rating

  return (
    <main className={`screen profile-screen ${colourOf(label.split('/')[0] ?? label)}`}>
      <header className={`profile-head ${paintOf(label)}`}>
        <div className="head-bar">
          <button type="button" className="ring" aria-label="Back" onClick={() => go('/')}>
            <Icon name="arrow-left" size={20} />
          </button>
          <span className="space" />
          <Link className="ring" to={`/messages?p=${encodeURIComponent(label)}`}>
            <Icon name="chat" size={20} label={unread ? `Messages, ${unread} with news` : 'Messages'} />
            {unread > 0 && (
              <span className="count" aria-hidden="true">
                {unread}
              </span>
            )}
          </Link>
        </div>
        <div className="head-name">
          <span className="head-tile">
            <Icon name={n.icon} size={36} fill />
          </span>
          <span>
            <h1>{n.market}</h1>
            <span>{n.role.toLowerCase()}</span>
          </span>
        </div>
        {rating && (
          <Link className="rating-chip" to={`${at}/reviews`}>
            <Icon name="star" size={15} fill />
            <strong>{ratingWords(rating.value)}</strong> {reviewsWords(rating.count)}
            <Icon name="caret-right" size={13} />
          </Link>
        )}
      </header>

      <div className="profile-body">
        {!mine ? (
          <>
            <p className="sub">Your {word}s show here once Forest opens.</p>
            <Note text={load.note} />
            <Act kind="outline" busy={load.busy} onClick={() => load.run()}>
              Show my {word}s
            </Act>
          </>
        ) : (
          <ul className="listings">
            {mine.waiting.map((w) => (
              <li key={w.id} className="card listing waiting">
                <Thumb hosts={mine.hosts} photo={null} dim />
                <span className="two">
                  <strong>New {word}</strong>
                  <span className="mute">
                    <Icon name="clock" size={14} /> {goingUp(w.by)}
                  </span>
                </span>
              </li>
            ))}
            {mine.listings.map((l) => {
              const s = shownOf(l)
              return (
                <li key={l.id}>
                  <Link className="card listing" to={`${at}/edit/${encodeURIComponent(l.id)}`}>
                    <Thumb hosts={mine.hosts} photo={s.photo} />
                    <strong className="title">{s.title}</strong>
                    {l.why && (
                      <span className="caution" role="img" aria-label={`Does not fit its market: ${l.why}`} title={l.why}>
                        !
                      </span>
                    )}
                    {s.price && <strong className="price-tag">{s.price}</strong>}
                  </Link>
                </li>
              )
            })}
            {mine.listings.length + mine.waiting.length === 0 && <li className="sub">No {word}s yet.</li>}
          </ul>
        )}
        <div className="profile-foot">
          <Link className="btn" to={`${at}/post`}>
            <Icon name="plus" size={16} bold /> New {word}
          </Link>
        </div>
      </div>
    </main>
  )
}
