// A conversation: the other person at the top, who opens their page, and Review once their handshake
// holds; the listing it is about; its messages by day, the person's own on the right; a handshake as
// its own line; a proof the other person sent, checked by itself as the conversation opens, one after
// another, shown once its check says it holds, and only then (flows/facts.ts). Under it, + (Shake
// hands, Photo soon, Proof), the message, and Send. Opening it here takes it off the count of news.
// Opened while the seed is not held, it asks the passkey as Messages does, and shows nothing of the
// conversation until it is held: the lock's cue alone (Locked.tsx).

import { useEffect, useRef, useState } from 'react'

import type { Opened } from '../../../inside/index.ts'
import { type ProofSeen, checkProof, factLabel, factValue, hasProof, ownProofLine, sendFacts } from '../../flows/facts.ts'
import { type Talks, labelOf, listingAtOf, listingOf, otherOf, readTalks, say, shakeHands, talkOf, theyShookHands } from '../../flows/talk.ts'
import { openedNow } from '../../flows/unread.ts'
import { Icon } from '../../icons.tsx'
import { ifHeld, useSession, withSeed } from '../../session.ts'
import { sentence } from '../../said.ts'
import { Act, Back, Link, Note, TellForest, Waiting, useAction } from '../../ui.tsx'
import { dayWords } from '../profile/Reviews.tsx'
import { Avatar } from './Avatar.tsx'
import { Locked, useOpened } from './Locked.tsx'
import { HandsSheet, type Opened as Shown, PlusSheet, ProofSheet } from './Sheets.tsx'

/** The listing a conversation is about, as a card: its title and price, once read; Tell Forest when it is the other person's, not in `me`'s folder. */
function ListingCard({ c, me }: { c: Opened; me: string }) {
  const at = listingAtOf(c)
  const [l, setL] = useState<{ title: string; price: string } | null>(null)
  useEffect(() => {
    let live = true
    if (at) void listingOf(c, at).then((x) => live && setL(x))
    return () => void (live = false)
  }, [c, at?.folder, at?.id])
  if (!l) return null
  return (
    <section className="card listing thread-listing">
      <span className="thumb" />
      <strong className="title">{l.title}</strong>
      {l.price && <strong className="price-tag">{l.price}</strong>}
      {at && at.folder !== me && <TellForest about={`the listing "${l.title}" at ${at.folder}/${at.id}`} short="listing" />}
    </section>
  )
}

/** A proof the other person sent: being checked, its facts once it holds, or why it doesn't. */
function ProofCard({ seen }: { seen: ProofSeen }) {
  if (seen.state === 'checking')
    return (
      <li className="fact-line" role="status">
        Checking the proof…
      </li>
    )
  if (seen.state === 'not')
    return (
      <li className="proof-card theirs">
        <strong>This proof doesn't hold</strong>
        <span className="mute">{seen.why}</span>
      </li>
    )
  return (
    <li className="proof-card theirs">
      <span className="good-words">
        <Icon name="seal-check" size={16} fill /> From their {seen.check} check
      </span>
      {seen.facts.map((f) => (
        <span key={f.name} className="two">
          <strong>{factValue(f)}</strong>
          <span className="mute">{factLabel(f.name)}</span>
        </span>
      ))}
    </li>
  )
}

/** The proofs in the other person's messages, checked one after another once the conversation is open, by message number. */
function useProofs(c: Opened | undefined, me: string | undefined): ReadonlyMap<number, ProofSeen> {
  const [seen, setSeen] = useState<ReadonlyMap<number, ProofSeen>>(new Map())
  const done = useRef(new Map<string, ProofSeen>())
  useEffect(() => {
    if (!c || !me) return
    let live = true
    const theirs = c.messages.filter((m) => m.folder !== me && hasProof(m))
    const show = () => live && setSeen(new Map(theirs.map((m) => [m.number, done.current.get(`${c.knock}/${m.number}`) ?? { state: 'checking' }])))
    show()
    void (async () => {
      for (const m of theirs) {
        const key = `${c.knock}/${m.number}`
        if (done.current.has(key)) continue
        done.current.set(key, await checkProof(c, me, m).catch(() => ({ state: 'not', why: 'It could not be checked now.' }) as const))
        show()
      }
    })()
    return () => void (live = false)
  }, [c, me])
  return seen
}

export function Thread({ label, knock }: { label: string; knock: string }) {
  const { checks } = useSession()
  const [t, setT] = useState(() => talkOf(label, knock))
  const { held, open } = useOpened()
  // Read with each holding of the seed: whether it is still being read, or why it could not be.
  const [reading, setReading] = useState<'yes' | 'done' | string>('yes')
  const reread = async (seed: Uint8Array) => {
    await readTalks(seed, label)
    setT(talkOf(label, knock))
  }
  const readNow = () => {
    setReading('yes')
    void ifHeld(async (seed) => {
      await reread(seed)
      await openedNow(seed, label, knock).catch(() => undefined)
    }).then(
      () => setReading('done'),
      (err: unknown) => setReading(sentence(err)),
    )
  }
  useEffect(() => {
    setT(talkOf(label, knock))
    if (held) readNow()
  }, [label, knock, held])
  const proofs = useProofs(t?.c, t?.talks.me.folder)
  const [text, setText] = useState('')
  const [sheet, setSheet] = useState<Shown>(null)
  const send = useAction(async () => {
    if (!t || !text.trim()) return
    await withSeed(async (seed) => {
      await say(seed, t.talks.me, t.c, { text: text.trim() })
      setText('')
      await reread(seed)
    })
  })
  const end = useRef<HTMLLIElement>(null)
  // A block: a browser's scrollIntoView may give back a promise, which React would take for the effect's cleanup.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [t?.c.messages.length])

  const at = `/messages/${encodeURIComponent(label)}/${encodeURIComponent(knock)}`
  if (!held || !t) {
    return (
      <main className="screen thread-screen">
        <div className="title-row">
          <Back to="/messages" />
        </div>
        {!held ? (
          <Locked busy={open.busy} note={open.note} onOpen={() => open.run()} />
        ) : reading === 'yes' ? (
          <Waiting />
        ) : (
          <>
            <Note text={reading === 'done' ? 'This conversation is not in your messages.' : reading} />
            <Act kind="outline" onClick={readNow}>
              Try again
            </Act>
          </>
        )}
      </main>
    )
  }

  const { talks, c } = t
  const me = talks.me.folder
  const other = otherOf(c, me)
  const name = talks.names.get(c.knock) ?? ''
  const gave = c.messages.some((m) => m.folder === me && m.handshake)
  return (
    <main className="screen thread-screen">
      <div className="thread-head">
        <Back to={`/messages?p=${encodeURIComponent(label)}`} />
        <Link className="who" to={`${at}/person`}>
          <Avatar id={other} label={labelOf(c, other) ?? label} size="small" />
          <strong>{name}</strong>
        </Link>
        {theyShookHands(c) && (
          <Link className="btn small ghost" to={`${at}/review`}>
            <Icon name="star" size={14} fill /> Review
          </Link>
        )}
      </div>
      <ListingCard c={c} me={talks.me.folder} />
      <Bubbles talks={talks} c={c} name={name} proofs={proofs} end={end} />
      <Note text={send.note} />
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          void send.run()
        }}
      >
        <button type="button" className="ring" aria-label="Add" onClick={() => setSheet('plus')}>
          <Icon name="plus" size={19} bold />
        </button>
        <input aria-label="Message" placeholder="Message" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="send" aria-label="Send" disabled={send.busy || !text.trim()}>
          <Icon name="arrow-up" size={20} bold />
        </button>
      </form>
      {sheet === 'plus' && <PlusSheet gave={gave} hasId={checks.includes('id')} onPick={setSheet} onClose={() => setSheet(null)} />}
      {sheet === 'hands' && (
        <HandsSheet
          name={name}
          onClose={() => setSheet(null)}
          onShake={() =>
            withSeed(async (seed) => {
              await shakeHands(seed, label, talks.me, c)
              await reread(seed)
              setSheet(null)
            })
          }
        />
      )}
      {sheet === 'proof' && (
        <ProofSheet
          name={name}
          onClose={() => setSheet(null)}
          onSend={(key, show) =>
            withSeed(async (seed) => {
              await sendFacts(seed, label, talks.me, c, key, show)
              await reread(seed)
              setSheet(null)
            })
          }
        />
      )}
    </main>
  )
}

/** The messages by day: words as bubbles, handshakes and proofs as their own lines. */
function Bubbles({ talks, c, name, proofs, end }: { talks: Talks; c: Opened; name: string; proofs: ReadonlyMap<number, ProofSeen>; end: React.RefObject<HTMLLIElement | null> }) {
  const me = talks.me.folder
  let day = ''
  return (
    <ol className="bubbles">
      {c.messages.flatMap((m) => {
        const mine = m.folder === me
        const items = []
        const d = dayWords(m.time)
        if (d !== day) {
          day = d
          items.push(
            <li key={`${m.number}-day`} className="day">
              {d}
            </li>,
          )
        }
        if (m.shown.text)
          items.push(
            <li key={m.number} className={mine ? 'bubble mine' : 'bubble'}>
              {m.shown.text}
            </li>,
          )
        if (m.handshake && (mine || m.handshake.holds))
          items.push(
            <li key={`${m.number}-hand`} className="fact-line">
              <Icon name="seal-check" size={16} fill /> {mine ? `You shook hands with ${name}` : `${name} shook hands with you`}
            </li>,
          )
        if (hasProof(m))
          items.push(
            mine ? (
              <li key={`${m.number}-proof`} className="fact-line">
                <Icon name="shield-check" size={16} /> {ownProofLine(m)}
              </li>
            ) : (
              <ProofCard key={`${m.number}-proof`} seen={proofs.get(m.number) ?? { state: 'checking' }} />
            ),
          )
        return items
      })}
      <li ref={end} className="end" aria-hidden="true" />
    </ol>
  )
}
