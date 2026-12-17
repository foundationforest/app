// Setup's way out: a back arrow at the top left of each setup screen, Get verified, Your first profiles
// and Connect your AI, which leads to Start, where the person can pick another passkey or make a new
// Forest. It forgets this device, as Forget this device does: the Forest itself stays with its
// passkey, and Start's window offers it again, setup going on where it stood. So it asks nothing,
// unless leaving would leave a check unfinished: then one short sheet says the check stays with this
// passkey, and Go to Start leaves.

import { useState } from 'react'

import { go } from '../router.ts'
import { forgetDevice } from '../session.ts'
import { Act, Back, Sheet } from '../ui.tsx'

/** Forget this device and show Start. */
function leave(): void {
  forgetDevice()
  go('/', true)
}

/** The back arrow out of setup; `unfinished`, a check under way or paid for, asks once first. */
export function LeaveSetup({ unfinished = false }: { unfinished?: boolean }) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Back to={() => (unfinished ? setAsking(true) : leave())} label="Back to Start" />
      {asking && (
        <Sheet label="Go back to Start?" onClose={() => setAsking(false)}>
          <div className="sheet-title">
            <h2>Go back to Start?</h2>
          </div>
          <p className="soft">Your check is not finished. It stays with this passkey: pick it on Start to finish it.</p>
          <Act onClick={leave}>Go to Start</Act>
        </Sheet>
      )}
    </>
  )
}
