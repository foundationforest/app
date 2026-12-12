// A message's body by the shapes format (shapes, format/README.md, Messages): what this app writes,
// checked by the format's own checkMessage before anything is sent or paid; and what it reads, field
// by field, so a field it does not know, or one that does not fit, is skipped and named, and never
// drops the rest of the message. The format's browser entry: it reads no files and makes no code from
// strings, so it runs in a page under its content security policy and in Node alike.
//
// Whether the app may act on what a body holds, its connect, handshake or proofs, depends on the
// conversation and the message, not the body: conversations.ts says it for each message. What acting
// takes, checking a handshake or a proof and reading a listing, comes after.

import { type ListingAt, type MessageBody as FormatBody, checkMessage } from '@foundationforest/shapes/browser'
import type { Body as Json } from '@foundationforest/hosts'

/** The fields the format names for a message's body, in its order: the ones this app writes and reads. */
export const MESSAGE_FIELDS = ['text', 'place', 'listing', 'handshake', 'connect', 'factsProof', 'verificationProof'] as const
export type MessageField = (typeof MESSAGE_FIELDS)[number]
const isField = (name: string): name is MessageField => (MESSAGE_FIELDS as readonly string[]).includes(name)

/** A message's body as this app writes one: any of the format's fields, each as the format writes it. */
export type MessageBody = Pick<FormatBody, MessageField>

/** A listing a message names, by where it is: not read yet, so nothing in it is to be shown as real. */
export type ListingRef = ListingAt & { read: false }

/** A message's body as read: each of the format's fields that fits, a listing as a reference not read yet. */
export type BodyRead = Omit<MessageBody, 'listing'> & { listing?: ListingRef }

/** The body does not fit the format, or holds a field it does not name: nothing was sent, and nothing paid. */
export class BodyRefused extends Error {
  /** Why, in the format's words where checkMessage said it. */
  readonly why: string
  constructor(why: string) {
    super(`This message's body does not fit: ${why}.`)
    this.name = 'BodyRefused'
    this.why = why
  }
}

/**
 * `body` as conversations signs it, once it holds only fields the format names and passes the format's
 * checkMessage: BodyRefused otherwise. A field the format does not name is refused here, though the
 * format would let it through, so whatever this app sends it can also read back.
 */
export function bodyToSend(body: MessageBody): Json {
  if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
    const unknown = Object.keys(body).filter((name) => !isField(name))
    if (unknown.length > 0) throw new BodyRefused(`${unknown.join(', ')}: not a field the format names for a message`)
  }
  const why = checkMessage(body)
  if (why !== null) throw new BodyRefused(why)
  // checkMessage passed: the body is JSON as hosts stores it.
  return body as unknown as Json
}

/**
 * What a message's body, as conversations opened it, shows: each field the format names that fits on
 * its own, by checkMessage on a body of that field alone, as the format says; a listing marked as not
 * read yet. The names of the other fields, ones the format does not name or that do not fit, in the
 * body's order, are skipped: written by someone else, they are text to show as text, if at all.
 */
export function readBody(body: Json): { body: BodyRead; skipped: string[] } {
  const shown: { [name: string]: unknown } = {}
  const skipped: string[] = []
  for (const [name, value] of Object.entries(body)) {
    if (!isField(name) || checkMessage({ [name]: value }) !== null) skipped.push(name)
    else shown[name] = name === 'listing' ? { ...(value as ListingAt), read: false } : value
  }
  return { body: shown as BodyRead, skipped }
}
