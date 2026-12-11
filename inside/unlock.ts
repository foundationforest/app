// From a passkey to the person's seed. A main passkey's seed is the person's: it opens with nothing
// read, so no host learns when a person opens the app, and a host that is down locks nobody out. A
// backup's seed opens only its own folder: that folder is read from the hosts given and every host
// it names, and the seed its `seed` entry holds is the person's, one step and no further. Unlocking
// only reports: it starts nothing, writes nothing and drops nothing, whatever it finds.

import { folderIdOf, isDelete } from '@foundationforest/hosts'
import { mainKey } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

import { SEED_PATH } from './backup.ts'
import { openLocked, readFolderAt } from './folders.ts'
import { SEED_BYTES } from './hold.ts'
import type { Passkey } from './passkey.ts'
import type { Reach } from './send.ts'

/** The backup's folder holds no seed, or is closed: it was removed. */
export class BackupRemoved extends Error {
  constructor() {
    super('This backup was removed.')
    this.name = 'BackupRemoved'
  }
}

/** No host asked holds the backup's folder: `asked`, so the person can name another host; `failed`, any that did not answer. */
export class BackupNotFound extends Error {
  readonly asked: string[]
  readonly failed: Array<{ host: string; error: string }>
  constructor(asked: string[], failed: Array<{ host: string; error: string }>) {
    super(`No host asked holds this backup: ${asked.join(', ')}. Name the host it was made at.`)
    this.name = 'BackupNotFound'
    this.asked = asked
    this.failed = failed
  }
}

/** No host asked answered. */
export class CannotReach extends Error {
  readonly hosts: string[]
  constructor(hosts: string[]) {
    super(`Cannot reach ${hosts.join(', ')}.`)
    this.name = 'CannotReach'
    this.hosts = hosts
  }
}

/**
 * The person's seed from `passkey`: a main passkey's own seed, as it is; a backup's, the seed its
 * folder holds, read from `hosts` and every host the folder names. A backup's own seed is zeroed once
 * read, as only this needs it.
 */
export async function unlock(passkey: Passkey, hosts: readonly string[], reach: Reach = {}): Promise<Uint8Array> {
  if (passkey.kind === 'main') return passkey.seed
  try {
    const main = await mainKey(passkey.seed, '')
    const view = await readFolderAt(folderIdOf(main.publicKey), hosts, reach, [SEED_PATH])
    const asked = [...new Set([...hosts, ...view.hosts])]
    if (!view.profile) throw view.failed.length >= asked.length ? new CannotReach(asked) : new BackupNotFound(asked, view.failed)
    const held = view.current.get(SEED_PATH)
    if (isDelete(view.profile) || !held || isDelete(held)) throw new BackupRemoved()
    const seed = (await openLocked(main, held)).seed
    const bytes = typeof seed === 'string' ? new Uint8Array(b64u.decode(seed)) : null
    if (bytes?.length !== SEED_BYTES) throw new Error("The backup's seed entry holds no seed.")
    return bytes
  } finally {
    passkey.seed.fill(0)
  }
}
