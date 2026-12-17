// Deleting the person's face at the verifier, from Your checks: it runs at once, and nothing undoes
// it (the inside's deleteFace). Then the app takes a face deleted as the end of this Forest: it takes
// the face off the person's folders (the inside's takeOffFace: the face signatures kept in the
// Profiles folder and the face proof in every folder started), closes every folder started, People
// and each market profile, and takes the list of them out of the Profiles folder (closeAll), and
// forgets the face on this device. Last, the browser is told the passkey in use is gone, where it can
// be (Signal API), and the screen forgets the device (DeleteFace.tsx). So the same passkey, where a
// password manager still keeps it, opens a Forest with no check and no profile: setup from Get
// verified. What the verifier answers is said in one line.

import { type Deletion, type Known, VerifierSaid, closeAll, deleteFace, dropPasskey, forgetFaceHere, takeOffFace, verifierHolds } from '../../inside/index.ts'
import { forget } from '../../test-page/known.ts'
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
 * The face deleted, then taken off the person's folders, every folder closed, and the face forgotten
 * on this device: the deletion, for the line Start shows. Where any of it fails, the face is deleted
 * all the same and the line says so before why; nothing is forgotten, so the same press finishes it,
 * each step finding less to do.
 */
export async function deleteAndTakeOff(seed: Uint8Array): Promise<Deletion> {
  const deletion = await deleteMyFace(seed)
  try {
    const k = await keeper(seed)
    await takeOffFace(seed, k, await theOffer(), HOSTS)
    await closeAll(seed, k, HOSTS)
    await forgetFaceHere(seed, (await atFor(seed)).keeper)
  } catch (err) {
    throw new Said(`${deletionWords(deletion)} ${sentence(err)}`)
  }
  return deletion
}

/**
 * The passkey in use, once its Forest is closed: the browser told it is gone (dropPasskey, WebAuthn's
 * signalUnknownCredential), so a password manager that listens drops it from its list, and this
 * device no longer names it when it asks or excludes it when it makes one. A browser that cannot tell
 * its manager is skipped quietly: the passkey then opens a Forest with nothing in it.
 */
export async function forgetPasskey(passkey: Known | null): Promise<boolean> {
  if (!passkey) return false
  forget(passkey.id)
  return dropPasskey(passkey.id)
}
