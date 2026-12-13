// The inside's worker for the verifiers' proofs, off the page's thread (proving.ts starts it). Told
// first the setup's bytes and how many threads to prove on: one, on its own thread (oneThread), or
// snarkjs's own, which it starts from blob: URLs (threads), set before its first proof or check
// builds the curve. Then it checks and proves on this thread (prover.ts), each answer by its call's
// number, an error as its name and message.

import { type Prover, type ProverAnswer, type ProverCall, type ProverStart, proverHere } from './prover.ts'
import { oneThread, threads } from './threads.ts'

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
