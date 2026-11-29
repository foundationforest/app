// Your first profiles, in setup, or New profile, from Home (with a back arrow): one screen. Over the
// markets, a search over their whole names and their roles' words; then every market as a tile, live
// and beta alike, two to a row on a phone, on a laptop as many columns of about 170px as fit: its
// color filling it, its icon big and faint at the top right, cut by the tile's edge, and its whole
// name in white at the bottom left, two lines at most. The whole tile is its one button, so nothing on
// it looks like a second: on Your first profiles alone, a plain white + at its top left while one of
// its roles has no profile of the person's, none once every one is theirs. Its words for screen
// readers say which roles are theirs. A tap opens the market's roles in a sheet (MarketSheet.tsx),
// where a role's row makes its profile and the sheet stays; the open sheet's market is kept in the
// page's history, so a reload (a new version's) or Back from a profile its row opened finds it open
// again. In setup, Continue, strong green, at the foot, always, since profiles are optional: on to
// Connect your AI, or back to an AI app's login when one waits (App.tsx).

import { type CSSProperties, useState } from 'react'

import { MarketIcon, colorOf, iconOf } from '../avatar.tsx'
import { useProfiles } from '../hooks.ts'
import { Icon } from '../icons.tsx'
import { marketList, roleWords } from '../markets.ts'
import { Top } from '../ui.tsx'
import { MarketSheet } from './MarketSheet.tsx'

type Props = {
  /** Your first profiles, in setup: Continue at the foot, and no back. */
  setup: boolean
  /** A role the person has: its profile. */
  onOpen: (address: string) => void
  onBack: () => void
  onContinue: () => void
  /** A link's label (links.ts): its market's sheet opens with the page, and its Create gives the profile to every AI app at once (MarketSheet.tsx). */
  link?: string
}

/** The market whose sheet the page's history keeps open, or null. */
const sheetKept = (): string | null => {
  const sheet = (history.state as { sheet?: unknown } | null)?.sheet
  return typeof sheet === 'string' ? sheet : null
}

export function NewProfile({ setup, onOpen, onBack, onContinue, link }: Props) {
  const list = useProfiles()
  const [query, setQuery] = useState('')
  const [open, setShown] = useState<string | null>(sheetKept)
  /** A market's sheet opened, or closed with null, and kept so in this page's history entry. */
  const setOpen = (market: string | null) => {
    const { sheet: _, ...rest } = (history.state ?? {}) as Record<string, unknown>
    history.replaceState(market ? { ...rest, sheet: market } : rest, '')
    setShown(market)
  }
  const market = marketList.find((m) => m.market === open)

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = marketList.filter((m) => words.every((w) => [m.words, ...m.roles.map((p) => p.role)].join(' ').toLowerCase().includes(w)))
  return (
    <main className="new-profile">
      {setup ? (
        <h1>Your first profiles</h1>
      ) : (
        <>
          <Top onBack={onBack} />
          <h1>New profile</h1>
        </>
      )}
      <input type="search" aria-label="Search" placeholder="Search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="market-tiles">
        {shown.map((m) => {
          const icon = iconOf(m.market)
          const mine = m.roles.filter((p) => list.some((q) => q.label === p.label))
          const label = [m.words, ...(m.beta ? ['beta'] : []), ...(mine.length ? [`yours: ${mine.map((p) => roleWords(p.role)).join(', ')}`] : [])].join(', ')
          return (
            <button key={m.market} className="market-tile" style={{ '--h': colorOf(m.market) } as CSSProperties} aria-label={label} onClick={() => setOpen(m.market)}>
              {icon ? <MarketIcon name={icon} /> : <span className="letter" aria-hidden>{m.words.charAt(0)}</span>}
              {setup && mine.length < m.roles.length && (
                <span className="tile-plus" aria-hidden>
                  <Icon name="plus" bold />
                </span>
              )}
              <span className="tile-name">{m.words}</span>
            </button>
          )
        })}
      </div>
      {setup && (
        <>
          <div className="fill" />
          <div className="foot">
            <button className="primary" onClick={onContinue}>
              Continue
            </button>
          </div>
        </>
      )}
      {market && <MarketSheet market={market} mine={list} {...(link && { link })} onOpen={onOpen} onClose={() => setOpen(null)} />}
    </main>
  )
}
