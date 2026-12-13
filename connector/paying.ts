// A message sent for an AI app, paid as the app pays: the conversation's own balance pays its
// messages, and when its host refuses one for lack of credits, a piece goes into that balance and the
// message is sent again (inside/conversations.ts, writeMessage). The pieces are the profile's own, kept
// in the row (kept.ts), bought a few at a time from the profile's balance at the conversation's host
// with the key the person handed this connection (inside/stock.ts, buyPieces). The connector has no
// credits of its own.
//
// A buy is written into the row before it is sent: one whose answer was lost is sent again, the same
// buy, at the next call that needs pieces there, and the host takes the credits once.
//
// What became of the message is said as far as it is known: a write that went wrong in a way that
// leaves it unknown may have been stored, so the AI reads the conversation before sending it again.
// One the host took is sent, even where taking its pieces out of the row then fails: a piece left
// there that the host took is refused as spent when next offered, and the next one goes.

import { HostSaid } from '../host/client.ts'
import { BodyRefused } from '../inside/bodies.ts'
import { type Conversation, NotMember, type Speaker, writeMessage } from '../inside/conversations.ts'
import { NoRight } from '../inside/folders.ts'
import { withoutThem } from '../inside/credits.ts'
import { NeedsPieces, type Pieces, spending } from '../inside/pieces.ts'
import type { Reach } from '../inside/send.ts'
import { buyPieces } from '../inside/stock.ts'
import { type RowKept, shelfOf } from './kept.ts'

/** Pieces one buy asks for, at the least: a few, so the row stays small and little sits unspent when the connection ends. */
export const BUY = 3
/** Buys one call makes at most: past them, the message is left for the next call. */
const MOST_BUYS = 3

/** The message was not sent: something it needed first went wrong. */
export class NotSent extends Error {
  constructor() {
    super('The message was not sent: a host did not answer as it should. Try again later.')
    this.name = 'NotSent'
  }
}

/** What became of the message is not known: its write went wrong after it may have been stored. */
export class MaybeSent extends Error {
  constructor() {
    super('The message may have been sent: a host did not answer as it should. Read the conversation before sending it again.')
    this.name = 'MaybeSent'
  }
}

/** Errors a write gives before anything is sent, or where the host refused it for lack of credits: the message was not stored. */
const known = (err: unknown) => err instanceof NeedsPieces || err instanceof BodyRefused || err instanceof NoRight || err instanceof NotMember

/** The profile's balance at the conversation's host does not pay for one piece. Nothing was sent. */
export class OutOfCredits extends Error {
  constructor() {
    super('This profile is out of credits: the person adds some in the Forest app, then the message can be sent. Nothing was sent.')
    this.name = 'OutOfCredits'
  }
}

/**
 * `text` written into `conversation` as `me`, the profile's pieces at its host spent while its
 * balance does not pay, and more bought while none are left: the message's number. OutOfCredits when
 * the profile's balance pays for none; NeedsPieces past MOST_BUYS buys; NotSent where a buy went
 * wrong; MaybeSent where the write did, after it may have been stored.
 */
export function writePaying(row: RowKept, me: Speaker, conversation: Conversation, text: string, reach: Reach): Promise<{ number: number }> {
  return paying(row, me, [conversation.host], (pieces) =>
    writeMessage(me, conversation, { text }, pieces, reach).catch((err: unknown) => {
      throw known(err) ? err : new MaybeSent()
    }),
    reach,
  )
}

/**
 * `step` given the profile's pieces kept in the row at `hosts`, and at each host a NeedsPieces of its
 * names, spending them as the inside's steps spend pieces (spending): what it gives. Where it needs
 * more, they are bought from the profile's balance at each host short, BUY or as many as it needs,
 * and it runs again. OutOfCredits when a balance pays for none; NeedsPieces past MOST_BUYS buys;
 * NotSent where a buy went wrong. Once `step` went through, what it gives is given, whatever writing
 * the row after it came to.
 */
export async function paying<T>(row: RowKept, me: Speaker, hosts: readonly string[], step: (pieces: Pieces) => Promise<T>, reach: Reach): Promise<T> {
  const at = new Set(hosts)
  for (let buys = 0; ; buys++) {
    const kept: Pieces = {}
    for (const host of at) kept[host] = (await shelfOf(row, me.folder, host).read())?.pieces ?? []
    let missing: { [host: string]: number }
    const done: { value?: T; through?: true } = {}
    try {
      const went = async (pieces: Pieces) => {
        done.value = await step(pieces)
        done.through = true
        return done.value
      }
      return await spending(kept, went, async (taken) => {
        for (const [host, out] of Object.entries(taken))
          await shelfOf(row, me.folder, host).change((shelf) => {
            shelf.pieces = withoutThem(shelf.pieces, out)
          })
      })
    } catch (err) {
      if (done.through) return done.value as T
      if (!(err instanceof NeedsPieces) || buys === MOST_BUYS) throw err
      missing = err.missing
    }
    for (const [host, count] of Object.entries(missing)) {
      at.add(host)
      let bought: number
      try {
        ;({ bought } = await buyPieces(shelfOf(row, me.folder, host), me, host, Math.max(BUY, count), reach))
      } catch (err) {
        // The balance read before the buy paid for it, and then did not: spent meanwhile.
        if (err instanceof HostSaid && err.code === 'not_paid') throw new OutOfCredits()
        throw new NotSent()
      }
      if (bought === 0) throw new OutOfCredits()
    }
  }
}
