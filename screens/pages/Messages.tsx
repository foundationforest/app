// Messages, a first pass: the person's profiles as chips at the top, and for the one picked, its
// conversations, each the other member and the last message. A conversation opens as a thread: its
// messages in order, the person's own on the right; a handshake that holds shows as its own line, the
// fact that the other member said they deal with this profile, and when. Writing is paid from the
// stock of pieces, as the inside asks.

import { useEffect, useState } from 'react'

import { mainKey } from '@foundationforest/keys'

import { type Opened, type Speaker, giveHandshake, readConversations, withStock, writeMessage, writerAt } from '../../inside/index.ts'
import { HOST, HOSTS } from '../config.ts'
import { nameIn } from '../flows/names.ts'
import { seen } from '../flows/notify.ts'
import { keeper, named } from '../flows/profiles.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Note, Tabs, TellForest, Top, useAction } from '../ui.tsx'

/** A day as a list shows it: the time today, else the day. */
const day = (t: number) =>
  new Date(t).toDateString() === new Date().toDateString()
    ? new Date(t).toLocaleTimeString(undefined, { timeStyle: 'short' })
    : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
/** A name's first letter, for its round mark. */
const initial = (name: string) => name.trim().charAt(0).toUpperCase() || '?'

/** The app's key of `label`'s folder, as a speaker at the hosts. */
const speaker = async (seed: Uint8Array, label: string): Promise<Speaker> => ({ ...(await writerAt(await mainKey(seed, label), HOST)), hosts: HOSTS })

/** The conversations read last, by profile, for this page's life: opening a thread reads none again. */
type Read = { me: Speaker; conversations: Opened[]; names: Map<string, string> }
const read = new Map<string, Read>()

/** When a conversation's last message was written, for the list's order. */
const lastAt = (c: Opened) => c.messages.at(-1)?.time ?? 0

/**
 * A profile's conversations read, with the name to show for each other member. The latest message
 * last: the hosts' order follows flags, and the person's own message raises none of theirs.
 */
async function readAll(me: Speaker): Promise<Read> {
  const conversations = (await readConversations(me)).conversations.sort((a, b) => lastAt(a) - lastAt(b))
  const names = new Map(await Promise.all(conversations.map(async (c) => [c.knock, await nameIn(c, me.folder)] as const)))
  return { me, conversations, names }
}

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function Messages() {
  const { profiles } = useSession()
  const list = (profiles ?? []).filter(Boolean)
  const [label, setLabel] = useState<string | null>(list[0] ?? null)
  const [shown, setShown] = useState(label ? read.get(label) : undefined)
  const load = async (seed: Uint8Array, l: string) => {
    const r = await readAll(await speaker(seed, l))
    read.set(l, r)
    if (l === label) setShown(r)
    // Read: no morning email says there is news in this profile.
    void seen(seed, l)
  }
  useEffect(() => {
    setShown(label ? read.get(label) : undefined)
    if (label) void ifHeld((seed) => load(seed, label)).catch(() => undefined)
  }, [label])
  const open = useAction(async () => withSeed((seed) => load(seed, label!)))

  return (
    <main className="page with-tabs">
      <Top title="Messages" />
      {list.length === 0 ? (
        <p className="soft">Start a profile first. Its messages show here.</p>
      ) : (
        <>
          <div className="chips scroll">
            {list.map((l) => (
              <button key={l} type="button" className={l === label ? 'chip pick on' : 'chip pick'} onClick={() => setLabel(l)}>
                {named(l).market}
              </button>
            ))}
          </div>
          {!shown ? (
            <section>
              <p className="soft">Unlock to read this profile's messages.</p>
              <Note text={open.note} />
              <Act kind="outline" busy={open.busy} onClick={() => open.run()}>
                Show messages
              </Act>
            </section>
          ) : shown.conversations.length === 0 ? (
            <p className="soft">No messages yet. When someone writes to this profile, it shows here, and your AI can answer.</p>
          ) : (
            <ul className="rows">
              {shown.conversations.map((c) => {
                const last = c.messages.at(-1)
                return (
                  <li key={c.knock}>
                    <button type="button" className="row link" onClick={() => go(`/messages/${encodeURIComponent(label!)}/${encodeURIComponent(c.knock)}`)}>
                      <span className="avatar" aria-hidden>
                        {initial(shown.names.get(c.knock) ?? 'Someone')}
                      </span>
                      <span className="two">
                        <strong>{shown.names.get(c.knock) ?? 'Someone'}</strong>
                        <span className="soft small clip1">{last?.shown.text ?? 'No message yet'}</span>
                      </span>
                      {last && <span className="soft small">{day(last.time)}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
      <Tabs />
    </main>
  )
}

export function Thread({ label, knock }: { label: string; knock: string }) {
  const [, redraw] = useState(0)
  const kept = read.get(label)
  const c = kept?.conversations.find((x) => x.knock === knock)
  const [text, setText] = useState('')
  const send = useAction(async () =>
    withSeed(async (seed) => {
      if (!kept || !c || !text.trim()) return
      await withStock(seed, await keeper(seed), (pieces, reach) => writeMessage(kept.me, c, { text: text.trim() }, pieces, reach))
      setText('')
      read.set(label, await readAll(kept.me))
      redraw((n) => n + 1)
    }),
  )
  const shake = useAction(async () =>
    withSeed(async (seed) => {
      if (!kept || !c) return
      const main = await mainKey(seed, label)
      await withStock(seed, await keeper(seed), (pieces, reach) => giveHandshake(kept.me, main, c, {}, pieces, reach))
      read.set(label, await readAll(kept.me))
      redraw((n) => n + 1)
    }),
  )
  if (!kept || !c) {
    return (
      <main className="page">
        <Top back="/messages" />
        <p className="soft">Open Messages again to read this conversation.</p>
      </main>
    )
  }
  const other = kept.names.get(c.knock) ?? 'Someone'
  return (
    <main className="page thread">
      <Top title={other} back="/messages" />
      <ol className="bubbles">
        {c.messages.flatMap((m) => {
          const mine = m.folder === kept.me.folder
          const items = []
          if (m.shown.text) {
            items.push(
              <li key={m.number} className={mine ? 'bubble mine' : 'bubble'}>
                <p>{m.shown.text}</p>
                <span className="soft small">{when(m.time)}</span>
              </li>,
            )
          }
          if (m.handshake?.holds) {
            items.push(
              <li key={`${m.number}-hand`} className="fact-line">
                <Icon name="seal-check" fill size={16} /> {other} shook hands with you, {when(m.handshake.time)}
              </li>,
            )
          }
          return items
        })}
      </ol>
      <Note text={send.note ?? shake.note} />
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          void send.run()
        }}
      >
        <input aria-label="Message" placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="round primary" aria-label="Send" disabled={send.busy || !text.trim()}>
          <Icon name="send" fill />
        </button>
      </form>
      <div className="thread-foot">
        <Act kind="quiet" busy={shake.busy} onClick={() => shake.run()}>
          Shake hands
        </Act>
        <TellForest about={`a conversation with ${other} in ${named(label).market}`} />
      </div>
    </main>
  )
}
