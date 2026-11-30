// About Forest, from You: Back, and one card: Your data, a page of the app's own, with its caret;
// Privacy, Terms and Source code, each the site's own page in a new tab, with its arrow. Nothing
// frames them. Under the card, centred, small and grey: the mark, then who runs this copy (config.ts,
// `company`), each line only when it is set: its name, in bold; where it is registered, and its
// number; its office's address; and the address to write to, a mailto link. Then the credit for
// the place names: GeoNames, a link in a new tab, CC BY 4.0. Links only: nothing here reaches
// another site until the person taps one.

import { config } from '../config.ts'
import { Icon } from '../icons.tsx'
import { Mark } from '../mark.tsx'
import { Top } from '../ui.tsx'

type Props = { onBack: () => void; onData: () => void }

export function About({ onBack, onData }: Props) {
  const { name, registered, number, office } = config.company
  const where = [registered, number].filter(Boolean).join(', ')
  return (
    <main>
      <Top onBack={onBack} clear>
        <h1>About Forest</h1>
      </Top>
      <div className="rows">
        <button className="row" onClick={onData}>
          <strong className="grow">Your data</strong>
          <Icon name="caret-right" className="car" />
        </button>
        {(
          [
            ['Privacy', config.privacy],
            ['Terms', config.terms],
            ['Source code', config.source],
          ] as const
        ).map(([words, href]) => (
          <a key={words} className="row" href={href} target="_blank" rel="noopener noreferrer">
            <strong className="grow">{words}</strong>
            <Icon name="arrow-up-right" bold />
          </a>
        ))}
      </div>
      <div className="company">
        <Mark size={28} />
        {name && <strong>{name}</strong>}
        {where && <span>{where}</span>}
        {office && <span>{office}</span>}
        {config.contact && <a href={`mailto:${config.contact}`}>{config.contact}</a>}
        <span className="credit">
          Places from{' '}
          <a href="https://www.geonames.org" target="_blank" rel="noopener noreferrer">
            GeoNames
          </a>
          , CC BY 4.0.
        </span>
      </div>
    </main>
  )
}
