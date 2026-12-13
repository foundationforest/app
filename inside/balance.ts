// Balances at a host, in millionths of a credit. A folder's the host answers only to a key the
// folder's profile entry lists with `write`, so it is read with the app's key of the folder's present
// life, found from the profile entry that host holds (the host's client's balanceAt); the same key
// signs the Profiles folder's buys of pieces (stock.ts). A conversation's anyone reads by its address.

import { type Writer, folderIdOf, hostsOf, isDelete } from '@foundationforest/hosts'
import type { MainKey } from '@foundationforest/keys'

import { balanceAt } from '../host/client.ts'
import { badAnswer } from './answers.ts'
import { hostOf } from './credits.ts'
import { NotStarted, appWriter } from './folders.ts'
import { NotAnswered, readFolderAt } from './read.ts'
import type { Reach } from './send.ts'

/**
 * The app's key of `main`'s folder, as a writer, from the profile entry `host` holds: read there
 * alone. NotAnswered when the host did not answer; NotStarted when it holds no profile entry for the
 * folder, or one that no longer names it among the folder's hosts; Closed when the folder is closed.
 */
export async function writerAt(main: MainKey, host: string, reach: Reach = {}): Promise<Writer> {
  const read = await readFolderAt(folderIdOf(main.publicKey), [host], reach, [], [host])
  if (read.failed.length) throw new NotAnswered(read.failed)
  if (!read.profile || isDelete(read.profile) || !hostsOf(read.profile.fields.body).includes(host)) throw new NotStarted()
  return appWriter(main, read)
}

/** A balance as the host gave it with 200, or HostSaid `bad_answer` for one that is no whole number from zero up. */
function checked(balance: unknown, host: string): number {
  if (typeof balance !== 'number' || !Number.isSafeInteger(balance) || balance < 0) throw badAnswer(host, 'gave a balance that is no whole number of millionths from zero up')
  return balance
}

/** The balance at `host` of the folder `writer` writes to, read with its key: what a refill reads before it buys (stock.ts). HostSaid `bad_answer` as balanceOf. */
export async function balanceWith(writer: Writer, host: string, reach: Reach = {}): Promise<number> {
  return checked(await balanceAt(host, writer, reach.fetch ?? fetch), host)
}

/**
 * The balance of `main`'s folder at `host`, in millionths of a credit, read with its app's key
 * (writerAt, whose errors it gives, nothing signed sent before). HostSaid `bad_answer` for a balance
 * that is no whole number from zero up.
 */
export async function balanceOf(main: MainKey, host: string, reach: Reach = {}): Promise<number> {
  const at = hostOf(host)
  return balanceWith(await writerAt(main, at, reach), at, reach)
}

/** The balance of a conversation at its host, by its address, in millionths of a credit; HostSaid `bad_answer` as above. */
export async function conversationBalance(conversation: { host: string; address: string }, reach: Reach = {}): Promise<number> {
  const host = hostOf(conversation.host)
  return checked(await balanceAt(host, { conversation: conversation.address }, reach.fetch ?? fetch), host)
}
