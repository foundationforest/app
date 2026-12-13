// A message's body by the shapes format (shapes, format/README.md, Messages), checked with the shapes'
// own checkMessage (format/shapes.ts, taken by ./standard.sh at the commit in SHAPES): what this app
// writes is checked before anything is read, sent or paid; what it reads is checked field by field,
// so one field that does not fit, or that the check cannot finish on, is skipped and never breaks the
// message, nor the conversation it is in.

import { type ListingAt, type PlaceValue, checkMessage } from '../format/shapes.ts'
import type { Body as Json } from '@foundationforest/hosts'

/** A proof as verifiers writes one for one reader: an object holding its version as text; the rest is verifiers' to check. */
export type Proof = { version: string; [key: string]: unknown }

/** A message's body as this app writes one: any of the format's fields. One set to undefined is left out. */
export type MessageBody = {
  text?: string
  place?: PlaceValue
  listing?: ListingAt
  handshake?: string
  connect?: true
  factsProof?: Proof
  verificationProof?: Proof
}

/** What a screen shows: the text, the place, and the listing, by where it is, not read yet. */
export type BodyShown = Pick<MessageBody, 'text' | 'place' | 'listing'>
/** What only the functions that check and act on them take, exactly as sent: never for a screen. */
export type BodyUnchecked = Pick<MessageBody, 'connect' | 'handshake' | 'factsProof' | 'verificationProof'>

const SHOWN = ['text', 'place', 'listing']
const UNCHECKED = ['connect', 'handshake', 'factsProof', 'verificationProof']

/** A handshake is about 300 characters: one past this is not given to the check at all. */
const HANDSHAKE_MOST = 4096

/** The body does not fit the format, or holds a field it does not name, or nothing: nothing was read, sent or paid. */
export class BodyRefused extends Error {
  /** Why, in the format's words where its check said it. */
  readonly why: string
  constructor(why: string) {
    super(`This message's body does not fit: ${why}.`)
    this.name = 'BodyRefused'
    this.why = why
  }
}

/** Why `body` does not fit, or null: the format's checkMessage, never run on a handshake past HANDSHAKE_MOST, and a throw from it a no. */
function wrongIn(body: { [name: string]: unknown }): string | null {
  const { handshake } = body
  if (typeof handshake === 'string' && handshake.length > HANDSHAKE_MOST) return `handshake is longer than ${HANDSHAKE_MOST} characters`
  try {
    return checkMessage(body)
  } catch {
    return 'it could not be checked'
  }
}

/**
 * `body` as conversations signs it, its fields set to undefined left out, once it passes the format's
 * checkMessage, holds only fields the format names, and holds one at least: BodyRefused otherwise.
 */
export function bodyToSend(body: MessageBody): Json {
  const sent = Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined))
  const why = wrongIn(sent)
  if (why !== null) throw new BodyRefused(why)
  const unknown = Object.keys(sent).filter((name) => !SHOWN.includes(name) && !UNCHECKED.includes(name))
  if (unknown.length > 0) throw new BodyRefused(`${unknown.join(', ')}: not a field the format names for a message`)
  if (Object.keys(sent).length === 0) throw new BodyRefused('a message holds one field at least')
  return sent as Json
}

/**
 * A message's body, as conversations opened it, in three parts: what a screen shows, what is left
 * unchecked for the functions that act on it, each field that fits on its own; and the names of the
 * rest, fields this app does not know or that do not fit, for a notice that a newer app may show
 * more, never as the writer's words.
 */
export function readBody(body: Json): { shown: BodyShown; unchecked: BodyUnchecked; skipped: string[] } {
  const shown: { [name: string]: unknown } = {}
  const unchecked: { [name: string]: unknown } = {}
  const skipped: string[] = []
  for (const [name, value] of Object.entries(body)) {
    const part = SHOWN.includes(name) ? shown : UNCHECKED.includes(name) ? unchecked : null
    if (part && wrongIn({ [name]: value }) === null) part[name] = value
    else skipped.push(name)
  }
  return { shown: shown as BodyShown, unchecked: unchecked as BodyUnchecked, skipped }
}
