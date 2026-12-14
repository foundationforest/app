// A profile's credits, on its screen: what it holds at the host, which pays for what it and the AI
// apps it is shared with write, and Add credits, a sheet that moves some of the person's credits to
// it, or buys a pack where they have none to move. A pack is paid on Stripe's page, which sends the
// person back here with the sheet open, and the pack is redeemed as the sheet reads.

import { useEffect, useState } from 'react'

import { NeedsPieces } from '../../inside/index.ts'
import { type Credits, addCredits, buyPack, creditWords, packPrice, readCredits } from '../flows/credits.ts'
import { Icon } from '../icons.tsx'
import { go, useQuery } from '../router.ts'
import { Said } from '../said.ts'
import { ifHeld, withSeed } from '../session.ts'
import { Act, Note, Sheet, useAction } from '../ui.tsx'

/** How many pieces the sheet offers to add, at most the stock holds. */
const AMOUNTS = [5, 10, 20]

export function ProfileCredits({ label, market }: { label: string; market: string }) {
  const paid = useQuery('paid') !== null
  const [credits, setCredits] = useState<Credits | null>(null)
  const [open, setOpen] = useState(paid)
  const [pieces, setPieces] = useState<number | null>(null)
  const read = async (seed: Uint8Array) => setCredits(await readCredits(seed, label))
  useEffect(() => void ifHeld(read).catch(() => undefined), [label])
  const load = useAction(async () => withSeed(read))
  const add = useAction(async () =>
    withSeed(async (seed) => {
      if (!pieces) return
      try {
        await addCredits(seed, label, pieces)
      } catch (err) {
        throw err instanceof NeedsPieces ? new Said('Not that many credits are ready on this device yet. Pick less, or try again in a little while.') : err
      }
      setPieces(null)
      await read(seed)
      setOpen(false)
    }),
  )
  const buy = useAction(async (amount: number) => withSeed((seed) => buyPack(seed, amount, `${location.origin}/p/${encodeURIComponent(label)}?paid=1`)))
  const close = () => {
    setOpen(false)
    if (paid) go(`/p/${encodeURIComponent(label)}`, true)
  }
  const opening = useAction(async () =>
    withSeed(async (seed) => {
      await read(seed)
      setOpen(true)
    }),
  )

  const piece = credits?.sells?.piece ?? null
  const amountWords = (n: number) => (piece === null ? `${n} pieces` : creditWords(n * piece))
  const ready = credits?.stock.pieces ?? 0
  const choices = [...new Set([...AMOUNTS.filter((n) => n < ready), ready])].filter((n) => n > 0)
  const packs = credits?.sells?.packs ?? []

  return (
    <>
      <section className="card credits-card">
        <span className="check-icon">
          <Icon name="coins" />
        </span>
        <span className="two">
          <strong>{credits ? creditWords(credits.balance) : 'Credits'}</strong>
          <span className="soft small">Pays for what you and your AI post and send here.</span>
        </span>
        <button type="button" className="pill new" disabled={opening.busy || load.busy} onClick={() => void opening.run()}>
          <Icon name="plus" bold size={16} /> Add
        </button>
      </section>
      <Note text={opening.note ?? load.note} />

      {open && credits && (
        <Sheet label={`Add credits to ${market}`} onClose={close}>
          <h2>Add credits to {market}</h2>
          <p className="soft">
            It has {creditWords(credits.balance)}.{' '}
            {ready > 0
              ? `${amountWords(ready)} of yours ${ready === 1 ? 'is' : 'are'} ready to add now${credits.spare > 0 ? `, and your other ${creditWords(credits.spare)} get ready a little at a time` : ''}.`
              : credits.spare > 0
                ? `Your ${creditWords(credits.spare)} are being made ready on this device. Try again in a little while.`
                : packs.length
                  ? 'You have no credits to add yet. You can buy some below.'
                  : 'You have no credits to add yet.'}
          </p>
          {choices.length > 0 && (
            <>
              <div className="chips" role="group" aria-label="How much to add">
                {choices.map((n) => (
                  <button key={n} type="button" className={pieces === n ? 'chip pick on' : 'chip pick'} aria-pressed={pieces === n} onClick={() => setPieces(n)}>
                    {amountWords(n)}
                  </button>
                ))}
              </div>
              <Note text={add.note} />
              <Act busy={add.busy} disabled={!pieces} onClick={() => void add.run()}>
                {pieces ? `Add ${amountWords(pieces)}` : 'Pick how much'}
              </Act>
            </>
          )}
          {packs.length > 0 && (
            <>
              <h3 className="sheet-sub">Buy credits</h3>
              <p className="soft small">You pay on Stripe's page, then come back here. Credits go to you first; add them to any profile.</p>
              <div className="stack">
                {packs.map((p) => (
                  <Act key={p.credits} kind="outline" busy={buy.busy} onClick={() => void buy.run(p.credits)}>
                    {`${p.credits} ${p.credits === 1 ? 'credit' : 'credits'}${packPrice(p.price) ? `, ${packPrice(p.price)}` : ''}`}
                  </Act>
                ))}
              </div>
              <Note text={buy.note} />
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
