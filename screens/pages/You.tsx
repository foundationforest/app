// You: one card of rows, each its icon, its name and a short detail: Your checks, Credits (one number
// for all the person holds, no page behind it while nothing can be bought), Your AI, Passkeys, Email
// (only where the notify service is set), About Forest, and Appearance, whose three buttons apply at
// once. The details are what the device remembers, read again while You is open and the seed is held
// (flows/you.ts); one never read shows none. At the foot, Forget this device, which asks again in its
// own place.

import { useEffect, useState } from 'react'

import { type Appearance, type Backup, addBackup, exportWords, listBackups, make, readAppearance, removeBackup } from '../../inside/index.ts'
import { HOSTS, NOTIFY } from '../config.ts'
import { creditWords } from '../flows/credits.ts'
import { readYouWhenHeld } from '../flows/you.ts'
import { Icon } from '../icons.tsx'
import { pickAppearance } from '../mode.ts'
import { go } from '../router.ts'
import { forgetDevice, ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Note, Top, useAction } from '../ui.tsx'

/** A row's icon on its square. */
function RowIcon({ name }: { name: string }) {
  return (
    <span className="check-icon">
      <Icon name={name} />
    </span>
  )
}

/** A row that opens a page, or does something, when pressed. */
export function RowLink({ icon, name, detail, onClick }: { icon: string; name: string; detail?: string | null; onClick?: () => void }) {
  const inner = (
    <>
      <RowIcon name={icon} />
      <span className="two">
        <strong>{name}</strong>
        {detail && <span className="soft small">{detail}</span>}
      </span>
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
        <RowLink icon="coins" name="Credits" detail={credits === null ? null : creditWords(credits)} />
        <RowLink icon="sparkle" name="Your AI" detail={ai === null ? null : ai.length ? ai.map((a) => a.name).join(', ') : 'None yet'} onClick={() => go('/you/ai')} />
        <RowLink icon="key" name="Passkeys" detail="Backups and your 24 words" onClick={() => go('/you/passkeys')} />
        {NOTIFY && <RowLink icon="envelope" name="Email" detail={emails && EMAILS[emails]} onClick={() => go('/you/email')} />}
        <RowLink icon="info" name="About Forest" onClick={() => go('/you/about')} />
        <AppearanceRow />
      </ul>
      <div className="fill" />
      {forgetting ? (
        <section className="panel">
          <h2>Forget this device?</h2>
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
        </section>
      ) : (
        <Act kind="quiet" onClick={() => setForgetting(true)}>
          Forget this device
        </Act>
      )}
    </main>
  )
}

/** Passkeys: the backups, each with Remove, Add a backup passkey, and the 24 words, shown on a tap. */
export function Passkeys() {
  const [backups, setBackups] = useState<Backup[] | null>(null)
  const [words, setWords] = useState<string | null>(null)
  const read = async (seed: Uint8Array) => setBackups(await listBackups(seed, HOSTS))
  useEffect(() => void ifHeld(read).catch(() => undefined), [])
  const load = useAction(async () => withSeed(read))
  const add = useAction(async () =>
    withSeed(async (seed) => {
      const passkey = await make({ kind: 'backup' })
      await addBackup(seed, passkey, { hosts: HOSTS })
      await read(seed)
    }),
  )
  const remove = useAction(async (id: string) =>
    withSeed(async (seed) => {
      await removeBackup(seed, id, HOSTS)
      await read(seed)
    }),
  )
  const show = useAction(async () => withSeed(async (seed) => setWords(exportWords(seed))))

  return (
    <main className="page">
      <Top title="Passkeys" back="/you" />
      <p className="lead">A backup passkey, in another password manager or device, gets you in if you lose yours.</p>
      <section className="panel">
        <h2>Backups</h2>
        {backups === null ? (
          <>
            <Note text={load.note} />
            <Act kind="outline" busy={load.busy} onClick={() => load.run()}>
              Show my backups
            </Act>
          </>
        ) : (
          <ul className="rows">
            {backups.length === 0 && <li className="soft">No backup yet.</li>}
            {backups.map((b) => (
              <li key={b.id} className="row">
                <span className="two">
                  <strong>Backup passkey</strong>
                  <span className="soft small">Added {new Date(b.made).toLocaleDateString()}</span>
                </span>
                <Act kind="outline" busy={remove.busy} onClick={() => remove.run(b.id)}>
                  Remove
                </Act>
              </li>
            ))}
          </ul>
        )}
        <Note text={add.note ?? remove.note} />
        <Act busy={add.busy} onClick={() => add.run()}>
          Add a backup passkey
        </Act>
      </section>
      <section className="panel">
        <h2>Your 24 words</h2>
        <p className="soft">They open your Forest on any device. Write them down where nobody else can read them.</p>
        {words ? (
          <>
            <ol className="words">
              {words.split(' ').map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ol>
            <Act kind="outline" onClick={() => setWords(null)}>
              Hide my 24 words
            </Act>
          </>
        ) : (
          <>
            <Note text={show.note} />
            <Act kind="outline" busy={show.busy} onClick={() => show.run()}>
              Show my 24 words
            </Act>
          </>
        )}
      </section>
    </main>
  )
}
