// Where a person goes once their passkey unlocks: whatever check is under way carried on first, then
// to Get verified while no check is kept, to their first profiles while no market profile is
// started, else home. Connect reads the same without going anywhere.

import { goOn } from './checks.ts'
import { readProfiles } from './profiles.ts'
import { go } from '../router.ts'
import { change, remembered } from '../session.ts'

/** Where the person stands, read with the seed and remembered as setup's step: the screen it leads to. */
export async function standing(seed: Uint8Array): Promise<string> {
  const checks = await goOn(seed)
  if (!checks.length) {
    change({ setup: 'verify' })
    return '/verify'
  }
  const profiles = await readProfiles(seed)
  if (!profiles.length && remembered().setup !== 'done') {
    change({ setup: 'profiles' })
    return '/start/profiles'
  }
  change({ setup: 'done' })
  return '/'
}

export async function enter(seed: Uint8Array): Promise<void> {
  go(await standing(seed), true)
}
