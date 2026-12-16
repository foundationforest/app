// About Forest, from You: one card of rows, each opening in a new tab (Write to us in the person's
// own mail app), and under it who runs Forest.
// Links only: nothing here reaches another site until the person presses one.

import { PAGES, SUPPORT } from '../config.ts'
import { Icon } from '../icons.tsx'
import { Top } from '../ui.tsx'

const LINKS: Array<[string, string]> = [
  ['How Forest works', PAGES.about],
  ['Privacy', PAGES.privacy],
  ['Terms', PAGES.terms],
  ['Source code', PAGES.source],
  ['Write to us', `mailto:${SUPPORT}`],
]

export function About() {
  return (
    <main className="page">
      <Top title="About Forest" back="/you" />
      <ul className="rows card">
        {LINKS.map(([name, href]) => (
          <li key={name}>
            <a className="row link" href={href} {...(href.startsWith('https:') && { target: '_blank', rel: 'noopener noreferrer' })}>
              <strong className="two">{name}</strong>
              <Icon name={href.startsWith('mailto:') ? 'envelope' : 'arrow-up-right'} size={18} />
            </a>
          </li>
        ))}
      </ul>
      <p className="soft small center">Open Forest Foundation</p>
    </main>
  )
}
