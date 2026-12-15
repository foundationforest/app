// Home: the mark, then Profiles with New, and each profile as a row in its market's colour, its icon,
// the market in bold and the role under it. On a laptop the rail has the mark, and the profiles stand
// in two columns. Nothing on Home asks the passkey: the device remembers which profiles are the
// person's, and reads them again quietly while the seed is held. No ratings here, on purpose: asking
// an index about several of the person's profiles at once would tell it they are one person's.

import { useEffect } from 'react'

import { paintOf } from '../colours.ts'
import { named, readProfiles } from '../flows/profiles.ts'
import { Icon } from '../icons.tsx'
import { Mark } from '../mark.tsx'
import { ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Link, Note, useAction } from '../ui.tsx'

export function Home() {
  const { profiles } = useSession()
  useEffect(() => void ifHeld(readProfiles).catch(() => undefined), [])
  const load = useAction(async () => void (await withSeed(readProfiles)))

  return (
    <main className="screen home">
      <div className="home-top">
        <Mark size={30} />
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
            return (
              <li key={label}>
                <Link className={`profile-row ${paintOf(label)}`} to={`/p/${encodeURIComponent(label)}`}>
                  <span className="icon">
                    <Icon name={n.icon} size={26} weight="fill" />
                  </span>
                  <span className="named">
                    <strong>{n.market}</strong>
                    <span>{n.role.toLowerCase()}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
