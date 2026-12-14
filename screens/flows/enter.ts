// Where a person goes once their passkey unlocks: to Get verified while no check is kept, then to
// their first profiles while none is started, else home.

import { readChecks } from './checks.ts'
import { readProfiles } from './profiles.ts'
import { go } from '../router.ts'
import { change, remembered } from '../session.ts'

export async function enter(seed: Uint8Array): Promise<void> {
  const checks = await readChecks(seed)
  if (!checks.length) {
    change({ setup: 'verify' })
    return go('/verify', true)
  }
  const profiles = await readProfiles(seed)
  if (!profiles.length && remembered().setup !== 'done') {
    change({ setup: 'profiles' })
    return go('/start/profiles', true)
  }
  change({ setup: 'done' })
  go('/', true)
}
