// Handshakes, by the shapes format (format/README.md, The handshake): a profile's signed word that it
// deals with another, given in a message of their conversation and checked, when read, as an index
// will check the review that carries it (What each index checks). Nothing is written to any folder:
// the conversation holds it.

import { readSigned, signText } from '@foundationforest/conversations'
import { type Entry, MAX_FUTURE_MS, type Writer, bytesOf, isDelete, keysOf, startOf } from '@foundationforest/hosts'
import { check, sign } from '@foundationforest/keys'
import { base64urlnopad as b64u } from '@scure/base'

/** A handshake as read in a message: it holds, with its bytes as sent, for the review that carries it, and its date; or why not. */
export type Handshake = { holds: true; handshake: string; time: number } | { holds: false; why: string }
export type Holding = Extract<Handshake, { holds: true }>

/** A handshake from the access key `me` for the folder `to`, dated `time`: its bytes as signed, in base64url, as a message's body holds one. */
export function handshakeFrom(me: Writer, to: string, time: number): string {
  return b64u.encode(signText({ v: 1, folder: me.folder, key: me.id, time, handshake: { folder: to } }, (bytes) => sign(me.key, bytes)).bytes)
}

/**
 * A handshake in a message that counts, in a conversation of two, checked for the reader `me`: in a
 * message the other member wrote, given by that writer, for this profile's folder; signed by a key
 * the giver's profile entry lists with `write`, dated at or before its end, not before the folder's
 * start and not past the reader's clock by more than hosts allows, as an entry that key signed would
 * count; and its signature checks. `profile` is the giver's entry as read now, never a copy kept: an
 * index reads it now too, so a folder deleted since, or one no host gives now, holds none. The
 * handshake fit the format already (bodies.ts); anything that still throws is a no.
 */
export function readHandshake(handshake: string, message: { folder: string }, me: { folder: string }, profile: Entry | null | undefined, now: number): Handshake {
  const no = (why: string): Handshake => ({ holds: false, why })
  if (message.folder === me.folder) return no('this profile gave it')
  try {
    const signed = readSigned(b64u.decode(handshake))
    const { folder, key: id, time, handshake: to } = signed.value as { folder: string; key: string; time: number; handshake: { folder?: string } }
    if (folder !== message.folder) return no('its giver did not write the message')
    if (to.folder !== me.folder) return no('it is not for this profile')
    if (!profile) return no("the giver's folder could not be read now")
    if (isDelete(profile)) return no("the giver's folder is deleted")
    const key = keysOf(profile.fields.body).find((k) => k.id === id && k.rights.includes('write'))
    if (!key) return no("its key is not one the giver's profile entry lists with write")
    if (key.end !== undefined && time > key.end) return no('it is dated after its key ended')
    if (time < startOf(profile.fields.body)) return no("it is dated before the giver's folder started")
    if (time > now + MAX_FUTURE_MS) return no('it is dated ahead of this clock')
    const publicKey = bytesOf(key.signing)
    if (!publicKey || !check(publicKey, signed.signed, signed.signature)) return no('its signature does not check')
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
