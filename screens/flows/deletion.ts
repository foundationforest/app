// Deleting the person's face at the verifier, from Your checks: it runs at once, and nothing undoes
// it (the inside's deleteFace). What the verifier answers is said in one line.

import { type Deletion, VerifierSaid, deleteFace, verifierHolds } from '../../inside/index.ts'
import { theOffer } from './checks.ts'

/**
 * The person's face deleted at the verifier: done, as a rule; asked, where its provider did not
 * answer, which the verifier finishes by itself. A face deleted before, which Your checks drawn from
 * what the device remembers cannot know of, is `nothing_to_delete`: then the deletion the verifier
 * says ran, where it says one did.
 */
export async function deleteMyFace(seed: Uint8Array): Promise<Deletion> {
  const offer = await theOffer()
  try {
    return await deleteFace(seed, offer)
  } catch (err) {
    if (!(err instanceof VerifierSaid && err.code === 'nothing_to_delete')) throw err
    const { deletion } = await verifierHolds(seed, offer)
    if (deletion) return deletion
    throw err
  }
}

/** A deletion done or asked, in one line: neither asks anything of the person. */
export const deletionWords = (d: Deletion): string => (d.state === 'done' ? 'Your face is deleted.' : 'Your face is being deleted.')
