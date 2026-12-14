// Whom a review or a report is about, the other member of a conversation of two, as the format names
// a subject (format/README.md, What entries hold): by the profile id their folder shows, through a
// verification proof under a verifier key the person trusts, or else by their folder: also where no
// proof can be read there, the folder deleted or not answering, as the index carries a folder to its
// profile id by its own link, kept after the folder is deleted. Their folder is read at this
// profile's hosts and the conversation's, as a member's entry is (conversations.ts), and at no other. And whether a subject is the person's own, which no review or report may be about.

import { folderIdOf } from '@foundationforest/hosts'
import { mainKey, profileId } from '@foundationforest/keys'

import type { Subject } from '../format/shapes.ts'
import { shapes } from './markets.ts'
import { NotStarted } from './folders.ts'
import { type Trusted, readVerificationProofs } from './proofs.ts'
import { NotAnswered } from './read.ts'
import type { Reach } from './send.ts'

/**
 * The subject for the folder `folder`: the profile id of the first verifier key in `trusted`, in its
 * order, whose proof checks among those read there, or else the folder; and the label its profile
 * entry states, where one was read. Where no proof can be read, no host asked holding the folder
 * started, or none answering, or some not, the subject is the folder all the same.
 */
export async function subjectOf(folder: string, hosts: readonly string[], trusted: readonly Trusted[], reach: Reach = {}): Promise<{ subject: Subject; label?: string }> {
  let read: Awaited<ReturnType<typeof readVerificationProofs>>
  try {
    read = await readVerificationProofs(folder, [...new Set(hosts)], trusted, reach)
  } catch (err) {
    if (err instanceof NotAnswered || err instanceof NotStarted) return { subject: { folder } }
    throw err
  }
  const label = read.label === undefined ? {} : { label: read.label }
  for (const t of trusted) {
    const proof = read.proofs.find((p) => p.key === t.key && p.checks && p.profileId !== undefined)
    if (proof) return { subject: { profileId: proof.profileId! }, ...label }
  }
  return { subject: { folder }, ...label }
}

/** Whether the folder `folder` is the person's own, for any label there has ever been (shapes' labels.json). */
export async function isMyFolder(seed: Uint8Array, folder: string): Promise<boolean> {
  for (const label of shapes.labels) if (folderIdOf((await mainKey(seed, label)).publicKey) === folder) return true
  return false
}

/** Whether the profile id `id`, shown by a folder labelled `label`, is the person's own for that label. */
export async function isMyProfileId(seed: Uint8Array, id: string, label: string): Promise<boolean> {
  return id === (await profileId(seed, label))
}
