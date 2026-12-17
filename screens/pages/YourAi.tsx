// Your AI, from You, and Connect your AI, setup's last step: two looks, the ways to add an AI app
// (ConnectAi.tsx) in both. From You, in the column every You page has: the back arrow and "Your
// AI", then a row for each AI app connected, its name, how many profiles it has and End, pressed
// twice; then the ways, plain, no examples. The list is what the device remembers, read again from
// the Profiles folder each time Your AI opens, the passkey asked as it opens where the seed is not
// held (asking.ts), and again when the tab is back in view, as after connecting in another. Until it
// is read in this visit, one quiet link asks again, for a browser that refused the window or a
// person who closed it. In setup,
// the look before the two joined: the back arrow at the top left, to Start (LeaveSetup.tsx), Skip
// at the top right, which goes home, then one centred group,
// the title, "Ask your AI to" and what it can then do, big, rolling one at a time (still where
// motion is reduced), and the ways under it. Setup reads nothing.

import { useEffect, useState } from 'react'

import { endConnection } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { useAskOnOpen } from '../asking.ts'
import { readAi } from '../flows/you.ts'
import { go } from '../router.ts'
import { type AiApp, change, ifHeld, useHeld, useSession, withSeed } from '../session.ts'
import { Act, Note, Top, useAction, useTwoTap } from '../ui.tsx'
import { Ways } from './ConnectAi.tsx'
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

/** Setup's way out: home, setup done. */
function Skip() {
  return (
    <button
      type="button"
      className="text-link"
      onClick={() => {
        change({ setup: 'done' })
        go('/', true)
      }}
    >
      Skip
    </button>
  )
}

type Step = { busy: boolean; note: string | null }

/** Connect your AI, setup's step: the back arrow to Start and Skip, then one centred group, the title, the examples rolling, and the ways. */
export function ConnectSetup() {
  return (
    <main className="screen connect-ai">
      <div className="skip-row">
        <LeaveSetup />
        <Skip />
      </div>
      <div className="connect-group">
        <h1>Connect your AI</h1>
        <Asks />
        <Ways setup />
      </div>
    </main>
  )
}

/** Your AI as drawn, from the AI apps as last read; `stale` where not read in this visit, with the quiet link that reads them. */
export function YourAiBody({ ai, stale = false, load, end }: { ai: AiApp[] | null; stale?: boolean; load: Step & { run: () => void }; end: Step & { run: (id: string) => void } }) {
  const sure = useTwoTap()
  return (
    <main className="page your-ai">
      <Top title="Your AI" back="/you" />
      {ai?.length ? (
        <ul className="rows card">
          {ai.map((a) => (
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
      <Ways setup={false} />
    </main>
  )
}

export function YourAi({ setup }: { setup: boolean }) {
  // Setup reads nothing: a person there has connected none yet, and Connect ends setup once they do.
  return setup ? <ConnectSetup /> : <YourAiFromYou />
}

function YourAiFromYou() {
  const { ai, passkey } = useSession()
  // Read from the Profiles folder whenever the seed is held: as Your AI opens, and as the seed comes,
  // by the passkey asked as it opens, by its quiet link or by another screen.
  const held = useHeld()
  useEffect(() => void (held && ifHeld(readAi).catch(() => undefined)), [held])
  const load = useAskOnOpen(async () => void (await withSeed(async () => undefined)), passkey !== null && !held)
  // Back in view, as from the AI app's tab after connecting there: read again where the seed is held.
  useEffect(() => {
    const again = () => void (document.visibilityState === 'visible' && ifHeld(readAi).catch(() => undefined))
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [])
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
