// About Forest, from You: one card of rows, each link opening in a new tab, and Write to us, the
// support address shown, the row copying it and saying Copied (ui.tsx says why no mail app opens);
// under it who runs Forest. Nothing here reaches another site until the person presses one.

import { PAGES, SUPPORT } from '../config.ts'
import { Icon } from '../icons.tsx'
import { Top, useCopy } from '../ui.tsx'

const LINKS: Array<[string, string]> = [
  ['How Forest works', PAGES.about],
  ['Privacy', PAGES.privacy],
  ['Terms', PAGES.terms],
  ['Source code', PAGES.source],
]

/** Write to us: the address, copied by a press on the row. */
function WriteToUs() {
  const { copied, copy } = useCopy(SUPPORT)
  return (
    <li>
      <button type="button" className="row link" onClick={() => void copy()}>
        <span className="two">
          <strong>Write to us</strong>
          <span className="soft small" role="status">
            {copied ? 'Copied' : SUPPORT}
          </span>
        </span>
        <Icon name={copied ? 'check' : 'copy'} size={18} bold={copied} />
      </button>
    </li>
  )
}

export function About() {
  return (
    <main className="page">
      <Top title="About Forest" back="/you" />
      <ul className="rows card">
        {LINKS.map(([name, href]) => (
          <li key={name}>
            <a className="row link" href={href} target="_blank" rel="noopener noreferrer">
              <strong className="two">{name}</strong>
              <Icon name="arrow-up-right" size={18} />
            </a>
          </li>
        ))}
        <WriteToUs />
      </ul>
      <p className="soft small center">Open Forest Foundation</p>
    </main>
  )
}
