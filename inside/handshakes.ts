// Handshakes, by the shapes format (format/README.md, The handshake): a profile's signed word that it
// deals with another, given in a message of their conversation and checked, when read, as an index
// will check the review that carries it (What each index checks). Its giver's main key signs it, and
// that key's public key is the folder id in its text, so it names no key and checks with nothing but
// itself: nothing its giver does later undoes it, no key ended, no new start, no folder deleted.
// Nothing is written to any folder: the conversation holds it.

import { readSigned, signText } from '@foundationforest/conversations'
import { folderIdOf, idBytesOf } from '@foundationforest/hosts'
import { type MainKey, checkMain, signMain } from '@foundationforest/keys'
import { checkHandshake } from '../format/shapes.ts'
import { base64urlnopad as b64u } from '@scure/base'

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
 * A handshake in a conversation of two, checked for the reader `me` with nothing but itself, as an
 * index checks the one a review carries: it fits the format; the folder in its text is the other
 * member of the conversation; it is for this profile's folder; and its signature checks with keys'
 * checkMain under that folder id. Where it sits in the conversation, and whose message carries it,
 * does not matter, nor does anything its giver did since. Anything that still throws is a no.
 */
export function readHandshake(handshake: string, conversation: { members: readonly string[] }, me: { folder: string }): Handshake {
  const no = (why: string): Handshake => ({ holds: false, why })
  try {
    const wrong = checkHandshake(handshake)
    if (wrong !== null) return no(wrong)
    const signed = readSigned(b64u.decode(handshake))
    const { folder, time, handshake: to } = signed.value as { folder: string; time: number; handshake: { folder?: string; profileId?: string } }
    if (folder === me.folder) return no('this profile gave it')
    const { members } = conversation
    const other = members.length === 2 && members.includes(me.folder) ? members.find((m) => m !== me.folder) : undefined
    if (folder !== other) return no('its giver is not the other member of this conversation')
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
 * The last handshake that holds in the conversation's order, in a message shown or not: the other
 * member's, as only theirs can hold, for the review that will carry it. Not by its own date, which is
 * the giver's word: two devices of one giver can disagree. Null where none holds.
 */
export function newestHandshake(conversation: { handshakes: ReadonlyArray<{ handshake: Holding }> }): Holding | null {
  return conversation.handshakes.at(-1)?.handshake ?? null
}
