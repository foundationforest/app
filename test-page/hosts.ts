// The hosts the test page reads: GET / of each, and a backup passkey's folder when one unlocks; the
// first run starts the Profiles folder at them. And the verifier the first run checks at. The
// inside names neither: they are passed in. vercel.json's connect-src names these and no other
// (test/page.test.ts).

export const HOSTS: readonly string[] = ['https://host.forest.foundation']

/** The Forest Foundation's verifier, its name its address's host. */
export const VERIFIER = 'https://verifier.forest.foundation'
