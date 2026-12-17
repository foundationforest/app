// Delete your face, at the foot of Your checks' Face card once the face check is kept, and never in
// setup: a link that opens a sheet with the verifier's own text about it, word for word
// (`face.deletion`), asking nothing, and Delete my face, which asks the passkey only where the seed
// is not held. The verifier deletes it at once and nothing undoes it, so there is no undo anywhere.
// A face deleted is no face check: the app takes it off the person's folders and this device, then
// forgets this device, as Forget this device does, and Start shows one line, that the face is
// deleted, or, where the verifier's provider did not answer at once, that it is being deleted
// (flows/deletion.ts). Where taking it off fails, the sheet says the face is deleted and why, and
// its button tries again; nothing is forgotten till it is all done, so nobody is left half signed
// out. Where the verifier says the face is deleted while the folders still show it (that, after a
// reload, or a deletion someone else asked with the person's number), the card says so, with Finish
// deleting, which does the rest.

import { useState } from 'react'

import type { Deletion, Offer } from '../../../inside/index.ts'
import { deleteAndTakeOff, deletionWords } from '../../flows/deletion.ts'
import { Icon } from '../../icons.tsx'
import { go } from '../../router.ts'
import { forgetDevice, withSeed } from '../../session.ts'
import { Act, Note, Sheet, useAction } from '../../ui.tsx'
import { CheckText } from './CheckText.tsx'

export function DeleteFace({ offer, deletion }: { offer: Offer; deletion: Deletion | null }) {
  const [asking, setAsking] = useState(false)
  const remove = useAction(async () => {
    const done = await withSeed(deleteAndTakeOff)
    forgetDevice(deletionWords(done))
    go('/', true)
  })
  if (deletion)
    return (
      <div className="card-line">
        <p role="status">{deletionWords(deletion)}</p>
        <Note text={remove.note} />
        <Act kind="quiet" busy={remove.busy} onClick={() => remove.run()}>
          Finish deleting
        </Act>
      </div>
    )
  return (
    <div className="card-line">
      <button type="button" className="text-link danger plain" onClick={() => setAsking(true)}>
        Delete your face
      </button>
      {asking && (
        <Sheet label="Delete your face?" onClose={() => !remove.busy && setAsking(false)}>
          <div className="sheet-ask">
            <span className="ask-tile">
              <Icon name="scan-smiley" size={28} />
            </span>
            <h2>Delete your face?</h2>
          </div>
          <CheckText text={offer.face.deletion} label="What deleting your face means" />
          <Note text={remove.note} />
          <Act busy={remove.busy} onClick={() => remove.run()}>
            Delete my face
          </Act>
        </Sheet>
      )}
    </div>
  )
}
