// What stands around Get verified's steps: on a laptop the brand beside them, in the other mode,
// the one place it shows there; and the screen where the verifier cannot be reached.

import type { ReactNode } from 'react'

import { Mark } from '../../mark.tsx'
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

/** The verifier could not be reached: the brand on a phone, where nothing stands beside it. */
export function Unreached() {
  return (
    <main className="screen roomy open-top">
      <div className="phone-brand">
        <Brand />
      </div>
      <p className="note">Forest could not be reached. Check your connection and try again.</p>
    </main>
  )
}
