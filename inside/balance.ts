// A folder's balance at one of its hosts, in millionths of a credit. The host answers it only to a
// key the folder's profile entry lists with `write`, so it is read with the app's key of the folder's
// present life, found from the profile entry that host holds (the host's client's balanceAt).

import { folderIdOf, hostsOf, isDelete } from '@foundationforest/hosts'
import type { MainKey } from '@foundationforest/keys'

import { HostSaid, balanceAt } from '../host/client.ts'
import { BAD_ANSWER } from './checks.ts'
import { NotStarted, appWriter } from './folders.ts'
import { NotAnswered, readFolderAt } from './read.ts'
import type { Reach } from './send.ts'

/**
 * The balance of `main`'s folder at `host`, in millionths of a credit. NotAnswered when the host did
 * not answer; NotStarted when it holds no profile entry for it, or one that no longer names it among
 * the folder's hosts, and then nothing signed is sent; Closed when the folder is closed; HostSaid
 * `bad_answer` for a balance that is no whole number from zero up.
 */
export async function balanceOf(main: MainKey, host: string, reach: Reach = {}): Promise<number> {
  const read = await readFolderAt(folderIdOf(main.publicKey), [host], reach, [], [host])
  if (read.failed.length) throw new NotAnswered(read.failed)
  if (!read.profile || isDelete(read.profile) || !hostsOf(read.profile.fields.body).includes(host)) throw new NotStarted()
  const balance: unknown = await balanceAt(host, await appWriter(main, read), reach.fetch ?? fetch)
  if (typeof balance !== 'number' || !Number.isSafeInteger(balance) || balance < 0) throw new HostSaid(200, BAD_ANSWER, `${host} gave a balance that is no whole number of millionths from zero up`)
  return balance
}
