// Your AI, from You, and Connect your AI, setup's last step: two looks, the ways to add an AI app
// (ConnectAi.tsx) in both. From You, in the column every You page has: the back arrow and "Your
// AI", then a row for each AI app connected, its name, how many profiles it has and End, pressed
// twice, and one row more, Connect another AI, which opens the ways as rows, offering Claude and
// ChatGPT only where not connected yet; with none connected, the ways show at once. No examples.
// The list is what the device remembers, read again from the Profiles folder each time Your AI
// opens, the passkey asked as it opens where the seed is not held (asking.ts), and again when the tab
// is back in view, as after connecting in another. Until it is read in this visit, one quiet link
// asks again, for a browser that refused the window or a person who closed it. In setup, the look
// before the two joined: the back arrow at the top left, to Start (LeaveSetup.tsx), Skip at the top
// right, which goes home, then one centred group, the title, "Ask your AI to" and what it can then
// do, big, rolling one at a time (still where motion is reduced), and the ways under it. Once an AI
// app connects, the group says so by itself, with a check, and Next is its one button, Skip gone:
// the sign-in screen remembers the AI app on the device at once, which every open tab takes
// (session.ts), and where the seed is held the Profiles folder is read again when the tab is back in
// view, for a connection made where this browser could not tell.

import { useEffect, useState } from 'react'

import { endConnection } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { useAskOnOpen } from '../asking.ts'
import { connectedWords } from '../flows/ai-apps.ts'
import { readAi } from '../flows/you.ts'
import { Icon } from '../icons.tsx'
import { go } from '../router.ts'
import { type AiApp, change, ifHeld, useHeld, useSession, withSeed } from '../session.ts'
import { Act, Note, Top, useAction, useTwoTap } from '../ui.tsx'
import { WayRows, Ways } from './ConnectAi.tsx'
import { LeaveSetup } from './LeaveSetup.tsx'

/** What the line rolls through, one at a time: the old app's words. */
export const ASKS = ['find a tennis coach', 'sell my old bike', 'post me as a math tutor', 'find a plumber', 'find a city tour', 'hire a web developer']
const ROLL_MS = 2200

const count = (n: number) => (n === 1 ? '1 profile' : `${n} profiles`)

/** "Ask your AI to", and under it, big, what it can then do, rolling. */
function Asks() {
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [at, setAt] = useState(0)
  useEffect(() => {
    if (still) return
    const t = setInterval(() => setAt((n) => (n + 1) % ASKS.length), ROLL_MS)
    return () => clearInterval(t)
  }, [still])
  return (
    <p className="asks">
      <span>Ask your AI to</span>
      <strong key={at}>{ASKS[at]}</strong>
    </p>
  )
}

/** Setup done, and home. */
const home = () => {
  change({ setup: 'done' })
  go('/', true)
}

/** Setup's way out: home, setup done. */
function Skip() {
  return (
    <button type="button" className="text-link" onClick={home}>
      Skip
    </button>
  )
}

/** Back in view, as from the AI app's tab after connecting there: the AI apps read again where the seed is held. */
function useReadWhenBack() {
  useEffect(() => {
    const again = () => void (document.visibilityState === 'visible' && ifHeld(readAi).catch(() => undefined))
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [])
}

type Step = { busy: boolean; note: string | null }

/**
 * Connect your AI, setup's step: the back arrow to Start and Skip, then one centred group, the
 * title, the examples rolling, and the ways; once an AI app is connected, "Claude is connected" with
 * a check in their place, and Next.
 */
export function ConnectSetup() {
  const { ai } = useSession()
  const done = connectedWords(ai)
  useReadWhenBack()
  return (
    <main className="screen connect-ai">
      <div className="skip-row">
        <LeaveSetup />
        {!done && <Skip />}
      </div>
      <div className="connect-group">
        <h1>Connect your AI</h1>
        <Asks />
        {done ? (
          <>
            <p className="ai-done">
              <span className="done-mark" aria-hidden>
                <Icon name="check" size={16} bold />
              </span>
              {done}
            </p>
            <Act onClick={home}>Next</Act>
          </>
        ) : (
          <Ways />
        )}
      </div>
    </main>
  )
}

/** Your AI as drawn, from the AI apps as last read; `stale` where not read in this visit, with the quiet link that reads them. */
export function YourAiBody({ ai, stale = false, load, end }: { ai: AiApp[] | null; stale?: boolean; load: Step & { run: () => void }; end: Step & { run: (id: string) => void } }) {
  const sure = useTwoTap()
  const [more, setMore] = useState(false)
  const any = !!ai?.length
  return (
    <main className="page your-ai">
      <Top title="Your AI" back="/you" />
      {any ? (
        <ul className="rows card">
          {ai!.map((a) => (
            <li key={a.id} className="row">
              <span className="two">
                <strong>{a.name}</strong>
                <span className="soft small">{a.ending ? 'Ending' : count(a.profiles)}</span>
              </span>
              <Act kind="small outline" busy={end.busy} onClick={() => sure.tap(a.id) && end.run(a.id)}>
                {sure.armed === a.id ? 'Tap to end' : 'End'}
              </Act>
            </li>
          ))}
          <li>
            <button type="button" className="row link another" aria-expanded={more} onClick={() => setMore(!more)}>
              <Icon name="plus" size={18} bold />
              <strong>Connect another AI</strong>
            </button>
          </li>
        </ul>
      ) : null}
      {(ai === null || stale) && (
        <>
          <Note text={load.note} />
          <Act kind="quiet" busy={load.busy} onClick={load.run}>
            Show my AI apps
          </Act>
        </>
      )}
      <Note text={end.note} />
      {(!any || more) && <WayRows ai={ai} />}
    </main>
  )
}

export function YourAi({ setup }: { setup: boolean }) {
  // Setup reads only where the seed is held and its tab comes back in view; the sign-in screen tells it at once (session.ts).
  return setup ? <ConnectSetup /> : <YourAiFromYou />
}

function YourAiFromYou() {
  const { ai, passkey } = useSession()
  // Read from the Profiles folder whenever the seed is held: as Your AI opens, and as the seed comes,
  // by the passkey asked as it opens, by its quiet link or by another screen.
  const held = useHeld()
  useEffect(() => void (held && ifHeld(readAi).catch(() => undefined)), [held])
  const load = useAskOnOpen(async () => void (await withSeed(async () => undefined)), passkey !== null && !held)
  useReadWhenBack()
  const end = useAction(async (id: string) =>
    withSeed(async (seed) => {
      try {
        await endConnection(seed, id, HOSTS)
      } finally {
        await readAi(seed).catch(() => undefined)
      }
    }),
  )
  return <YourAiBody ai={ai} stale={!held} load={load} end={end} />
}
