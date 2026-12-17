// A backup passkey added for the seed, from any screen that offers one (Passkeys, Get verified, the
// 24 words): the passkey made first, in the person's press, before anything is read, so the browser
// still counts the press; then the stock refilled where it is due, as a profile's start refills it
// (profiles.ts); then the backup added, its folder funded from that stock where the host refuses its
// start for lack of credits (inside/README.md, The backup).

import { NeedsPieces, type Passkey, addBackup, make, refillStock } from '../../inside/index.ts'
import { HOST, HOSTS } from '../config.ts'
import { Said } from '../said.ts'
import { keeper } from './profiles.ts'

/** `made`, a backup passkey made in the press, added for `seed`. A short stock is said in words. */
export async function addMadeBackup(seed: Uint8Array, made: Passkey): Promise<void> {
  const k = await keeper(seed)
  try {
    await refillStock(seed, k, HOST)
  } catch {
    // A refill that fails leaves the stock as it was: the add says if it is short.
  }
  try {
    await addBackup(seed, made, { hosts: HOSTS, keeper: k })
  } catch (err) {
    if (err instanceof NeedsPieces) throw new Said('You need more credits to add a backup passkey.')
    throw err
  }
}

/** A backup passkey made in the press and added for `seed`. */
export async function addBackupPasskey(seed: Uint8Array): Promise<void> {
  await addMadeBackup(seed, await make({ kind: 'backup' }))
}
