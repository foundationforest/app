// The proofs page's worker: one run of the proofs (run.ts), off the page's thread, so the page stays
// alive while snarkjs works. A new one is started for each run and ended after it, so every run
// starts as a new visit does, with only the browser's cache kept. It proves as the page tells it:
// on one thread (inside/one-thread.ts), as the app does, or on every core, with the workers snarkjs
// starts from blob: URLs, which only /test/proofs lets it start (vercel.json). After each proof it
// waits while the page reads the memory. It says whatever the security policy refuses here.

import { oneThread } from '../../inside/one-thread.ts'
import { run } from './run.ts'
import type { Said, Told } from './said.ts'

const say = (said: Said) => postMessage(said)
/** Goes on after the page has read the memory. */
let goOn = () => {}
const measured = (at: number) => new Promise<void>((resolve) => ((goOn = resolve), say({ measure: at })))

addEventListener('securitypolicyviolation', (e) => say({ refused: `${e.violatedDirective} ${e.blockedURI}` }))
addEventListener('message', async ({ data }: MessageEvent<Told>) => {
  if ('measured' in data) return goOn()
  if (data.cores === 'one') oneThread()
  try {
    say({ done: { checked: await run(data.setups, say, measured) } })
  } catch (err) {
    say({ failed: `${(err as Error).name}: ${(err as Error).message}` })
  }
})
say({ ready: true })
