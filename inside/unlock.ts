// From a passkey to the person's seed. A main passkey's secret is the person's seed: it opens with
// nothing read, so no host learns when a person opens the app, and a host that is down locks nobody
// out. A backup's secret opens only its own folder: that folder is read from the hosts given and
// every host it names, and the seed its `seed` entry holds is the person's, one step and no further.
//
// What it finds is said only when it is known: "not found" only when every host asked answered;
// "removed" only on a delete, a closed folder, or every host the folder names answering with no
// seed. Anything else is "cannot reach", naming the hosts that did not answer. A plain entry at
// `seed` is skipped. Unlocking only reports: it starts nothing, writes nothing and drops nothing.

import { folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import { SEED_PATH } from './backup.ts'
import { isClosed, openLocked } from './folders.ts'
import { SEED_BYTES } from './hold.ts'
import type { Passkey } from './passkey.ts'
import { type Failed, readFolderAt } from './read.ts'
import type { Reach } from './send.ts'

/** No host was given to look at: for a backup's folder, or the list of started folders. */
export class NoHosts extends Error {
  constructor() {
    super('No host was given to look at.')
    this.name = 'NoHosts'
  }
}

/** The backup's seed entry, or its folder, was deleted; or its folder is closed; or every host it names answered with no seed. */
export class BackupRemoved extends Error {
  constructor() {
    super('This backup was removed.')
    this.name = 'BackupRemoved'
  }
}

/** Every host asked answered, and none holds the backup's folder: `asked`, so the person can name another host. */
export class BackupNotFound extends Error {
  readonly asked: string[]
  constructor(asked: string[]) {
    super(`No host asked holds this backup: ${asked.join(', ')}. Name the host it was made at.`)
    this.name = 'BackupNotFound'
    this.asked = asked
  }
}

/** Some host did not answer, and what the others hold does not settle it: `failed`, each with why. */
export class CannotReach extends Error {
  readonly failed: Failed[]
  constructor(failed: Failed[]) {
    super(`Cannot reach ${failed.map((f) => f.host).join(', ')}.`)
    this.name = 'CannotReach'
    this.failed = failed
  }
}

/** The person's seed from a seed entry's body: 32 bytes in base64url. */
function seedIn(body: Record<string, unknown>): Uint8Array {
  const seed = typeof body.seed === 'string' ? new Uint8Array(b64u.decode(body.seed)) : null
  if (seed?.length !== SEED_BYTES) throw new Error("The backup's seed entry holds no seed.")
  return seed
}

/**
 * The person's seed from `passkey`: a main passkey's own secret, as it is; a backup's, the seed its
 * folder holds, read from `hosts` and every host the folder names. A backup's own secret is zeroed
 * once read, as only this needs it.
 */
export async function unlock(passkey: Passkey, hosts: readonly string[], reach: Reach = {}): Promise<Uint8Array> {
  if (passkey.kind === 'main') return passkey.secret
  try {
    if (!hosts.length) throw new NoHosts()
    const main = await mainKey(passkey.secret, '')
    const read = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [SEED_PATH])
    if (!read.profile) throw read.failed.length ? new CannotReach(read.failed) : new BackupNotFound(read.asked)
    if (isDelete(read.profile) || isClosed(read.profile.fields.body)) throw new BackupRemoved()
    const held = read.current.get(SEED_PATH)
    if (held && isDelete(held)) throw new BackupRemoved()
    if (held && held.fields.locked !== undefined) return seedIn(await openLocked(main, held))
    // No seed entry, or a plain one, skipped: removed only if no host the folder names could hold one.
    const unread = read.failed.filter((f) => read.hosts.includes(f.host))
    if (unread.length) throw new CannotReach(unread)
    throw new BackupRemoved()
  } finally {
    passkey.secret.fill(0)
  }
}
