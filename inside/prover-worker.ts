// The inside's worker for verification proofs (prover.ts), off the page's thread. Told first its
// setup and how many threads to prove on: one, on its own thread (one-thread.ts), or snarkjs's own,
// which it starts from blob: URLs (threads.ts), set before its first proof or check builds the curve.
// Then it checks and proves on this thread (prove-here.ts), each answer by its call's number, an
// error as its name and message.

import { oneThread } from './one-thread.ts'
import { proverHere } from './prove-here.ts'
import type { Prover, ProverAnswer, ProverCall, ProverStart } from './prover.ts'
import { threads } from './threads.ts'

let prover: Prover | undefined

addEventListener('message', async ({ data }: MessageEvent<ProverStart | ProverCall>) => {
  if (!prover) {
    const start = data as ProverStart
    if (start.threads === 1) oneThread()
    else threads(start.threads)
    prover = proverHere(start.setup)
    return
  }
  const { id, method, args } = data as ProverCall
  try {
    const value = await (prover[method] as (...a: unknown[]) => Promise<unknown>)(...args)
    postMessage({ id, value } satisfies ProverAnswer)
  } catch (err) {
    postMessage({ id, error: { name: (err as Error).name, message: (err as Error).message } } satisfies ProverAnswer)
  }
})
