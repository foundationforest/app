// The person someone is talking with: their animal on their market's light head, the name the
// conversation knows them by (no private name of the person's own), their market and role as their
// folder states it, one chip for the strongest check their folder shows (for a test person, until the
// real launch, the test people's name, "Forest test people, not real"), and what an index says of
// them by the profile id that check shows, this one profile alone: their rating and the reviews about
// them. Message goes back to the conversation; Review shows once their handshake holds, which their
// first message from the Forest app carries. Report, at the top, only where the screens show reports
// (hidden.ts); Tell Forest at the foot always.

import { useEffect, useState } from 'react'

import { type IndexProfile, type ReviewsPage, TEST_PEOPLE } from '../../../inside/index.ts'
import { paintOf } from '../../colours.ts'
import { shortId } from '../../flows/names.ts'
import { named } from '../../flows/profiles.ts'
import { type Theirs, ratingWords, reviewsWords, theirFolder, theirStanding } from '../../flows/standing.ts'
import { labelOf, otherOf, readTalks, talkOf, theyShookHands } from '../../flows/talk.ts'
import { shows } from '../../hidden.ts'
import { Icon } from '../../icons.tsx'
import { go } from '../../router.ts'
import { ifHeld, withSeed } from '../../session.ts'
import { Act, Link, Note, TellForest, useAction } from '../../ui.tsx'
import { ReviewCard } from '../profile/Reviews.tsx'
import { Avatar } from './Avatar.tsx'
import { threadAt, usePicked } from './filter.ts'

export function Person({ label, knock }: { label: string; knock: string }) {
  // The filter Messages was on, carried on (filter.ts).
  const picked = usePicked()
  const thread = threadAt(label, knock, picked)
  const [t, setT] = useState(() => talkOf(label, knock))
  const [theirs, setTheirs] = useState<Theirs | null>(null)
  const [index, setIndex] = useState<{ standing: IndexProfile | null; reviews: ReviewsPage } | null>(null)
  const open = useAction(async () =>
    withSeed(async (seed) => {
      await readTalks(seed, label)
      setT(talkOf(label, knock))
    }),
  )
  useEffect(() => {
    if (!t) void ifHeld(() => open.run())
  }, [])
  useEffect(() => {
    if (!t) return
    let live = true
    const other = otherOf(t.c, t.talks.me.folder)
    void theirFolder(other, [t.c.host]).then(
      async (got) => {
        if (!live) return
        setTheirs(got)
        if (got.id) {
          const read = await theirStanding(got.id).catch(() => null)
          if (live) setIndex(read)
        }
      },
      () => undefined,
    )
    return () => void (live = false)
  }, [t])

  if (!t) {
    return (
      <main className="screen person-screen">
        <p className="sub">This shows here once Forest opens.</p>
        <Note text={open.note} />
        <Act kind="outline" busy={open.busy} onClick={() => open.run()}>
          Open
        </Act>
      </main>
    )
  }

  const other = otherOf(t.c, t.talks.me.folder)
  const theirLabel = theirs?.label ?? labelOf(t.c, other)
  const n = theirLabel ? named(theirLabel) : null
  const rating = index?.standing?.rating
  return (
    <main className="screen person-screen">
      <header className={`person-head ${theirLabel ? paintOf(theirLabel).split(' ')[0] : 'plain'} light`}>
        <div className="head-bar">
          <button type="button" className="ring" aria-label="Back" onClick={() => go(thread)}>
            <Icon name="arrow-left" size={20} />
          </button>
          <span className="space" />
          {shows('reports') && (
            <Link className="ring" to={threadAt(label, knock, picked, '/report')}>
              <Icon name="flag" size={20} label="Report this profile" />
            </Link>
          )}
        </div>
        <div className="head-name">
          <Avatar id={other} label={null} size="big" />
          <span>
            <h1>{t.talks.names.get(t.c.knock) ?? shortId(other)}</h1>
            {n && (
              <span>
                {n.market} · {n.role.toLowerCase()}
              </span>
            )}
          </span>
        </div>
        {(theirs?.check || rating) && (
          <div className="person-chips">
            {theirs?.check && (
              <span className="chip">
                <Icon name={theirs.check === 'ID' ? 'identification-card' : 'scan-smiley'} size={16} /> <strong>{theirs.check === 'test' ? TEST_PEOPLE.name : theirs.check === 'face' ? 'Face' : 'ID'}</strong>
              </span>
            )}
            {rating && (
              <span className="chip">
                <Icon name="star" size={14} fill /> <strong>{ratingWords(rating.value)}</strong> {reviewsWords(rating.count)}
              </span>
            )}
          </div>
        )}
      </header>
      {index && (
        <ul className="cards">
          {index.reviews.reviews
            .filter((r) => r.counts)
            .map((r, i) => (
              <ReviewCard
                key={`${r.writer}-${i}`}
                who={r.writer ? shortId(r.writer) : 'Someone'}
                id={r.writer ?? String(i)}
                label={theirLabel}
                time={r.time}
                score={r.score}
                text={r.text}
                tell={{ about: `a review by ${r.writer ?? 'someone'} of the profile ${theirs?.id ?? other}`, kind: 'review' }}
              />
            ))}
        </ul>
      )}
      <div className="person-foot">
        <div className="person-acts">
          <Link className="btn" to={thread}>
            Message
          </Link>
          {theyShookHands(t.c) && (
            <Link className="btn ghost" to={threadAt(label, knock, picked, '/review')}>
              Review
            </Link>
          )}
        </div>
        <TellForest about={`the profile ${other}${n ? ` in ${n.market}` : ''}`} />
      </div>
    </main>
  )
}
