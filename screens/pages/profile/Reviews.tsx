// A profile's Reviews: the rating an index gives it and the reviews about it that count there, the
// newest first, each its writer (their animal and the start of their profile id: the index names no
// one), when, its score and its words (flows/standing.ts, this one profile alone). "Written by you"
// shows instead the reviews this profile wrote, and its reports where the screens show them
// (hidden.ts), read from its own folder (readFeedback).

import { useEffect, useState } from 'react'

import { type FeedbackRead, type IndexProfile, type ReviewsPage, readFeedback } from '../../../inside/index.ts'
import { HOSTS } from '../../config.ts'
import { shortId } from '../../flows/names.ts'
import { myId, myStanding, ratingWords, reviewsOf, reviewsWords } from '../../flows/standing.ts'
import { shows } from '../../hidden.ts'
import { Icon } from '../../icons.tsx'
import { useQuery } from '../../router.ts'
import { ifHeld, withSeed } from '../../session.ts'
import { Act, Back, Link, Note, TellForest, useAction } from '../../ui.tsx'
import { Avatar } from '../talk/Avatar.tsx'

/** When, as the boards write it: today, yesterday, or the day. */
export function dayWords(t: number, now = Date.now()): string {
  const day = (x: number) => new Date(x).toDateString()
  if (day(t) === day(now)) return 'Today'
  if (day(t) === day(now - 86_400_000)) return 'Yesterday'
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(new Date(t).getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }) })
}

/** One review or report as a card: who, when, its score, its words, and Tell Forest about it (`tell` names it; the day it was written is added). */
export function ReviewCard({ who, id, label, time, score, text, tell }: { who: string; id: string; label: string | null; time: number; score: string | null; text: string | null; tell: { about: string; kind: 'review' | 'report' } }) {
  return (
    <li className="card review-card">
      <div className="review-top">
        <Avatar id={id} label={label} size="card" />
        <span className="two">
          <strong>{who}</strong>
          <span className="mute">{dayWords(time)}</span>
        </span>
        {score && (
          <span className="score">
            <Icon name="star" size={15} fill /> {score}
          </span>
        )}
      </div>
      {text && <p>{text}</p>}
      <TellForest about={`${tell.about}, written ${new Date(time).toISOString().slice(0, 10)}`} short={tell.kind} />
    </li>
  )
}

type Read = { standing: IndexProfile | null; page: ReviewsPage; id: string } | { written: { reviews: FeedbackRead[]; reports: FeedbackRead[] } }

export function Reviews({ label }: { label: string }) {
  const at = `/p/${encodeURIComponent(label)}`
  const mine = useQuery('by') === 'me'
  const [read, setRead] = useState<Read | null>(null)
  const get = async (seed: Uint8Array) => {
    if (mine) {
      const { reviews, reports } = await readFeedback(seed, label, HOSTS)
      return setRead({ written: { reviews, reports: shows('reports') ? reports : [] } })
    }
    const id = await myId(seed, label)
    const [standing, page] = await Promise.all([myStanding(seed, label), reviewsOf(id)])
    setRead({ standing, page, id })
  }
  useEffect(() => {
    setRead(null)
    void ifHeld(get).catch(() => undefined)
  }, [label, mine])
  const load = useAction(async () => void (await withSeed(get)))

  return (
    <main className="screen reviews-screen">
      <div className="title-row">
        <Back to={mine ? `${at}/reviews` : at} />
        <h1>{mine ? 'Written by you' : 'Reviews'}</h1>
        {!mine && (
          <Link className="text-link small" to={`${at}/reviews?by=me`}>
            Written by you
          </Link>
        )}
      </div>
      {!read ? (
        <>
          <Note text={load.note} />
          <Act kind="outline" busy={load.busy} onClick={() => load.run()}>
            Show the reviews
          </Act>
        </>
      ) : 'written' in read ? (
        <ul className="cards">
          {[...read.written.reviews.map((r) => ({ r, kind: 'review' as const })), ...read.written.reports.map((r) => ({ r, kind: 'report' as const }))]
            .sort((a, b) => b.r.time - a.r.time)
            .map(({ r, kind }) => {
              const body = (r.body ?? {}) as { score?: string; text?: string }
              return <ReviewCard key={`${kind}/${r.id}`} who={kind === 'review' ? 'Your review' : 'Your report'} id={r.folder ?? r.id} label={kind === 'review' ? label : null} time={r.time} score={kind === 'review' ? (body.score ?? null) : null} text={body.text ?? null} tell={{ about: `my ${kind} about the profile ${r.folder ?? 'it names'}`, kind }} />
            })}
          {read.written.reviews.length + read.written.reports.length === 0 && <li className="sub">{shows('reports') ? 'You have written no reviews or reports from this profile.' : 'You have written no reviews from this profile.'}</li>}
        </ul>
      ) : (
        <>
          {read.standing?.rating && (
            <div className="big-rating">
              <strong>{ratingWords(read.standing.rating.value)}</strong>
              <span className="mute">{reviewsWords(read.standing.rating.count)}</span>
            </div>
          )}
          <ul className="cards">
            {read.page.reviews
              .filter((r) => r.counts)
              .map((r, i) => (
                <ReviewCard
                  key={`${r.writer}-${i}`}
                  who={r.writer ? shortId(r.writer) : 'Someone'}
                  id={r.writer ?? String(i)}
                  label={label}
                  time={r.time}
                  score={r.score}
                  text={r.text}
                  tell={{ about: `a review by ${r.writer ?? 'someone'} of my profile ${read.id}`, kind: 'review' }}
                />
              ))}
            {!read.page.reviews.some((r) => r.counts) && <li className="sub">No reviews yet.</li>}
          </ul>
        </>
      )}
    </main>
  )
}
