// Your AI, from You, and Connect your AI, setup's last step: two looks, the ways to add an AI app
// (ConnectAi.tsx) in both. From You, in the column every You page has: the back arrow and "Your
// AI", then a row for each AI app connected, its name, how many profiles it has and End, pressed
// twice; then the ways, plain, no examples. The list is what the device remembers, read again as
// Your AI opens once the seed is held; never read and not held, one quiet link reads it. In setup,
// the look before the two joined: Skip at the top right, which goes home, then one centred group,
// the title, "Ask your AI to" and what it can then do, big, rolling one at a time (still where
// motion is reduced), and the ways under it. Setup reads nothing.

import { useEffect, useState } from 'react'

import { endConnection } from '../../inside/index.ts'
import { HOSTS } from '../config.ts'
import { readAi } from '../flows/you.ts'
import { go } from '../router.ts'
import { type AiApp, change, ifHeld, useSession, withSeed } from '../session.ts'
import { Act, Note, Top, useAction, useTwoTap } from '../ui.tsx'
import { Ways } from './ConnectAi.tsx'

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

/** Connect your AI, setup's step: Skip, then one centred group, the title, the examples rolling, and the ways. */
export function ConnectSetup() {
  return (
    <main className="screen connect-ai">
      <div className="skip-row">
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

/** Your AI as drawn, from the AI apps as last read. */
export function YourAiBody({ ai, load, end }: { ai: AiApp[] | null; load: Step & { run: () => void }; end: Step & { run: (id: string) => void } }) {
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
      ) : (
        ai === null && (
          <>
            <Note text={load.note} />
            <Act kind="quiet" busy={load.busy} onClick={load.run}>
              Show my AI apps
            </Act>
          </>
        )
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
  const { ai } = useSession()
  useEffect(() => void ifHeld(readAi).catch(() => undefined), [])
  const load = useAction(async () => void (await withSeed(readAi)))
  const end = useAction(async (id: string) =>
    withSeed(async (seed) => {
      try {
        await endConnection(seed, id, HOSTS)
      } finally {
        await readAi(seed).catch(() => undefined)
      }
    }),
  )
  return <YourAiBody ai={ai} load={load} end={end} />
}
