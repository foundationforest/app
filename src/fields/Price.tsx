// A price (the pieces page's price): one amount in its currency, two boxes side by side. The amount,
// on the decimal keys, a lone decimal comma read as a point. Where the field is hourly, the amount's
// box ends with "per hour" or "total" and a small caret, opening as the market starts it for the
// role; tapped, two rows open under the boxes, Per hour and Total. Not hourly, nothing after the
// amount: a price is for the whole deal. The currency, a box that opens its list in place: every
// currency Intl knows, by its code and name, searchable, the one this device used last first; a new
// price opens on that one, else the device's region's (currency.ts). With no amount, no price.

import { useState } from 'react'

import { openingCurrency, currencyList, currencyName } from '../currency.ts'
import { lastCurrency } from '../device.ts'
import { Icon } from '../icons.tsx'
import type { Asked, PriceValue } from '../markets.ts'
import { isPrice } from '../show.ts'
import { typedNumber } from './Number.tsx'
import { PickList } from './PickList.tsx'

/** What the hourly price's choice says, for each way. */
export const PER_WORDS = { hour: 'per hour', total: 'total' } as const

type Props = { field: Asked; value: unknown; onChange: (v: unknown) => void; id: string }

export function Price({ field, value, onChange, id }: Props) {
  const held = isPrice(value) ? value : undefined
  const [amount, setAmount] = useState(held?.amount ?? '')
  const [currency, setCurrency] = useState(() => held?.currency ?? openingCurrency(lastCurrency()))
  const [hourly, setHourly] = useState(held ? held.per === 'hour' : field.start?.per === 'hour')
  const [open, setOpen] = useState<'per' | 'currency' | null>(null)
  const set = (to: { amount?: string; currency?: string; hourly?: boolean }) => {
    const next = { amount, currency, hourly, ...to }
    setAmount(next.amount)
    setCurrency(next.currency)
    setHourly(next.hourly)
    const typed = typedNumber(next.amount)
    const price: PriceValue | undefined = typed ? { amount: typed, currency: next.currency, ...(field.hourly && next.hourly && { per: 'hour' as const }) } : undefined
    onChange(price)
  }
  const per = hourly ? 'hour' : 'total'
  return (
    <div className={open ? 'pick open price-box' : 'pick price-box'}>
      <div className="box-pair">
        <span className="fbox amount">
          <input id={id} aria-label="Amount" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => set({ amount: e.target.value })} />
          {field.hourly && (
            <button type="button" className="per" aria-expanded={open === 'per'} onClick={() => setOpen(open === 'per' ? null : 'per')}>
              {PER_WORDS[per]}
              <Icon name={open === 'per' ? 'caret-up' : 'caret-down'} />
            </button>
          )}
        </span>
        <button type="button" className="fbox pick-box currency" aria-label={`Currency, ${currency}`} aria-expanded={open === 'currency'} onClick={() => setOpen(open === 'currency' ? null : 'currency')}>
          <span className="box-words">{currency}</span>
          <Icon name={open === 'currency' ? 'caret-up' : 'caret-down'} className="car" />
        </button>
      </div>
      {open === 'per' && (
        <PickList
          label="Per hour or total"
          rows={[
            { value: 'hour', words: 'Per hour' },
            { value: 'total', words: 'Total' },
          ]}
          picked={[per]}
          several={false}
          onPick={(v) => {
            set({ hourly: v === 'hour' })
            setOpen(null)
          }}
        />
      )}
      {open === 'currency' && (
        <PickList
          label="Currency"
          rows={currencyList(lastCurrency()).map((c) => ({ value: c, words: c, aside: currencyName(c) }))}
          picked={[currency]}
          several={false}
          onPick={(c) => {
            set({ currency: c })
            setOpen(null)
          }}
        />
      )}
    </div>
  )
}
