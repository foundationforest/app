// The pieces every screen shares: an action a tap starts, with its busy and its line when it failed;
// the bar at the top with its back arrow; a sheet over the screen; the tell Forest link; and the
// navigation at the foot of the main screens.

import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { SUPPORT } from './config.ts'
import { Icon } from './icons.tsx'
import { Loader } from './mark.tsx'
import { go, usePath } from './router.ts'
import { sentence } from './said.ts'

/** An action a tap starts: whether it runs, and the sentence it failed with. */
export function useAction<A extends unknown[]>(run: (...args: A) => Promise<void>) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const live = useRef(true)
  useEffect(() => () => void (live.current = false), [])
  const start = useCallback(
    async (...args: A) => {
      setBusy(true)
      setNote(null)
      try {
        await run(...args)
      } catch (err) {
        if (live.current) setNote(sentence(err))
      } finally {
        if (live.current) setBusy(false)
      }
    },
    [run],
  )
  return { busy, note, setNote, run: start }
}

/** A line under a button that says why it did not work. */
export function Note({ text }: { text: string | null }) {
  return text ? (
    <p className="note" role="alert">
      {text}
    </p>
  ) : null
}

/** A button that shows the loader while its action runs. */
export function Act({
  kind = 'primary',
  busy = false,
  disabled = false,
  onClick,
  children,
}: {
  kind?: 'primary' | 'outline' | 'quiet' | 'danger'
  busy?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className={kind} disabled={busy || disabled} onClick={onClick}>
      {busy ? <Loader /> : children}
    </button>
  )
}

/** The bar at the top: a back arrow when there is somewhere to go back to, and the screen's title. */
export function Top({ title, back }: { title?: string; back?: string | (() => void) }) {
  const onBack = typeof back === 'string' ? () => go(back) : back
  return (
    <header className="top">
      {onBack ? (
        <button type="button" className="round" aria-label="Back" onClick={onBack}>
          <Icon name="arrow-left" />
        </button>
      ) : (
        <span className="round-space" />
      )}
      {title && <h1>{title}</h1>}
    </header>
  )
}

/** A sheet over the screen, closed by its x, by Escape, or by a tap outside it. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])
  return (
    <div className="sheet-ground" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={label}>
        <button type="button" className="round close" aria-label="Close" onClick={onClose}>
          <Icon name="x" />
        </button>
        {children}
      </section>
    </div>
  )
}

/**
 * Tell Forest: on every listing, review, report and profile, a link that writes to Forest about it,
 * as the UK's Online Safety Act asks of a place where people post. It opens the person's own mail
 * app, the thing named in its subject.
 */
export function TellForest({ about }: { about: string }) {
  const href = `mailto:${SUPPORT}?subject=${encodeURIComponent(`About ${about}`)}`
  return (
    <a className="tell" href={href}>
      <Icon name="flag" size={16} /> Tell Forest about this
    </a>
  )
}

/** The navigation at the foot of the main screens. */
export function Tabs() {
  const path = usePath()
  const tab = (to: string, icon: string, label: string) => {
    const here = to === '/' ? path === '/' || path.startsWith('/p/') : path.startsWith(to)
    return (
      <button type="button" className={here ? 'tab here' : 'tab'} aria-current={here ? 'page' : undefined} onClick={() => go(to)}>
        <Icon name={icon} fill={here} />
        <span>{label}</span>
      </button>
    )
  }
  return (
    <nav className="tabs" aria-label="Forest">
      {tab('/', 'house', 'Home')}
      {tab('/ai', 'sparkle', 'Your AI')}
      {tab('/messages', 'chat', 'Messages')}
      {tab('/you', 'user', 'You')}
    </nav>
  )
}

/** Copy a text, with a moment of Copied. */
export function useCopy(text: string) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return { copied, copy }
}

/** Something loading that the screen waits on: the mark filling, in the middle of the space. */
export function Waiting() {
  return (
    <div className="waiting">
      <Loader big />
    </div>
  )
}

/** A second tap within a few seconds confirms: for what removes or ends something. */
export function useTwoTap() {
  const [armed, setArmed] = useState<string | null>(null)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(null), 4000)
    return () => clearTimeout(t)
  }, [armed])
  /** True when this tap on `id` is the second: go ahead. */
  const tap = (id: string) => {
    if (armed === id) {
      setArmed(null)
      return true
    }
    setArmed(id)
    return false
  }
  return { armed, tap }
}

/** A price as people read it: $25, or $25 an hour. */
export function priceWords(p: { amount?: string; currency?: string; per?: string } | undefined): string {
  if (!p?.amount) return ''
  let text = `${p.amount} ${p.currency ?? ''}`.trim()
  try {
    text = new Intl.NumberFormat(undefined, { style: 'currency', currency: p.currency ?? 'USD', maximumFractionDigits: 2 }).format(Number(p.amount))
  } catch {
    // A currency the browser doesn't know stays as written.
  }
  return p.per ? `${text} an ${p.per}` : text
}
