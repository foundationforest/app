// Home: the mark and Search Forest on one row (search.tsx), then Profiles with New, and each market
// profile as a row in its market's colour, its icon, the market in bold and the role under it, and
// how many of its conversations have news not opened here. People is no market, and shows nowhere
// (flows/profiles.ts, marketLabels). On a laptop the rail has the mark and the search, the profiles
// stand in two columns, and each card shows its first listings under its head, read from its folder
// one profile after another. Nothing on Home asks the passkey: the device remembers which profiles
// are the person's, and reads them again quietly while the seed is held. No ratings here, on
// purpose: asking an index about several of the person's profiles at once would tell it they are one
// person's.
import { useEffect, useState } from 'react'

import { paintOf } from '../colours.ts'
import { type Mine, lastMine, listingWord, readMine, shownOf } from '../flows/listings.ts'
import { marketLabels, named, readProfiles } from '../flows/profiles.ts'
import { useUnread } from '../flows/unread.ts'
import { Icon } from '../icons.tsx'
import { Mark } from '../mark.tsx'
import { Search } from '../search.tsx'
import { ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Link, Note, useAction } from '../ui.tsx'
import { useWide } from '../wide.ts'

/** How many listings a card shows under its head before "more". */
const SHOWN = 2

/** A card's listings on a laptop: the first few, then how many more, or none yet. */
function Listed({ label, mine }: { label: string; mine: Mine | undefined }) {
  if (!mine) return null
  const at = `/p/${encodeURIComponent(label)}`
  const more = mine.listings.length - SHOWN
  return (
    <ul className="card-listings">
      {mine.listings.slice(0, SHOWN).map((l) => {
        const s = shownOf(l)
        return (
          <li key={l.id}>
            <Link className="card-listing" to={`${at}/edit/${encodeURIComponent(l.id)}`}>
              <span className="title">{s.title}</span>
              {s.price && <strong>{s.price}</strong>}
            </Link>
          </li>
        )
      })}
      {more > 0 && (
        <li>
          <Link className="card-more" to={at}>
            {more} more ›
          </Link>
        </li>
      )}
      {mine.listings.length === 0 && <li className="card-none">No {listingWord(label)}s yet</li>}
    </ul>
  )
}

export function Home() {
  const kept = useSession().profiles
  // As last read: a list kept before People was left out of it still shows none.
  const profiles = kept && marketLabels(kept)
  const unread = useUnread()
  const wide = useWide()
  const [, redraw] = useState(0)
  useEffect(() => void ifHeld(readProfiles).catch(() => undefined), [])
  // On a laptop, each card's listings, one profile after another.
  useEffect(() => {
    if (!wide || !profiles?.length) return
    void ifHeld(async (seed) => {
      for (const l of profiles) {
        await readMine(seed, l).catch(() => undefined)
        redraw((n) => n + 1)
      }
    }).catch(() => undefined)
  }, [wide, profiles?.join()])
  const load = useAction(async () => void (await withSeed(readProfiles)))

  return (
    <main className="screen home">
      <div className="home-top">
        <Mark size={30} />
        <Search />
      </div>
      <div className="row-head">
        <h1>Profiles</h1>
        <Link className="new-pill" to="/new">
          <Icon name="plus" size={15} bold />
          <span>
            New<span className="lap-only"> profile</span>
          </span>
        </Link>
      </div>

      {profiles === null ? (
        <>
          <p className="sub">Your profiles show here once Forest opens.</p>
          <Note text={load.note} />
          <Act kind="outline" busy={load.busy} onClick={() => load.run()}>
            Show my profiles
          </Act>
        </>
      ) : profiles.length === 0 ? (
        <p className="sub">No profiles yet.</p>
      ) : (
        <ul className="profiles">
          {profiles.map((label) => {
            const n = named(label)
            const news = unread[label] ?? 0
            return (
              <li key={label} className="profile-card">
                <Link className={`profile-row ${paintOf(label)}`} to={`/p/${encodeURIComponent(label)}`}>
                  <span className="icon">
                    <Icon name={n.icon} size={26} weight="fill" />
                  </span>
                  <span className="named">
                    <strong>{n.market}</strong>
                    <span>{n.role.toLowerCase()}</span>
                  </span>
                  {news > 0 && (
                    <>
                      <span className="count" aria-hidden="true">
                        {news}
                      </span>
                      <span className="unseen">, {news === 1 ? '1 conversation with news' : `${news} conversations with news`}</span>
                    </>
                  )}
                </Link>
                {wide && <Listed label={label} mine={lastMine(label)} />}
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
