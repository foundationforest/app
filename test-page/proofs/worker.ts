// The proofs page's worker: one run of the proofs (run.ts), off the page's thread, so the page stays
// alive while snarkjs works. A new one is started for each run and ended after it, so every run
// starts as a new visit does, with only the browser's cache kept. It proves on one thread
// (inside/one-thread.ts), and says whatever the page's security policy refuses here.

import { oneThread } from '../../inside/one-thread.ts'
import { run } from './run.ts'
import type { Said, Setups } from './said.ts'

oneThread()
const say = (said: Said) => postMessage(said)
addEventListener('securitypolicyviolation', (e) => say({ refused: `${e.violatedDirective} ${e.blockedURI}` }))
addEventListener('message', async (e: MessageEvent<Setups>) => {
  try {
    say({ done: await run(e.data, say) })
  } catch (err) {
    say({ failed: `${(err as Error).name}: ${(err as Error).message}` })
  }
})
say({ ready: true })
