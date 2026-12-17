// Your review of the other person in a conversation, and the report behind it. The review: a score
// out of 10 that starts empty, with Post review off until the person sets one, and words if they
// want; under it, where the screens show reports (hidden.ts), "Report this profile", the report's
// door. The report says what the app writes, "This profile is fake or a scam", with words if the
// person wants. Either one written before opens filled in, with Save and a quiet Remove. The inside
// writes neither without the other person's handshake (flows/feedback.ts), which their first message
// from the Forest app carries, so no screen names it.

import { type ReactNode, useEffect, useState } from 'react'

import { MAX_TEXT } from '../../../inside/index.ts'
import { postReport, postReview, removeWritten, writtenAbout } from '../../flows/feedback.ts'
import { type Talks, labelOf, otherOf, readTalks, talkOf, theyShookHands } from '../../flows/talk.ts'
import { shows } from '../../hidden.ts'
import { Icon } from '../../icons.tsx'
import { go } from '../../router.ts'
import { ifHeld, withSeed } from '../../session.ts'
import { Act, Back, Link, Note, useAction, useTwoTap } from '../../ui.tsx'
import type { Opened } from '../../../inside/index.ts'
import { Avatar } from './Avatar.tsx'
import { threadAt, usePicked } from './filter.ts'
import { ListingChip } from './Messages.tsx'

type Kind = 'review' | 'report'

/** The conversation, as last read, or read now with the seed; and what this profile wrote about its other member. */
function useWritten(label: string, knock: string, kind: Kind) {
  const [t, setT] = useState(() => talkOf(label, knock))
  const [written, setWritten] = useState<{ score: number | null; text: string } | null | undefined>(undefined)
  const get = async (seed: Uint8Array) => {
    let at = talkOf(label, knock)
    if (!at) {
      await readTalks(seed, label)
      at = talkOf(label, knock)
      setT(at)
    }
    if (!at) return
    const w = (await writtenAbout(seed, label, at.talks.me, at.c))[kind]
    const body = (w?.body ?? {}) as { score?: string; text?: string }
    setWritten(w ? { score: body.score ? Number(body.score) : null, text: body.text ?? '' } : null)
  }
  useEffect(() => void ifHeld(get).catch(() => setWritten(null)), [label, knock])
  const load = useAction(async () => withSeed(get))
  return { t, written, load }
}

/** The top of both: Back, the title, and the other person with the listing. */
function Top({ title, back, talks, c }: { title: string; back: string; talks: Talks | null; c: Opened | null }) {
  const other = talks && c ? otherOf(c, talks.me.folder) : null
  return (
    <>
      <div className="title-row">
        <Back to={back} />
        <h1>{title}</h1>
      </div>
      {talks && c && other && (
        <div className="about-who">
          <Avatar id={other} label={labelOf(c, other) ?? talks.label} size="small" />
          <strong>{talks.names.get(c.knock)}</strong>
          <ListingChip c={c} />
        </div>
      )}
    </>
  )
}

/** Words if the person wants, up to the format's limit, counted. */
function Words({ text, onChange }: { text: string; onChange: (t: string) => void }) {
  return (
    <label className="words-box">
      <textarea aria-label="Say more, if you want" placeholder="Say more, if you want" maxLength={MAX_TEXT} value={text} onChange={(e) => onChange(e.target.value)} />
      <span className="chars" aria-hidden="true">
        {text.length} / {MAX_TEXT}
      </span>
    </label>
  )
}

/** Save or post, then the quiet Remove where one was written before. */
function Foot({ kind, written, busy, onPost, onRemove, ready, note, children }: { kind: Kind; written: boolean; busy: boolean; onPost: () => void; onRemove: () => void; ready: boolean; note: string | null; children?: ReactNode }) {
  const sure = useTwoTap()
  return (
    <div className="form-foot">
      <Note text={note} />
      <Act busy={busy} disabled={!ready} onClick={onPost}>
        {written ? 'Save' : kind === 'review' ? 'Post review' : 'Send report'}
      </Act>
      {written && (
        <button type="button" className="text-link danger" disabled={busy} onClick={() => sure.tap('remove') && onRemove()}>
          {sure.armed === 'remove' ? 'Tap again to remove' : `Remove my ${kind}`}
        </button>
      )}
      {children}
    </div>
  )
}

/** The page when the conversation has not been read this page load. */
function Closed({ title, back, load }: { title: string; back: string; load: ReturnType<typeof useWritten>['load'] }) {
  return (
    <main className="screen feedback-screen">
      <Top title={title} back={back} talks={null} c={null} />
      <p className="sub">This shows here once Forest opens.</p>
      <Note text={load.note} />
      <Act kind="outline" busy={load.busy} onClick={() => load.run()}>
        Open
      </Act>
    </main>
  )
}

export function ReviewPage({ label, knock }: { label: string; knock: string }) {
  // The filter Messages was on, carried on (filter.ts).
  const picked = usePicked()
  const thread = threadAt(label, knock, picked)
  const { t, written, load } = useWritten(label, knock, 'review')
  const [score, setScore] = useState<number | null>(null)
  const [text, setText] = useState('')
  useEffect(() => {
    if (!written) return
    setScore(written.score)
    setText(written.text)
  }, [written])
  const post = useAction(async () => {
    if (!t || score === null) return
    await withSeed((seed) => postReview(seed, label, t.talks.me, t.c, score, text))
    go(thread, true)
  })
  const remove = useAction(async () => {
    if (!t) return
    await withSeed((seed) => removeWritten(seed, label, t.talks.me, t.c, 'review'))
    go(thread, true)
  })

  if (!t || written === undefined) return <Closed title="Your review" back={thread} load={load} />
  if (!theyShookHands(t.c)) {
    return (
      <main className="screen feedback-screen">
        <Top title="Your review" back={thread} talks={t.talks} c={t.c} />
        <p className="sub">You can review them once they write to you.</p>
      </main>
    )
  }
  return (
    <main className="screen feedback-screen">
      <Top title="Your review" back={thread} talks={t.talks} c={t.c} />
      <div className="score">
        <p aria-hidden="true">
          <strong>{score ?? '–'}</strong> <span className="mute">out of 10</span>
        </p>
        <input
          type="range"
          min={1}
          max={10}
          step={1}
          className={score === null ? 'slider unset' : 'slider'}
          aria-label="Score out of 10"
          aria-valuetext={score === null ? 'Not set' : `${score} out of 10`}
          value={score ?? 1}
          style={{ '--at': `${score === null ? 0 : ((score - 1) / 9) * 100}%` } as React.CSSProperties}
          onChange={(e) => setScore(Number(e.target.value))}
          onPointerDown={(e) => score === null && setScore(Number(e.currentTarget.value))}
        />
      </div>
      <Words text={text} onChange={setText} />
      <Foot kind="review" written={written !== null} busy={post.busy || remove.busy} ready={score !== null} note={post.note ?? remove.note} onPost={() => void post.run()} onRemove={() => void remove.run()}>
        {shows('reports') && (
          <Link className="text-link plain" to={threadAt(label, knock, picked, '/report')}>
            <Icon name="flag" size={16} /> Report this profile
          </Link>
        )}
      </Foot>
    </main>
  )
}

export function ReportPage({ label, knock }: { label: string; knock: string }) {
  // The filter Messages was on, carried on (filter.ts).
  const picked = usePicked()
  const thread = threadAt(label, knock, picked)
  const back = threadAt(label, knock, picked, '/review')
  const { t, written, load } = useWritten(label, knock, 'report')
  const [text, setText] = useState('')
  useEffect(() => void (written && setText(written.text)), [written])
  const post = useAction(async () => {
    if (!t) return
    await withSeed((seed) => postReport(seed, label, t.talks.me, t.c, text))
    go(thread, true)
  })
  const remove = useAction(async () => {
    if (!t) return
    await withSeed((seed) => removeWritten(seed, label, t.talks.me, t.c, 'report'))
    go(thread, true)
  })

  if (!t || written === undefined) return <Closed title="Report" back={back} load={load} />
  return (
    <main className="screen feedback-screen">
      <Top title="Report" back={back} talks={t.talks} c={t.c} />
      <p className="report-box">
        <Icon name="flag" size={22} /> This profile is fake or a scam
      </p>
      <Words text={text} onChange={setText} />
      <Foot kind="report" written={written !== null} busy={post.busy || remove.busy} ready note={post.note ?? remove.note} onPost={() => void post.run()} onRemove={() => void remove.run()} />
    </main>
  )
}
