// Home: the mark and Search Forest on one row (search.tsx), then Profiles with New, and each market
// profile in its market's colour, its icon, the market in bold and the role under it, and how many
// of its conversations have news not opened here. On a phone each is a row; on a laptop the rail has
// the mark and the search, and the profiles are cards in a grid, two to four across as the window
// widens. People is no market, and shows nowhere (flows/profiles.ts, marketLabels). The device
// remembers which profiles are the person's, and Home reads them again quietly while the seed is
// held; only where it never read them does Home ask the passkey, as it opens (asking.ts). No
// ratings here, on purpose: asking an index about several of the person's profiles at once would
// tell it they are one person's.
import { useEffect } from 'react'

import { useAskOnOpen } from '../asking.ts'
import { paintOf } from '../colours.ts'
import { marketLabels, named, readProfiles } from '../flows/profiles.ts'
import { useUnread } from '../flows/unread.ts'
import { Icon } from '../icons.tsx'
import { Mark } from '../mark.tsx'
import { Search } from '../search.tsx'
import { ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Link, Note } from '../ui.tsx'

export function Home() {
  const kept = useSession().profiles
  // As last read: a list kept before People was left out of it still shows none.
  const profiles = kept && marketLabels(kept)
  const unread = useUnread()
  useEffect(() => void ifHeld(readProfiles).catch(() => undefined), [])
  const load = useAskOnOpen(async () => void (await withSeed(readProfiles)), profiles === null)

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
          <Act kind="outline" busy={load.busy} onClick={load.run}>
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
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
