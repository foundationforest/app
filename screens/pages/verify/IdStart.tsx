// One screen before the ID check: the country the ID is from, and, where the verifier has a strong
// way for that country, a switch for the identity app or register that also confirms it; the
// verifier's consent in full; the tick, labelled with `agree` alone; what is charged and when; the
// right to cancel, `id.cancelRight`, above the button; then Pay, which opens the payment in the
// app's page (Verify.tsx). After a refusal another try can pass, the same choice, with Try again and
// nothing to pay.

import { useMemo, useState } from 'react'

import type { IdChoice, Offer } from '../../../inside/index.ts'
import { countries } from '../../../test-page/countries.ts'
import { priceText } from '../../flows/checks.ts'
import { Icon } from '../../icons.tsx'
import { Act, Back, Note } from '../../ui.tsx'
import { Accepts, Tick } from './Agree.tsx'
import { CheckText } from './CheckText.tsx'

/** The country this device's language names, as the verifier takes it; else none. */
function here(list: { code: string; name: string }[]): string {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region
    const name = region && new Intl.DisplayNames(['en'], { type: 'region' }).of(region)
    return list.find((c) => c.name === name)?.code ?? ''
  } catch {
    return ''
  }
}

export function IdStart({ offer, again, busy, note, onGo }: { offer: Offer; again: boolean; busy: boolean; note: string | null; onGo: (choice: IdChoice) => void }) {
  const list = useMemo(() => countries(), [])
  const [country, setCountry] = useState(() => here(list))
  const [strong, setStrong] = useState(true)
  const [ticked, setTicked] = useState(false)
  const way = offer.strong.ways.find((w) => w.country === country)
  const choice: IdChoice | null = country ? { way: way && strong ? 'strong' : 'photo', country } : null
  const price = offer.id.price ? priceText(offer.id.price) : null

  const picker = (
    <div className="id-pick">
      <label className="picker">
        <span>Your ID is from</span>
        <select value={country} onChange={(e) => setCountry(e.target.value)}>
          {!country && <option value="">Pick a country</option>}
          {list.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
        <Icon name="caret-down" size={18} bold />
      </label>
      {way && (
        <label className="toggle-row">
          <span>
            <strong>Also confirm with {way.wallets?.length ? way.wallets.join(' or ') : way.register}</strong>
            <small>{way.wallets?.length ? 'You sign in to it, and it confirms your name and birth date.' : 'Your government confirms your name and birth date.'}</small>
          </span>
          <input type="checkbox" role="switch" className="toggle" checked={strong} onChange={(e) => setStrong(e.target.checked)} />
        </label>
      )}
    </div>
  )

  return (
    <main className="screen tight">
      <Back to="/verify" />
      <section className="check-card" aria-labelledby="id-title">
        <div className="card-top">
          <h2 id="id-title">Verify with your ID</h2>
          {picker}
        </div>
        {again ? (
          <div className="agree">
            <Note text={note} />
            <Act busy={busy} disabled={!choice} onClick={() => onGo(choice!)}>
              Try again
            </Act>
          </div>
        ) : (
          <>
            <CheckText text={offer.consent} label="What the ID check does" />
            <div className="agree">
              <Tick agree={offer.agree} ticked={ticked} onTick={setTicked} />
              <div className="charge">
                {price && (
                  <div>
                    <span>Charged only if your check passes</span>
                    <strong>{price}</strong>
                  </div>
                )}
                <p>{offer.id.cancelRight}</p>
              </div>
              <Note text={note} />
              <Act busy={busy} disabled={!ticked || !choice} onClick={() => onGo(choice!)}>
                {price ? `Pay ${price} and start the check` : 'Pay and start the check'}
              </Act>
              <Accepts />
            </div>
          </>
        )}
      </section>
    </main>
  )
}
