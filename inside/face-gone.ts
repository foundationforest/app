// A face deleted at the verifier, taken off the person's folders: the app takes a face deleted as no
// face check (README.md, Deleting a face). Two kinds of entry say the person took it, and both are
// deleted, each only where a host holds it (writePaid sends no delete over nothing):
// - the face signatures kept in the Profiles folder, `signature/<id>`, first, so nothing that makes
//   proofs from them makes the proofs again;
// - then the verification proof under the face key, `proof/verification/<face key>`, in every folder
//   the list of started folders names: People and each market profile.
// A folder closed, or not started at any host, is passed over: none of its entries counts. Every host
// asked must answer, or the call throws NotAnswered after deleting what it could, so a call that
// ends without an error leaves no host it knows of showing the face. Called again, it finds less, and
// at the end nothing to send.

import { Closed, NotStarted } from './folders.ts'
import type { Keeper } from './credits.ts'
import { type Offer, keptSignatures } from './checks.ts'
import { writePaid } from './funding.ts'
import { VERIFICATION } from './proofs.ts'
import { inTurn } from './proving.ts'
import { type Failed, NotAnswered } from './read.ts'
import type { Reach } from './send.ts'
import { readStarted } from './started.ts'

/** What was taken off: the paths of the face signatures deleted in the Profiles folder, and the labels whose folder deleted its face proof. */
export type FaceTakenOff = { signatures: string[]; proofs: string[] }

/**
 * The person's face check taken off their folders, once the verifier says their face is deleted:
 * each face signature kept in the Profiles folder at `hosts`, then the face key's verification proof
 * in each folder the list of started folders names, at its own hosts. NotAnswered, naming the hosts,
 * where any did not answer. It takes the proofs' turn (inTurn), so no proof run on this device reads
 * a face signature before this deletes it and writes its proof after.
 */
export function takeOffFace(seed: Uint8Array, keeper: Keeper, offer: Offer, hosts: readonly string[], reach: Reach = {}): Promise<FaceTakenOff> {
  return inTurn(() => takenOff(seed, keeper, offer, hosts, reach))
}

async function takenOff(seed: Uint8Array, keeper: Keeper, offer: Offer, hosts: readonly string[], reach: Reach): Promise<FaceTakenOff> {
  const unread: Failed[] = []
  const faces = (await keptSignatures(seed, hosts, reach)).filter((k) => k.signature.key === offer.face.key)
  if (faces.length) unread.push(...(await writePaid(seed, keeper, '', faces.map((k) => ({ path: k.path, body: null })), [], hosts, reach)).unread)

  const { folders, unread: unlisted } = await readStarted(seed, hosts, reach)
  unread.push(...unlisted)
  const proofs: string[] = []
  const path = `${VERIFICATION}/${offer.face.key}`
  for (const f of folders) {
    try {
      const written = await writePaid(seed, keeper, f.label, [{ path, body: null }], [], f.hosts, reach)
      unread.push(...written.unread)
      if (written.entries.length) proofs.push(f.label)
    } catch (err) {
      // Closed, or started at no host: nothing in it counts.
      if (!(err instanceof Closed || err instanceof NotStarted)) throw err
    }
  }
  if (unread.length) throw new NotAnswered(unread)
  return { signatures: faces.map((k) => k.path), proofs }
}
