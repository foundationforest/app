// What every unlock does by itself, once the seed is held, in the background, asking nothing and
// restarting none of its 15 minutes: it reads the Profiles folder, free at the host, as Start does
// (flows/profiles.ts), so the device keeps the names the person gave and the morning email; how they
// are verified, with each ID stamp's kind, country and end (flows/verify.ts, `noteChecks`), so Your
// checks shows them with nothing unlocked; a face deletion whose day has come, landed
// (flows/deletion.ts), the one time an unlock asks the verifier; and the person's profiles, found
// from the seed (flows/found.ts), in place of those the device listed: one made on another device
// shows on Home, and one deleted there goes. A read that failed drops nothing, and is tried again at
// the next unlock. Then the credits the person holds, read with each folder's key and kept for
// Credits (balance.ts); and it keeps the person's profile entries in shape and their trust showing
// (trust.ts), on the same find.

import { readHeld } from './balance.ts'
import { config } from './config.ts'
import { passkey, profiles } from './device.ts'
import { landDeletion } from './flows/deletion.ts'
import { type Found, findProfiles, keepFound } from './flows/found.ts'
import { openProfiles } from './flows/profiles.ts'
import { noteChecks } from './flows/verify.ts'
import { ifHeld, isHeldFor, onHeld } from './held.ts'
import { keepTrust } from './trust.ts'

/** The Profiles folder read with `seed`, the person's profiles found, and what they hold kept on the device. Gives back the find. */
export async function sync(seed: Uint8Array): Promise<Found> {
  const before = profiles()
  let folder = await openProfiles(seed, config.host)
  if (await landDeletion(config, seed, folder)) folder = await openProfiles(seed, config.host)
  const found = await findProfiles(config, seed, folder)
  keepFound(before, found)
  await noteChecks(config, folder.held)
  return found
}

/** Whether a seed was held when last told: an unlock is a seed held after none. */
let was = false

onHeld(() => {
  const id = passkey()
  const now = !!id && isHeldFor(id)
  const unlocked = now && !was
  was = now
  if (!unlocked) return
  void ifHeld(id!, sync)
    .catch(() => undefined)
    .then((found) => {
      void ifHeld(id!, (seed) => readHeld(config, seed)).catch(() => undefined)
      keepTrust(found)
    })
})
