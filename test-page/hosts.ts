// The hosts the test page reads: GET / of each, and a backup passkey's folder when one unlocks; the
// first run starts the Profiles folder at them. And the verifier the first run checks at, the notify
// service the app's morning emails use, and the index the app's proofs on its lists are made for,
// each unless the app's build names another (screens/config.ts).
// The inside names none: they are passed in. vercel.json's connect-src names these and no other
// (test/page.test.ts).

export const HOSTS: readonly string[] = ['https://host.forest.foundation']

/** The Forest Foundation's verifier, its name its address's host. */
export const VERIFIER = 'https://verifier.forest.foundation'

/** The Forest Foundation's notify service (services' notify/), which sends morning emails. */
export const NOTIFY = 'https://notify.forest.foundation'

/** The Forest Foundation's index (services' index/), whose reports and trust lists the app's proofs are made on. */
export const INDEX = 'https://index.forest.foundation'
