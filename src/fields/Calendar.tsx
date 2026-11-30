// A month's calendar, in a date sheet (Dates.tsx): its month and year between the month before and
// the month after; the weekdays, Monday first; each day a button, named in full for screen readers.
// Days picked are the strong green, which can be changed; the days a repeat comes back on, or those
// between a span's first and last, the soft green, which only reports. Days before today can't be
// tapped, and the calendar never goes back before today's month.

import { useState } from 'react'

import { dayOf, numberOf, weekdayOf } from '../dates.ts'
import { Icon } from '../icons.tsx'
import { WEEKDAYS } from '../markets.ts'

type Props = { picked: readonly string[]; soft: readonly string[]; today: string; opensAt: string; onTap: (day: string) => void }

const MONTH = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const DAY = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const SHORT = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

/** A month as YYYY-MM, moved by `by` months. */
const monthAfter = (month: string, by: number): string => {
  const n = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by
  return `${String(Math.floor(n / 12)).padStart(4, '0')}-${String((n % 12) + 1).padStart(2, '0')}`
}

/** A day as screen readers hear it: Saturday, December 5, 2026. */
export const dayWords = (day: string) => DAY.format(new Date(numberOf(day) * 86_400_000))

export function Calendar({ picked, soft, today, opensAt, onTap }: Props) {
  const [month, setMonth] = useState((opensAt < today ? today : opensAt).slice(0, 7))
  const first = `${month}-01`
  const lead = WEEKDAYS.indexOf(weekdayOf(first))
  const days: string[] = []
  for (let n = numberOf(first); dayOf(n).startsWith(month); n++) days.push(dayOf(n))
  return (
    <div className="calendar" role="group" aria-label={MONTH.format(new Date(numberOf(first) * 86_400_000))}>
      <div className="calendar-head">
        <button type="button" className="round clear" aria-label="The month before" disabled={month <= today.slice(0, 7)} onClick={() => setMonth(monthAfter(month, -1))}>
          <Icon name="caret-left" />
        </button>
        <strong>{MONTH.format(new Date(numberOf(first) * 86_400_000))}</strong>
        <button type="button" className="round clear" aria-label="The month after" onClick={() => setMonth(monthAfter(month, 1))}>
          <Icon name="caret-right" />
        </button>
      </div>
      <div className="calendar-days">
        {SHORT.map((d) => (
          <span key={d} className="calendar-weekday" aria-hidden>
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} aria-hidden />
        ))}
        {days.map((day) => {
          const on = picked.includes(day)
          const marked = !on && soft.includes(day)
          return (
            <button
              key={day}
              type="button"
              className={['calendar-day', on && 'on', marked && 'soft', day === today && 'today'].filter(Boolean).join(' ')}
              aria-label={dayWords(day)}
              aria-pressed={on}
              disabled={day < today}
              onClick={() => onTap(day)}
            >
              {Number(day.slice(8, 10))}
            </button>
          )
        })}
      </div>
    </div>
  )
}
