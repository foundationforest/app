// Your first profiles, in setup, or New profile, from Home: each market a person can start a profile
// in, every one the shapes hold (flows/profiles.ts), as a tile in its colour, two to a row on a phone. In setup a market where a profile is started is ringed, with a tick in its
// corner; the others show a plus; its back arrow leads to Start (LeaveSetup.tsx). A tile opens its roles in a sheet, where Start starts that profile
// and the sheet stays. In setup, Continue at the foot, always, since profiles are optional: on to
// Connect your AI. "Your AI can use it" is not here: no call adds a profile to an AI app already
// connected.

import { useState } from 'react'

import { colourOf, paintOf } from '../colours.ts'
import { type Market, markets, startProfile } from '../flows/profiles.ts'
import { proveSoon } from '../flows/trust.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { change, useSession, withSeed } from '../session.ts'
import { Act, Back, Note, Sheet, useAction } from '../ui.tsx'
import { LeaveSetup } from './LeaveSetup.tsx'

export function NewProfile({ setup }: { setup: boolean }) {
  const { profiles } = useSession()
  const [open, setOpen] = useState<Market | null>(null)
  const mine = new Set(profiles ?? [])
  return (
    <main className={setup ? 'screen first-profiles' : 'screen'}>
      {setup ? (
        <div className="title-row">
          <LeaveSetup />
          <h1>Your first profiles</h1>
        </div>
      ) : (
        <div className="title-row">
          <Back to="/" />
          <h1>New profile</h1>
        </div>
      )}
      <div className={setup ? 'markets' : 'markets plain'}>
        {markets.map((m) => {
          const has = setup && m.roles.some((r) => mine.has(r.label))
          return (
            <button key={m.name} type="button" className={`market deep ${colourOf(m.name)}${has ? ' has' : ''}`} onClick={() => setOpen(m)}>
              <span>
                <Icon name={m.icon} size={28} weight="fill" />
                {setup && (
                  <span className="corner">
                    <Icon name={has ? 'check' : 'plus'} size={has ? 15 : 18} bold label={has ? 'Started' : undefined} />
                  </span>
                )}
              </span>
              <strong>{m.words}</strong>
            </button>
          )
        })}
      </div>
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
      {open && <RoleSheet market={open} mine={mine} onClose={() => setOpen(null)} />}
    </main>
  )
}

/** A market's roles, each started with Start, or ticked once it is; while one starts, one quiet line under them that it can take a while: its proofs are made on the device. `onStarted`, told once one is started. */
export function RoleSheet({ market, mine, onClose, onStarted }: { market: Market; mine: Set<string>; onClose: () => void; onStarted?: (label: string) => void }) {
  const [starting, setStarting] = useState<string | null>(null)
  const start = useAction(async (label: string) => {
    setStarting(label)
    try {
      await withSeed((seed) => startProfile(seed, label))
      proveSoon()
    } finally {
      setStarting(null)
    }
    onStarted?.(label)
  })
  return (
    <Sheet label={market.words} onClose={onClose}>
      <div className="sheet-title">
        <h2>{market.words}</h2>
      </div>
      <ul className="roles">
        {market.roles.map((r) => (
          <li key={r.label} className="role">
            <span className={`role-tile ${paintOf(r.label)}`}>
              <Icon name={market.icon} size={25} weight="fill" />
            </span>
            <strong>{r.role.charAt(0).toUpperCase() + r.role.slice(1)}</strong>
            {mine.has(r.label) ? (
              <span className="good round">
                <Icon name="check" size={15} bold label="Started" />
              </span>
            ) : (
              <Act kind="small" busy={starting === r.label} disabled={starting !== null} onClick={() => start.run(r.label)}>
                Start
              </Act>
            )}
          </li>
        ))}
      </ul>
      {starting && <p className="wait-line" role="status">This can take up to 30 seconds.</p>}
      <Note text={start.note} />
    </Sheet>
  )
}
