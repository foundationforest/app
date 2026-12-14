// Handshakes, by the shapes format (format/README.md, The handshake): a profile's signed word that it
// deals with another, given in a message of their conversation and checked, when read, as an index
// will check the review that carries it (What each index checks). Its giver's main key signs it, and
// that key's public key is the folder id in its text, so it names no key and holds however the
// giver's access keys change. Nothing is written to any folder: the conversation holds it.

import { readSigned, signText } from '@foundationforest/conversations'
import { type Entry, folderIdOf, idBytesOf, isDelete } from '@foundationforest/hosts'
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
 * A handshake in a message that counts, in a conversation of two, checked for the reader `me`, as an
 * index checks the one a review carries: it fits the format; it is given by the message's writer, the
 * folder in its text; it is for this profile's folder; and its signature checks with keys' checkMain
 * under that folder id. `profile` is the giver's entry as read now, never a copy kept: a folder
 * deleted since, or one no host gives now, holds none, as an index then drops its link. Anything that
 * still throws is a no.
 */
export function readHandshake(handshake: string, message: { folder: string }, me: { folder: string }, profile: Entry | null | undefined): Handshake {
  const no = (why: string): Handshake => ({ holds: false, why })
  if (message.folder === me.folder) return no('this profile gave it')
  try {
    const wrong = checkHandshake(handshake)
    if (wrong !== null) return no(wrong)
    const signed = readSigned(b64u.decode(handshake))
    const { folder, time, handshake: to } = signed.value as { folder: string; time: number; handshake: { folder?: string } }
    if (folder !== message.folder) return no('its giver did not write the message')
    if (to.folder !== me.folder) return no('it is not for this profile')
    if (!profile) return no("the giver's folder could not be read now")
    if (isDelete(profile)) return no("the giver's folder is deleted")
    const publicKey = idBytesOf(folder)
    if (!publicKey || !checkMain(publicKey, signed.signed, signed.signature)) return no("its signature does not check under its giver's main key")
    return { holds: true, handshake, time }
  } catch {
    return no('it could not be checked')
  }
}

/**
 * The handshake of the last message, in the conversation's order, whose handshake holds: the other
 * member's, as only theirs can hold, for the review that will carry it. Not by its own date, which is
 * the giver's word: two devices of one giver can disagree. Null where none holds.
 */
export function newestHandshake(conversation: { messages: ReadonlyArray<{ handshake?: Handshake }> }): Holding | null {
  return (conversation.messages.findLast((m) => m.handshake?.holds)?.handshake as Holding | undefined) ?? null
}
