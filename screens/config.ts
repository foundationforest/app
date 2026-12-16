// Where the app's services are, the one place they are named for the screens. The hosts, the
// verifier, the notify service, the index and the connectors are the test pages' own lists
// (test-page/hosts.ts, connectors.ts), so vercel.json's connect-src keeps naming one set. Which notify
// service sends morning emails is a setting: the Forest Foundation's unless VITE_NOTIFY_URL names
// another at build time, whose origin must then be added to vercel.json's connect-src; set empty,
// there is none, and You shows no Email row. Which index the app proves to is a setting too:
// ours unless VITE_INDEX_URL names another, whose origin must then be added there as well.

import { CONNECTORS } from '../test-page/connectors.ts'
import { INDEX as OUR_INDEX, NOTIFY as OURS, HOSTS, VERIFIER } from '../test-page/hosts.ts'

export { CONNECTORS, HOSTS, VERIFIER }

/** The first host: where credits are bought and read. */
export const HOST = HOSTS[0]!

/** The connector's address, the one an AI app is given. */
export const CONNECTOR = 'https://mcp.forest.foundation'

/** Where to tell Forest about a listing, a review, a report or a profile. */
export const SUPPORT = 'support@forest.foundation'

/** The notify service that sends morning emails, by its origin: ours unless the build names another; null where it names none. */
const named = import.meta.env.VITE_NOTIFY_URL as string | undefined
export const NOTIFY: string | null = named === undefined ? OURS : named || null

/** The index the app's proofs on its lists are made for, by its origin: ours unless the build names another. */
export const INDEX: string = (import.meta.env.VITE_INDEX_URL as string | undefined) || OUR_INDEX

/** The pages the app links to, each in a new tab. */
export const PAGES = {
  about: 'https://forest.foundation',
  privacy: 'https://forest.foundation/privacy',
  terms: 'https://forest.foundation/terms',
  source: 'https://github.com/foundationforest',
}
