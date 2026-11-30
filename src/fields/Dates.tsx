// A date field (the pieces page's date), labelled as its market says (When, Dates): one white card,
// one line a time, each as the markets read it as a line (Weekends at 10:00, Thu, Dec 24 at 18:00,
// Jun 12 to 18) with a caret, in yellow once it has passed; and a last row, Add a date (Add dates
// where the market opens the field as spans), with a plus, in the secondary ink, while the field
// takes more. A line, or the last row, opens a sheet (sheet.tsx: from the bottom on a phone, a centred
// window on a laptop), the way the market opens the field, or, for a line, the way its answer is:
//
// - Days (Date, or Add a date): a month's calendar, Monday first, the days tapped in the strong
//   green; Starts and Ends side by side, time boxes with a clock, either left empty (a day alone is a
//   day, and Ends waits for Starts); a Repeat row with its switch: on, Every and the seven weekdays,
//   filled in from the days tapped, then "For [12] weeks", the calendar marking the days it comes back
//   on in the soft green. Several days tapped with Repeat off are one line each, at the same hours.
// - Spans (Dates, or Add dates): the calendar alone: the first day, then the last, the days between
//   in the soft green.
//
// Then Done, in the strong green; editing a line adds Remove, a red line button, beside it. What the
// sheet writes is worked out in dates.ts, the hours in the device's own zone until the listing is
// posted, when they take its place's (Listing.tsx). A line the sheet opens and Done closes
// unchanged stays as it was, so a repeat with no end stays endless.

import { useRef, useState } from 'react'

import { type DaysPick, type SpanPick, betweenDays, comingDays, daysAnswers, daysPickOf, deviceZone, passed, spanAnswer, spanPickOf, switchRepeat, tapDay, tapSpan, tapWeekday, todayOf } from '../dates.ts'
import { Icon } from '../icons.tsx'
import { type Asked, type DateValue, WEEKDAYS } from '../markets.ts'
import { Sheet } from '../sheet.tsx'
import { dateText, isDate } from '../show.ts'
import { Calendar } from './Calendar.tsx'

type Props = { field: Asked; value: unknown; onChange: (v: unknown) => void }

/** What each way's rows and sheets say. */
export const DATES_SAY = {
  days: { add: 'Add a date', title: 'Date' },
  spans: { add: 'Add dates', title: 'Dates' },
  starts: 'Starts',
  ends: 'Ends',
  repeat: 'Repeat',
  every: 'Every',
  weeks: ['For', 'weeks'],
  done: 'Done',
  remove: 'Remove',
} as const

/** Which sheet an answer opens: a span its own; a day or a repeat, the days sheet. A new one, the way the market opens the field. */
const wayOf = (field: Asked, v?: DateValue): 'days' | 'spans' => (v ? ('on' in v || 'every' in v ? 'days' : 'spans') : field.start?.way === 'from-to' ? 'spans' : 'days')

const DAY_NAME = (d: string) => d.charAt(0).toUpperCase() + d.slice(1)
const DAY_SHORT = (d: string) => DAY_NAME(d).slice(0, 2)

/** Whether two picks are the same. */
const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b)

export function DateField({ field, value, onChange }: Props) {
  const answers = (field.several ? (Array.isArray(value) ? value : []) : value === undefined ? [] : [value]).filter(isDate)
  // Which line the sheet edits, or 'new' for one more.
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const today = todayOf()
  const set = (list: DateValue[]) => onChange(field.several ? (list.length ? list : undefined) : list[0])
  const way = wayOf(field)
  const was = typeof editing === 'number' ? answers[editing] : undefined
  const sheet = editing === null ? null : wayOf(field, was)
  const put = (made: DateValue[]) => {
    const list = editing === 'new' ? [...answers, ...made] : answers.flatMap((a, i) => (i === editing ? made : [a]))
    set(field.several ? list.filter((a, i) => list.findIndex((b) => same(a, b)) === i) : list.slice(-1))
    setEditing(null)
  }
  const remove = () => {
    set(answers.filter((_, i) => i !== editing))
    setEditing(null)
  }
  return (
    <div className="dates-card" role="group" aria-label={field.label}>
      {answers.map((a, i) => (
        <button key={i} type="button" className={passed(a, today) ? 'date-line passed' : 'date-line'} onClick={() => setEditing(i)}>
          <span>{dateText(field, a)}</span>
          <Icon name="caret-right" className="car" />
        </button>
      ))}
      {(field.several || answers.length === 0) && (
        <button type="button" className="date-line add" onClick={() => setEditing('new')}>
          <Icon name="plus" />
          <span>{DATES_SAY[way].add}</span>
        </button>
      )}
      {sheet === 'days' && <DaysSheet field={field} was={was} today={today} onDone={put} onRemove={remove} onClose={() => setEditing(null)} />}
      {sheet === 'spans' && <SpansSheet was={was} today={today} onDone={put} onRemove={remove} onClose={() => setEditing(null)} />}
    </div>
  )
}

type SheetProps = { was: DateValue | undefined; today: string; onDone: (made: DateValue[]) => void; onRemove: () => void; onClose: () => void }

/** The sheet's foot: Remove, for a line it edits, and Done, once there is something to write. */
function Foot({ editing, ready, onDone, onRemove }: { editing: boolean; ready: boolean; onDone: () => void; onRemove: () => void }) {
  return (
    <div className="sheet-foot">
      {editing && (
        <button type="button" className="danger line" onClick={onRemove}>
          {DATES_SAY.remove}
        </button>
      )}
      <button type="button" className="primary" disabled={!ready} onClick={onDone}>
        {DATES_SAY.done}
      </button>
    </div>
  )
}

/** The days sheet: the calendar, Starts and Ends, Repeat, and Done. */
function DaysSheet({ field, was, today, onDone, onRemove, onClose }: SheetProps & { field: Asked }) {
  const [pick, setPick] = useState<DaysPick>(() => daysPickOf(was))
  const opened = useRef(pick)
  const title = was ? DATES_SAY.days.title : DATES_SAY.days.add
  const ready = pick.repeat ? pick.every.length > 0 : pick.days.length > 0
  const done = () => onDone(was && same(pick, opened.current) ? [was] : daysAnswers(pick, deviceZone(), today))
  return (
    <Sheet label={title} onClose={onClose} className="date-sheet">
      <h2>{title}</h2>
      <Calendar picked={pick.days} soft={comingDays(pick)} today={today} opensAt={pick.days[0] ?? today} onTap={(day) => setPick(tapDay(pick, day, !field.several))} />
      <div className="times">
        <Time label={DATES_SAY.starts} value={pick.start} onChange={(start) => setPick({ ...pick, start, ...(!start && { end: '' }) })} />
        <Time label={DATES_SAY.ends} value={pick.end} disabled={!pick.start} onChange={(end) => setPick({ ...pick, end })} />
      </div>
      <label className="switch repeat">
        <span>{DATES_SAY.repeat}</span>
        <input type="checkbox" role="switch" checked={pick.repeat} onChange={(e) => setPick(switchRepeat(pick, e.target.checked))} />
      </label>
      {pick.repeat && (
        <>
          <span className="box-label">{DATES_SAY.every}</span>
          <div className="weekdays" role="group" aria-label={DATES_SAY.every}>
            {WEEKDAYS.map((d) => {
              const on = pick.every.includes(d)
              return (
                <button key={d} type="button" className={on ? 'day here' : 'day'} aria-pressed={on} aria-label={DAY_NAME(d)} onClick={() => setPick(tapWeekday(pick, d))}>
                  {DAY_SHORT(d)}
                </button>
              )
            })}
          </div>
          <label className="for-weeks">
            {DATES_SAY.weeks[0]}
            <input className="fbox" aria-label="Weeks" inputMode="numeric" autoComplete="off" value={pick.weeks} onChange={(e) => setPick({ ...pick, weeks: e.target.value })} />
            {DATES_SAY.weeks[1]}
          </label>
        </>
      )}
      <Foot editing={!!was} ready={ready} onDone={done} onRemove={onRemove} />
    </Sheet>
  )
}

/** A time box, with its clock: its label above it, as every field's. */
function Time({ label, value, disabled = false, onChange }: { label: string; value: string; disabled?: boolean; onChange: (v: string) => void }) {
  return (
    <label className="time">
      <span className="box-label">{label}</span>
      <span className={disabled ? 'fbox with-icon off' : 'fbox with-icon'}>
        <Icon name="clock" />
        <input type="time" aria-label={label} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} />
      </span>
    </label>
  )
}

/** The spans sheet: the calendar alone, its first day and its last, and Done. */
function SpansSheet({ was, today, onDone, onRemove, onClose }: SheetProps) {
  const [pick, setPick] = useState<SpanPick>(() => spanPickOf(was))
  const title = was ? DATES_SAY.spans.title : DATES_SAY.spans.add
  const picked = [pick.first, pick.last].filter((d): d is string => !!d)
  const done = () => {
    const made = spanAnswer(pick, was)
    if (made) onDone([made])
  }
  return (
    <Sheet label={title} onClose={onClose} className="date-sheet">
      <h2>{title}</h2>
      <Calendar picked={picked} soft={betweenDays(pick)} today={today} opensAt={pick.first ?? today} onTap={(day) => setPick(tapSpan(pick, day))} />
      <Foot editing={!!was} ready={!!pick.first} onDone={done} onRemove={onRemove} />
    </Sheet>
  )
}
