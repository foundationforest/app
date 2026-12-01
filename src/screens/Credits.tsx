// Credits, from You: Back, Credits, and what the person holds, the wallet and every profile's folder
// together (balance.ts): the number big, "credits left" beside it, and under it what they buy at the
// host's prices, "About 2,200 posts or 80 photos". Credits never run out with time, so nothing says
// "a month". Where this copy sells credits (config.ts, `buyCredits`, off while paying by card isn't
// there yet): Buy more credits, strong green, which opens in place its two buys, 500 credits for
// $5 USD and 2,500 credits for $20 USD, and a small Terms link, to what buying credits agrees to.
// Nothing here asks the passkey: with the seed held, every balance is read with its folder's key;
// with none, the total the device kept from the last read shows, and no balance is asked of the host;
// before any was read on this device, the title alone, until the next unlock reads it (balance.ts).

import { useState } from 'react'

import { buys, buysText, usePrices, useHeldCredits } from '../balance.ts'
import { config } from '../config.ts'
import { Icon } from '../icons.tsx'
import { Loader } from '../mark.tsx'
import { Top } from '../ui.tsx'

/** The buys Buy more credits offers: credits, and their price as the card is charged. */
const BUYS: Array<[string, string]> = [
  ['500 credits', '$5 USD'],
  ['2,500 credits', '$20 USD'],
]

export function Credits({ onBack }: { onBack: () => void }) {
  const held = useHeldCredits()
  const prices = usePrices()
  const [buying, setBuying] = useState(false)
  return (
    <main className="credits">
      <Top onBack={onBack} clear>
        <h1>Credits</h1>
      </Top>
      {held === 'none' ? null : held === 'reading' ? (
        <Loader big />
      ) : held === 'failed' ? (
        <p className="line">Can't reach the host. Try again.</p>
      ) : (
        <div className="held">
          <p className="held-count">
            <strong>{shownCount(held)}</strong> <span>credits left</span>
          </p>
          {prices && <p className="lead">{buysText(buys(held, prices))}</p>}
        </div>
      )}
      {config.buyCredits && (
        <div className="stack">
          <button type="button" className="primary" aria-expanded={buying} onClick={() => setBuying(!buying)}>
            <Icon name="plus" bold />
            Buy more credits
          </button>
          {buying && (
            <div className="rows">
              {BUYS.map(([credits, price]) => (
                <div key={credits} className="row">
                  <strong className="grow">{credits}</strong>
                  <span className="aside">{price}</span>
                </div>
              ))}
            </div>
          )}
          <a className="xs center terms-link" href={`${config.terms}#credits`} target="_blank" rel="noopener noreferrer">
            Terms
          </a>
        </div>
      )}
    </main>
  )
}

/** The count alone, as creditsText says it, without its word. */
const shownCount = (n: number) => (n < 10 ? Math.floor(n * 10) / 10 : Math.floor(n)).toLocaleString('en-US', { maximumFractionDigits: 1 })
