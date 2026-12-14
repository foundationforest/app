// Verify with your ID, one screen in the order the UI chat set: the document's country (and, only
// where the verifier has a strong way for it, a switch for the identity app or register it uses);
// then the verifier's consent text on screen with its one line to tick, and the right to cancel
// under it; then Pay, on Stripe's own page, which sends the person back here; then straight into the
// check. Each return from a page lands here, and one button takes the next step, since the passkey
// may be asked. A check another try can pass goes back to the country step.

import { useEffect, useMemo, useState } from 'react'

import type { Offer } from '../../inside/index.ts'
import { countries } from '../../test-page/countries.ts'
import { type IdChoice, backToId, cancelId, finishId, idStands, openId, payId, priceText, theOffer } from '../flows/checks.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { useSession, withSeed } from '../session.ts'
import { Act, Note, Top, Waiting, useAction } from '../ui.tsx'

export function IdCheck() {
  const { checks } = useSession()
  const [offer, setOffer] = useState<Offer | null>(null)
  const [stands, setStands] = useState(idStands())
  const [again, setAgain] = useState<string | null>(null)
  const [country, setCountry] = useState('')
  const [strong, setStrong] = useState(false)
  const [agreed, setAgreed] = useState(false)
  useEffect(() => void theOffer().then(setOffer), [])
  const list = useMemo(() => countries(), [])
  const way = offer?.strong.ways.find((w) => w.country === country)
  const choice: IdChoice | null = country ? { way: way && strong ? 'strong' : 'photo', country } : null

  const refresh = () => setStands(idStands())
  const pay = useAction(async () => withSeed((seed) => payId(seed, choice!)))
  const open = useAction(async () => {
    try {
      await withSeed((seed) => openId(seed, again ? choice! : undefined))
    } finally {
      refresh()
    }
  })
  const back = useAction(async () => withSeed(backToId))
  const finish = useAction(async () => {
    try {
      const r = await withSeed(finishId)
      if ('again' in r) setAgain(r.again)
      else if ('spent' in r) setAgain(r.spent)
      else go('/verify', true)
    } finally {
      refresh()
    }
  })
  const cancel = useAction(async () => {
    await withSeed(cancelId)
    setAgain(null)
    refresh()
  })

  if (checks.includes('id') && stands === 'none') {
    return (
      <main className="page">
        <Top title="Verify with your ID" back="/verify" />
        <p className="lead">You're verified with your ID.</p>
      </main>
    )
  }

  const picker = (
    <>
      <label className="field">
        <span>The country of your document</span>
        <select value={country} onChange={(e) => setCountry(e.target.value)}>
          <option value="">Pick a country</option>
          {list.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {way && (
        <label className="switch">
          <input type="checkbox" checked={strong} onChange={(e) => setStrong(e.target.checked)} />
          <span className="two">
            <span>{way.wallets?.length ? `Also check with ${way.wallets.join(' or ')}` : `Also check with ${way.register}`}</span>
            <span className="soft small">{way.wallets?.length ? 'You sign in to it, and it confirms your name and birth date.' : 'Your government confirms your name and birth date.'}</span>
          </span>
        </label>
      )}
    </>
  )

  return (
    <main className="page">
      <Top title="Verify with your ID" back="/verify" />
      {!offer ? (
        <Waiting />
      ) : stands === 'none' ? (
        !offer.id.forSale ? (
          <p className="lead">ID checks are not available right now.</p>
        ) : (
          <>
            <p className="lead">Have your ID in hand.</p>
            <section className="panel">{picker}</section>
            <section className="panel legal">
              <div className="legal-text" tabIndex={0}>
                <p>{offer.consent}</p>
              </div>
              <label className="tick">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                <span>
                  {offer.agree}. {offer.id.cancelRight}
                </span>
              </label>
            </section>
            <div className="fill" />
            <div className="foot">
              <Note text={pay.note} />
              <Act busy={pay.busy} disabled={!choice || !agreed} onClick={() => pay.run()}>
                {offer.id.price ? `Pay ${priceText(offer.id.price)}` : 'Pay'}
              </Act>
              {offer.id.tries > 1 && <p className="soft small center">Up to {offer.id.tries} tries.</p>}
            </div>
          </>
        )
      ) : stands === 'open' ? (
        <>
          <span className="hero">
            <Icon name="identification-card" size={48} />
          </span>
          <p className="lead center">{again ?? 'Start your check when your ID is in hand.'}</p>
          {again && <section className="panel">{picker}</section>}
          <div className="fill" />
          <div className="foot">
            <Note text={open.note ?? cancel.note} />
            <Act busy={open.busy} disabled={again !== null && !choice} onClick={() => open.run()}>
              {again ? 'Try again' : 'Start my check'}
            </Act>
            <Act kind="quiet" busy={cancel.busy} onClick={() => cancel.run()}>
              Cancel the payment
            </Act>
          </div>
        </>
      ) : stands === 'finish' ? (
        <>
          <span className="hero">
            <Icon name="identification-card" size={48} />
          </span>
          <p className="lead center">Done on the check's page? Finish here.</p>
          <div className="fill" />
          <div className="foot">
            <Note text={finish.note ?? back.note} />
            <Act busy={finish.busy} onClick={() => finish.run()}>
              Finish my check
            </Act>
            <Act kind="outline" busy={back.busy} onClick={() => back.run()}>
              Back to the check's page
            </Act>
          </div>
        </>
      ) : stands === 'keep' ? (
        <>
          <span className="hero">
            <Icon name="seal-check" size={48} />
          </span>
          <p className="lead center">Your check passed. One more step keeps it.</p>
          <div className="fill" />
          <div className="foot">
            <Note text={finish.note} />
            <Act busy={finish.busy} onClick={() => finish.run()}>
              Keep my check
            </Act>
          </div>
        </>
      ) : (
        <>
          <p className="lead">{again ?? 'This payment has no tries left.'}</p>
          <div className="fill" />
          <div className="foot">
            <Note text={cancel.note} />
            <Act busy={cancel.busy} onClick={() => cancel.run()}>
              Start over
            </Act>
          </div>
        </>
      )}
    </main>
  )
}
