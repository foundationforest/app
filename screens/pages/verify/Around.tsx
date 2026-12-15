// What stands around Get verified's steps: on a laptop the brand beside them, in the other mode; the
// screen where the verifier cannot be reached; and, back from a check's own page with the seed not
// held, the brand and Continue, which asks the passkey.

import type { ReactNode } from 'react'

import { Mark } from '../../mark.tsx'
import { Act, Note } from '../../ui.tsx'
import { Wordmark } from '../../wordmark.tsx'
import { Brand } from '../Start.tsx'

/** Get verified's screens on a laptop: the brand on the left, in the other mode. */
export function Split({ children }: { children: ReactNode }) {
  return (
    <div className="split">
      <aside aria-hidden="true">
        <Mark size={104} />
        <Wordmark />
      </aside>
      <div>{children}</div>
    </div>
  )
}

/** The verifier could not be reached. */
export function Unreached() {
  return (
    <main className="screen roomy open-top">
      <Brand />
      <p className="note">Forest could not be reached. Check your connection and try again.</p>
    </main>
  )
}

/** Back from a check's own page, or a reload: Continue asks the passkey, then the checks are read. */
export function Resume({ busy, note, onContinue }: { busy: boolean; note: string | null; onContinue: () => void }) {
  return (
    <main className="screen roomy open-top">
      <Brand />
      <div className="actions">
        <Note text={note} />
        <Act busy={busy} onClick={onContinue}>
          Continue
        </Act>
      </div>
    </main>
  )
}
