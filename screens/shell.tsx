// The app around the main screens. On a phone: the screen, and under the ones that are places
// (Home, Messages, You and what opens from You) the three tabs. From 900px wide: a rail on the left
// with the mark and Search Forest on its top row (search.tsx), the three places and the person's
// market profiles with New, and the screen beside it. On a phone the mark and the search are Home's
// top row. People is no market, so neither shows it (flows/profiles.ts, marketLabels).

import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'

import { marketLabels, named } from './flows/profiles.ts'
import { Icon } from './icons.tsx'
import { Mark } from './mark.tsx'
import { paintOf } from './colours.ts'
import { useUnread } from './flows/unread.ts'
import { usePath } from './router.ts'
import { Search } from './search.tsx'
import { useSession } from './session.ts'
import { Link } from './ui.tsx'

/** The three places, and which paths are in each. */
const PLACES = [
  { to: '/', icon: 'house', label: 'Home', has: (p: string) => p === '/' || p.startsWith('/p/') || p === '/new' },
  { to: '/messages', icon: 'chat', label: 'Messages', has: (p: string) => p.startsWith('/messages') },
  { to: '/you', icon: 'user', label: 'You', has: (p: string) => p.startsWith('/you') || p === '/ai' || p.startsWith('/verify') },
] as const

/** How many conversations have news not opened here, across the profiles: shown on Messages. */
function useNews(): number {
  return Object.values(useUnread()).reduce((a, b) => a + b, 0)
}

/** A place's count, drawn. */
function Count({ n }: { n: number }) {
  return n ? (
    <span className="count" aria-hidden="true">
      {n}
    </span>
  ) : null
}

/** The count's words, for a screen reader, after the place's name. */
function NewsWords({ n }: { n: number }) {
  return n ? <span className="unseen">, {n === 1 ? '1 with news' : `${n} with news`}</span> : null
}

/** The tabs at the foot of a phone's screen. */
function Tabs({ path }: { path: string }) {
  const news = useNews()
  return (
    <nav className="tabs" aria-label="Forest">
      {PLACES.map((p) => {
        const here = p.has(path)
        return (
          <Link key={p.to} to={p.to} current={here}>
            <span>
              <Icon name={p.icon} weight={here ? 'fill' : 'regular'} />
              {p.to === '/messages' && <Count n={news} />}
            </span>
            {p.label}
            {p.to === '/messages' && <NewsWords n={news} />}
          </Link>
        )
      })}
    </nav>
  )
}

/** The rail beside the screen on a laptop. */
function Rail({ path }: { path: string }) {
  const { profiles } = useSession()
  const news = useNews()
  return (
    <nav className="rail" aria-label="Forest">
      <div className="rail-top">
        <Mark size={28} />
        <Search />
      </div>
      {PLACES.map((p) => {
        const here = p.has(path) && !(p.to === '/' && path.startsWith('/p/'))
        return (
          <Link key={p.to} className="place" to={p.to} current={here}>
            <Icon name={p.icon} size={21} weight={here ? 'fill' : 'regular'} />
            <span>{p.label}</span>
            {p.to === '/messages' && (
              <>
                <Count n={news} />
                <NewsWords n={news} />
              </>
            )}
          </Link>
        )
      })}
      <div className="rail-head">
        <span>Profiles</span>
        <Link className="btn small ghost" to="/new">
          <Icon name="plus" size={13} bold /> New
        </Link>
      </div>
      {marketLabels(profiles ?? []).map((label) => {
        const n = named(label)
        const to = `/p/${encodeURIComponent(label)}`
        return (
          <Link key={label} className="mine" to={to} current={path === to}>
            <span className={paintOf(label)}>
              <Icon name={n.icon} size={17} weight="fill" />
            </span>
            <span>
              <strong>{n.market}</strong>
              <span className="mute">{n.role.toLowerCase()}</span>
            </span>
          </Link>
        )
      })}
    </nav>
  )
}

/** The screen inside the app around it: the rail on a laptop, and on a phone the tabs where `tabs`. */
export function Shell({ tabs, children }: { tabs: boolean; children: ReactNode }) {
  const path = usePath()
  const main = useRef<HTMLDivElement>(null)
  // Each new screen starts at its top: the screen scrolls inside the shell, not the window. A block,
  // as a browser's scrollTo may give back a promise, which React would take for the effect's cleanup.
  useEffect(() => {
    main.current?.scrollTo(0, 0)
  }, [path])
  return (
    <div className="shell">
      <Rail path={path} />
      <div className="shell-main" ref={main}>
        {children}
      </div>
      {tabs && <Tabs path={path} />}
    </div>
  )
}
