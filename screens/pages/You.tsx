// You: the person's checks, then one card of rows, each opening a page of its own: Get verified,
// Passkeys (the backups and the 24 words), Morning emails (only where the notify service is set),
// Your AI, and About Forest. No Appearance: the app has one look. At the foot, Forget this device,
// which asks again in its own place.

import { useEffect, useState } from 'react'

import { type Backup, addBackup, exportWords, listBackups, make, removeBackup } from '../../inside/index.ts'
import { HOSTS, NOTIFY, PAGES } from '../config.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { forgetDevice, ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Note, Tabs, Top, useAction } from '../ui.tsx'

function RowLink({ icon, name, detail, onClick }: { icon: string; name: string; detail?: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" className="row link" onClick={onClick}>
        <span className="check-icon">
          <Icon name={icon} />
        </span>
        <span className="two">
          <strong>{name}</strong>
          {detail && <span className="soft small">{detail}</span>}
        </span>
      </button>
    </li>
  )
}

export function You() {
  const { checks } = useSession()
  const [forgetting, setForgetting] = useState(false)
  const checked = checks.includes('id') ? 'Face and ID' : checks.includes('face') ? 'Face' : 'Not yet'
  return (
    <main className="page with-tabs">
      <Top title="You" />
      <ul className="rows card">
        <RowLink icon="seal-check" name="Your checks" detail={checked} onClick={() => go('/verify')} />
        <RowLink icon="key" name="Passkeys" detail="Backups and your 24 words" onClick={() => go('/you/passkeys')} />
        {NOTIFY && <RowLink icon="envelope" name="Morning emails" onClick={() => go('/you/emails')} />}
        <RowLink icon="sparkle" name="Your AI" onClick={() => go('/ai')} />
        <RowLink icon="arrow-square-out" name="About Forest" detail="Open Forest Foundation" onClick={() => open(PAGES.about, '_blank', 'noopener,noreferrer')} />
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
      <Tabs />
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
      <p className="lead">Your passkey is how you get in. A backup passkey, in another password manager or device, gets you in if you lose it.</p>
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
        <p className="soft">They open your Forest on any device, like your passkey. Write them down and keep them where nobody else can read them.</p>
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
