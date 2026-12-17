// Deleting the person's face at the verifier, from Your checks: it runs at once, and nothing undoes
// it (the inside's deleteFace). Then the app takes a face deleted as no face check: it takes the face
// off the person's folders (the inside's takeOffFace: the face signatures kept in the Profiles folder
// and the face proof in every folder started) and forgets it on this device, and the screen forgets
// the device (DeleteFace.tsx). What the verifier answers is said in one line.

import { type Deletion, VerifierSaid, deleteFace, forgetFaceHere, takeOffFace, verifierHolds } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { Said, sentence } from '../said.ts'
import { atFor, theOffer } from './checks.ts'
import { keeper } from './profiles.ts'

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

/**
 * The face deleted, then taken off the person's folders and forgotten on this device: the deletion,
 * for the line Start shows. Where taking it off fails, the face is deleted all the same and the line
 * says so before why; nothing is forgotten, so the same press finishes it.
 */
export async function deleteAndTakeOff(seed: Uint8Array): Promise<Deletion> {
  const deletion = await deleteMyFace(seed)
  try {
    await takeOffFace(seed, await keeper(seed), await theOffer(), HOSTS)
    await forgetFaceHere(seed, (await atFor(seed)).keeper)
  } catch (err) {
    throw new Said(`${deletionWords(deletion)} ${sentence(err)}`)
  }
  return deletion
}
