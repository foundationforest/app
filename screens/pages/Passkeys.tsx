// Passkeys, from You: one card of rows. Backup passkey, its detail None or the day it was added, with
// Add, or Remove (pressed twice) on one that exists; several backups, a row each, and Add another
// under them. Then 24 words, with Show: the words in a grid under the row, one line on what they
// open, and Hide. The backups are read as the page opens when the seed is held; when it is not, the
// row offers Add, and the first press asks the passkey and shows what the folder holds, adding
// nothing until pressed again.

import { useEffect, useState } from 'react'

import { type Backup, addBackup, beforeBackup, exportWords, make, removeBackup } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { ifHeld, withSeed } from '../session.ts'
import { Act, Note, Top, useAction, useTwoTap } from '../ui.tsx'

/** The day a backup was added, in the app's English: day and month, and the year only when it is not this one. */
export function addedOn(made: number, now = new Date()): string {
  const d = new Date(made)
  return `Added ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })}`
}

type Step<A extends unknown[] = []> = { busy: boolean; note: string | null; run: (...args: A) => void }

/** The page as drawn: the backups as read (null before), the 24 words when shown, and what the buttons do. */
export function PasskeysBody(p: { backups: Backup[] | null; words: string | null; load: Step; add: Step; remove: Step<[string]>; show: Step; hide: () => void }) {
  const sure = useTwoTap()
  const known = p.backups !== null
  const none = known && p.backups!.length === 0
  return (
    <main className="page">
      <Top title="Passkeys" back="/you" />
      <ul className="rows card passkeys">
        {!known || none ? (
          <li className="row">
            <span className="two">
              <strong>Backup passkey</strong>
              {none && <span className="soft small">None</span>}
            </span>
            <Act kind="small" busy={known ? p.add.busy : p.load.busy} onClick={known ? p.add.run : p.load.run}>
              Add
            </Act>
          </li>
        ) : (
          <>
            {p.backups!.map((b) => (
              <li key={b.id} className="row">
                <span className="two">
                  <strong>Backup passkey</strong>
                  <span className="soft small">{addedOn(b.made)}</span>
                </span>
                <Act kind="small outline" busy={p.remove.busy} onClick={() => sure.tap(b.id) && p.remove.run(b.id)}>
                  {sure.armed === b.id ? 'Tap to remove' : 'Remove'}
                </Act>
              </li>
            ))}
            <li className="row more">
              <Act kind="quiet" busy={p.add.busy} onClick={p.add.run}>
                Add another
              </Act>
            </li>
          </>
        )}
        <li className="row">
          <span className="two">
            <strong>24 words</strong>
          </span>
          {p.words ? (
            <Act kind="small outline" onClick={p.hide}>
              Hide
            </Act>
          ) : (
            <Act kind="small outline" busy={p.show.busy} onClick={p.show.run}>
              Show
            </Act>
          )}
        </li>
        {p.words && (
          <li className="shown-words">
            <ol className="words">
              {p.words.split(' ').map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ol>
            <p className="soft small">Anyone with these words can open your Forest.</p>
          </li>
        )}
      </ul>
      <Note text={p.load.note ?? p.add.note ?? p.remove.note ?? p.show.note} />
    </main>
  )
}

export function Passkeys() {
  const [backups, setBackups] = useState<Backup[] | null>(null)
  const [words, setWords] = useState<string | null>(null)
  // As adding needs them: every host the Profiles folder names answering, so None is never said of a folder not read.
  const read = async (seed: Uint8Array) => setBackups(await beforeBackup(seed, HOSTS))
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
  return <PasskeysBody backups={backups} words={words} load={load} add={add} remove={remove} show={show} hide={() => setWords(null)} />
}
