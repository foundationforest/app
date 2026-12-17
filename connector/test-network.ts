// The connector while Forest is a test network: what its tools leave out, and the part of its
// instructions that tells the AI where it is. One switch, shared with the screens: their list of what
// they hide (../screens/hidden.ts). While it lists anything, Forest is a test network, and the tools
// leave out what the screens hide, and handshakes too, which no screen names: so the AI is given what
// the person sees in the app, and no more. At the real launch that list empties, and with it this
// mode comes off: the instructions lose their test network's part, and every tool gives and says
// again all it gives today. Delete this file then, with its uses.
//
// What each leaves out (README.md, On the test network):
// - handshakes: theirHandshake in check_messages and read_conversation, a handshake named in a
//   message, and the tools' words on handshakes. The test network's part says, once, that the
//   person writes once in the conversation in the Forest app for a review of them to count.
// - reports: the count of reports in read_reviews and read_profile, and the tools' words on them.
// - connections: read_profile's connected voices and Judgment, a connect named in a message, and the
//   words that say trust comes from connections.
// - proofs: a proof named in a message.
// - payments: no tool pays another person or reads a payment, so nothing; credits stay, as the
//   screens keep them.

import { HIDDEN, type Hidden } from '../screens/hidden.ts'

/** What the tools can leave out: what the screens hide, and handshakes. */
export type Left = Hidden | 'handshakes'

/** Whether Forest is a test network: while the screens hide anything. Off at the real launch, when their list empties. */
export const TEST_NETWORK: boolean = HIDDEN.size > 0

/** What the tools leave out on the test network. */
const LEFT_OUT: ReadonlySet<Left> = new Set<Left>([...HIDDEN, 'handshakes'])

/** Whether the tools give `what`: everything at the real launch; on the test network, nothing the screens hide, and no handshake. */
export const givesOf =
  (testNetwork: boolean) =>
  (what: Left): boolean =>
    !testNetwork || !LEFT_OUT.has(what)

/** The instructions' first part on the test network, before the rest: where the AI is, what is made up, and what to do first. */
export const ON_THE_TEST_NETWORK =
  'This is Forest’s test network: everything in it is deleted before the real launch. ' +
  'Anything marked (test), a listing, a message or a review, is made up, and so is the person behind it. ' +
  'A test person may already have written to the person’s new market profile; test people answer only where they wrote first, and only once. ' +
  'When the person asks for help, first check their messages and help them answer, then search offers near them (ask where they are if you do not know), then suggest something they could post. ' +
  'This connection cannot do the face check or give the person’s handshake: for a review of the person to count, they write once in that conversation in the Forest app. Say so in one plain sentence, only where it helps them. '
