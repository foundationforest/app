// The pieces every screen shares: an action a tap starts, with its busy and its line when it failed;
// a link the router follows; the buttons; the back arrow; the bar at the top of the pages not redone yet; a sheet over the
// screen; a text to copy; Tell Forest; and what waits. No screen opens a mail app: a mailto link opens
// whatever the device has set for mail, a web app in another browser as often as not, so the
// support address is shown, with a button that copies it.

import { type MouseEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { SUPPORT } from './config.ts'
import { Icon } from './icons.tsx'
import { Loader, Mark } from './mark.tsx'
import { go } from './router.ts'
import { sentence } from './said.ts'
import { forgetDevice, useMissed, useSession } from './session.ts'

/** An action a tap starts: whether it runs, and the sentence it failed with. */
export function useAction<A extends unknown[]>(run: (...args: A) => Promise<void>) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => void (live.current = false)
  }, [])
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

/** A link the router follows: the address changes in place, and a new tab still opens where asked. */
export function Link({ to, className, current, children }: { to: string; className?: string; current?: boolean; children: ReactNode }) {
  const follow = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    go(to)
  }
  return (
    <a className={className} href={to} aria-current={current ? 'page' : undefined} onClick={follow}>
      {children}
    </a>
  )
}

/** A line under a button that says why it did not work; where the passkey in use gave no answer, with Start again under it. */
export function Note({ text }: { text: string | null }) {
  return text ? (
    <>
      <p className="note" role="alert">
        {text}
      </p>
      <StartAgain />
    </>
  ) : null
}

/**
 * Start again, where the last ask for the passkey in use got no answer: it forgets this device, as
 * Forget this device does, and shows Start, so a passkey deleted from its password manager never
 * traps anyone on a screen that asks it. Nothing is lost: the person gets back in with any passkey.
 */
export function StartAgain() {
  const missed = useMissed()
  const { passkey } = useSession()
  if (!missed || !passkey) return null
  return (
    <button
      type="button"
      className="text-link start-again"
      onClick={() => {
        forgetDevice()
        go('/', true)
      }}
    >
      Start again
    </button>
  )
}

const KINDS = { primary: 'btn', outline: 'btn ghost', small: 'btn small', 'small outline': 'btn small ghost', quiet: 'text-link', danger: 'btn' } as const

/** A button that shows the loader while its action runs: the screen's main one, an outline, a small pill, filled or outlined, or a text link. */
export function Act({
  kind = 'primary',
  busy = false,
  disabled = false,
  onClick,
  children,
}: {
  kind?: keyof typeof KINDS
  busy?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className={KINDS[kind]} disabled={busy || disabled} aria-busy={busy || undefined} onClick={onClick}>
      {busy ? <Loader /> : children}
    </button>
  )
}

/** The back arrow at the top left: to a path, or by a function. */
export function Back({ to, label = 'Back' }: { to: string | (() => void); label?: string }) {
  return (
    <button type="button" className="back" aria-label={label} onClick={typeof to === 'string' ? () => go(to) : to}>
      <Icon name="arrow-left" />
    </button>
  )
}

/** The bar at the top of the pages not redone yet: a back arrow when there is somewhere to go back to, the screen's title, and what stands at its right, if anything. */
export function Top({ title, back, end }: { title?: string; back?: string | (() => void); end?: ReactNode }) {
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
      {end && <span className="top-end">{end}</span>}
    </header>
  )
}

/**
 * A sheet over the screen it is about: the browser's own modal dialog, so the focus stays in it and
 * comes back where it was, and Escape closes it, as does a tap on the screen around it or on its handle.
 */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const shown = useRef(false)
  useEffect(() => {
    const d = ref.current
    // What had the focus before: it gets it back once the sheet is gone.
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (d && !d.open) {
      d.showModal()
      // Focus starts on the sheet itself, not its first button: the Close handle would show a ring before anything is pressed.
      d.focus()
    }
    shown.current = true
    return () => {
      shown.current = false
      d?.close()
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className="sheet"
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // A browser may close it by itself (a second Escape): the screen is told, as for any close.
      onClose={() => shown.current && onClose()}
      onClick={(e) => {
        // A tap on the backdrop lands on the dialog itself, outside its box.
        if (e.target !== e.currentTarget) return
        const box = e.currentTarget.getBoundingClientRect()
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onClose()
      }}
    >
      <button type="button" className="handle" aria-label="Close" onClick={onClose} />
      {children}
    </dialog>
  )
}

/** A warning's mark: the round "!" in the danger colour. */
export function Warn({ size }: { size?: 'big' | 'small' }) {
  return (
    <span className={size ? `warn ${size}` : 'warn'} aria-hidden="true">
      !
    </span>
  )
}

/** The line under every result a person cannot change: nobody changes it by hand, and where to write. */
export function ByHand() {
  const { copied, copy } = useCopy(SUPPORT)
  return (
    <p className="small-print">
      Nobody at Forest changes a result by hand. Questions: {SUPPORT}{' '}
      <button type="button" className="copy-word" aria-label={copied ? 'Copied' : 'Copy the address'} onClick={() => void copy()}>
        {copied ? 'Copied' : 'Copy'}
      </button>
    </p>
  )
}

/** A text to copy, shown in a box with a round button that copies it and says Copied: whole, or on one line, cut short. */
export function CopyBox({ text, shown = text, label, code = false, clip = false }: { text: string; shown?: string; label: string; code?: boolean; clip?: boolean }) {
  const { copied, copy } = useCopy(text)
  return (
    <div className={`copy-box${code ? ' code' : ''}${clip ? ' clip' : ''}`}>
      {code ? <code>{shown}</code> : <strong title={clip ? shown : undefined}>{shown}</strong>}
      <button type="button" className="copy-it" aria-label={copied ? 'Copied' : label} onClick={() => void copy()}>
        <Icon name={copied ? 'check' : 'copy'} size={18} bold={copied} />
      </button>
    </div>
  )
}

/**
 * Tell Forest: on every listing, review, report and profile someone else wrote, the way to write to
 * Forest about it, as the UK's Online Safety Act asks of a place where people post, and the way to
 * report that Forest's online safety record lists. Pressed, a sheet: the support address to copy,
 * and the line to paste in the email, the thing named by its ids, so Forest can find it. In full at
 * the foot of a page; on a card, short at its lower right, its name saying which card.
 */
export function TellForest({ about, short }: { about: string; short?: 'review' | 'report' | 'listing' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      {short ? (
        <button type="button" className="tell" aria-label={`Tell Forest about this ${short}`} onClick={() => setOpen(true)}>
          Tell Forest
        </button>
      ) : (
        <button type="button" className="text-link plain" onClick={() => setOpen(true)}>
          <Icon name="envelope" size={16} /> Tell Forest about this
        </button>
      )}
      {open && (
        <Sheet label="Tell Forest" onClose={() => setOpen(false)}>
          <div className="sheet-title">
            <h2>Tell Forest</h2>
          </div>
          <CopyBox text={SUPPORT} label="Copy the address" />
          <p className="sub">Paste this in your email, so we can find it.</p>
          <CopyBox text={`About ${about}`} label="Copy the line" clip />
        </Sheet>
      )}
    </>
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

/** A check's answer awaited: the mark, dimmed, and the one word. */
export function Checking() {
  return (
    <div className="waiting" role="status">
      <span className="dim">
        <Mark size={72} />
      </span>
      <strong>Checking</strong>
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
