// Your first profiles, in setup, or New profile, from Home: every market as a tile, its icon and
// its name, two to a row on a phone. A tap opens its roles in a sheet, where a role's row starts that
// profile and the sheet stays. A profile already started shows Started. In setup, Continue at the
// foot, always, since profiles are optional: on to Connect your AI.

import { useState } from 'react'

import { type Market, markets, startProfile } from '../flows/profiles.ts'
import { proveSoon } from '../flows/trust.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { change, useSession, withSeed } from '../session.ts'
import { Act, Note, Sheet, Top, useAction } from '../ui.tsx'

export function NewProfile({ setup }: { setup: boolean }) {
  const { profiles } = useSession()
  const [open, setOpen] = useState<Market | null>(null)
  const mine = new Set(profiles ?? [])
  return (
    <main className="page">
      <Top title={setup ? 'Your first profiles' : 'New profile'} back={setup ? undefined : '/'} />
      <p className="lead">A profile for each thing you offer or look for. Your AI uses them for you.</p>
      <div className="tiles">
        {markets.map((m) => {
          const has = m.roles.some((r) => mine.has(r.label))
          return (
            <button key={m.name} type="button" className={has ? 'tile has' : 'tile'} onClick={() => setOpen(m)}>
              <Icon name={m.icon} size={28} />
              <span>{m.words}</span>
              {has && <Icon name="check" bold size={16} label="You have a profile here" />}
            </button>
          )
        })}
      </div>
      <div className="fill" />
      {setup && (
        <div className="foot">
          <Act
            onClick={() => {
              change({ setup: 'ai' })
              go('/start/ai', true)
            }}
          >
            Continue
          </Act>
        </div>
      )}
      {open && <MarketSheet market={open} mine={mine} setup={setup} onClose={() => setOpen(null)} />}
    </main>
  )
}

function MarketSheet({ market, mine, setup, onClose }: { market: Market; mine: Set<string>; setup: boolean; onClose: () => void }) {
  const [starting, setStarting] = useState<string | null>(null)
  const start = useAction(async (label: string) => {
    setStarting(label)
    try {
      await withSeed((seed) => startProfile(seed, label))
      proveSoon()
    } finally {
      setStarting(null)
    }
  })
  return (
    <Sheet label={market.words} onClose={onClose}>
      <h2>
        <Icon name={market.icon} /> {market.words}
      </h2>
      <p className="soft">{market.summary}</p>
      <ul className="rows">
        {market.roles.map((r) => (
          <li key={r.label} className="row">
            <span className="two">
              <strong>{r.role.charAt(0).toUpperCase() + r.role.slice(1)}</strong>
              <span className="soft small">{r.offers ? 'You offer' : 'You look for'}</span>
            </span>
            {mine.has(r.label) ? (
              setup ? (
                <span className="chip ok">
                  <Icon name="check" bold size={16} /> Started
                </span>
              ) : (
                <Act kind="outline" onClick={() => go(`/p/${encodeURIComponent(r.label)}`)}>
                  Open
                </Act>
              )
            ) : (
              <Act busy={starting === r.label} disabled={starting !== null} onClick={() => start.run(r.label)}>
                Start
              </Act>
            )}
          </li>
        ))}
      </ul>
      <Note text={start.note} />
    </Sheet>
  )
}
