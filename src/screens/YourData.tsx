// Your data, from About Forest: Back, and four blocks, each an icon in a soft square, a bold title and
// its words: what is public, what is private, what is kept apart, and what the checks keep.
//
// The checks' block ends, while the person holds a face stamp and no deletion waits, "You can delete
// yours at any time.", "delete yours" a link: it opens a sheet, Delete your face?, in the app's own
// words (never the verifier's own deletion text): it's erased in 28 days and can be undone until
// then; with an ID stamp too, the face badge comes off the profiles and the ID badge stays; with the
// face alone, the profiles lose their badge, so they leave search. Delete my face, red, asks the
// verifier (flows/deletion.ts), with the unlock icon while no seed is held; Cancel. While it waits,
// that line reads "Deleting your face in 12 days", Undo beside it (an unlock, unless the seed is
// held). Only here, never in Your checks. Once it has run, the next unlock takes the face badge off
// every profile and off Your checks, and Get verified offers the face check again.

import { useState } from 'react'

import { config } from '../config.ts'
import { passkey } from '../device.ts'
import { askDeletion, daysUntil, undoDeletion } from '../flows/deletion.ts'
import { useChecks, useDeletion } from '../hooks.ts'
import { type IconName, Icon } from '../icons.tsx'
import { Loader } from '../mark.tsx'
import { withSeed } from '../passkey.ts'
import { Sheet } from '../sheet.tsx'
import { Line, Top, UnlockIcon, useAction } from '../ui.tsx'

export const BLOCKS: Array<[IconName, string, string]> = [
  ['user', 'Public', 'Your profiles, listings and reviews. Anyone can see them.'],
  ['lock-simple', 'Private', 'Encrypted with your passkey. Only you, and whoever you let in, can read it.'],
  ['shield-check', 'Kept apart', 'No one can tell your profiles belong to the same person.'],
  ['identification-card', 'Your checks', "We only keep what's necessary to stop someone verifying twice."],
]

/** What Delete your face? says, after its title: when, and what comes off the profiles, with an ID stamp too or the face alone. */
export function deleteLines(withId: boolean): string[] {
  return ["It's erased in 28 days. You can undo until then.", withId ? 'Then your face badge comes off your profiles. Your ID badge stays.' : 'Then your profiles lose their badge, so they leave search.']
}

/** While a face deletion waits: "Deleting your face in 12 days", "in 1 day", "today" on its day. */
export function deletingLine(day: string, now = Date.now()): string {
  const n = daysUntil(day, now)
  return `Deleting your face ${n === 0 ? 'today' : `in ${n} ${n === 1 ? 'day' : 'days'}`}`
}

export function YourData({ onBack }: { onBack: () => void }) {
  const has = useChecks()
  const waiting = useDeletion()
  const [asking, setAsking] = useState(false)
  const remove = useAction(async () => {
    await withSeed(passkey()!, (seed) => askDeletion(config, seed))
    setAsking(false)
  })
  const undo = useAction(async () => {
    await withSeed(passkey()!, (seed) => undoDeletion(config, seed))
  })
  return (
    <main>
      <Top onBack={onBack} clear>
        <h1>Your data</h1>
      </Top>
      <div className="data-blocks">
        {BLOCKS.map(([icon, title, words]) => (
          <section key={title} className="data-block" aria-label={title}>
            <span className="sq plain">
              <Icon name={icon} />
            </span>
            <div className="two">
              <strong>{title}</strong>
              <span>{words}</span>
              {title === 'Your checks' &&
                (waiting ? (
                  <span className="deleting">
                    {deletingLine(waiting)}
                    <button type="button" className="text-link" disabled={undo.busy} onClick={() => undo.run()}>
                      {undo.busy ? <Loader /> : <><UnlockIcon /> Undo</>}
                    </button>
                  </span>
                ) : (
                  has.has('face') && (
                    <span>
                      You can{' '}
                      <button type="button" className="text-link inline" onClick={() => setAsking(true)}>
                        delete yours
                      </button>{' '}
                      at any time.
                    </span>
                  )
                ))}
              {title === 'Your checks' && <Line note={undo.note} />}
            </div>
          </section>
        ))}
      </div>
      {asking && (
        <Sheet label="Delete your face?" onClose={() => !remove.busy && setAsking(false)}>
          <h2>Delete your face?</h2>
          {deleteLines(has.has('id')).map((l) => (
            <p key={l} className="lead">
              {l}
            </p>
          ))}
          <Line note={remove.note} />
          <button type="button" className="danger solid" disabled={remove.busy} onClick={() => remove.run()}>
            {remove.busy ? <Loader /> : <><UnlockIcon /> Delete my face</>}
          </button>
          <button type="button" disabled={remove.busy} onClick={() => setAsking(false)}>
            Cancel
          </button>
        </Sheet>
      )}
    </main>
  )
}
