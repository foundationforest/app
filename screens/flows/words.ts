// Coming in with the 24 words: the words read into the seed, the seed's Profiles folder started at
// the hosts where it is not yet (as the checks start it: inside/check-steps.ts), a backup passkey
// made and added for it, its folder funded from this device's stock (backup.ts), and Forest opened
// with that backup, as with any passkey.
// The words never leave this page, and nothing is kept of them.

import { mainKey } from '@foundationforest/keys'

import { AlreadyStarted, type Passkey, importWords, make, startFolder } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { Said } from '../said.ts'
import { addMadeBackup } from './backup.ts'

/** The seed the words hold, or words a person acts on. */
function seedOf(text: string): Uint8Array {
  try {
    return importWords(text)
  } catch {
    throw new Said("These words don't open Forest. Check each word and its order.")
  }
}

/** The Profiles folder of `seed` started at the hosts, unless it is already. */
async function startProfiles(seed: Uint8Array): Promise<void> {
  try {
    await startFolder(await mainKey(seed, ''), '', { hosts: HOSTS })
  } catch (err) {
    if (!(err instanceof AlreadyStarted)) throw err
  }
}

/** A backup passkey made and added for the seed the words hold: the passkey answered, to open Forest with. */
export async function backupFromWords(text: string): Promise<Passkey> {
  const seed = seedOf(text)
  try {
    await startProfiles(seed)
    const made = await make({ kind: 'backup' })
    // addBackup zeroes the passkey's secret once used: Forest opens with a copy, as the passkey answered.
    const answer: Passkey = { ...made, secret: made.secret.slice() }
    try {
      await addMadeBackup(seed, made)
    } catch (err) {
      answer.secret.fill(0)
      throw err
    }
    return answer
  } finally {
    seed.fill(0)
  }
}
