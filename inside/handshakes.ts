// Handshakes, by the shapes format (format/README.md, The handshake): a profile's signed word that it
// deals with another, given in a message of their conversation and checked, when read, as an index
// will check the review that carries it (What each index checks). Its giver's main key signs it, and
// that key's public key is the folder id in its text, so it names no key and checks with nothing but
// itself: nothing its giver does later undoes it, no key ended, no new start, no folder deleted.
// Nothing is written to any folder: the conversation holds it, and every item there that opens with
// its key is looked at for one, whether the item counts or not, and whether its start counts or not.

import { type ItemRow, type MessageFields, openItem, readSigned, signText } from '@foundationforest/conversations'
import { folderIdOf, idBytesOf } from '@foundationforest/hosts'
import { type MainKey, checkMain, signMain } from '@foundationforest/keys'
import { checkHandshake } from '../format/shapes.ts'
import { base64urlnopad as b64u } from '@scure/base'

import { readBody } from './bodies.ts'

/** A handshake as read in a message: it holds, with its bytes as sent, for the review that carries it, and its date; or why not. */
export type Handshake = { holds: true; handshake: string; time: number } | { holds: false; why: string }
export type Holding = Extract<Handshake, { holds: true }>

/**
 * A handshake from the folder of the main key `main` for the folder `to`, dated `time`: signed text of
 * { v, folder, time, handshake }, as the format writes one, its bytes in base64url, as a message's body
 * holds one.
 */
export function handshakeFrom(main: Pick<MainKey, 'publicKey' | 'secretKey'>, to: string, time: number): string {
  return b64u.encode(signText({ v: 1, folder: folderIdOf(main.publicKey), time, handshake: { folder: to } }, (bytes) => signMain(main, bytes)).bytes)
}

/**
 * A handshake in a conversation, checked for the reader `me` with nothing but itself, as an index
 * checks the one a review carries: it fits the format; its giver, the folder in its text, is not this
 * profile; it is for this profile's folder; and its signature checks with keys' checkMain under that
 * folder id. Where the conversation's start opens and names two members, `members`, its giver is the
 * other one; where none opens, `members` is null, and any giver but this profile may hold. Whether
 * that start counts, where the handshake sits, whose message carries it, and anything its giver did
 * since, do not matter. Anything that still throws is a no.
 */
export function readHandshake(handshake: string, conversation: { members: readonly string[] | null }, me: { folder: string }): Handshake {
  const no = (why: string): Handshake => ({ holds: false, why })
  try {
    const wrong = checkHandshake(handshake)
    if (wrong !== null) return no(wrong)
    const signed = readSigned(b64u.decode(handshake))
    const { folder, time, handshake: to } = signed.value as { folder: string; time: number; handshake: { folder?: string; profileId?: string } }
    if (folder === me.folder) return no('this profile gave it')
    const { members } = conversation
    if (members?.length === 2) {
      if (!members.includes(me.folder)) return no('this profile is not a member of this conversation')
      if (!members.includes(folder)) return no('its giver is not the other member of this conversation')
    }
    // The format also takes one for a profile id the reader's folder shows: not checked here (README, Limits).
    if (to.folder === undefined) return no('it is for a profile id, which this app does not check')
    if (to.folder !== me.folder) return no('it is not for this profile')
    const publicKey = idBytesOf(folder)
    if (!publicKey || !checkMain(publicKey, signed.signed, signed.signature)) return no("its signature does not check under its giver's main key")
    return { holds: true, handshake, time }
  } catch {
    return no('it could not be checked')
  }
}

/**
 * Every handshake that holds in a conversation's items, `rows` as its host gave them, opened with its
 * key: each item that opens as a message, whether it counts or not, by its number, in the host's
 * order, checked for `me` as readHandshake checks one, `members` those the start names, or null. An
 * item that does not open, a body that does not fit, or a field that is not a handshake holds none.
 */
export async function handshakesIn(rows: readonly ItemRow[], key: Uint8Array, members: readonly string[] | null, me: { folder: string }): Promise<Array<{ number: number; handshake: Holding }>> {
  const found: Array<{ number: number; handshake: Holding }> = []
  for (const row of [...rows].sort((a, b) => a.number - b.number)) {
    const opened = await openItem(row.item, key).catch(() => null)
    if (opened?.kind !== 'message') continue
    let handshake: string | undefined
    try {
      handshake = readBody((opened.fields as MessageFields).body).unchecked.handshake
    } catch {
      continue
    }
    const read = handshake === undefined ? null : readHandshake(handshake, { members }, me)
    if (read?.holds) found.push({ number: row.number, handshake: read })
  }
  return found
}

/**
 * The last handshake that holds in the conversation's order, in a message shown or not: the other
 * member's, as only theirs can hold, for the review that will carry it. Not by its own date, which is
 * the giver's word: two devices of one giver can disagree. Null where none holds.
 */
export function newestHandshake(conversation: { handshakes: ReadonlyArray<{ handshake: Holding }> }): Holding | null {
  return conversation.handshakes.at(-1)?.handshake ?? null
}
