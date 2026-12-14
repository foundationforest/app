// Where the app's services are, the one place they are named for the screens. The hosts, the
// verifier and the connectors are the test pages' own lists (test-page/hosts.ts, connectors.ts), so
// vercel.json's connect-src keeps naming one set. The notify service (services' notify/) is off until
// its address is given at build time, VITE_NOTIFY_URL: its row on You then shows, and its origin must
// be added to vercel.json's connect-src.

import { CONNECTORS } from '../test-page/connectors.ts'
import { HOSTS, VERIFIER } from '../test-page/hosts.ts'

export { CONNECTORS, HOSTS, VERIFIER }

/** The first host: where credits are bought and read. */
export const HOST = HOSTS[0]!

/** The connector's address, the one an AI app is given. */
export const CONNECTOR = 'https://mcp.forest.foundation'

/** Where to tell Forest about a listing, a review, a report or a profile. */
export const SUPPORT = 'support@forest.foundation'

/** The notify service, for morning emails; null while it is not set. */
export const NOTIFY: string | null = (import.meta.env.VITE_NOTIFY_URL as string | undefined) || null

/** The pages the app links to, each in a new tab. */
export const PAGES = {
  about: 'https://forest.foundation',
  privacy: 'https://forest.foundation/privacy',
  terms: 'https://forest.foundation/terms',
}
