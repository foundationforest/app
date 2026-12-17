// Messages: chips for All and each market profile (its market's tile and its role; People, no
// market, has none), then the conversations, the newest first, each the other person (their animal
// on their market's disc), the listing it is about, when, and its last message. Read with each
// profile's own key, one profile after another; a screen draws the last read at once, only while the
// seed is held. Not held, it is the lock's cue alone, after asking the passkey at once where the
// press that opened it still counts (Locked.tsx). How many have news not opened here shows on the
// tab, never on a row: the inside keeps which they are only as hashes (flows/unread.ts).

import { useEffect, useState } from 'react'

import type { Opened } from '../../../inside/index.ts'
import { paintOf } from '../../colours.ts'
import { seen } from '../../flows/notify.ts'
import { marketLabels, named } from '../../flows/profiles.ts'
import { type Talks, labelOf, lastAt, lastTalks, listingAtOf, listingOf, otherOf, readTalks } from '../../flows/talk.ts'
import { countUnread } from '../../flows/unread.ts'
import { shows } from '../../hidden.ts'
import { Icon } from '../../icons.tsx'
import { go, useQuery } from '../../router.ts'
import { sentence } from '../../said.ts'
import { ifHeld, useSession } from '../../session.ts'
import { Act, Link, Note, Waiting } from '../../ui.tsx'
import { Avatar } from './Avatar.tsx'
import { threadAt } from './filter.ts'
import { Locked, useOpened } from './Locked.tsx'

/** When, in a list: the time today, else the day. */
export const listTime = (t: number): string =>
  new Date(t).toDateString() === new Date().toDateString() ? new Date(t).toLocaleTimeString(undefined, { timeStyle: 'short' }) : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** A conversation's last message in a row: the person's own after "You: ". A handshake is never named: it goes by itself with a first message. */
function lastWords(c: Opened, me: string): string {
  const m = c.messages.at(-1)
  if (!m) return 'No message yet'
  const what = m.shown.text ?? (shows('proofs') && (m.unchecked.factsProof || m.unchecked.verificationProof) ? 'Sent a proof' : 'A message')
  return m.folder === me ? `You: ${what}` : what
}

/** The title of the listing a conversation is about, once read. */
export function ListingChip({ c }: { c: Opened }) {
  const at = listingAtOf(c)
  const [title, setTitle] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    if (at) void listingOf(c, at).then((l) => live && setTitle(l?.title ?? null))
    return () => void (live = false)
  }, [c, at?.folder, at?.id])
  return title ? <span className="listing-chip">{title}</span> : null
}

/** One conversation's row; it opens the conversation with the filter `picked` carried on. */
export function TalkRow({ talks, c, current = false, picked = null }: { talks: Talks; c: Opened; current?: boolean; picked?: string | null }) {
  const other = otherOf(c, talks.me.folder)
  const last = c.messages.at(-1)
  return (
    <li>
      <Link className="talk-row" to={threadAt(talks.label, c.knock, picked)} current={current}>
        <Avatar id={other} label={labelOf(c, other) ?? talks.label} />
        <span className="talk-words">
          <span className="talk-top">
            <strong>{talks.names.get(c.knock)}</strong>
            <ListingChip c={c} />
            <span className="space" />
            {last && <span className="mute small">{listTime(last.time)}</span>}
          </span>
          <span className="talk-last">{lastWords(c, talks.me.folder)}</span>
        </span>
      </Link>
    </li>
  )
}

/** The rows of `labels`' conversations as last read, the newest first, the filter `picked` carried on. */
export function TalkList({ labels, current, picked = null }: { labels: readonly string[]; current?: string; picked?: string | null }) {
  const rows = labels
    .flatMap((l) => {
      const t = lastTalks(l)
      return t ? t.conversations.map((c) => ({ t, c })) : []
    })
    .sort((a, b) => lastAt(b.c) - lastAt(a.c))
  if (!rows.length) return <p className="sub">No messages yet. When someone writes to your profile, it shows here, and your AI can answer.</p>
  return (
    <ul className="talks">
      {rows.map(({ t, c }) => (
        <TalkRow key={`${t.label}/${c.knock}`} talks={t} c={c} current={current === c.knock} picked={picked} />
      ))}
    </ul>
  )
}

/** The chips: All, then each profile by its tile and its role. */
function Chips({ labels, picked }: { labels: readonly string[]; picked: string | null }) {
  return (
    <nav className="talk-chips" aria-label="Profiles">
      <Link className="chip" to="/messages" current={picked === null}>
        All
      </Link>
      {labels.map((l) => {
        const n = named(l)
        return (
          <Link key={l} className="chip" to={`/messages?p=${encodeURIComponent(l)}`} current={picked === l}>
            <span className={`chip-tile ${paintOf(l)}`} aria-hidden="true">
              <Icon name={n.icon} size={14} fill />
            </span>
            <span>
              {n.role.toLowerCase()}
              <span className="unseen">, {n.market}</span>
            </span>
          </Link>
        )
      })}
    </nav>
  )
}

/** Every profile's conversations read now, one profile after another, then the counts of news. */
export async function readAllTalks(seed: Uint8Array, labels: readonly string[]): Promise<void> {
  for (const l of labels) {
    await readTalks(seed, l)
    // Read: no morning email says there is news in this profile.
    void seen(seed, l)
  }
  await countUnread(seed).catch(() => undefined)
}

export function Messages({ current }: { current?: string }) {
  const { profiles } = useSession()
  const labels = marketLabels(profiles ?? [])
  const p = useQuery('p')
  const picked = p && labels.includes(p) ? p : null
  const shown = picked ? [picked] : labels
  const [, redraw] = useState(0)
  const [failed, setFailed] = useState<string | null>(null)
  const read = async (seed: Uint8Array) => {
    setFailed(null)
    await readAllTalks(seed, labels)
    redraw((n) => n + 1)
  }
  const { held, open } = useOpened()
  // Read again whenever the seed is held: on opening, and once the person opens it here.
  useEffect(() => {
    if (held) void ifHeld(read).catch((err: unknown) => setFailed(sentence(err)))
  }, [held, labels.join()])
  const anyRead = shown.some((l) => lastTalks(l))

  if (labels.length === 0)
    return (
      <main className="screen messages-screen">
        <h1>Messages</h1>
        <p className="sub">Start a profile first. Its messages show here.</p>
        <Act kind="outline" onClick={() => go('/new')}>
          Start a profile
        </Act>
      </main>
    )
  if (!held)
    return (
      <main className="screen messages-screen">
        <h1>Messages</h1>
        <Locked busy={open.busy} note={open.note} onOpen={() => open.run()} />
      </main>
    )
  return (
    <main className="screen messages-screen">
      <h1>Messages</h1>
      <Chips labels={labels} picked={picked} />
      {anyRead ? (
        <TalkList labels={shown} current={current} picked={picked} />
      ) : failed ? (
        <>
          <Note text={failed} />
          <Act kind="outline" onClick={() => void ifHeld(read).catch((err: unknown) => setFailed(sentence(err)))}>
            Try again
          </Act>
        </>
      ) : (
        <Waiting />
      )}
    </main>
  )
}
