// The hosts the test page reads: GET / of each, nothing more. The inside names no host: hosts are
// passed in. vercel.json's connect-src names these same hosts and no other (test/page.test.ts).

export const HOSTS: readonly string[] = ['https://host-next-production.up.railway.app']
