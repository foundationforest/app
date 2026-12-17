// What the screens leave out while Forest is a test network, so the app shows only what proves Forest
// works: getting verified by face, a profile, posting, finding, messages and reviews. Each stays whole
// underneath, in the inside, the standards and the shapes, and the app goes on making the proofs on
// the index's lists by itself, as it did (flows/trust.ts). This is the one place it is said: at the
// real launch the list empties and each comes back.
//
// - proofs: a proof sent in a conversation, and one received and checked there (the + and its sheet).
// - reports: Report on the other person's page and under a review, the report's page, and the reports
//   in Written by you. Tell Forest stays everywhere.
// - payments: pay, escrow, receipts and anything about money in a conversation, which no screen draws
//   yet; one that does asks here first.
// - connections: People's connections, which no screen draws yet either.

export type Hidden = 'proofs' | 'reports' | 'payments' | 'connections'

/** Hidden on the test network: emptied at the real launch. */
export const HIDDEN: ReadonlySet<Hidden> = new Set<Hidden>(['proofs', 'reports', 'payments', 'connections'])

/** Whether the screens show `what`. */
export const shows = (what: Hidden): boolean => !HIDDEN.has(what)
