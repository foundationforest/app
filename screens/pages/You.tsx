// You: one card of rows, each its icon, its name and a short detail: Your checks, Credits (a plain
// row, one number at its right for all the person holds: nothing is bought on the screens, so
// nothing opens from it), Your AI, Passkeys, Email
// (only where the notify service is set), About Forest, and Appearance, whose three buttons apply at
// once. The details are what the device remembers, read again while You is open and the seed is held
// (flows/you.ts); one never read shows none. Last, in a small card of its own, Forget this device, a
// row in the danger colour, which asks once in a sheet before it forgets.

import { useEffect, useState } from 'react'

import { type Appearance, readAppearance } from '../../inside/index.ts'
import { NOTIFY } from '../config.ts'
import { creditNumber } from '../flows/credits.ts'
import { readYouWhenHeld } from '../flows/you.ts'
import { Icon } from '../icons.tsx'
import { pickAppearance } from '../mode.ts'
import { go } from '../router.ts'
import { forgetDevice, useSession } from '../session.ts'
import { Act, Sheet, Top } from '../ui.tsx'

/** A row's icon on its square. */
function RowIcon({ name }: { name: string }) {
  return (
    <span className="check-icon">
      <Icon name={name} />
    </span>
  )
}

/** A row that opens a page, or does something, when pressed; without onClick, a plain row, what stands at its right after its name. */
export function RowLink({ icon, name, detail, end, onClick }: { icon: string; name: string; detail?: string | null; end?: string | null; onClick?: () => void }) {
  const inner = (
    <>
      <RowIcon name={icon} />
      <span className="two">
        <strong>{name}</strong>
        {detail && <span className="soft small">{detail}</span>}
      </span>
      {end && <strong className="row-end">{end}</strong>}
    </>
  )
  return (
    <li>
      {onClick ? (
        <button type="button" className="row link" onClick={onClick}>
          {inner}
        </button>
      ) : (
        <div className="row">{inner}</div>
      )}
    </li>
  )
}

/** The three looks, each its name and icon: Auto is the device's own. */
const LOOKS: Array<[Appearance, string, string]> = [
  ['device', 'Auto', 'circle-half'],
  ['paper', 'Light', 'sun'],
  ['night', 'Dark', 'moon'],
]

/** Appearance: three small buttons at the row's right, a press applying at once. */
function AppearanceRow() {
  const [look, setLook] = useState(readAppearance)
  return (
    <li>
      <div className="row">
        <RowIcon name="paint-brush" />
        <span className="two">
          <strong>Appearance</strong>
        </span>
        <span className="looks" role="group" aria-label="Appearance">
          {LOOKS.map(([value, name, icon]) => (
            <button
              key={value}
              type="button"
              aria-label={name}
              aria-pressed={look === value}
              onClick={() => {
                setLook(value)
                try {
                  pickAppearance(value)
                } catch {
                  // Storage that refuses: the choice lasts until the page closes.
                }
              }}
            >
              <Icon name={icon} size={20} />
            </button>
          ))}
        </span>
      </div>
    </li>
  )
}

/** What Your checks' row says the person holds. */
const checksWords = (checks: readonly string[]) => (checks.includes('id') ? 'Face and ID' : checks.includes('face') ? 'Face' : 'Not yet')

/** What Email's row says. */
const EMAILS = { on: 'Every morning', waiting: 'Off', off: 'Off' } as const

export function You() {
  const { checks, credits, ai, emails } = useSession()
  const [forgetting, setForgetting] = useState(false)
  useEffect(() => readYouWhenHeld(), [])
  return (
    <main className="page with-tabs">
      <Top title="You" />
      <ul className="rows card">
        <RowLink icon="seal-check" name="Your checks" detail={checksWords(checks)} onClick={() => go('/verify')} />
        <RowLink icon="coins" name="Credits" end={credits === null ? null : creditNumber(credits)} />
        <RowLink icon="sparkle" name="Your AI" detail={ai === null ? null : ai.length ? ai.map((a) => a.name).join(', ') : 'None yet'} onClick={() => go('/you/ai')} />
        <RowLink icon="key" name="Passkeys" detail="Backups and your 24 words" onClick={() => go('/you/passkeys')} />
        {NOTIFY && <RowLink icon="envelope" name="Email" detail={emails && EMAILS[emails]} onClick={() => go('/you/email')} />}
        <RowLink icon="info" name="About Forest" onClick={() => go('/you/about')} />
        <AppearanceRow />
      </ul>
      <ul className="rows card forget-group">
        <li>
          <button type="button" className="row link forget" onClick={() => setForgetting(true)}>
            <strong>Forget this device</strong>
          </button>
        </li>
      </ul>
      {forgetting && (
        <Sheet label="Forget this device?" onClose={() => setForgetting(false)}>
          <div className="sheet-title">
            <h2>Forget this device?</h2>
          </div>
          <p className="soft">Your profiles stay. You get back in with your passkey.</p>
          <Act
            kind="danger"
            onClick={() => {
              forgetDevice()
              go('/', true)
            }}
          >
            Forget
          </Act>
          <Act kind="quiet" onClick={() => setForgetting(false)}>
            Cancel
          </Act>
        </Sheet>
      )}
    </main>
  )
}
