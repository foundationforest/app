// A prover on this thread: the standards' verifiers package, called here. In Node, for the inside's
// tests; in a browser, only inside the inside's worker (prover-worker.ts), which has set its threads
// first. The verification setup's two files are fetched when a proof first needs them, once.

import type { Prover } from './prover.ts'
import type { Reach } from './send.ts'
import { type SetupBytes, type SetupUrls, fetchSetup } from './setups.ts'

/** The standard's verifiers package, loaded when first used: it brings snarkjs. */
const verifiers = () => import('@foundationforest/verifiers')

/** A prover on this thread, its setup at `setup` (null where it only checks), fetched through `reach`. */
export function proverHere(setup: SetupUrls | null, reach: Reach = {}): Prover {
  let bytes: Promise<SetupBytes> | undefined
  const fetched = () => {
    if (!setup) throw new Error('This prover only checks: it was given no setup.')
    if (!bytes) {
      const fetching = fetchSetup(setup, reach)
      bytes = fetching
      fetching.catch(() => void (bytes === fetching && (bytes = undefined)))
    }
    return bytes
  }
  return {
    async check(entry, folder, label) {
      return (await verifiers()).checkVerificationProof({ ...entry, folder, label })
    },
    async ready() {
      await fetched()
    },
    async prove(seed, signature, label) {
      return (await verifiers()).verificationProof({ seed, signature, label, artifacts: await fetched() })
    },
    end() {},
  }
}
