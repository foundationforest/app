// Delete your face, at the foot of Your checks' Face card once the face check is kept, and never in
// setup: a link that opens a sheet with the verifier's own text about it, word for word
// (`face.deletion`), asking nothing, and Delete my face, which asks the passkey only where the seed
// is not held. The verifier deletes it at once and nothing undoes it, so there is no undo anywhere:
// the sheet closes and one line stays where the link was, that the face is deleted, or, where the
// verifier's provider did not answer at once, that it is being deleted, which the verifier finishes
// by itself. Your checks read with the seed shows that line from the start where the verifier holds
// a deletion; drawn from what the device remembers, it shows the link, and a press on a face
// deleted before gets the same line from what the verifier says (flows/deletion.ts).

import { useState } from 'react'

import type { Deletion, Offer } from '../../../inside/index.ts'
import { deleteMyFace, deletionWords } from '../../flows/deletion.ts'
import { Icon } from '../../icons.tsx'
import { withSeed } from '../../session.ts'
import { Act, Note, Sheet, useAction } from '../../ui.tsx'
import { CheckText } from './CheckText.tsx'

export function DeleteFace({ offer, deletion }: { offer: Offer; deletion: Deletion | null }) {
  const [answered, setAnswered] = useState<Deletion | null>(null)
  const [asking, setAsking] = useState(false)
  const remove = useAction(async () => {
    setAnswered(await withSeed(deleteMyFace))
    setAsking(false)
  })
  const shown = answered ?? deletion
  if (shown)
    return (
      <p className="card-line" role="status">
        {deletionWords(shown)}
      </p>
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
