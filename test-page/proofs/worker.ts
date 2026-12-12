// The proofs page's worker: one run, off the page's thread, so the page stays alive while it works.
// A new one is started for each run and ended after it, so every run starts as a new visit does,
// with only the browser's cache kept. A run makes the proofs (run.ts), on the number of threads the
// page tells it: one, the app's way, on this thread (inside/one-thread.ts), or more, snarkjs's own,
// which it starts from blob: URLs that only /test/proofs lets it start (inside/threads.ts,
// vercel.json). Or it writes and takes in two lists (lists.ts). It says whatever the security
// policy refuses here.

import { oneThread } from '../../inside/one-thread.ts'
import { threads } from '../../inside/threads.ts'
import { lists } from './lists.ts'
import { run } from './run.ts'
import type { Said, Told } from './said.ts'

const say = (said: Said) => postMessage(said)

addEventListener('securitypolicyviolation', (e) => say({ refused: `${e.violatedDirective} ${e.blockedURI}` }))
addEventListener('message', async ({ data }: MessageEvent<Told>) => {
  try {
    if ('lines' in data) return say({ done: { checked: await lists(data.lines, say) } })
    const set = data.threads === 1 ? (oneThread(), '1, the worker’s own') : `${threads(data.threads)}, snarkjs’s`
    say({ done: { checked: await run(data.setups, say, set) } })
  } catch (err) {
    say({ failed: `${(err as Error).name}: ${(err as Error).message}` })
  }
})
say({ ready: true })
