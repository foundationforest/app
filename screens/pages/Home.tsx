// Home: the mark and Forest at the top, then the one thing Forest is used through, your AI, as a
// card that opens Connect your AI; then Profiles, with the checks the person holds beside it and New
// at the right, and each profile as a row: its market's icon, the market in bold and the role under
// it. Nothing on Home asks the passkey: the device remembers which profiles are the person's, and
// reads them again quietly while the seed is held.

import { useEffect } from 'react'

import { named, readProfiles } from '../flows/profiles.ts'
import { Icon } from '../icons.tsx'
import { Mark } from '../mark.tsx'
import { go } from '../router.ts'
import { ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Note, Tabs, useAction } from '../ui.tsx'
import { Wordmark } from '../wordmark.tsx'

export function Home() {
  const { profiles, checks } = useSession()
  useEffect(() => void ifHeld(readProfiles).catch(() => undefined), [])
  const load = useAction(async () => void (await withSeed(readProfiles)))

  return (
    <main className="page with-tabs">
      <header className="brandbar">
        <Mark size={28} />
        <Wordmark />
      </header>

      <button type="button" className="card ai-card" onClick={() => go('/ai')}>
        <span className="check-icon">
          <Icon name="sparkle" fill />
        </span>
        <span className="two">
          <strong>Use Forest through your AI</strong>
          <span className="soft">Connect Claude, ChatGPT or any AI app.</span>
        </span>
      </button>

      <div className="section-head">
        <h2>Profiles</h2>
        <span className="badges">
          {checks.includes('face') && <Icon name="scan-smiley" fill size={18} label="Verified with Face" />}
          {checks.includes('id') && <Icon name="identification-card" fill size={18} label="Verified with Face and ID" />}
          {checks.length === 0 && (
            <button type="button" className="pill" onClick={() => go('/verify')}>
              Get verified
            </button>
          )}
        </span>
        <button type="button" className="pill new" onClick={() => go('/new')}>
          <Icon name="plus" bold size={16} /> New
        </button>
      </div>

      {profiles === null ? (
        <section className="panel">
          <p className="soft">Unlock to see your profiles.</p>
          <Note text={load.note} />
          <Act kind="outline" busy={load.busy} onClick={() => load.run()}>
            Show my profiles
          </Act>
        </section>
      ) : profiles.length === 0 ? (
        <section className="panel">
          <p className="soft">No profiles yet. Start one for each thing you offer or look for.</p>
          <Act onClick={() => go('/new')}>Start a profile</Act>
        </section>
      ) : (
        <ul className="rows card">
          {profiles.map((label) => {
            const n = named(label)
            return (
              <li key={label}>
                <button type="button" className="row link" onClick={() => go(`/p/${encodeURIComponent(label)}`)}>
                  <span className="check-icon">
                    <Icon name={n.icon} />
                  </span>
                  <span className="two">
                    <strong>{n.market}</strong>
                    <span className="soft small">{n.role}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <Tabs />
    </main>
  )
}
