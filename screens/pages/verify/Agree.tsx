// The one tick in all of Forest, before a check: a real checkbox, empty by default, labelled with the
// verifier's `agree` alone; the button works only once it is ticked. Under it, the line that
// continuing accepts the Terms, and where the Privacy notice is.

import { PAGES } from '../../config.ts'

export function Tick({ agree, ticked, onTick }: { agree: string; ticked: boolean; onTick: (ticked: boolean) => void }) {
  return (
    <label className="tick">
      <input type="checkbox" checked={ticked} onChange={(e) => onTick(e.target.checked)} />
      <span>{agree}</span>
    </label>
  )
}

export function Accepts() {
  return (
    <p className="small-print">
      Continuing accepts the{' '}
      <a href={PAGES.terms} target="_blank" rel="noreferrer">
        Terms
      </a>
      . The{' '}
      <a href={PAGES.privacy} target="_blank" rel="noreferrer">
        Privacy
      </a>{' '}
      notice has the detail.
    </p>
  )
}
