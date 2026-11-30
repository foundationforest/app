// An offer or a request of the person's own as it shows among others: its picture, its first photo
// else its market's icon on its color, with its mark on the picture's corner (counts.ts: its
// conversations with something new, once the messages are opened, or the yellow ! when its market
// outgrew it); its title on one line, cut with "…" (show.ts, `titleOf`); and at its right its price
// as the markets read it, as a line, the amount big and what follows it small ("€18 an hour",
// "€25 each"), a request's under its market's label for it ("Budget €60"); or, for one its market
// outgrew, "Needs updating" in yellow in its place. Three looks: a card on a profile's page on a
// phone, a tile in a profile's grid on a laptop, and a line under a profile's block on a laptop's
// Home: its photo at 32px, else a grey square with a picture icon, its title cut with "…", its price
// at the right, or Needs updating as a small yellow pill. The whole of it opens it. Newest first,
// what is new or needs the person on top (order.ts).

import type { CSSProperties } from 'react'

import type { Body } from '@foundationforest/folders'

import { MarketIcon, colorOf, iconOf } from '../avatar.tsx'
import { config } from '../config.ts'
import { type Mark, marked } from '../counts.ts'
import type { Posted } from '../flows/entries.ts'
import { photoUrl, photosIn } from '../flows/photos.ts'
import type { Market } from '../markets.ts'
import { newFirst } from '../order.ts'
import { cardLines, type priceShown } from '../show.ts'
import { Icon } from '../icons.tsx'
import { Corner } from '../ui.tsx'

/** A listing's first photo: the first its market's file fields hold, in the order the market lists them. */
export function firstPhoto(market: Market, body: Body): string | undefined {
  for (const [name, field] of Object.entries(market.listing)) {
    const first = field.piece === 'photo' ? photosIn(body[name])[0] : undefined
    if (first) return first
  }
  return undefined
}

/** A listing's picture: its first photo, else its market's icon on its color, else a blank square. */
export function Thumb({ market, photo, big = false }: { market: string | null; photo?: string | undefined; big?: boolean }) {
  if (photo) return <img className={big ? 'thumb lg' : 'thumb'} src={photoUrl(config.host, photo)} alt="" loading="lazy" />
  const icon = market ? iconOf(market) : null
  return (
    <span className={big ? 'thumb lg mthumb' : 'thumb mthumb'} style={market ? ({ '--h': colorOf(market) } as CSSProperties) : undefined} aria-hidden>
      {icon ? <MarketIcon name={icon} /> : null}
    </span>
  )
}

/** What an offer by a profile of `role` shows of itself: its title, its first photo, and its price as a card shows it. */
export function offerShown(market: Market, role: string, body: Body, request: boolean) {
  const { title, price } = cardLines(market, role, body, { request })
  return { title, photo: firstPhoto(market, body), price }
}

/** A price as a card shows it: a request's label for it, small (Budget); the amount, big; what follows it, small (an hour, each). */
export function PriceTag({ price }: { price: ReturnType<typeof priceShown> }) {
  return (
    <span className="offer-price">
      {price.label && <span className="xs">{price.label} </span>}
      <span className="d">{price.amount}</span>
      {price.rest && <span className="xs"> {price.rest}</span>}
    </span>
  )
}

/** An offer's mark, and when it was last new (hooks.ts, `useOffers`). */
export type OfferMark = { mark: Mark; time: number }

/** A profile's offers in the order they show: what has a mark first, newest first; then the rest, newest first. */
export const offersInOrder = (listings: Posted[], marks: Record<string, OfferMark>): Posted[] =>
  newFirst(
    listings,
    (l) => marked(marks[l.path]?.mark ?? 0),
    (l) => marks[l.path]?.time ?? l.time,
  )

type Props = { market: Market; role: string; listing: Posted; request: boolean; mark: Mark; look?: 'card' | 'tile' | 'line'; onClick: () => void }

export function OfferCard({ market, role, listing, request, mark, look = 'card', onClick }: Props) {
  const { title, photo, price } = offerShown(market, role, listing.body, request)
  const update = mark === 'warn'
  return (
    <button type="button" className={`offer ${look}`} onClick={onClick}>
      <span className="offer-pic">
        {look === 'line' && !photo ? (
          <span className="thumb nophoto" aria-hidden>
            <Icon name="image" />
          </span>
        ) : (
          <Thumb market={market.name} photo={photo} big={look === 'tile'} />
        )}
        <Corner mark={mark} />
      </span>
      <span className="offer-words">
        <strong className="offer-title">{title}</strong>
        {update ? (
          <span className="needs">Needs updating</span>
        ) : (
          price && <PriceTag price={price} />
        )}
      </span>
    </button>
  )
}
